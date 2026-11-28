import json
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from django.conf import settings
from rest_framework.exceptions import APIException, AuthenticationFailed, NotFound, PermissionDenied


class OrderConflict(APIException):
    status_code = 409
    default_detail = "Bieżący stan zamówienia nie pozwala wykonać tej operacji."


class OrdersUnavailable(APIException):
    status_code = 503
    default_detail = "Zamówienia są chwilowo niedostępne. Spróbuj ponownie."


def orders_request(path, token, *, method="GET", grant=None):
    url = f"{settings.ORDERS_API_URL}/internal/fulfillment/{path}"
    request = Request(url, method=method)
    request.add_unredirected_header("Authorization", f"Bearer {token}")
    if grant is not None:
        request.add_unredirected_header("X-Delivery-Grant", grant)
    try:
        with urlopen(request, timeout=2) as response:
            if response.geturl() != url or response.status != (204 if method == "POST" else 200):
                raise OrdersUnavailable()
            return json.load(response) if response.status == 200 else None
    except HTTPError as exc:
        errors = {
            401: AuthenticationFailed,
            403: PermissionDenied,
            404: NotFound,
            409: OrderConflict,
        }
        raise errors.get(exc.code, OrdersUnavailable)() from exc
    except (OSError, ValueError) as exc:
        raise OrdersUnavailable() from exc
