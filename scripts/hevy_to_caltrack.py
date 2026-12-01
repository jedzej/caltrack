#!/usr/bin/env python3
"""Hevy workout export (CSV) -> CalTrack import file (workouts + custom exercises).

Export in Hevy: hevy.com -> Settings -> Export Data -> "Export Workout Data" (also in the mobile app:
Profile -> Settings -> Export & Import Data). One CSV row per set:
title, start_time, end_time, description, exercise_title, superset_id, exercise_notes, set_index, set_type,
weight_kg (or weight_lbs), reps, distance_km (or distance_miles), duration_seconds, rpe

    python3 -I scripts/hevy_to_caltrack.py data/raw/hevy/workouts.csv -o caltrack-hevy.json

Exercises are matched to CalTrack's built-in ones by the table below; the rest become custom exercises
(id 'x:hevy-<slug>'). Workout ids come from the start time and title, so importing the same or an overlapping
export again merges instead of duplicating. Not carried over (CalTrack has no field for them): RPE, notes,
supersets, the workout description.
"""
import argparse
import csv
import hashlib
import json
import re
import sys
import unicodedata
from datetime import datetime
from pathlib import Path

# Hevy exercise title -> CalTrack built-in id, or (name, group, equipment, type[, cardio unit]) for a custom exercise.
EXERCISES = {
    'Bench Press (Barbell)': 'e:wyc-sztanga-plaska',
    'Incline Bench Press (Barbell)': 'e:wyc-sztanga-skos',
    'Decline Bench Press (Barbell)': 'e:wyc-sztanga-ujemny',
    'Bench Press (Dumbbell)': 'e:wyc-hantle-plaska',
    'Incline Bench Press (Dumbbell)': 'e:wyc-hantle-skos',
    'Chest Fly (Dumbbell)': 'e:rozpietki-hantle',
    'Pullover (Dumbbell)': 'e:pullover',
    'Butterfly (Pec Deck)': 'e:butterfly',
    'Cable Fly Crossovers': 'e:krzyzowanie-linek',
    'Chest Press (Machine)': 'e:wyc-maszyna-klatka',
    'Bench Press (Smith Machine)': 'e:wyc-smith',
    'Push Up': 'e:pompki',
    'Chest Dip': 'e:dipy',
    'Triceps Dip': 'e:dipy',
    'Deadlift (Barbell)': 'e:martwy',
    'Bent Over Row (Barbell)': 'e:wiosl-sztanga',
    'T Bar Row': 'e:wiosl-t',
    'Shrug (Barbell)': 'e:szrugsy-sztanga',
    'Shrug (Dumbbell)': 'e:szrugsy-hantle',
    'Dumbbell Row': 'e:wiosl-hantel',
    'Lat Pulldown (Cable)': 'e:sciaganie-drazka',
    'Lat Pulldown (Machine)': 'e:sciaganie-drazka',
    'Lat Pulldown - Close Grip (Cable)': 'e:sciaganie-waskie',
    'Seated Cable Row - V Grip (Cable)': 'e:wiosl-wyciag',
    'Seated Row (Machine)': 'e:wiosl-maszyna',
    'Straight Arm Lat Pulldown (Cable)': 'e:sciaganie-proste',
    'Assisted Pull Up': 'e:podciag-asysta',
    'Pull Up': 'e:podciag-nachwyt',
    'Pull Up (Weighted)': 'e:podciag-nachwyt',
    'Chin Up': 'e:podciag-podchwyt',
    'Back Extension (Hyperextension)': 'e:prostowanie-tulowia',
    'Back Extension (Weighted Hyperextension)': 'e:prostowanie-tulowia',
    'Overhead Press (Barbell)': 'e:ohp',
    'Upright Row (Barbell)': 'e:podciag-sztangi',
    'Overhead Press (Dumbbell)': 'e:wyc-hantli-glowa',
    'Seated Overhead Press (Dumbbell)': 'e:wyc-hantli-glowa',
    'Arnold Press (Dumbbell)': 'e:arnoldki',
    'Lateral Raise (Dumbbell)': 'e:wznosy-bok',
    'Front Raise (Dumbbell)': 'e:wznosy-przod',
    'Rear Delt Reverse Fly (Dumbbell)': 'e:rozpietki-opad',
    'Rear Delt Reverse Fly (Machine)': 'e:reverse-pec-deck',
    'Face Pull': 'e:face-pull',
    'Lateral Raise (Cable)': 'e:wznosy-wyciag',
    'Shoulder Press (Machine Plates)': 'e:wyc-maszyna-barki',
    'Kettlebell Shoulder Press': 'e:kb-press',
    'Bicep Curl (Barbell)': 'e:ugin-sztanga',
    'EZ Bar Biceps Curl': 'e:ugin-lamana',
    'Preacher Curl (Barbell)': 'e:modlitewnik',
    'Bicep Curl (Dumbbell)': 'e:ugin-hantle',
    'Hammer Curl (Dumbbell)': 'e:mlotki',
    'Concentration Curl': 'e:ugin-koncentryczne',
    'Bicep Curl (Cable)': 'e:ugin-wyciag',
    'Skullcrusher (Barbell)': 'e:francuskie-sztanga',
    'Bench Press - Close Grip (Barbell)': 'e:wyc-waskie',
    'Triceps Extension (Dumbbell)': 'e:francuskie-hantla',
    'Triceps Kickback (Dumbbell)': 'e:kickback',
    'Triceps Rope Pushdown': 'e:prost-linka',
    'Triceps Pushdown': 'e:prost-drazek',
    'Bench Dip': 'e:dipy-lawka',
    'Diamond Push Up': 'e:pompki-diament',
    'Squat (Barbell)': 'e:przysiad',
    'Front Squat': 'e:przysiad-przedni',
    'Goblet Squat': 'e:goblet',
    'Bulgarian Split Squat': 'e:bulgarski',
    'Bulgarian Split Squat (Dumbbell)': 'e:bulgarski',
    'Lunge (Dumbbell)': 'e:wykroki-hantle',
    'Lunge (Barbell)': 'e:wykroki-sztanga',
    'Leg Press (Machine)': 'e:suwnica',
    'Leg Extension (Machine)': 'e:prost-nog',
    'Hack Squat (Machine)': 'e:hack',
    'Squat (Smith Machine)': 'e:przysiad-smith',
    'Squat (Bodyweight)': 'e:przysiad-bw',
    'Air Squat': 'e:przysiad-bw',
    'Romanian Deadlift (Barbell)': 'e:rdl',
    'Romanian Deadlift (Dumbbell)': 'e:rdl-hantle',
    'Straight Leg Deadlift': 'e:martwy-proste',
    'Good Morning (Barbell)': 'e:good-morning',
    'Lying Leg Curl (Machine)': 'e:ugin-nog-lezac',
    'Seated Leg Curl (Machine)': 'e:ugin-nog-siedzac',
    'Nordic Hamstrings Curls': 'e:nordic',
    'Hip Thrust (Barbell)': 'e:hip-thrust',
    'Hip Thrust (Machine)': 'e:hip-thrust-maszyna',
    'Sumo Deadlift': 'e:sumo',
    'Hip Abduction (Machine)': 'e:odwodzenie',
    'Hip Adduction (Machine)': 'e:przywodzenie',
    'Glute Bridge': 'e:most',
    'Standing Calf Raise (Machine)': 'e:wspiecia-stojac',
    'Seated Calf Raise': 'e:wspiecia-siedzac',
    'Crunch': 'e:brzuszki',
    'Crunch (Machine)': 'e:spiecia-maszyna',
    'Cable Crunch': 'e:allahy',
    'Plank': 'e:deska',
    'Side Plank': 'e:deska-bok',
    'Hanging Leg Raise': 'e:nogi-zwis',
    'Lying Leg Raise': 'e:nogi-lezac',
    'Russian Twist (Weighted)': 'e:russian-twist-hantel',
    'Russian Twist (Bodyweight)': 'e:russian-twist',
    'Ab Wheel': 'e:kolko',
    'Dead Bug': 'e:dead-bug',
    'Bicycle Crunch': 'e:brzuszki-skosne',
    'Torso Rotation': 'e:skrety-maszyna',
    'Kettlebell Swing': 'e:kb-swing',
    'Kettlebell Goblet Squat': 'e:kb-goblet',
    'Kettlebell Turkish Get Up': 'e:kb-tgu',
    'Farmers Walk': 'e:farmer',
    'Dead Hang': 'e:zwis',
    'Treadmill': 'e:bieznia',
    'Running': 'e:bieg',
    'Walking': 'e:marsz',
    'Cycling': 'e:rower',
    'Spinning': 'e:rower-stac',
    'Elliptical Trainer': 'e:orbitrek',
    'Rowing Machine': 'e:wioslarz',
    'Swimming': 'e:plywanie',
    'Stair Machine (Floors)': 'e:stepper',
    'Stair Machine (Steps)': 'e:stepper',
    'Jump Rope': 'e:skakanka',
    'Burpee': 'e:burpees',
    # no built-in counterpart: custom exercises
    'Leg Raise Parallel Bars': ('Unoszenie nóg na poręczach', 'brzuch', 'masa', 'r'),
    'Knee Raise Parallel Bars': ('Unoszenie kolan na poręczach', 'brzuch', 'masa', 'r'),
    'Step Down': ('Schodzenie ze stopnia (step down)', 'uda-przod', 'masa', 'r'),
    'Hip Airplane': ('Hip airplane', 'posladki', 'masa', 'r'),
    'Standing Weighted Hip Elevation': ('Unoszenie biodra z obciążeniem stojąc', 'posladki', 'hantle', 'wr'),
    'Internal Hip Rotation': ('Rotacja wewnętrzna biodra', 'posladki', 'masa', 'r'),
    'tibialis Raises': ('Unoszenie stóp (tibialis raises)', 'lydki', 'masa', 'r'),
    'Hip Hinge Z Dociskiem Piłki Do ściany': ('Hip hinge z dociskiem piłki do ściany', 'uda-tyl', 'masa', 'r'),
    'Inverted Row': ('Wiosłowanie australijskie (inverted row)', 'plecy', 'masa', 'r'),
    'Split Squat (Dumbbell)': ('Przysiad w wykroku z hantlami (split squat)', 'uda-przod', 'hantle', 'wr'),
    'Negative Pull Up': ('Podciąganie negatywne', 'plecy', 'masa', 'r'),
    'Scapular Pull Ups': ('Podciąganie łopatkowe', 'plecy', 'masa', 'r'),
    'Single Leg Glute Bridge': ('Mostek biodrowy na jednej nodze', 'posladki', 'masa', 'r'),
    'Zercher Squat': ('Przysiad Zerchera', 'uda-przod', 'sztanga', 'wr'),
    'Pull Up (Band)': ('Podciąganie z gumą (kg = asysta)', 'plecy', 'masa', 'wr'),   # Hevy logs the band's assistance as the weight
    'Bent Over Row (Dumbbell)': ('Wiosłowanie hantlami w opadzie', 'plecy', 'hantle', 'wr'),
    'Chest Fly (Machine)': 'e:butterfly',
    'Chest Fly (Band)': ('Rozpiętki z gumą', 'klatka', 'masa', 'wr'),
    'Hollow Rock': ('Hollow rock', 'brzuch', 'masa', 't'),
    'face pull lawka': ('Face pull na ławce', 'barki', 'hantle', 'wr'),
}
# The Polish Hevy app exports its own exercise names: map them to the English titles above, so both spellings
# of one exercise end up as the same CalTrack exercise.
PL_TITLES = {
    'Przysiad ze sztangą': 'Squat (Barbell)',
    'Wiosłowanie w opadzie (sztanga)': 'Bent Over Row (Barbell)',
    'Martwy ciąg (sztanga)': 'Deadlift (Barbell)',
    'Wyciskanie żołnierskie (sztanga)': 'Overhead Press (Barbell)',
    'Podciąganie sztangi wzdłuż tułowia': 'Upright Row (Barbell)',
    'Pompki': 'Push Up',
    'Ściąganie drążka wyciągu górnego': 'Lat Pulldown (Cable)',
    'Ściąganie liny prostymi ramionami na wyciągu': 'Straight Arm Lat Pulldown (Cable)',
    'Odwrotne rozpiętki (hantle)': 'Rear Delt Reverse Fly (Dumbbell)',
    'Odwodzenie nóg (maszyna)': 'Hip Abduction (Machine)',
    'Przywodzenie nóg (maszyna)': 'Hip Adduction (Machine)',
    'Wyprosty tułowia z obciążeniem (hyperextension)': 'Back Extension (Weighted Hyperextension)',
    'Przysiad w wykroku z hantlami': 'Split Squat (Dumbbell)',
    'Podciąganie negatywne': 'Negative Pull Up',
    'Podciąganie łopatkowe': 'Scapular Pull Ups',
    'Mostek biodrowy na jednej nodze': 'Single Leg Glute Bridge',
    'Przysiad Zerchera': 'Zercher Squat',
    'Podciąganie z gumą': 'Pull Up (Band)',
}
# Unknown titles: guess the equipment from the "(…)" suffix and the type from the filled columns.
EQUIP = {'barbell': 'sztanga', 'dumbbell': 'hantle', 'kettlebell': 'kettle', 'machine': 'maszyna', 'cable': 'maszyna',
         'smith machine': 'maszyna', 'machine plates': 'maszyna', 'bodyweight': 'masa', 'weighted': 'masa', 'band': 'masa'}
SET_TYPE = {'normal': 'n', 'warmup': 'w', 'dropset': 'd', 'failure': 'f'}
LB = 0.45359237
MILE = 1.609344


def num(v):
    v = (v or '').strip().replace(',', '.')
    try:
        return float(v) if v else None
    except ValueError:
        return None


def clean(x):
    return int(x) if x is not None and float(x).is_integer() else x


def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


PL_MONTHS = {'sty': 1, 'lut': 2, 'mar': 3, 'kwi': 4, 'maj': 5, 'cze': 6, 'lip': 7, 'sie': 8, 'wrz': 9, 'paź': 10, 'lis': 11, 'gru': 12}


def parse_time(s):
    """'Nov 24, 2026, 5:10 PM' (Hevy's export, local time), '16 lis 2026, 18:05' (the Polish app's export)
    or an ISO time -> naive local datetime."""
    s = (s or '').strip()
    m = re.fullmatch(r'(\d{1,2}) (\w+)\.? (\d{4}), (\d{1,2}):(\d{2})', s)
    if m and m.group(2).lower() in PL_MONTHS:
        return datetime(int(m.group(3)), PL_MONTHS[m.group(2).lower()], int(m.group(1)), int(m.group(4)), int(m.group(5)))
    for fmt in ('%b %d, %Y, %I:%M %p', '%d %b %Y, %H:%M', '%Y-%m-%d %H:%M:%S', '%Y-%m-%dT%H:%M:%S'):
        try:
            return datetime.strptime(s, fmt)
        except ValueError:
            pass
    raise ValueError(f'unknown time format: {s!r}')


def guess_type(rows):
    has = lambda k: any(r.get(k) is not None for r in rows)
    if has('km'):
        return 'c'
    if has('sec') and not has('reps'):
        return 't'
    return 'wr' if any((r.get('kg') or 0) > 0 for r in rows) else 'r'


def custom_def(title, rows):
    m = EXERCISES.get(title)
    if isinstance(m, tuple):
        name, group, equip, typ = m[:4]
        unit = m[4] if len(m) > 4 else None
    else:
        suf = re.search(r'\(([^)]*)\)\s*$', title)
        typ = guess_type(rows)
        equip = EQUIP.get(suf.group(1).lower(), 'maszyna') if suf else ('masa' if typ == 'r' else 'maszyna')
        name, group, unit = title, 'kardio' if typ == 'c' else 'klatka', None
    d = {'id': 'x:hevy-' + slug(title), 'name': name, 'group': group, 'equip': equip, 'type': typ}
    if typ == 'c':
        d['unit'] = unit or 'km'
    return d


def read_rows(path):
    with open(path, encoding='utf-8-sig', newline='') as f:
        rows = list(csv.DictReader(f))
    if not rows or 'exercise_title' not in rows[0]:
        sys.exit(f'{path}: to nie wygląda na eksport z Hevy (brak kolumny exercise_title)')
    out = []
    for r in rows:
        kg = num(r.get('weight_kg'))
        if kg is None and num(r.get('weight_lbs')) is not None:
            kg = round(num(r['weight_lbs']) * LB, 2)
        km = num(r.get('distance_km'))
        if km is None and num(r.get('distance_miles')) is not None:
            km = round(num(r['distance_miles']) * MILE, 3)
        out.append({'title': r['title'], 'start': r['start_time'], 'end': r.get('end_time', ''), 'ex': PL_TITLES.get(r['exercise_title'].strip(), r['exercise_title'].strip()),
                    'type': SET_TYPE.get((r.get('set_type') or '').strip(), 'n'), 'kg': kg, 'reps': num(r.get('reps')),
                    'sec': num(r.get('duration_seconds')), 'km': km, 'notes': (r.get('exercise_notes') or '').strip(),
                    'rpe': num(r.get('rpe')), 'superset': (r.get('superset_id') or '').strip()})
    return out


def convert(rows):
    by_ex = {}
    for r in rows:
        by_ex.setdefault(r['ex'], []).append(r)
    ex_id, customs, unmapped = {}, {}, []
    for title, rs in by_ex.items():
        m = EXERCISES.get(title)
        if isinstance(m, str):
            ex_id[title] = m
        else:
            d = custom_def(title, rs)
            ex_id[title] = d['id']
            customs[d['id']] = d
            if m is None:
                unmapped.append(title)
    ex_type = {t: (customs[i]['type'] if i in customs else None) for t, i in ex_id.items()}

    workouts, order = {}, []
    for r in rows:   # the export lists workouts newest first, sets in workout order
        k = (r['start'], r['title'])
        if k not in workouts:
            workouts[k] = []
            order.append(k)
        workouts[k].append(r)

    out = []
    for (start, title) in reversed(order):
        rs = workouts[(start, title)]
        t0 = parse_time(start)
        t1 = parse_time(rs[0]['end']) if rs[0]['end'] else t0
        wid = 'hevy-' + hashlib.sha1(f'{start}|{title}'.encode()).hexdigest()[:16]
        items = []
        for r in rs:   # consecutive rows of one exercise form one item
            if not items or items[-1]['_title'] != r['ex']:
                items.append({'_title': r['ex'], 'id': f'{wid}-{len(items)}', 'ex': ex_id[r['ex']], 'rest': None, 'target': None, 'optional': False, 'sets': []})
            typ = ex_type[r['ex']]
            s = {'type': r['type'], 'kg': clean(r['kg']), 'reps': clean(r['reps']), 'sec': clean(r['sec']), 'km': clean(r['km']), 'done': True}
            if r['ex'] in ('Stair Machine (Floors)',) and r['km'] is not None:   # Hevy keeps floors in the distance column
                s['fl'], s['km'] = s['km'], None
            if s['kg'] is None and typ in (None, 'r') and s['reps'] is not None:
                s['kg'] = 0
            items[-1]['sets'].append(s)
        for it in items:
            del it['_title']
        ms = lambda d: int(d.timestamp() * 1000)
        out.append({'id': wid, 'date': t0.date().isoformat(), 'name': title, 'startedAt': ms(t0), 'endedAt': ms(t1), 'planId': None, 'dayId': None,
                    'items': items, 'createdAt': ms(t0), 'updatedAt': ms(t1), 'deleted': False})
    now0 = min((w['createdAt'] for w in out), default=0)
    exercises = [{**d, 'createdAt': now0, 'updatedAt': now0, 'deleted': False} for d in customs.values()]
    return out, exercises, unmapped


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('csv', help='workouts.csv z eksportu Hevy')
    ap.add_argument('-o', '--out', default='caltrack-hevy.json', help='plik wynikowy (- = stdout)')
    a = ap.parse_args()
    rows = read_rows(a.csv)
    workouts, exercises, unmapped = convert(rows)
    state = {'schema': 1, 'deviceId': '',
             # updatedAt 0 so the importing device's own settings always win the merge
             'settings': {'goals': {'kcal': 2000, 'p': 100, 'f': 67, 'c': 250}, 'blindMode': False, 'driveClientId': '', 'updatedAt': 0},
             'entries': [], 'customProducts': [], 'weights': [], 'workouts': workouts, 'exercises': exercises}
    text = json.dumps(state, ensure_ascii=False, indent=1)
    if a.out == '-':
        sys.stdout.write(text + '\n')
    else:
        Path(a.out).write_text(text, encoding='utf-8')
    log = lambda *x: print(*x, file=sys.stderr)
    n_sets = sum(len(i['sets']) for w in workouts for i in w['items'])
    log(f'{len(workouts)} treningów, {n_sets} serii, {len(exercises)} własnych ćwiczeń'
        + (f' ({workouts[0]["date"]} .. {workouts[-1]["date"]})' if workouts else '') + f' -> {a.out}')
    if unmapped:
        log('Bez dopasowania (dodane jako własne ćwiczenia, sprawdź partię i sprzęt):', ', '.join(unmapped))
    lost = [(k, sum(1 for r in rows if r[k])) for k in ('notes', 'rpe', 'superset')]
    lost = [f'{k}: {n}' for k, n in lost if n]
    if lost:
        log('Pominięte (CalTrack nie ma tych pól):', ', '.join(lost))


if __name__ == '__main__':
    main()
