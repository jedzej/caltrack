#!/usr/bin/env python3
"""Build CalTrack: assemble src/index.html (its /*@include path*/ lines replaced by the files under src/)
and embed the product DB (gzip + base64).

Outputs:
  dist/caltrack.html           standalone HTML document (also copied to dist/index.html for GitHub Pages)
  dist/caltrack-artifact.html  fragment for claude.ai artifacts (no doctype/html/head/body)
"""
import base64
import datetime
import subprocess
import gzip
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
INDEX = SRC / "index.html"
INCLUDE = re.compile(r"^/\*@include (\S+)\*/\n", re.M)
DATA = ROOT / "data" / "products_pl.json"
SAMPLE = ROOT / "data" / "sample.json"
DIST = ROOT / "dist"
PLACEHOLDER = "__PRODUCT_DB__"
BASIC = ROOT / "data" / "basic_pl.json"
BASIC_PLACEHOLDER = "/*__BASIC_DB__*/null"
RESTAURANT = ROOT / "data" / "restaurants_pl.json"
RESTAURANT_PLACEHOLDER = "/*__RESTAURANT_DB__*/null"
LIMIT = 15 * 1024 * 1024


def load_db():
    src = DATA
    if not DATA.exists():
        print(f"UWAGA: brak {DATA.relative_to(ROOT)}, używam danych przykładowych {SAMPLE.relative_to(ROOT)}", file=sys.stderr)
        src = SAMPLE
    raw = src.read_text(encoding="utf-8")
    db = json.loads(raw)
    for key in ("fields", "rows"):
        if key not in db:
            sys.exit(f"Błąd: {src} nie zawiera pola '{key}'")
    expected = ["code", "name", "brand", "qty", "kcal", "p", "f", "c", "serv"]
    if db["fields"][:9] != expected:   # then g, sat, sug, salt, fib for the diets (Analizy → Dieta)
        sys.exit(f"Błąd: fields = {db['fields']}, oczekiwano {expected}")
    compact = json.dumps(db, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return src, db, compact


def assemble() -> str:
    """src/index.html with every line `/*@include path*/` replaced by that file (path relative to src/), in place."""
    def include(m):
        path = SRC / m.group(1)
        if not path.is_file():
            sys.exit(f"Błąd: brak pliku {path.relative_to(ROOT)} (include w {INDEX.relative_to(ROOT)})")
        text = path.read_text(encoding="utf-8")
        return text if text.endswith("\n") else text + "\n"
    return INCLUDE.sub(include, INDEX.read_text(encoding="utf-8"))


def extract_fragment(html: str) -> str:
    try:
        head = html.split("<!--FRAGMENT-START-->", 1)[1].split("<!--HEAD-END-->", 1)[0]
        body = html.split("<!--BODY-START-->", 1)[1].split("<!--FRAGMENT-END-->", 1)[0]
    except IndexError:
        sys.exit("Błąd: szablon nie zawiera znaczników FRAGMENT-START/HEAD-END/BODY-START/FRAGMENT-END")
    return head.strip() + "\n" + body.strip() + "\n"


def main():
    template = assemble()
    count = template.count(PLACEHOLDER)
    if count != 1:
        sys.exit(f"Błąd: placeholder {PLACEHOLDER} występuje {count} razy (oczekiwano 1)")
    src, db, compact = load_db()
    gz = gzip.compress(compact, compresslevel=9, mtime=0)
    b64 = base64.b64encode(gz).decode("ascii")
    basic_raw = json.loads(BASIC.read_text(encoding="utf-8")) if BASIC.exists() else {"fields": [], "rows": []}
    if template.count(BASIC_PLACEHOLDER) != 1:
        sys.exit(f"Błąd: placeholder {BASIC_PLACEHOLDER} musi wystąpić dokładnie raz")
    basic_js = json.dumps(basic_raw, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    rest_raw = json.loads(RESTAURANT.read_text(encoding="utf-8")) if RESTAURANT.exists() else {"fields": [], "rows": []}
    if template.count(RESTAURANT_PLACEHOLDER) != 1:
        sys.exit(f"Błąd: placeholder {RESTAURANT_PLACEHOLDER} musi wystąpić dokładnie raz")
    rest_js = json.dumps(rest_raw, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    try:
        rev = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
        if subprocess.run(["git", "status", "--porcelain", "--", "src", "data/basic_pl.json", "data/restaurants_pl.json", "build.py"], cwd=ROOT, capture_output=True, text=True).stdout.strip():
            rev += "+zmiany"
    except Exception:
        rev = ""
    build_info = json.dumps({"time": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), "rev": rev})
    if template.count("/*__BUILD_INFO__*/null") != 1:
        sys.exit("Błąd: brak placeholdera /*__BUILD_INFO__*/null")
    full = template.replace(PLACEHOLDER, b64).replace(BASIC_PLACEHOLDER, basic_js).replace(RESTAURANT_PLACEHOLDER, rest_js).replace("/*__BUILD_INFO__*/null", build_info)
    print(f"Wersja: {build_info}")
    print(f"Produkty podstawowe: {len(basic_raw['rows'])} ({len(basic_js)/1024:.0f} KB)")
    print(f"Dania z restauracji: {len(rest_raw['rows'])} ({len(rest_js)/1024:.0f} KB)")
    fragment = extract_fragment(full)
    full_clean = full
    for marker in ("<!--FRAGMENT-START-->\n", "<!--HEAD-END-->\n", "<!--BODY-START-->\n", "<!--FRAGMENT-END-->\n"):
        full_clean = full_clean.replace(marker, "")

    DIST.mkdir(exist_ok=True)
    outs = {DIST / "caltrack.html": full_clean, DIST / "index.html": full_clean, DIST / "caltrack-artifact.html": fragment}
    print(f"Baza: {src.relative_to(ROOT)} · {len(db['rows'])} produktów · JSON {len(compact)/1024:.0f} KB → gzip {len(gz)/1024:.0f} KB → base64 {len(b64)/1024:.0f} KB")
    ok = True
    for path, text in outs.items():
        data = text.encode("utf-8")
        path.write_bytes(data)
        size = len(data)
        flag = "OK" if size < LIMIT else "ZA DUŻY (>15 MB)"
        ok &= size < LIMIT
        print(f"  {path.relative_to(ROOT)}: {size/1024/1024:.2f} MB ({size/1024:.0f} KB)  {flag}")
    if not ok:
        sys.exit(1)
    write_pwa(full_clean)


def write_pwa(html: str):
    """Manifest, service worker and icons next to dist/caltrack.html (installable PWA, works offline)."""
    import hashlib
    version = hashlib.sha256(html.encode("utf-8")).hexdigest()[:12]
    manifest = {
        "name": "CalTrack", "short_name": "CalTrack", "lang": "pl",
        "description": "Licznik kalorii z bazą polskich produktów (Open Food Facts).",
        "start_url": "./caltrack.html", "scope": "./", "id": "./caltrack.html",
        "display": "standalone", "orientation": "portrait",
        "background_color": "#0e1112", "theme_color": "#15181a",
        "icons": [
            {"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
            {"src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
            {"src": "icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
        ],
    }
    (DIST / "manifest.webmanifest").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    sw = SW_TEMPLATE.replace("__VERSION__", version)
    (DIST / "sw.js").write_text(sw, encoding="utf-8")
    make_icons(DIST / "icons")
    print(f"  PWA: manifest.webmanifest, sw.js (wersja {version}), icons/")


SW_TEMPLATE = """// CalTrack service worker: cache the app shell for offline use; updates via the (tiny) worker file itself.
const CACHE = 'caltrack-__VERSION__';
const SHELL = ['./caltrack.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', e => {
  // cache: 'reload' skips the browser HTTP cache (GitHub Pages allows 10 min), so a new version installs its own files
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('caltrack-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // Google, CDN: straight to network
  if (req.mode === 'navigate') {
    // cache first: the app opens instantly (and offline). New versions come through the light update check instead:
    // the page calls registration.update(), which fetches only this small file; its CACHE name is a hash of the app,
    // so any change installs a new worker, which downloads the new app once and takes over (the page then reloads).
    e.respondWith(caches.match('./caltrack.html').then(hit => hit || fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put('./caltrack.html', copy)); return r; })));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
"""


def make_icons(folder: Path):
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        print("  UWAGA: brak Pillow (pip install pillow), ikony PWA nie zostały wygenerowane", file=sys.stderr)
        return
    folder.mkdir(exist_ok=True)
    ink, green, paper = (21, 24, 26), (63, 200, 147), (238, 240, 236)

    def draw(size, safe):
        s = 4 * size  # supersample
        im = Image.new("RGB", (s, s), ink)
        d = ImageDraw.Draw(im)
        pad = s * (0.5 - safe / 2)          # content box inside the safe zone
        w = s - 2 * pad
        # nutrition-label rules
        d.rectangle([pad, pad + w * 0.10, pad + w, pad + w * 0.17], fill=paper)
        d.rectangle([pad, pad + w * 0.27, pad + w, pad + w * 0.30], fill=paper)
        # progress bars (B, T, W)
        for i, frac in enumerate((0.92, 0.66, 0.80)):
            y = pad + w * (0.42 + i * 0.19)
            d.rectangle([pad, y, pad + w, y + w * 0.10], fill=(44, 50, 52))
            d.rectangle([pad, y, pad + w * frac, y + w * 0.10], fill=green)
        return im.resize((size, size), Image.LANCZOS)

    draw(192, 0.72).save(folder / "icon-192.png")
    draw(512, 0.72).save(folder / "icon-512.png")
    draw(512, 0.56).save(folder / "icon-maskable-512.png")
    draw(180, 0.70).save(folder / "apple-touch-icon.png")


if __name__ == "__main__":
    main()
