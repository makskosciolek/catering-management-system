from cateringhub_core.messaging import ORDER_PACKED, ORDER_PREPARED
from django.db import transaction
from django.shortcuts import get_object_or_404

from .models import FulfillmentOrder, OutboxEvent
from .orders_client import OrderConflict, orders_request

Status = FulfillmentOrder.Status
TRANSITIONS = {
    Status.PREPARED: (Status.PREPARING, ORDER_PREPARED),
    Status.PACKED: (Status.PREPARED, ORDER_PACKED),
}


def request_production_start(order, access_token):
    if order.status == Status.CANCELLED:
        raise OrderConflict("Zamówienie zostało anulowane.")
    if order.status == Status.READY:
        orders_request(f"orders/{order.pk}/start/", access_token, method="POST")


@transaction.atomic
def advance_production(order_id, target):
    order = get_object_or_404(FulfillmentOrder.objects.select_for_update(), pk=order_id)
    previous, event_type = TRANSITIONS[target]
    if order.status == target or (target == Status.PREPARED and order.status == Status.PACKED):
        return order
    if order.status != previous:
        raise OrderConflict()
    order.status = target
    order.save(update_fields=["status"])
    OutboxEvent.objects.create(order_id=order.pk, event_type=event_type, payload={})
    return order


def production_totals(orders):
    totals = {}
    for items in orders.values_list("items", flat=True).iterator():
        for item in items:
            portion = totals.setdefault(item["meal_id"], {**item, "quantity": 0})
            portion["quantity"] += item["quantity"]
    return sorted(totals.values(), key=lambda item: (item["meal_name"].casefold(), item["meal_id"]))
