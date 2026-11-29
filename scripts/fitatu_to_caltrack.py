#!/usr/bin/env python3
"""Convert Fitatu diary CSV exports into a CalTrack JSON file for Settings -> Import.

Usage: fitatu_to_caltrack.py OUT.json [--weights WEIGHTS.json] FITATU.csv [FITATU.csv ...]

WEIGHTS.json is a list of {"date": "YYYY-MM-DD", "value": kg} as returned by
`fitatu-api call get_weight_history` (the "data" list), e.g. merged over several pages.

Fitatu CSV (from the app's export or `fitatu-api export --format csv`) has one row per
product with the eaten grams and totals for that amount; CalTrack stores grams plus
per-100 g values, so totals are scaled back to per-100 g.

Entry ids are derived from the row content (date, meal, name, grams, occurrence), so
importing the same period again - or overlapping exports - merges instead of duplicating.
"""
import csv
import hashlib
import json
import sys
from datetime import datetime, timezone

MEAL_MAP = {
    'śniadanie': 'sniadanie',
    'ii śniadanie': 'drugie',
    'drugie śniadanie': 'drugie',
    'przekąska': 'drugie',
    'obiad': 'obiad',
    'podwieczorek': 'podwieczorek',
    'kolacja': 'kolacja',
}
FALLBACK_MEAL = 'kolacja'


def num(v):
    try:
        return float(str(v).replace(',', '.')) if str(v).strip() else 0.0
    except ValueError:
        return 0.0


def r(x, dec=3):
    return round(x, dec)


def convert(paths):
    rows = {}
    for path in paths:
        with open(path, encoding='utf-8-sig', newline='') as fh:
            for row in csv.DictReader(fh):
                date = (row.get('Data') or '').strip()
                name = (row.get('Produkty i potrawy') or '').strip()
                if not date or not name:
                    continue
                meal_raw = (row.get('Posiłek') or '').strip()
                grams = num(row.get('ilość (g)'))
                key = (date, meal_raw, name, grams)
                rows.setdefault(date, {}).setdefault(key, {}).setdefault(path, []).append(row)
    # Overlapping exports repeat whole days: per key, use the rows of the file that has the
    # most of them instead of summing across files.
    entries, unknown_meals, skipped = [], {}, 0
    for date in sorted(rows):
        day_base = day_ms(date)
        seq = 0
        for (d, meal_raw, name, grams), by_file in rows[date].items():
            group = max(by_file.values(), key=len)
            for occ, row in enumerate(group):
                seq += 1
                if grams <= 0:
                    skipped += 1
                    continue
                meal = MEAL_MAP.get(meal_raw.lower())
                if meal is None:
                    unknown_meals[meal_raw] = unknown_meals.get(meal_raw, 0) + 1
                    meal = FALLBACK_MEAL
                f = 100.0 / grams
                eid = 'fitatu-' + hashlib.sha1(f'{d}|{meal_raw}|{name}|{grams}|{occ}'.encode()).hexdigest()[:20]
                ts = day_base + seq
                entries.append({
                    'id': eid, 'date': d, 'meal': meal, 'code': None, 'customId': None,
                    'name': name, 'brand': '', 'grams': r(grams, 1),
                    'per100': {
                        'kcal': r(num(row.get('kalorie (kcal)')) * f, 1),
                        'p': r(num(row.get('Białka (g)')) * f),
                        'f': r(num(row.get('Tłuszcze (g)')) * f),
                        'c': r(num(row.get('Węglowodany (g)')) * f),
                    },
                    'createdAt': ts, 'updatedAt': ts, 'deleted': False,
                })
    state = {
        'schema': 1, 'deviceId': '',
        # updatedAt 0 so the importing device's own settings always win the merge
        'settings': {'goals': {'kcal': 2000, 'p': 100, 'f': 67, 'c': 250}, 'blindMode': False, 'driveClientId': '', 'updatedAt': 0},
        'entries': entries, 'customProducts': [], 'weights': [],
    }
    return state, unknown_meals, skipped


def day_ms(date):
    return int(datetime.strptime(date, '%Y-%m-%d').replace(hour=12, tzinfo=timezone.utc).timestamp() * 1000)


def convert_weights(path):
    with open(path, encoding='utf-8') as fh:
        data = json.load(fh)
    if isinstance(data, dict):   # a raw `fitatu-api call` envelope
        data = data['data']
    by_date = {}
    for w in data:
        if w.get('date') and num(w.get('value')) > 0:
            by_date[w['date']] = num(w['value'])   # CalTrack keeps one weight per day
    # Same id as one weighing per day, so re-importing updates instead of duplicating.
    return [{'id': 'fitatu-w-' + d, 'date': d, 'kg': r(kg, 2), 'createdAt': day_ms(d), 'updatedAt': day_ms(d), 'deleted': False}
            for d, kg in sorted(by_date.items())]


def main():
    args = sys.argv[1:]
    weights_path = None
    if '--weights' in args:
        i = args.index('--weights')
        weights_path = args[i + 1]
        del args[i:i + 2]
    if not args or (len(args) < 2 and not weights_path):
        sys.exit(__doc__)
    out, paths = args[0], args[1:]
    state, unknown, skipped = convert(paths)
    if weights_path:
        state['weights'] = convert_weights(weights_path)
        ws = state['weights']
        print(f'{len(ws)} weights {ws[0]["date"]} .. {ws[-1]["date"]}' if ws else '0 weights')
    with open(out, 'w', encoding='utf-8') as fh:
        json.dump(state, fh, ensure_ascii=False, indent=1)
    days = len({e['date'] for e in state['entries']})
    kcal = sum(e['per100']['kcal'] * e['grams'] / 100 for e in state['entries'])
    print(f'{len(state["entries"])} entries over {days} days, avg {kcal / max(days, 1):.0f} kcal/day -> {out}')
    if unknown:
        print(f'unmapped meals (put into {FALLBACK_MEAL}): {unknown}')
    if skipped:
        print(f'skipped {skipped} rows with 0 g')


if __name__ == '__main__':
    main()
