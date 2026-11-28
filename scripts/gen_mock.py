#!/usr/bin/env python3
"""Generuje przykładowe wpisy CalTrack za ostatnie 30 dni (plik do importu).

Użycie: python3 -I scripts/gen_mock.py [YYYY-MM-DD]   (domyślnie: dzisiaj)
Wynik:  dist/caltrack-mock.json  -> w aplikacji: Ustawienia → Importuj z pliku.

Produkty pochodzą z data/products_pl.json (prawdziwe kody i wartości odżywcze).
settings.updatedAt = 0, więc import nie nadpisze Twoich celów.
"""
import json, random, sys, uuid, datetime as dt
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
db = json.loads((ROOT / 'data' / 'products_pl.json').read_text(encoding='utf-8'))
F = db['fields']; I = {k: F.index(k) for k in F}
rows = db['rows']

def find(words, kmin=0, kmax=900):
    ws = [w.lower() for w in words]
    best = None
    for r in rows:
        n = (r[I['name']] + ' ' + r[I['brand']]).lower()
        if all(w in n for w in ws) and kmin <= r[I['kcal']] <= kmax:
            if n.startswith(ws[0]): return r          # najlepiej: nazwa zaczyna się od pierwszego słowa
            best = best or r
    return best

# (słowa do wyszukania, zakres kcal/100g, typowe gramy)
CATALOG = {
    'sniadanie': [(['owsian'], (300, 420), 60), (['jogurt', 'natural'], (40, 90), 150), (['chleb'], (200, 290), 80),
                  (['masło'], (650, 760), 10), (['ser', 'żółty'], (300, 420), 30), (['szynk'], (90, 160), 40),
                  (['jajk'], (120, 170), 110), (['twaróg'], (80, 180), 100), (['banan'], (60, 120), 120), (['miód'], (280, 340), 15)],
    'drugie': [(['jabł'], (30, 70), 180), (['baton'], (350, 520), 40), (['jogurt', 'owoc'], (60, 130), 150), (['kefir'], (35, 70), 250)],
    'obiad': [(['ryż'], (320, 370), 80), (['makaron'], (330, 380), 90), (['pierś', 'kurczak'], (90, 130), 160),
              (['ziemniak'], (60, 100), 250), (['pierogi'], (160, 260), 250), (['zupa'], (20, 90), 350),
              (['schab'], (110, 250), 150), (['surówka'], (30, 130), 120), (['łosoś'], (150, 230), 130), (['kasza'], (320, 370), 70)],
    'podwieczorek': [(['prince polo'], (480, 560), 35), (['wafel'], (450, 560), 30), (['kubuś'], (40, 90), 200), (['orzech'], (550, 700), 25)],
    'kolacja': [(['chleb'], (200, 290), 70), (['serek'], (150, 300), 50), (['pomidor'], (10, 40), 120), (['parówk'], (200, 320), 100),
                (['hummus'], (200, 350), 60), (['sałat'], (10, 60), 80)],
    'przekaska': [(['chips'], (480, 580), 40), (['czekolad'], (480, 600), 25), (['coca'], (35, 50), 330), (['piwo'], (30, 50), 500)],
}
pool = {}
for meal, items in CATALOG.items():
    pool[meal] = []
    for words, (lo, hi), g in items:
        r = find(words, lo, hi)
        if r: pool[meal].append((r, g))
    if not pool[meal]: sys.exit('Brak produktów dla ' + meal)

end = dt.date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else dt.date.today()
random.seed(42)
entries = []
HOUR = {'sniadanie': 8, 'drugie': 11, 'obiad': 14, 'podwieczorek': 16, 'kolacja': 19, 'przekaska': 21}
for back in range(30, -1, -1):
    day = end - dt.timedelta(days=back)
    if random.random() < 0.07 and back: continue           # czasem dzień bez wpisów
    meals = ['sniadanie', 'obiad', 'kolacja']
    if random.random() < 0.6: meals.insert(1, 'drugie')
    if random.random() < 0.5: meals.insert(-1, 'podwieczorek')
    if random.random() < 0.35 or day.weekday() >= 5: meals.append('przekaska')
    if back == 0: meals = [m for m in meals if HOUR[m] <= 14]   # dzisiaj: tylko do obiadu
    day_entries = []
    for m in meals:
        for r, g in random.sample(pool[m], k=min(len(pool[m]), random.choice([1, 2, 2, 3]))):
            grams = max(5, round(g * random.uniform(0.7, 1.4) / 5) * 5)
            ts = int(dt.datetime(day.year, day.month, day.day, HOUR[m], random.randint(0, 59)).timestamp() * 1000)
            day_entries.append({
                'id': str(uuid.UUID(int=random.getrandbits(128))), 'date': day.isoformat(), 'meal': 'kolacja' if m == 'przekaska' else m,
                'code': str(r[I['code']]), 'customId': None, 'name': r[I['name']], 'brand': r[I['brand']] or '',
                'grams': grams, 'per100': {'kcal': r[I['kcal']], 'p': r[I['p']], 'f': r[I['f']], 'c': r[I['c']]},
                'createdAt': ts, 'updatedAt': ts, 'deleted': False,
            })
    # dociągnij dzień do realistycznej sumy (ok. 1700–2400 kcal, dziś ok. połowa)
    target = random.gauss(2000, 220) * (0.55 if back == 0 else 1)
    total = sum(e['per100']['kcal'] * e['grams'] / 100 for e in day_entries) or 1
    k = max(0.6, min(1.8, target / total))
    for e in day_entries: e['grams'] = max(5, round(e['grams'] * k / 5) * 5)
    entries.extend(day_entries)

weights, kg = [], 82.4
for back in range(30, -1, -1):
    kg += -0.06 + random.uniform(-0.25, 0.25)
    if random.random() < 0.65 or back == 0:
        day = end - dt.timedelta(days=back); ts = int(dt.datetime(day.year, day.month, day.day, 7, 30).timestamp() * 1000)
        weights.append({'id': 'w:' + day.isoformat(), 'date': day.isoformat(), 'kg': round(kg, 1), 'createdAt': ts, 'updatedAt': ts, 'deleted': False})
state = {'schema': 1, 'deviceId': 'mock',
         'settings': {'goals': {'kcal': 2000, 'p': 120, 'f': 65, 'c': 230}, 'blindMode': False, 'driveClientId': '', 'updatedAt': 0},
         'entries': entries, 'customProducts': [], 'weights': weights}
out = ROOT / 'dist' / 'caltrack-mock.json'
out.write_text(json.dumps(state, ensure_ascii=False), encoding='utf-8')
days = {}
for e in entries: days[e['date']] = days.get(e['date'], 0) + e['per100']['kcal'] * e['grams'] / 100
print(f'{out}: {len(entries)} wpisów, {len(days)} dni, średnio {sum(days.values())/len(days):.0f} kcal/dzień '
      f'(min {min(days.values()):.0f}, max {max(days.values()):.0f})')
for meal, items in pool.items(): print(' ', meal, '·', ', '.join(r[I['name']][:28] for r, _ in items))
