#!/usr/bin/env python3
"""Export the Fitatu food diary and weight history straight from Fitatu into a CalTrack JSON file
(Ustawienia -> Dane -> Importuj). No Fitatu Premium needed: the diary is read day by day.
By default everything is exported: the days with anything logged are found from the daily energy
summary (90 days per request, from the account's creation date), then only those days are read.

Setup (once):
    pip install fitatu-api            # or: uv tool install fitatu-api / uv pip install fitatu-api
    fitatu-api login                  # e-mail + password -> ~/.fitatu/session.json
    (Apple/Facebook accounts: `fitatu-api import-session`, see the fitatu-api README)

Usage:
    fitatu_export.py [--from YYYY-MM-DD] [--to YYYY-MM-DD] [-o OUT.json] [--session PATH]
                     [--only-eaten] [--no-weights]

    --from / --to   period (default: everything, from the account's creation up to today)
    -o              output file (default: caltrack-fitatu-FROM_TO.json; "-" writes to stdout)
    --session       session file of fitatu-api (default: its own default, ~/.fitatu/session.json)
    --only-eaten    skip rows not ticked as eaten in Fitatu (by default every row is exported,
                    like Fitatu's CSV export)
    --no-weights    diary only

Entries get the same ids as scripts/fitatu_to_caltrack.py gives the CSV export of the same days,
so importing this after (or alongside) a CSV import merges instead of duplicating; running the
export again for an overlapping period does the same. Weights: one per day.
The amount as entered in Fitatu (its measure: "2.5 sztuka", "3 łyżka") is kept as the entry's
portion, so CalTrack shows "2,5 sztuki" / "3 łyżki" with the grams behind it; amounts in g or ml
stay plain grams. Rows without a weight in grams (e.g. a custom row with only kcal) are kept as
100 g with their totals as per-100 g values, so the day's sums stay right.
"""
import argparse
import importlib.util
import json
import sys
import time
from datetime import date, timedelta
from pathlib import Path

# Shared conversion (meal names, ids, per-100 g) with the CSV converter next to this file.
_spec = importlib.util.spec_from_file_location('fitatu_to_caltrack', Path(__file__).with_name('fitatu_to_caltrack.py'))
conv = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(conv)

# Fitatu meal keys -> the Polish names the app and the CSV export use (when a day has no mealName).
KEY_NAMES = {
    'breakfast': 'Śniadanie', 'second_breakfast': 'II śniadanie', 'lunch': 'Obiad', 'dinner': 'Obiad',
    'snack': 'Przekąska', 'supper': 'Kolacja',
}
KEY_MEALS = {'breakfast': 'sniadanie', 'second_breakfast': 'drugie', 'lunch': 'obiad', 'dinner': 'obiad', 'snack': 'podwieczorek', 'supper': 'kolacja'}


def num(v):
    try:
        return float(v) if v is not None and str(v).strip() != '' else 0.0
    except (TypeError, ValueError):
        return 0.0


def day_entries(day, d, only_eaten, current_names=None):
    """CalTrack entries from one planner day (``client.planner.get_day``).

    Meals are named like Fitatu's CSV export does: by the user's *current* name of that meal slot
    (renaming "Lunch" to "Podwieczorek" relabels old days too), and by the day's own name for slots
    no longer in use. That keeps the ids equal to a CSV import of the same days."""
    out, occ_count, seq, unknown = [], {}, 0, {}
    plan = day.get('dietPlan') if isinstance(day, dict) else None
    for key, meal in (plan or {}).items():
        if not isinstance(meal, dict):
            continue
        meal_raw = ((current_names or {}).get(key) or meal.get('mealName') or KEY_NAMES.get(key) or key).strip()
        target = conv.meal_key(meal_raw) or KEY_MEALS.get(key)
        if target is None:
            unknown[meal_raw] = unknown.get(meal_raw, 0) + 1
        for item in meal.get('items') or []:
            if not isinstance(item, dict) or (only_eaten and not item.get('eaten')):
                continue
            name = (item.get('name') or '').strip() or 'Bez nazwy'
            # the API has float noise (110.00000000000001); the CSV export has at most 2 decimals, and the ids hash the grams
            grams, kcal = round(num(item.get('weight')), 2), num(item.get('energy'))
            p, fat, c = num(item.get('protein')), num(item.get('fat')), num(item.get('carbohydrate'))
            if grams <= 0:
                if kcal <= 0 and p <= 0 and fat <= 0 and c <= 0:
                    continue
                grams = 100.0   # no weight: keep the totals as one 100 g "portion"
            key_ = (meal_raw, name, grams)
            occ = occ_count.get(key_, 0)
            occ_count[key_] = occ + 1
            seq += 1
            portion = conv.portion_of(item.get('measureName'), item.get('measureQuantity'), grams) if num(item.get('weight')) > 0 else None
            out.append(conv.make_entry(d, meal_raw, name, grams, kcal, p, fat, c, occ, conv.day_ms(d) + seq,
                                       brand=(item.get('brand') or '').strip(), meal=target, portion=portion))
    return out, unknown


def account_start(client, user_id):
    """The first day worth scanning: the account's creation date, or the oldest weigh-in if earlier."""
    starts = []
    try:
        created = (client.user_settings.get_profile(user_id) or {}).get('createdAt')
        if created:
            starts.append(date.fromisoformat(str(created)[:10]))
    except Exception:
        pass
    try:
        rows = client.measurements.get_weight_history(user_id, page=1, limit=1000)
        if rows:
            starts.append(date.fromisoformat(min(w['date'] for w in rows if w.get('date'))))
    except Exception:
        pass
    return min(starts) if starts else date.today() - timedelta(days=365)


def logged_days(client, user_id, d_from, d_to, log):
    """Days of the period with anything logged (non-empty daily energy), 90 days per request."""
    out, start = [], d_from
    while start <= d_to:
        end = min(d_to, start + timedelta(days=89))
        data = client.summary.get_nutrient_by_day(user_id, 'energy', start, end) or {}
        for k, v in (data.get('measures') or {}).items():
            if v is not None:
                out.append(date.fromisoformat(str(k)[:10]))
        log(f'\rszukam dni z wpisami: {end}', end='')
        start = end + timedelta(days=1)
        time.sleep(0.15)
    log()
    return sorted(set(out))


def fetch_weights(client, user_id, d_from, d_to):
    by_date, page = {}, 1
    while True:
        rows = client.measurements.get_weight_history(user_id, from_date=d_from, to_date=d_to, page=page, limit=41)
        for w in rows:
            if w.get('date') and num(w.get('value')) > 0:
                by_date.setdefault(w['date'], num(w['value']))   # newest first: keep the latest value of a day
        if len(rows) < 41:
            return by_date
        page += 1


def main():
    ap = argparse.ArgumentParser(description='Export the Fitatu diary and weights into a CalTrack import file.')
    ap.add_argument('--from', dest='d_from', type=date.fromisoformat, default=None)
    ap.add_argument('--to', dest='d_to', type=date.fromisoformat, default=None)
    ap.add_argument('-o', dest='out', default=None)
    ap.add_argument('--session', default=None)
    ap.add_argument('--only-eaten', action='store_true')
    ap.add_argument('--no-weights', action='store_true')
    a = ap.parse_args()
    log = (lambda *x, **kw: print(*x, file=sys.stderr, **kw))

    try:
        from fitatu_api import FitatuApiClient
    except ImportError:
        sys.exit('Brak biblioteki fitatu-api. Zainstaluj: pip install fitatu-api, potem zaloguj się: fitatu-api login')

    entries, unknown, failed = [], {}, []
    with (FitatuApiClient.from_session(a.session) if a.session else FitatuApiClient.from_session()) as client:
        user_id = client.auth.fitatu_user_id
        d_to = a.d_to or date.today()
        d_from = a.d_from or account_start(client, user_id)
        if d_from > d_to:
            sys.exit('--from is after --to')
        try:
            todo = logged_days(client, user_id, d_from, d_to, log)
        except Exception as e:   # summary unavailable: read every day of the period
            log(f'(podsumowanie dni niedostępne: {e}; czytam każdy dzień)')
            todo = [d_from + timedelta(days=i) for i in range((d_to - d_from).days + 1)]
        log(f'okres {d_from} .. {d_to}: {len(todo)} dni z wpisami')
        # current names of the meal slots (as the app and its CSV export show them now)
        try:
            current = {k: (m or {}).get('mealName') for k, m in (client.planner.get_day(user_id, date.today()).get('dietPlan') or {}).items() if (m or {}).get('mealName')}
        except Exception:
            current = {}
        days = len(todo)
        for i, d in enumerate(todo):
            try:
                day = client.planner.get_day(user_id, d)
            except Exception as e:   # keep going: one bad day should not lose the rest
                failed.append(f'{d}: {e}')
                continue
            es, unk = day_entries(day, d.isoformat(), a.only_eaten, current)
            entries += es
            for k, v in unk.items():
                unknown[k] = unknown.get(k, 0) + v
            log(f'\r{i + 1}/{days} dni, {len(entries)} pozycji', end='')
            time.sleep(0.15)   # be gentle with the API
        log()
        weights = {} if a.no_weights else fetch_weights(client, user_id, d_from, d_to)

    state = conv.empty_state(entries, conv.weight_records(weights))
    out = a.out or f'caltrack-fitatu-{d_from}_{d_to}.json'
    text = json.dumps(state, ensure_ascii=False, indent=1)
    if out == '-':
        sys.stdout.write(text + '\n')
    else:
        Path(out).write_text(text, encoding='utf-8')
    n_days = len({e['date'] for e in entries})
    kcal = sum(e['per100']['kcal'] * e['grams'] / 100 for e in entries)
    log(f'{len(entries)} pozycji z {n_days} dni (śr. {kcal / max(n_days, 1):.0f} kcal/dzień), {len(state["weights"])} pomiarów wagi -> {out}')
    if unknown:
        log(f'nieznane posiłki (trafiły do: {conv.FALLBACK_MEAL}): {unknown}')
    if failed:
        log(f'nie udało się pobrać {len(failed)} dni:', *failed[:5], sep='\n  ')
        sys.exit(1)


if __name__ == '__main__':
    main()
