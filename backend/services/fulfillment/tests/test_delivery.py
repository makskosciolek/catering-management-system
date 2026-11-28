from datetime import date, datetime, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

import pytest
from cateringhub_core.messaging import DELIVERY_ASSIGNED, DELIVERY_COMPLETED
from cateringhub_fulfillment.operations.models import Delivery, FulfillmentOrder, OutboxEvent
from rest_framework.exceptions import NotFound

BASE = "/api/fulfillment/v1/deliveries/"
DAY = date(2026, 12, 1)


def packed_order():
    return FulfillmentOrder.objects.create(order_id=uuid4(), delivery_date=DAY, status="packed")


@pytest.mark.django_db
def test_assignment_permissions_conflicts_and_driver_privacy(sign_in, monkeypatch):
    driver_id, other_id = uuid4(), uuid4()
    order = packed_order()
    path = f"{BASE}{order.pk}/"
    manager, headers = sign_in("manager")
    driver, csrf = sign_in("driver", driver_id)
    other, _ = sign_in("driver", other_id)
    kitchen, _ = sign_in("kitchen")
    calls = []

    def orders(path, token, **kwargs):
        calls.append(path)
        if path.startswith("orders/"):
            assert kwargs["grant"]
            return {"delivery_address": "Kraków", "contact_phone": "500600700"}
        if path == f"drivers/{driver_id}/":
            return {"id": str(driver_id), "name": "Adam"}
        raise NotFound()

    monkeypatch.setattr("cateringhub_fulfillment.operations.delivery_views.orders_request", orders)
    data = {"driver_id": str(driver_id)}
    assert kitchen.get(BASE, {"delivery_date": DAY}).status_code == 403
    assert driver.get(BASE + "summary/", {"delivery_date": DAY}).status_code == 403
    assert driver.post(path + "assign/", data, **csrf).status_code == 403
    assert manager.post(path + "assign/", data).status_code == 403
    assert (
        manager.post(path + "assign/", {"driver_id": str(other_id)}, **headers).status_code == 404
    )
    order.status = "ready"
    order.save()
    assert manager.post(path + "assign/", data, **headers).status_code == 409
    order.status = "packed"
    order.save()
    for _ in range(2):
        assert manager.post(path + "assign/", data, **headers).status_code == 200
    assert other.get(BASE, {"delivery_date": DAY}).json()["count"] == 0
    assert other.get(path + "contact/").status_code == 404
    assert not any(call.startswith("orders/") for call in calls)
    assert driver.get(path + "contact/").json()["delivery_address"] == "Kraków"
    assert driver.get(BASE, {"delivery_date": DAY}).json()["count"] == 1
    assert driver.post(path + "result/", {"outcome": "pending"}, **csrf).status_code == 400
    for _ in range(2):
        assert driver.post(path + "result/", {"outcome": "failed"}, **csrf).status_code == 200
    assert driver.post(path + "result/", {"outcome": "delivered"}, **csrf).status_code == 409
    assert driver.get(path + "contact/").status_code == 404
    assert list(
        OutboxEvent.objects.order_by("created_at").values_list("event_type", flat=True)
    ) == [DELIVERY_ASSIGNED, DELIVERY_COMPLETED]


@pytest.mark.django_db
def test_reassignment_needs_current_driver_and_respects_saved_result(sign_in, monkeypatch):
    a, b = uuid4(), uuid4()
    path = f"{BASE}{packed_order().pk}/"
    manager, headers = sign_in("admin")
    first, csrf = sign_in("driver", a)
    second, csrf_b = sign_in("driver", b)
    monkeypatch.setattr(
        "cateringhub_fulfillment.operations.delivery_views.orders_request", lambda *args: {}
    )

    def assign(driver, previous=None):
        return manager.post(
            path + "assign/",
            {"driver_id": driver, "previous_driver_id": previous},
            format="json",
            **headers,
        ).status_code

    assert assign(a) == 200
    assert assign(b) == 409
    assert assign(b, a) == 200
    assert first.post(path + "result/", {"outcome": "failed"}, **csrf).status_code == 404
    assert second.post(path + "result/", {"outcome": "delivered"}, **csrf_b).status_code == 200
    assert assign(a, b) == 409


@pytest.mark.django_db
def test_summary_by_planned_day_uses_warsaw_date(sign_in):
    manager, _ = sign_in("manager")
    assert manager.get(BASE + "summary/").status_code == 400
    packed_order()
    Delivery.objects.create(order=packed_order(), driver_id=uuid4())
    midnight = datetime(2026, 12, 1, 0, 5, tzinfo=ZoneInfo("Europe/Warsaw"))
    for offset, outcome in [(-1, "delivered"), (0, "delivered"), (1, "delivered"), (0, "failed")]:
        Delivery.objects.create(
            order=packed_order(),
            driver_id=uuid4(),
            outcome=outcome,
            completed_at=midnight + timedelta(days=offset),
        )
    FulfillmentOrder.objects.create(
        order_id=uuid4(), delivery_date=DAY + timedelta(days=1), status="packed"
    )
    assert manager.get(BASE + "summary/", {"delivery_date": DAY}).json() == {
        "unassigned": 1,
        "assigned": 1,
        "delivered": 3,
        "failed": 1,
        "early": 1,
        "on_time": 1,
        "late": 1,
    }
