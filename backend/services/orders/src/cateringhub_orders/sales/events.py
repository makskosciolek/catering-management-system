from cateringhub_core.messaging import (
    DELIVERY_ASSIGNED,
    DELIVERY_COMPLETED,
    ORDER_PACKED,
    ORDER_PREPARED,
    ORDER_READY_FOR_FULFILLMENT,
    STOCK_RESERVED,
    STOCK_SHORTAGE,
    InvalidEvent,
)
from django.db import transaction

from .models import Order, OutboxEvent, ProcessedEvent
from .production import production_payload

STOCK_STATUS = {
    STOCK_RESERVED: Order.Status.STOCK_RESERVED,
    STOCK_SHORTAGE: Order.Status.STOCK_SHORTAGE,
}
Status = Order.Status
BEFORE_ASSIGNMENT = (Status.PREPARING, Status.PREPARED, Status.PACKED)
PRODUCTION_PROGRESS = {
    DELIVERY_ASSIGNED: (Status.ASSIGNED, BEFORE_ASSIGNMENT),
    ORDER_PREPARED: (Order.Status.PREPARED, (Order.Status.PREPARING,)),
    ORDER_PACKED: (Order.Status.PACKED, (Order.Status.PREPARING, Order.Status.PREPARED)),
}


@transaction.atomic
def apply_stock_result(event):
    status = STOCK_STATUS.get(event.type)
    attempt = event.payload.get("attempt")
    if status is None or type(attempt) is not int or not 1 <= attempt <= 2_147_483_647:
        raise InvalidEvent("Nieprawidłowy wynik rezerwacji.")
    if not ProcessedEvent.objects.get_or_create(pk=event.id)[1]:
        return
    order = (
        Order.objects.select_for_update()
        .filter(
            pk=event.order_id,
            stock_attempt__lt=attempt,
            status__in=(Order.Status.SUBMITTED, Order.Status.STOCK_SHORTAGE),
        )
        .first()
    )
    if order is None:
        return
    order.status = status
    order.stock_attempt = attempt
    order.save(update_fields=["status", "stock_attempt"])
    if status == Order.Status.STOCK_RESERVED:
        OutboxEvent.objects.create(
            order=order,
            event_type=ORDER_READY_FOR_FULFILLMENT,
            payload=production_payload(order),
        )


@transaction.atomic
def apply_production_result(event):
    if event.type == DELIVERY_COMPLETED:
        status = event.payload.get("outcome")
        if status not in (Status.DELIVERED, Status.FAILED):
            raise InvalidEvent("Nieprawidłowy wynik dostawy.")
        allowed_before = (*BEFORE_ASSIGNMENT, Status.ASSIGNED)
    else:
        status, allowed_before = PRODUCTION_PROGRESS[event.type]
    if ProcessedEvent.objects.get_or_create(pk=event.id)[1]:
        Order.objects.filter(pk=event.order_id, status__in=allowed_before).update(status=status)


def apply_order_event(event):
    if event.type in STOCK_STATUS:
        apply_stock_result(event)
    elif event.type in PRODUCTION_PROGRESS or event.type == DELIVERY_COMPLETED:
        apply_production_result(event)
    else:
        raise InvalidEvent("Zamówienia nie obsługują tego typu zdarzenia.")
