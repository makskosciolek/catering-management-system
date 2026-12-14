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

FROM backend AS static
RUN --mount=type=bind,source=.env.example,target=/tmp/build.env \
    set -ea; . /tmp/build.env; DJANGO_DEBUG=false; \
    for SERVICE in orders inventory fulfillment; do \
        STATIC_ROOT="/tmp/assets/api/$SERVICE/static" /app/start.sh manage collectstatic --noinput; \
    done

FROM node:24-alpine AS frontend
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY frontend/ .
RUN npm run build

FROM nginx:stable-alpine AS web
COPY infra/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=frontend /app/dist/ /usr/share/nginx/html/
COPY --from=static /tmp/assets/ /usr/share/nginx/html/
EXPOSE 8080
