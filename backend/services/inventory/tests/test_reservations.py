from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from threading import Barrier
from unittest.mock import patch
from uuid import uuid4

import pytest
from cateringhub_core.messaging import (
    ORDER_CANCELLED,
    ORDER_PREPARED,
    ORDER_SUBMITTED,
    STOCK_RESERVED,
    STOCK_SHORTAGE,
    Event,
)
from cateringhub_inventory.stock.events import apply_inventory_event, apply_order_submitted
from cateringhub_inventory.stock.models import Ingredient, OutboxEvent, ProcessedEvent, Reservation
from cateringhub_inventory.stock.services import save_recipe
from conftest import BASE, authenticated_client, receipt_payload
from django.db import OperationalError, connection


def ingredient(name, on_hand):
    return Ingredient.objects.create(name=name, unit="kg", on_hand=Decimal(on_hand))


def recipe(*lines):
    meal_id = uuid4()
    save_recipe(
        meal_id,
        [{"ingredient_id": item.pk, "quantity": Decimal(quantity)} for item, quantity in lines],
    )
    return meal_id


def submitted(*items):
    return Event(
        uuid4(),
        ORDER_SUBMITTED,
        uuid4(),
        {
            "delivery_date": "2026-11-17",
            "items": [{"meal_id": str(meal), "quantity": portions} for meal, portions in items],
        },
    )


@pytest.mark.django_db
def test_repeated_order_reserves_the_sum_of_recipes_once():
    rice = ingredient("Ryż", "5")
    soup = recipe((rice, "0.300"))
    bowl = recipe((rice, "0.250"))
    event = submitted((soup, 2), (bowl, 3))
    event.payload["customer_id"] = str(uuid4())  # Present on older deliveries.
    apply_order_submitted(event)
    apply_order_submitted(event)
    apply_order_submitted(Event(uuid4(), event.type, event.order_id, event.payload))
    rice.refresh_from_db()
    reservation = Reservation.objects.get(pk=event.order_id)
    assert rice.on_hand == Decimal("5")
    assert rice.reserved == reservation.lines.get().quantity == Decimal("1.350")
    assert reservation.attempt == 1
    assert ProcessedEvent.objects.count() == 2
    assert OutboxEvent.objects.get().event_type == STOCK_RESERVED


@pytest.mark.django_db
def test_shortage_allocates_nothing_and_receipt_allows_retry():
    rice = ingredient("Ryż", "1")
    beans = ingredient("Fasola", "5")
    event = submitted((recipe((rice, "0.500"), (beans, "0.400")), 3))
    apply_order_submitted(event)
    warehouse, headers = authenticated_client("warehouse")
    path = f"{BASE}/reservations/{event.order_id}/"
    shortage = warehouse.get(path).json()
    assert shortage["status"] == "shortage"
    assert shortage["shortages"][0]["missing"] == "0.500"
    assert shortage["lines"] == []
    assert not Ingredient.objects.filter(reserved__gt=0).exists()
    assert OutboxEvent.objects.get().event_type == STOCK_SHORTAGE
    response = warehouse.post(
        f"{BASE}/receipts/", receipt_payload((rice.pk, "0.500")), format="json", **headers
    )
    assert response.status_code == 201
    for _ in range(2):
        retry = warehouse.post(path + "retry/", **headers)
        assert retry.status_code == 200
        assert retry.json()["status"] == "reserved"
        assert retry.json()["attempt"] == 2
    assert OutboxEvent.objects.filter(event_type=STOCK_RESERVED).count() == 1
    rice.refresh_from_db()
    assert rice.reserved == Decimal("1.500")
    assert rice.available == 0


@pytest.mark.django_db
def test_warehouse_can_add_recipe_for_missing_meal_and_manager_can_read_it():
    rice = ingredient("Ryż", "1")
    meal_id = uuid4()
    event = submitted((meal_id, 2))
    apply_order_submitted(event)
    warehouse, headers = authenticated_client("warehouse")
    manager, manager_headers = authenticated_client("manager")
    reservation_path = f"{BASE}/reservations/{event.order_id}/"
    recipe_path = f"{BASE}/recipes/{meal_id}/"
    data = {"lines": [{"ingredient_id": str(rice.pk), "quantity": "0.250"}]}

    assert warehouse.get(reservation_path).json()["missing_recipes"] == [str(meal_id)]
    assert manager.get(recipe_path).status_code == 404
    assert manager.put(recipe_path, data, format="json", **manager_headers).status_code == 403
    assert warehouse.put(recipe_path, data, format="json").status_code == 403
    assert warehouse.put(recipe_path, data, format="json", **headers).status_code == 200
    assert manager.get(recipe_path).json()["lines"][0]["ingredient_id"] == str(rice.pk)
    assert manager.post(reservation_path + "retry/", **manager_headers).status_code == 403
    assert warehouse.post(reservation_path + "retry/", **headers).json()["missing_recipes"] == []
    rice.refresh_from_db()
    assert rice.available == Decimal("0.500")


@pytest.mark.django_db
def test_outbox_failure_rolls_back_the_whole_reservation_and_allows_redelivery():
    rice = ingredient("Ryż", "1")
    event = submitted((recipe((rice, "0.500")), 1))

    with (
        patch.object(OutboxEvent.objects, "create", side_effect=OperationalError),
        pytest.raises(OperationalError),
    ):
        apply_order_submitted(event)

    rice.refresh_from_db()
    assert rice.reserved == 0
    assert not Reservation.objects.filter(pk=event.order_id).exists()
    assert not ProcessedEvent.objects.filter(pk=event.id).exists()
    apply_order_submitted(event)
    rice.refresh_from_db()
    assert rice.reserved == Decimal("0.500")
    assert OutboxEvent.objects.get().event_type == STOCK_RESERVED


@pytest.mark.django_db(transaction=True)
def test_concurrent_orders_do_not_overbook_one_ingredient():
    rice = ingredient("Ryż", "1")
    first = submitted((recipe((rice, "0.750")), 1))
    second = submitted((recipe((rice, "0.750")), 1))
    ready = Barrier(2, timeout=10)

    def allocate_order(event):
        try:
            ready.wait()
            apply_order_submitted(event)
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(allocate_order, (first, second)))

    assert Reservation.objects.filter(status=Reservation.Status.RESERVED).count() == 1
    assert Reservation.objects.filter(status=Reservation.Status.SHORTAGE).count() == 1
    rice.refresh_from_db()
    assert rice.available == Decimal("0.250")


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("event_type", "on_hand", "status"),
    [
        (ORDER_CANCELLED, "1.000", Reservation.Status.CANCELLED),
        (ORDER_PREPARED, "0.500", Reservation.Status.CONSUMED),
    ],
)
def test_closing_reservation_releases_or_consumes_stock_exactly_once(event_type, on_hand, status):
    rice = ingredient("Ryż", "1.000")
    submission = submitted((recipe((rice, "0.500")), 1))
    apply_order_submitted(submission)
    closure = Event(
        uuid4(),
        event_type,
        submission.order_id,
        {"delivery_date": submission.payload["delivery_date"]},
    )
    apply_inventory_event(closure)
    apply_inventory_event(closure)
    apply_inventory_event(Event(uuid4(), event_type, closure.order_id, closure.payload))
    rice.refresh_from_db()
    assert rice.on_hand == Decimal(on_hand)
    assert rice.reserved == 0
    assert Reservation.objects.get(pk=submission.order_id).status == status


@pytest.mark.django_db
def test_cancellation_arriving_before_submission_does_not_reserve_stock():
    rice = ingredient("Ryż", "1")
    submission = submitted((recipe((rice, "0.500")), 1))
    apply_inventory_event(
        Event(
            uuid4(),
            ORDER_CANCELLED,
            submission.order_id,
            {"delivery_date": submission.payload["delivery_date"]},
        )
    )
    apply_order_submitted(submission)
    rice.refresh_from_db()
    assert rice.available == Decimal("1")
    assert Reservation.objects.get(pk=submission.order_id).status == Reservation.Status.CANCELLED
    assert not OutboxEvent.objects.exists()


@pytest.mark.django_db(transaction=True)
def test_manager_can_read_purchase_plan_with_safety_stock():
    rice = ingredient("Ryż", "3")
    rice.minimum = Decimal("1")
    rice.save()
    apply_order_submitted(submitted((recipe((rice, "0.5")), 10)))
    manager, _ = authenticated_client("manager")
    result = manager.get(f"{BASE}/purchase-plan/", {"through": "2026-11-17"})
    assert result.status_code == 200
    assert result.json() == {
        "through": "2026-11-17",
        "lines": [
            {
                "ingredient_id": str(rice.pk),
                "name": "Ryż",
                "unit": "kg",
                "needed": "5.000",
                "available": "3.000",
                "minimum": "1.000",
                "to_buy": "3.000",
            }
        ],
        "missing_recipes": [],
    }


PLAN = f"{BASE}/purchase-plan/"


@pytest.mark.django_db
def test_purchase_plan_shares_free_stock_across_days_and_counts_minimum_once():
    rice = ingredient("Ryż", "4")
    rice.minimum = Decimal("1")
    rice.save()
    meal = recipe((rice, "1"))
    for day, portions in [(19, 1), (12, 4), (17, 5), (18, 8)]:
        event = submitted((meal, portions))
        event.payload["delivery_date"] = f"2026-11-{day}"
        apply_order_submitted(event)
    admin, _ = authenticated_client("admin")
    counts = OutboxEvent.objects.count()
    for day, amount in [(11, None), (12, "2.000"), (17, "7.000"), (19, "15.000")]:
        result = admin.get(PLAN, {"through": f"2026-11-{day}"}).json()
        assert [line["to_buy"] for line in result["lines"]] == ([amount] if amount else [])
    rice.refresh_from_db()
    assert rice.reserved == 1
    assert OutboxEvent.objects.count() == counts
    assert Reservation.objects.filter(attempt=1).count() == 4


@pytest.mark.django_db
def test_purchase_plan_recalculates_recipes_and_receipts_before_retry():
    rice = ingredient("Ryż", "0")
    meal = recipe((rice, "0.125"))
    other = uuid4()
    for _ in range(2):
        apply_order_submitted(submitted((meal, 2), (other, 1)))
    client, headers = authenticated_client("admin")

    def get_plan():
        return client.get(PLAN, {"through": "2026-11-17"}).json()

    result = get_plan()
    assert result["missing_recipes"] == [str(other)]
    assert result["lines"][0]["to_buy"] == "0.500"
    for meal_id in (meal, other):
        save_recipe(meal_id, [{"ingredient_id": rice.pk, "quantity": Decimal("0.201")}])
    assert get_plan()["missing_recipes"] == []
    assert get_plan()["lines"][0]["needed"] == "1.206"
    response = client.post(
        f"{BASE}/receipts/", receipt_payload((rice.pk, "1.206")), format="json", **headers
    )
    assert response.status_code == 201
    assert get_plan()["lines"] == []


@pytest.mark.django_db
def test_purchase_plan_ignores_cancelled_and_consumed_orders_but_replenishes_minimum():
    rice = ingredient("Ryż", "2")
    rice.minimum = Decimal("1.500")
    rice.save()
    meal = recipe((rice, "1"))
    for quantity, action in [(5, ORDER_CANCELLED), (1, ORDER_PREPARED)]:
        event = submitted((meal, quantity))
        apply_order_submitted(event)
        apply_inventory_event(
            Event(uuid4(), action, event.order_id, {"delivery_date": "2026-11-17"})
        )
    manager, _ = authenticated_client("manager")
    (line,) = manager.get(PLAN, {"through": "2026-11-17"}).json()["lines"]
    assert line["needed"] == "0.000"
    assert line["to_buy"] == "0.500"


@pytest.mark.django_db
@pytest.mark.parametrize("role", ["warehouse", "kitchen", "driver", "customer"])
def test_purchase_plan_is_restricted_to_management(role):
    client, _ = authenticated_client(role)
    assert client.get(PLAN, {"through": "2026-11-17"}).status_code == 403


@pytest.mark.django_db
def test_purchase_plan_requires_date_and_is_read_only():
    manager, headers = authenticated_client("manager")
    for params in ({}, {"through": ""}, {"through": "2026-02-29"}):
        response = manager.get(PLAN, params)
        assert response.status_code == 400
        assert "through" in response.json()
    assert manager.post(PLAN, {}, format="json", **headers).status_code == 405
