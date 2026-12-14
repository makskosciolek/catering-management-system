#!/bin/sh
set -eu

case "${SERVICE:-}" in
    orders|inventory|fulfillment) ;;
    *) echo "SERVICE must be orders, inventory or fulfillment" >&2; exit 2 ;;
esac

case "$1" in
    api)
        python "services/$SERVICE/manage.py" migrate --noinput
        exec gunicorn "cateringhub_${SERVICE}.wsgi:application" \
            --bind 0.0.0.0:8000 --workers 2 --threads 2 --worker-tmp-dir /tmp
        ;;
    worker)
        exec python "services/$SERVICE/manage.py" publish_events --consume
        ;;
    manage)
        shift
        exec python "services/$SERVICE/manage.py" "$@"
        ;;
    *) echo "Use api, worker or manage" >&2; exit 2 ;;
esac
