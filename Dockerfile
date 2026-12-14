FROM python:3.13-slim AS packages
COPY --from=ghcr.io/astral-sh/uv:0.12.23 /uv /usr/local/bin/uv
WORKDIR /app
COPY backend/pyproject.toml backend/uv.lock ./
COPY backend/packages/ packages/
COPY backend/services/ services/
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --locked --no-dev --group deployment --all-packages --no-editable --link-mode copy

FROM python:3.13-slim AS backend
WORKDIR /app
ENV PATH="/app/.venv/bin:$PATH" PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY --from=packages /app/.venv .venv
COPY backend/services/orders/manage.py services/orders/
COPY backend/services/inventory/manage.py services/inventory/
COPY backend/services/fulfillment/manage.py services/fulfillment/
COPY --chmod=755 infra/backend/start.sh /app/start.sh
USER 10001:10001
ENTRYPOINT ["/app/start.sh"]
CMD ["api"]
