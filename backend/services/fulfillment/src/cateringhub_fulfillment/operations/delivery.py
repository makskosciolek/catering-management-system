from cateringhub_core.messaging import DELIVERY_ASSIGNED, DELIVERY_COMPLETED
from django.db import transaction
from django.db.models import Count, F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone

from .models import Delivery, FulfillmentOrder, OutboxEvent
from .orders_client import OrderConflict


@transaction.atomic
def assign_driver(order_id, driver_id, previous_driver_id):
    order = get_object_or_404(FulfillmentOrder.objects.select_for_update(), pk=order_id)
    if order.status != FulfillmentOrder.Status.PACKED:
        raise OrderConflict("Przydzielić można tylko spakowane zamówienie.")
    delivery = Delivery.objects.select_for_update().filter(order=order).first()
    if delivery and delivery.driver_id == driver_id:
        return delivery
    if (delivery.driver_id if delivery else None) != previous_driver_id:
        raise OrderConflict("Przydział zmienił się. Odśwież listę dostaw.")
    if delivery:
        if delivery.completed_at:
            raise OrderConflict("Kierowca zapisał już wynik dostawy.")
        delivery.driver_id = driver_id
        delivery.save(update_fields=["driver_id"])
    else:
        delivery = Delivery.objects.create(order=order, driver_id=driver_id)
        OutboxEvent.objects.create(order_id=order.pk, event_type=DELIVERY_ASSIGNED, payload={})
    return delivery


@transaction.atomic
def complete_delivery(order_id, driver_id, outcome):
    delivery = get_object_or_404(
        Delivery.objects.select_for_update(), pk=order_id, driver_id=driver_id
    )
    if delivery.outcome == outcome:
        return delivery
    if delivery.completed_at:
        raise OrderConflict("Wynik tej dostawy został już zapisany.")
    delivery.outcome = outcome
    delivery.completed_at = timezone.now()
    delivery.save(update_fields=["outcome", "completed_at"])
    OutboxEvent.objects.create(
        order_id=order_id, event_type=DELIVERY_COMPLETED, payload={"outcome": outcome}
    )
    return delivery


def delivery_summary(orders):
    delivered = Q(delivery__outcome=Delivery.Outcome.DELIVERED)
    return orders.aggregate(
        unassigned=Count("pk", filter=Q(delivery__isnull=True)),
        assigned=Count("pk", filter=Q(delivery__outcome="")),
        delivered=Count("pk", filter=delivered),
        failed=Count("pk", filter=Q(delivery__outcome=Delivery.Outcome.FAILED)),
        early=Count(
            "pk", filter=delivered & Q(delivery__completed_at__date__lt=F("delivery_date"))
        ),
        on_time=Count("pk", filter=delivered & Q(delivery__completed_at__date=F("delivery_date"))),
        late=Count("pk", filter=delivered & Q(delivery__completed_at__date__gt=F("delivery_date"))),
    )
