from rest_framework import serializers

from .models import Delivery, FulfillmentOrder


class ProductionItemSerializer(serializers.Serializer):
    meal_id = serializers.UUIDField()
    meal_name = serializers.CharField(max_length=150)
    quantity = serializers.IntegerField(min_value=1, max_value=1000)


class ProductionOrderSerializer(serializers.ModelSerializer):
    items = ProductionItemSerializer(many=True, read_only=True)

    class Meta:
        model = FulfillmentOrder
        fields = ("order_id", "delivery_date", "status", "items")
        read_only_fields = fields


class DeliverySerializer(serializers.ModelSerializer):
    outcome = serializers.ChoiceField(
        choices=Delivery.Outcome.choices, allow_blank=True, read_only=True
    )

    class Meta:
        model = Delivery
        fields = ("driver_id", "outcome", "completed_at")
        read_only_fields = fields


class DispatchOrderSerializer(serializers.ModelSerializer):
    delivery = DeliverySerializer(read_only=True, allow_null=True)

    class Meta:
        model = FulfillmentOrder
        fields = ("order_id", "delivery_date", "delivery")
        read_only_fields = fields


class AssignmentSerializer(serializers.Serializer):
    driver_id = serializers.UUIDField()
    previous_driver_id = serializers.UUIDField(allow_null=True, default=None)


class DeliveryResultSerializer(serializers.Serializer):
    outcome = serializers.ChoiceField(choices=Delivery.Outcome.choices)


class DriverSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    name = serializers.CharField()


class ContactSerializer(serializers.Serializer):
    delivery_address = serializers.CharField()
    contact_phone = serializers.CharField()


class DeliverySummarySerializer(serializers.Serializer):
    unassigned = serializers.IntegerField()
    assigned = serializers.IntegerField()
    delivered = serializers.IntegerField()
    failed = serializers.IntegerField()
    early = serializers.IntegerField()
    on_time = serializers.IntegerField()
    late = serializers.IntegerField()


class ProductionPortionSerializer(serializers.Serializer):
    meal_id = serializers.UUIDField()
    meal_name = serializers.CharField()
    quantity = serializers.IntegerField(min_value=1)
