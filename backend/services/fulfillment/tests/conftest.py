from uuid import UUID, uuid4

import pytest
from cateringhub_core.config import JWT_COOKIE_NAME
from cateringhub_core.session import SessionIdentity
from django.conf import settings
from django.http import HttpRequest
from django.middleware.csrf import get_token
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken


@pytest.fixture
def sign_in(monkeypatch):
    def lookup(raw_token):
        token = AccessToken(raw_token)
        return SessionIdentity(UUID(token["user_id"]), token["role"])

    monkeypatch.setattr("cateringhub_core.session.check_session", lookup)

    def login(role, user_id=None):
        token = AccessToken()
        token["user_id"] = str(user_id or uuid4())
        token["role"] = role
        request = HttpRequest()
        csrf_token = get_token(request)
        client = APIClient(enforce_csrf_checks=True)
        client.cookies[JWT_COOKIE_NAME] = str(token)
        client.cookies[settings.CSRF_COOKIE_NAME] = request.META["CSRF_COOKIE"]
        return client, {"HTTP_X_CSRFTOKEN": csrf_token}

    return login
