from cateringhub_core.config import JWT_COOKIE_NAME
from cateringhub_core.delivery import contact_grant, contact_signer
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from .delivery import assign_driver, complete_delivery, delivery_summary
from .models import FulfillmentOrder
from .orders_client import orders_request
from .serializers import (
    AssignmentSerializer,
    ContactSerializer,
    DeliveryResultSerializer,
    DeliverySerializer,
    DeliverySummarySerializer,
    DispatchOrderSerializer,
    DriverSerializer,
)
from .views import CSRF_HEADER, DELIVERY_DATE, PRODUCTION_CONFLICT


class DeliveryPermission(BasePermission):
    def has_permission(self, request, view):
        if not request.user.is_authenticated:
            return False
        if view.action in ("contact", "result"):
            return request.user.role == "driver"
        return request.user.role in ("manager", "admin") or (
            view.action == "list" and request.user.role == "driver"
        )


@extend_schema_view(list=extend_schema(parameters=[DELIVERY_DATE]))
class DeliveryViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    queryset = (
        FulfillmentOrder.objects.filter(status=FulfillmentOrder.Status.PACKED)
        .select_related("delivery")
        .order_by("order_id")
    )
    serializer_class = DispatchOrderSerializer
    permission_classes = [DeliveryPermission]
    lookup_field = "order_id"
    lookup_value_converter = "uuid"

    def get_queryset(self):
        orders = super().get_queryset()
        if getattr(self, "swagger_fake_view", False):
            return orders.none()
        if self.request.user.role == "driver":
            orders = orders.filter(delivery__driver_id=self.request.user.pk)
        if self.action in ("summary", "list"):
            day = serializers.DateField().run_validation(
                self.request.query_params.get("delivery_date", serializers.empty)
            )
            orders = orders.filter(delivery_date=day)
        return orders

    @extend_schema(parameters=[DELIVERY_DATE], responses=DeliverySummarySerializer)
    @action(detail=False, pagination_class=None)
    def summary(self, request):
        return Response(delivery_summary(self.get_queryset()))

    @extend_schema(responses=DriverSerializer(many=True))
    @action(detail=False, pagination_class=None)
    def drivers(self, request):
        return Response(orders_request("drivers/", request.COOKIES[JWT_COOKIE_NAME]))

    @extend_schema(
        parameters=[CSRF_HEADER],
        request=AssignmentSerializer,
        responses={200: DeliverySerializer, 409: PRODUCTION_CONFLICT},
    )
    @action(detail=True, methods=["post"])
    def assign(self, request, order_id):
        form = AssignmentSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        driver_id = form.validated_data["driver_id"]
        orders_request(f"drivers/{driver_id}/", request.COOKIES[JWT_COOKIE_NAME])
        delivery = assign_driver(order_id, **form.validated_data)
        return Response(DeliverySerializer(delivery).data)

    @extend_schema(responses=ContactSerializer)
    @action(detail=True)
    def contact(self, request, order_id):
        order = get_object_or_404(self.get_queryset(), order_id=order_id, delivery__outcome="")
        grant = contact_signer().sign(contact_grant(order.pk, request.user.pk))
        data = orders_request(
            f"orders/{order.pk}/contact/", request.COOKIES[JWT_COOKIE_NAME], grant=grant
        )
        return Response(data, headers={"Cache-Control": "private, no-store"})

    @extend_schema(
        parameters=[CSRF_HEADER],
        request=DeliveryResultSerializer,
        responses={200: DeliverySerializer, 409: PRODUCTION_CONFLICT},
    )
    @action(detail=True, methods=["post"])
    def result(self, request, order_id):
        form = DeliveryResultSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        delivery = complete_delivery(order_id, request.user.pk, form.validated_data["outcome"])
        return Response(DeliverySerializer(delivery).data)
