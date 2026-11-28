from django.core.signing import TimestampSigner


def contact_grant(order_id, driver_id):
    return f"{order_id}/{driver_id}"


def contact_signer():
    return TimestampSigner(salt="cateringhub.fulfillment.delivery-contact.v1")
