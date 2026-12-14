from collections import Counter, defaultdict
from decimal import Decimal
from uuid import UUID

from cateringhub_core.messaging import STOCK_RESERVED, STOCK_SHORTAGE, InvalidEvent
from django.db import connection, transaction
from rest_framework.exceptions import APIException, ValidationError

from .models import (
    MAX_QUANTITY,
    Ingredient,
    OutboxEvent,
    Receipt,
    ReceiptLine,
    Recipe,
    RecipeLine,
    Reservation,
    ReservationLine,
)


class ReceiptConflict(APIException):
    status_code = 409
    default_detail = "Ten numer przyjęcia już istnieje z innymi danymi. Sprawdź historię."


def lock_ingredients(ids):
    # Receipts and reservations acquire overlapping row locks in the same order.
    return list(Ingredient.objects.select_for_update().filter(pk__in=ids).order_by("pk"))


@transaction.atomic
def record_receipt(*, id, supplier, lines, received_by):
    received_by = UUID(str(received_by))
    quantities = {line["ingredient_id"]: line["quantity"] for line in lines}
    receipt, created = Receipt.objects.get_or_create(
        id=id, defaults={"supplier": supplier, "received_by": received_by}
    )
    if not created:
        same_receipt = (
            receipt.supplier == supplier
            and receipt.received_by == received_by
            and dict(receipt.lines.values_list("ingredient_id", "quantity")) == quantities
        )
        if not same_receipt:
            raise ReceiptConflict()
        return receipt, False
    ingredients = lock_ingredients(quantities)
    if len(ingredients) != len(quantities):
        raise ValidationError({"lines": "Wybrany składnik jest niedostępny."})
    for ingredient in ingredients:
        ingredient.on_hand += quantities[ingredient.pk]
        if ingredient.on_hand > MAX_QUANTITY:
            raise ValidationError({"lines": f"Przekroczono maksymalny stan: {ingredient.name}."})
    Ingredient.objects.bulk_update(ingredients, ("on_hand",))
    ReceiptLine.objects.bulk_create([ReceiptLine(receipt=receipt, **line) for line in lines])
    return receipt, True


@transaction.atomic
def save_recipe(meal_id, lines):
    ingredient_ids = [line["ingredient_id"] for line in lines]
    if Ingredient.objects.filter(pk__in=ingredient_ids).count() != len(lines):
        raise ValidationError({"lines": "Wybrany składnik jest niedostępny."})
    recipe, _ = Recipe.objects.select_for_update().get_or_create(meal_id=meal_id)
    recipe.lines.all().delete()
    RecipeLine.objects.bulk_create([RecipeLine(recipe=recipe, **line) for line in lines])
    return recipe


def ingredient_demand(items, *, lock=False):
    portions = Counter()
    for item in items:
        portions[item["meal_id"]] += item["quantity"]

    recipes = Recipe.objects.filter(meal_id__in=portions).order_by("meal_id")
    if lock:
        recipes = recipes.select_for_update()
    by_meal = {
        str(recipe.meal_id): list(recipe.lines.all())
        for recipe in recipes.prefetch_related("lines")
    }
    demand = defaultdict(Decimal)
    missing_recipes = []
    for meal_id, quantity in portions.items():
        lines = by_meal.get(meal_id)
        if not lines:
            missing_recipes.append(meal_id)
            continue
        for line in lines:
            demand[line.ingredient_id] += line.quantity * quantity
    return demand, missing_recipes


def purchase_plan(through):
    # A concurrent retry must not count an order both as unmet and as reserved.
    outermost = not connection.in_atomic_block
    with transaction.atomic():
        if outermost:
            with connection.cursor() as cursor:
                cursor.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        requests = (
            Reservation.objects.filter(
                status=Reservation.Status.SHORTAGE, delivery_date__lte=through
            )
            .order_by()
            .values_list("requested_items", flat=True)
            .iterator()
        )
        demand, missing = ingredient_demand(item for items in requests for item in items)
        lines = []
        for ingredient in Ingredient.objects.all():
            needed = demand[ingredient.pk]
            to_buy = needed + ingredient.minimum - ingredient.available
            if to_buy > 0:
                lines.append(
                    {
                        "ingredient_id": ingredient.pk,
                        "name": ingredient.name,
                        "unit": ingredient.unit,
                        "needed": needed,
                        "available": ingredient.available,
                        "minimum": ingredient.minimum,
                        "to_buy": to_buy,
                    }
                )
        return {"through": through, "lines": lines, "missing_recipes": sorted(missing)}


def allocate(reservation):
    # The caller owns the reservation row; recipe locks prevent a concurrent rewrite.
    demand, missing_recipes = ingredient_demand(reservation.requested_items, lock=True)
    ingredients = lock_ingredients(demand)
    shortages = [
        {
            "ingredient_id": str(ingredient.pk),
            "name": ingredient.name,
            "unit": ingredient.unit,
            "needed": str(demand[ingredient.pk]),
            "available": str(ingredient.available),
            "missing": str(demand[ingredient.pk] - ingredient.available),
        }
        for ingredient in sorted(ingredients, key=lambda item: item.name)
        if demand[ingredient.pk] > ingredient.available
    ]
    reservation.attempt += 1
    reservation.shortages = shortages
    reservation.missing_recipes = missing_recipes
    payload = {"attempt": reservation.attempt}
    if shortages or missing_recipes:
        reservation.status = Reservation.Status.SHORTAGE
        event_type = STOCK_SHORTAGE
    else:
        for ingredient in ingredients:
            ingredient.reserved += demand[ingredient.pk]
        Ingredient.objects.bulk_update(ingredients, ("reserved",))
        ReservationLine.objects.bulk_create(
            [
                ReservationLine(reservation=reservation, ingredient_id=key, quantity=quantity)
                for key, quantity in demand.items()
            ]
        )
        reservation.status = Reservation.Status.RESERVED
        event_type = STOCK_RESERVED
        payload.update(
            delivery_date=reservation.delivery_date.isoformat(), items=reservation.requested_items
        )
    reservation.save(
        update_fields=("attempt", "shortages", "missing_recipes", "status", "updated_at")
    )
    OutboxEvent.objects.create(
        order_id=reservation.order_id, event_type=event_type, payload=payload
    )


@transaction.atomic
def retry_reservation(order_id):
    reservation = Reservation.objects.select_for_update().get(pk=order_id)
    if reservation.status == Reservation.Status.SHORTAGE:
        allocate(reservation)
    return reservation


def close_reservation(reservation, status):
    if reservation.status == status:
        return
    if reservation.status in (Reservation.Status.CANCELLED, Reservation.Status.CONSUMED):
        raise InvalidEvent("Rezerwacja została już zamknięta z innym wynikiem.")
    consume = status == Reservation.Status.CONSUMED
    if consume and reservation.status != Reservation.Status.RESERVED:
        raise InvalidEvent("Zużycie wymaga wcześniejszej rezerwacji.")
    if reservation.status == Reservation.Status.RESERVED:
        quantities = dict(reservation.lines.values_list("ingredient_id", "quantity"))
        ingredients = lock_ingredients(quantities)
        for ingredient in ingredients:
            ingredient.reserved -= quantities[ingredient.pk]
            if consume:
                ingredient.on_hand -= quantities[ingredient.pk]
        Ingredient.objects.bulk_update(ingredients, ("reserved", "on_hand"))
    reservation.status = status
    reservation.shortages = []
    reservation.missing_recipes = []
    reservation.save(update_fields=["status", "shortages", "missing_recipes", "updated_at"])
