#!/usr/bin/env python3
"""Convert Fitatu diary CSV exports into a CalTrack JSON file for Settings -> Import.

Usage: fitatu_to_caltrack.py OUT.json [--weights WEIGHTS.json] FITATU.csv [FITATU.csv ...]

WEIGHTS.json is a list of {"date": "YYYY-MM-DD", "value": kg} as returned by
`fitatu-api call get_weight_history` (the "data" list), e.g. merged over several pages.

Fitatu CSV (from the app's export or `fitatu-api export --format csv`) has one row per
product with the eaten grams and totals for that amount; CalTrack stores grams plus
per-100 g values, so totals are scaled back to per-100 g. The amount as entered in Fitatu
("Miara użyteczna", e.g. "2.5x sztuka", "3x łyżka") is kept as the entry's portion, so
CalTrack shows "2,5 sztuki" / "3 łyżki"; amounts in g or ml have no portion.

Entry ids are derived from the row content (date, meal, name, grams, occurrence), so
importing the same period again - or overlapping exports - merges instead of duplicating.
"""
import csv
import hashlib
import json
import re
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


def meal_key(meal_raw):
    """Fitatu meal name (as in the CSV export / the app) -> CalTrack meal key, or None when unknown."""
    return MEAL_MAP.get((meal_raw or '').strip().lower())


GRAM_UNITS = {'g', 'gram', 'gramy', 'gramów', 'ml', 'mililitr', 'mililitry', 'mililitrów'}


def portion_of(unit, qty, grams):
    """Fitatu measure (unit name + quantity) -> CalTrack portion {n, one, g}; None for grams/ml.
    CalTrack fills in the Polish plural forms of the unit itself."""
    unit = (unit or '').strip()
    qty = num(qty)
    if not unit or unit.lower() in GRAM_UNITS or qty <= 0 or grams <= 0:
        return None
    return {'n': r(qty, 3), 'one': unit, 'g': r(grams / qty, 2)}


def parse_measure(text):
    """CSV "Miara użyteczna": "2.5x sztuka" -> ("sztuka", 2.5); anything else -> (None, 0)."""
    m = re.match(r'^\s*([\d.,]+)\s*x\s*(.+?)\s*$', text or '')
    return (m.group(2), num(m.group(1))) if m else (None, 0)


def make_entry(date, meal_raw, name, grams, kcal, p, fat, c, occ, ts, brand='', meal=None, portion=None):
    """One CalTrack diary entry from a Fitatu row (totals for `grams`, scaled back to per 100 g).

    The id hashes date, Fitatu meal name, product name, grams and the occurrence of that same row
    within the day, so the CSV export and the API export of the same day give the same ids and
    importing both merges instead of duplicating."""
    f = 100.0 / grams
    eid = 'fitatu-' + hashlib.sha1(f'{date}|{meal_raw}|{name}|{grams}|{occ}'.encode()).hexdigest()[:20]
    extra = {'portion': portion} if portion else {}
    return {
        'id': eid, 'date': date, 'meal': meal or meal_key(meal_raw) or FALLBACK_MEAL, 'code': None, 'customId': None,
        'name': name, 'brand': brand or '', 'grams': r(grams, 1),
        'per100': {'kcal': r(kcal * f, 1), 'p': r(p * f), 'f': r(fat * f), 'c': r(c * f)},
        # +1 with a portion: re-importing over an earlier import (same ids, no portion yet) adds it, while any
        # later edit made in CalTrack (a real, later timestamp) still wins the merge.
        'createdAt': ts, 'updatedAt': ts + (1 if portion else 0), 'deleted': False, **extra,
    }


def empty_state(entries, weights=()):
    return {
        'schema': 1, 'deviceId': '',
        # updatedAt 0 so the importing device's own settings always win the merge
        'settings': {'goals': {'kcal': 2000, 'p': 100, 'f': 67, 'c': 250}, 'blindMode': False, 'driveClientId': '', 'updatedAt': 0},
        'entries': list(entries), 'customProducts': [], 'weights': list(weights),
    }


def weight_records(by_date):
    """{date: kg} -> CalTrack weights (same id per day, so re-importing updates instead of duplicating)."""
    return [{'id': 'fitatu-w-' + d, 'date': d, 'kg': r(kg, 2), 'createdAt': day_ms(d), 'updatedAt': day_ms(d), 'deleted': False}
            for d, kg in sorted(by_date.items()) if kg > 0]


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
                if meal_key(meal_raw) is None:
                    unknown_meals[meal_raw] = unknown_meals.get(meal_raw, 0) + 1
                unit, qty = parse_measure(row.get('Miara użyteczna'))
                entries.append(make_entry(d, meal_raw, name, grams, num(row.get('kalorie (kcal)')), num(row.get('Białka (g)')),
                                          num(row.get('Tłuszcze (g)')), num(row.get('Węglowodany (g)')), occ, day_base + seq,
                                          portion=portion_of(unit, qty, grams)))
    return empty_state(entries), unknown_meals, skipped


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
    return weight_records(by_date)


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
