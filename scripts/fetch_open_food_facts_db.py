#!/usr/bin/env python3
"""Fetch Polish products from Open Food Facts and build data/products_pl.json.

Standard library only. Run:  python3 -I scripts/fetch_open_food_facts_db.py [--refresh] [--api] [--no-fetch]

  --refresh   download the latest data even if a cached copy exists in data/raw/ (the cached
              export stays in place until the new download is complete)
  --api       use the search API instead of the CSV export (slow; see below)
  --no-fetch  only rebuild data/products_pl.json from what is already in data/raw/

Default source: the official full CSV export (~1.5 GB gzip, refreshed daily),
downloaded once to data/raw/off_products.csv.gz and streamed (gzip + csv), keeping
only rows whose countries_tags contain en:poland.  Why not the search API: the v2
search API silently caps page_size at 100 (=> ~400 pages for ~40k Polish products,
>45 min at the polite 10 req/min) and deep pages are frequently refused to anonymous
users with HTTP 503 "Page temporarily unavailable".  --api keeps that path as a
fallback (page_size=100, raw pages cached to data/raw/page_N.json).
All files in data/raw/ are gitignored; reruns reuse them (--refresh downloads them again).
Data: Open Food Facts, licensed ODbL.
"""
import csv, gzip, html, json, os, re, sys, time, random, urllib.request, urllib.error
from collections import Counter
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data")
RAW = os.path.join(DATA, "raw")
OUT = os.path.join(DATA, "products_pl.json")
STATS = os.path.join(DATA, "stats.json")
UA = "CalTrack/1.0 (personal nutrition app)"
PAGE_SIZE = 100  # API hard cap
FIELDS = ("code,product_name,product_name_pl,brands,quantity,serving_quantity,"
          "nutriments,nutrition_data_per,countries_tags,states_tags")
BASE = ("https://world.openfoodfacts.org/api/v2/search?countries_tags_en=poland"
        "&page_size=%d&page=%%d&sort_by=code&fields=%s" % (PAGE_SIZE, FIELDS))
DELAY = 6.5


def log(*a):
    print(*a, file=sys.stderr, flush=True)


def http_json(url, tries=8):
    wait = 10
    for attempt in range(1, tries + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504):
                raise
            log("  HTTP %s (attempt %d), sleeping %ds" % (e.code, attempt, wait))
        except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError) as e:
            log("  error %r (attempt %d), sleeping %ds" % (e, attempt, wait))
        time.sleep(wait + random.random() * 3)
        wait = min(wait * 2, 180)
    raise RuntimeError("giving up on " + url)


CSV_URL = "https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz"
CSV_PATH = os.path.join(RAW, "off_products.csv.gz")
NUTR = ["energy-kcal_100g", "energy-kj_100g", "proteins_100g", "fat_100g",
        "carbohydrates_100g", "fiber_100g", "alcohol_100g", "saturated-fat_100g", "sugars_100g", "salt_100g"]
OUT_FIELDS = ["code", "name", "brand", "qty", "kcal", "p", "f", "c", "serv", "g", "sat", "sug", "salt", "fib"]
# The food group letter (src/js/pure/diet-data.js FOOD_GROUPS) of Open Food Facts' most detailed food group. Left out: groups that
# say too little (dishes, sauces, sandwiches, appetizers); the app then goes by the name.
GROUPS = {"sweets": "S", "biscuits-and-cakes": "S", "pastries": "S", "chocolate-products": "S", "ice-cream": "S", "cereals": "G", "breakfast-cereals": "G", "bread": "G",
          "milk-and-yogurt": "M", "dairy-desserts": "M", "cheese": "K", "vegetables": "V", "potatoes": "P", "legumes": "L", "nuts": "N", "fruits": "F", "dried-fruits": "F",
          "fruit-juices": "J", "fruit-nectars": "C", "sweetened-beverages": "C", "artificially-sweetened-beverages": "I", "unsweetened-beverages": "I", "waters-and-flavored-waters": "I",
          "teas-and-herbal-teas-and-coffees": "I", "plant-based-milk-substitutes": "I", "alcoholic-beverages": "A", "fatty-fish": "O", "lean-fish": "H", "fish-and-seafood": "H",
          "processed-meat": "X", "meat-other-than-poultry": "R", "offals": "R", "poultry": "D", "eggs": "E", "salty-and-fatty-products": "Y", "vegetable-margarines": "T"}
WHOLE = re.compile(r"wholemeal|whole-?grain|wholewheat|whole-wheat|oat-?(flakes|meal)|rolled-oats|buckwheat|brown-rice|rye-bread|bran|pumpernickel")
WHOLE_NAME = re.compile(r"razow|pełnoziarn|pelnoziarn|owsian|graham|gryczan|jaglan|pęczak|brązow|pumpern|otręb|orkisz", re.I)


def food_group(p, name):
    tags = [t.split(":", 1)[-1] for t in (p.get("food_groups_tags") or "").split(",") if t]
    cats = p.get("categories_tags") or ""
    g = GROUPS.get(tags[-1], "") if tags else ""
    if g == "G" and (WHOLE.search(cats) or WHOLE_NAME.search(name)):
        return "W"
    if g == "K" and re.search(r"cottage|quark|fromage-blanc|twarog|fresh-cheeses", cats) and not re.search(r"mozzarella|feta|cream-cheeses|mascarpone", cats):
        return "M"
    if g == "M" and "dairy-desserts" in tags and "yogurt" not in cats and "skyr" not in cats:
        return "S"
    if g == "S" and "cereal-bars" not in cats and re.search(r"rice-cakes|puffed", cats):
        return "G"
    return g


def nut(v, top=100):
    x = num(v)
    if x is None or not 0 <= x <= top:
        return None
    x = round(x, 1 if x >= 1 else 2)
    return int(x) if x == int(x) else x



def download_csv(refresh=False):
    os.makedirs(RAW, exist_ok=True)
    if os.path.exists(CSV_PATH) and not refresh:
        log("using cached " + CSV_PATH + " (--refresh to download the latest export)")
        return
    tmp = CSV_PATH + ".part"
    for attempt in range(1, 6):
        try:
            req = urllib.request.Request(CSV_URL, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as f:
                total = int(r.headers.get("Content-Length") or 0)
                done, last = 0, 0
                while True:
                    b = r.read(1 << 20)
                    if not b:
                        break
                    f.write(b)
                    done += len(b)
                    if done - last > 100 << 20:
                        last = done
                        log("  %d / %d MB" % (done >> 20, total >> 20))
            if total and os.path.getsize(tmp) != total:
                raise IOError("truncated download")
            os.replace(tmp, CSV_PATH)
            return
        except (urllib.error.URLError, IOError, TimeoutError, ConnectionError) as e:
            log("  download error %r (attempt %d)" % (e, attempt))
            time.sleep(15 * attempt)
    raise RuntimeError("CSV download failed")


def read_csv():
    csv.field_size_limit(1 << 30)
    products, total = [], 0
    with gzip.open(CSV_PATH, "rt", encoding="utf-8", errors="replace", newline="") as f:
        rd = csv.reader(f, delimiter="\t", quoting=csv.QUOTE_NONE)
        hdr = next(rd)
        ix = {h: i for i, h in enumerate(hdr)}
        ict = ix["countries_tags"]
        want = ["code", "product_name", "brands", "quantity", "serving_quantity", "categories_tags", "food_groups_tags"]
        # only the lines that name the country are worth parsing (the export has millions of others)
        for row in csv.reader((line for line in f if "en:poland" in line), delimiter="\t", quoting=csv.QUOTE_NONE):
            total += 1
            if len(row) <= ict or "en:poland" not in row[ict]:
                continue
            if len(row) != len(hdr):
                continue  # malformed line
            p = {k: row[ix[k]] for k in want}
            p["countries_tags"] = [t.strip() for t in row[ict].split(",")]
            p["nutriments"] = {k: row[ix[k]] for k in NUTR if row[ix[k]] != ""}
            products.append(p)
    log("CSV rows naming the country: %d, with en:poland: %d" % (total, len(products)))
    return products, len(products)


def fetch_pages(no_fetch=False, refresh=False):
    os.makedirs(RAW, exist_ok=True)
    page, total_pages, products = 1, None, []
    while True:
        path = os.path.join(RAW, "page_%d.json" % page)
        if os.path.exists(path) and not refresh:
            with open(path, encoding="utf-8") as f:
                d = json.load(f)
        elif no_fetch:
            break
        else:
            log("fetching page %d%s" % (page, "/%d" % total_pages if total_pages else ""))
            d = http_json(BASE % page)
            tmp = path + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(d, f, ensure_ascii=False)
            os.replace(tmp, path)
            time.sleep(DELAY)
        prods = d.get("products") or []
        products.extend(prods)
        count = d.get("count") or 0
        total_pages = -(-count // PAGE_SIZE) if count else total_pages
        if not prods or (total_pages and page >= total_pages):
            break
        page += 1
    return products, (d.get("count") if products else None)


def num(v):
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        x = float(v)
    else:
        try:
            x = float(str(v).strip().replace(",", "."))
        except ValueError:
            return None
    return x if x == x and abs(x) != float("inf") else None


WS = re.compile(r"\s+")
LETTER = re.compile(r"[^\W\d_]", re.U)


def clean_name(p):
    for key in ("product_name_pl", "product_name"):
        n = p.get(key)
        if isinstance(n, str):
            n = WS.sub(" ", html.unescape(n)).strip()
            if len(LETTER.findall(n)) >= 2:
                return n
    return None


def process(products):
    st = Counter()
    seen_codes, seen_keys, rows = set(), set(), []
    for p in products:
        st["fetched"] += 1
        code = str(p.get("code") or "").strip()
        if not code:
            st["reject_no_code"] += 1; continue
        if code in seen_codes:
            st["reject_duplicate_code"] += 1; continue
        if "en:poland" not in (p.get("countries_tags") or []):
            st["reject_not_poland"] += 1; continue
        name = clean_name(p)
        if not name:
            st["reject_no_name"] += 1; continue
        per = (p.get("nutrition_data_per") or "100g").strip().lower()
        if per not in ("100g", "100ml", ""):
            st["reject_not_per_100g"] += 1; continue
        n = p.get("nutriments") or {}
        kcal = num(n.get("energy-kcal_100g"))
        if kcal is None:
            kj = num(n.get("energy-kj_100g"))
            if kj is not None:
                kcal = kj / 4.184
        pr, fa, ca = num(n.get("proteins_100g")), num(n.get("fat_100g")), num(n.get("carbohydrates_100g"))
        if kcal is None or pr is None or fa is None or ca is None:
            st["reject_missing_macros"] += 1; continue
        if not (0 <= pr <= 100 and 0 <= fa <= 100 and 0 <= ca <= 100) or pr + fa + ca > 102 or not (0 <= kcal <= 900):
            st["reject_out_of_range"] += 1; continue
        fib, alc = num(n.get("fiber_100g")), num(n.get("alcohol_100g"))
        computed = 4 * pr + 4 * ca + 9 * fa + (2 * fib if fib and fib > 0 else 0) + (7 * alc if alc and alc > 0 else 0)
        if abs(kcal - computed) > max(25, 0.20 * kcal):
            st["reject_kcal_inconsistent"] += 1; continue
        # All-zero rows (water, zero drinks) satisfy "kcal<=5 & macros<=1" and are kept;
        # any non-plausible zero row (e.g. kcal 0 with real macros) already fails the
        # consistency check above.
        brand = (p.get("brands") or "")
        brand = WS.sub(" ", html.unescape(brand.split(",")[0])).strip() if isinstance(brand, str) else ""
        qty = p.get("quantity") or ""
        qty = WS.sub(" ", html.unescape(qty)).strip() if isinstance(qty, str) else ""
        sv = num(p.get("serving_quantity"))
        serv = (round(sv, 1) if sv != int(sv) else int(sv)) if sv is not None and 0 < sv <= 2000 else None
        kcal_r = int(round(kcal))
        pr_r, fa_r, ca_r = round(pr, 1), round(fa, 1), round(ca, 1)
        key = (name.lower(), brand.lower(), kcal_r, pr_r, fa_r, ca_r)
        if key in seen_keys:
            st["reject_duplicate_content"] += 1; continue
        seen_codes.add(code); seen_keys.add(key)
        rows.append([code, name, brand, qty, kcal_r, pr_r, fa_r, ca_r, serv,
                     food_group(p, name), nut(n.get("saturated-fat_100g")), nut(n.get("sugars_100g")), nut(n.get("salt_100g")), nut(fib)])
        while rows[-1][-1] in (None, "") and len(rows[-1]) > 9:   # short rows: nothing known at the end
            rows[-1].pop()
    st["kept"] = len(rows)
    rows.sort(key=lambda r: (r[1].lower(), r[2].lower()))
    return rows, st


def main():
    no_fetch, refresh = "--no-fetch" in sys.argv, "--refresh" in sys.argv
    if no_fetch and refresh:
        sys.exit("--refresh and --no-fetch exclude each other")
    if "--api" in sys.argv:
        products, api_count = fetch_pages(no_fetch, refresh)
    else:
        if not no_fetch:
            download_csv(refresh)
        products, api_count = read_csv()
    rows, st = process(products)
    out = {
        "generated": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "source": "Open Food Facts (https://world.openfoodfacts.org), ODbL",
        "fields": OUT_FIELDS,
        "rows": rows,
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    stats = dict(st)
    stats["source_count_poland"] = api_count
    stats["source"] = "api" if "--api" in sys.argv else "csv_export"
    stats["generated"] = out["generated"]
    with open(STATS, "w", encoding="utf-8") as f:
        json.dump(stats, f, ensure_ascii=False, indent=1, sort_keys=True)
    log(json.dumps(stats, indent=1, sort_keys=True))
    log("wrote %s (%d bytes)" % (OUT, os.path.getsize(OUT)))


if __name__ == "__main__":
    main()
