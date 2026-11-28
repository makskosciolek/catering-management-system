from cateringhub_core.delivery import contact_grant, contact_signer
from django.contrib.auth import get_user_model
from django.core.signing import BadSignature
from django.shortcuts import get_object_or_404
from django.views.decorators.cache import never_cache
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view, authentication_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework_simplejwt.authentication import JWTAuthentication

from .models import Order


@extend_schema(exclude=True)
@api_view(["GET"])
@authentication_classes([JWTAuthentication])
def active_drivers(request, driver_id=None):
    if not request.user.manages_orders:
        raise PermissionDenied()
    users = (
        get_user_model()
        .objects.filter(role="driver", is_active=True)
        .order_by("last_name", "first_name", "id")
    )

    def driver_data(user):
        return {"id": str(user.pk), "name": user.get_full_name() or user.email}

    if driver_id is not None:
        return Response(driver_data(get_object_or_404(users, pk=driver_id)))
    return Response([driver_data(user) for user in users])


@extend_schema(exclude=True)
@never_cache
@api_view(["GET"])
@authentication_classes([JWTAuthentication])
def delivery_contact(request, order_id):
    if request.user.role != "driver":
        raise PermissionDenied()
    try:
        grant = contact_signer().unsign(request.headers.get("X-Delivery-Grant", ""), max_age=10)
    except BadSignature as exc:
        raise PermissionDenied() from exc
    if grant != contact_grant(order_id, request.user.pk):
        raise PermissionDenied()
    order = get_object_or_404(Order, pk=order_id)
    return Response(
        {"delivery_address": order.delivery_address, "contact_phone": order.contact_phone}
    )
