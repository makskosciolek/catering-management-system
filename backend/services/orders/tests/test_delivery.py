from uuid import uuid4

import pytest
from cateringhub_core.delivery import contact_grant, contact_signer
from cateringhub_core.messaging import DELIVERY_ASSIGNED, DELIVERY_COMPLETED, ORDER_PACKED, Event
from cateringhub_orders.sales.events import apply_order_event
from cateringhub_orders.sales.models import Order
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework_simplejwt.tokens import AccessToken


@pytest.fixture
def order(customer):
    return Order.objects.create(
        customer=customer,
        delivery_date=timezone.localdate(),
        delivery_address="Kraków",
        contact_phone="500600700",
        total=10,
        status="preparing",
    )


@pytest.mark.django_db
@pytest.mark.parametrize("outcome", ["delivered", "failed"])
def test_delivery_progress_accepts_reordered_and_repeated_events(order, outcome):
    event = Event(uuid4(), DELIVERY_COMPLETED, order.pk, {"outcome": outcome})
    for message in (
        event,
        Event(uuid4(), DELIVERY_ASSIGNED, order.pk, {}),
        Event(uuid4(), ORDER_PACKED, order.pk, {}),
        event,
    ):
        apply_order_event(message)
    order.refresh_from_db()
    assert order.status == outcome


@pytest.mark.django_db
def test_directory_and_private_contact_require_live_role_and_matching_grant(order, api):
    users = get_user_model().objects
    driver = users.create_user("driver@example.com", role="driver")
    inactive = users.create_user("inactive@example.com", role="driver", is_active=False)
    manager = users.create_user("manager@example.com", role="manager")
    drivers = "/internal/fulfillment/drivers/"
    contact = f"/internal/fulfillment/orders/{order.pk}/contact/"

    def bearer(user):
        return {"HTTP_AUTHORIZATION": f"Bearer {AccessToken.for_user(user)}"}

    assert api.get(drivers, **bearer(driver)).status_code == 403
    assert api.get(drivers, **bearer(manager)).json() == [
        {"id": str(driver.pk), "name": driver.email}
    ]
    assert api.get(f"{drivers}{inactive.pk}/", **bearer(manager)).status_code == 404
    token = bearer(driver)
    assert api.get(contact, **token).status_code == 403
    for order_id, user_id in ((uuid4(), driver.pk), (order.pk, manager.pk)):
        grant = contact_signer().sign(contact_grant(order_id, user_id))
        assert api.get(contact, HTTP_X_DELIVERY_GRANT=grant, **token).status_code == 403
    grant = contact_signer().sign(contact_grant(order.pk, driver.pk))
    assert api.get(contact, HTTP_X_DELIVERY_GRANT=grant, **token).json() == {
        "delivery_address": "Kraków",
        "contact_phone": "500600700",
    }
    driver.is_active = False
    driver.save()
    assert api.get(contact, HTTP_X_DELIVERY_GRANT=grant, **token).status_code == 401
