from datetime import timedelta

from django.conf import settings
from django.utils import timezone


def earliest_delivery_date(now=None):
    """Zwraca najwcześniejszą datę dostawy możliwą do zamówienia.

    Kuchnia planuje produkcję wieczorem dnia poprzedniego, dlatego zamówienie
    na jutro można złożyć do godziny granicznej (domyślnie 18:00). Po tej
    godzinie najbliższy możliwy termin to pojutrze. Dostawy na bieżący dzień
    nie są przyjmowane.
    """
    now = timezone.localtime(now)
    days = 1 if now.hour < settings.ORDER_CUTOFF_HOUR else 2
    return now.date() + timedelta(days=days)


def latest_delivery_date(now=None):
    """Zwraca najpóźniejszą datę dostawy, na którą można złożyć zamówienie.

    Menu i ceny mogą się zmieniać, a kuchnia planuje zakupy na najbliższe
    tygodnie, dlatego zamówienia przyjmujemy najwyżej na określoną liczbę dni
    do przodu (domyślnie 30).
    """
    return timezone.localtime(now).date() + timedelta(days=settings.ORDER_MAX_DAYS_AHEAD)
