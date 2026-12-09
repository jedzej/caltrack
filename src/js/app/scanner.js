/* ---------- Barcode scanner ---------- */
const ZXING_URL = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
const ZBAR_URL = 'https://cdn.jsdelivr.net/npm/@undecaf/zbar-wasm@0.11.0/dist/inlined/index.js';
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);   // iPadOS reports a Mac
function lookupCode(raw) {
  const c = String(raw || '').replace(/\D/g, '');
  if (!c) return null;
  const cands = [c, c.replace(/^0+/, ''), '0' + c, c.padStart(13, '0'), c.padStart(8, '0')];
  for (const k of cands) if (DB.byCode.has(k)) return DB.byCode.get(k);
  return null;
}
// EAN-8/12/13/UPC check digit, so a misread is never accepted
function validCode(c) {
  if (!/^\d{8}$|^\d{12,14}$/.test(c)) return false;
  const d = c.split('').map(Number), chk = d.pop();
  let s = 0; d.reverse().forEach((x, i) => { s += x * (i % 2 === 0 ? 3 : 1); });
  return (10 - s % 10) % 10 === chk;
}
function loadScript(url, globalName, label) {
  if (window[globalName]) return Promise.resolve(window[globalName]);
  loadScript.p = loadScript.p || {};
  if (loadScript.p[url]) return loadScript.p[url];
  return loadScript.p[url] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = url; s.async = true;
    const to = setTimeout(() => rej(new Error('Przekroczono czas ładowania: ' + label)), 20000);
    s.onload = () => { clearTimeout(to); window[globalName] ? res(window[globalName]) : rej(new Error(label + ' załadował się niepoprawnie.')); };
    s.onerror = () => { clearTimeout(to); rej(new Error('Nie udało się pobrać: ' + label + ' (potrzebny internet).')); };
    (document.head || document.body).appendChild(s);
  }).catch(e => { delete loadScript.p[url]; throw e; });
}
const Scanner = {
  stream: null, timer: null, found: false, engine: null, canvas: null,
  msg(text, cls) { const m = $('scan-msg'); m.className = 'msg' + (cls ? ' ' + cls : ''); m.textContent = text || ''; },
  async nativeDetector() {
    if (!('BarcodeDetector' in window)) return null;
    try {
      const sup = await BarcodeDetector.getSupportedFormats();
      const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'qr_code'].filter(f => sup.includes(f));
      return formats.length ? new BarcodeDetector({ formats }) : null;
    } catch (e) { return null; }
  },
  // Returns {name, decode(canvas) -> Promise<string|null>}; native > ZBar (wasm) > ZXing
  async getEngine() {
    if (this.engine) return this.engine;
    const det = await this.nativeDetector();
    if (det) return this.engine = { name: 'wbudowany', decode: async (cv) => { const r = await det.detect(cv); return r && r[0] ? r[0].rawValue : null; } };
    try {
      const Z = await loadScript(ZBAR_URL, 'zbarWasm', 'czytnik ZBar');
      await Z.getInstance();
      return this.engine = { name: 'ZBar', decode: async (cv) => {
        const img = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height);
        const syms = await Z.scanImageData(img);
        for (const s of syms || []) { const v = s.decode(); if (v) return v; }
        return null;
      } };
    } catch (e) { console.warn('zbar', e); }
    const X = await loadScript(ZXING_URL, 'ZXing', 'czytnik ZXing');
    const hints = new Map(), F = X.BarcodeFormat;
    hints.set(X.DecodeHintType.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.QR_CODE]);
    hints.set(X.DecodeHintType.TRY_HARDER, true);
    const reader = new X.MultiFormatReader(); reader.setHints(hints);
    return this.engine = { name: 'ZXing', decode: async (cv) => {
      try { return reader.decode(new X.BinaryBitmap(new X.HybridBinarizer(new X.HTMLCanvasElementLuminanceSource(cv)))).getText(); }
      catch (e) { return null; } finally { try { reader.reset(); } catch (e) { } }
    } };
  },
  // Draw the centre band of the frame (where the green box is) to a small canvas.
  grab(src, sw, sh, full) {
    const cw = full ? sw : sw * 0.86, ch = full ? sh : sh * 0.5;
    const sx = (sw - cw) / 2, sy = (sh - ch) / 2;
    const scale = Math.min(1, 1100 / cw);
    const cv = this.canvas || (this.canvas = document.createElement('canvas'));
    cv.width = Math.round(cw * scale); cv.height = Math.round(ch * scale);
    cv.getContext('2d', { willReadFrequently: true }).drawImage(src, sx, sy, cw, ch, 0, 0, cv.width, cv.height);
    return cv;
  },
  accept(code) {
    const c = String(code || '').trim();
    if (!c) return false;
    if (/^\d+$/.test(c) && [8, 12, 13].includes(c.length) && !validCode(c)) return false;
    if (this.ctx === 'fit' && !FIT_LINK_RE.test(c)) { this.wrong = true; this.msg('To nie jest kod CalTracka z treningiem ani planem. Pokaż kod z ekranu „Udostępnij”.', 'err'); return false; }
    this.hit(c); return true;
  },
  ctx: 'add',   // 'add': inside the add popup ("Skanuj kod"); 'fit': the training scanner (shared plan / workout QR codes)
  isOpen() { return this.ctx === 'fit' ? $('dlg-fscan').open : !!($('dlg-multi').open && ui.multi && ui.multi.mode === 'scan'); },
  async open(ctx) {
    this.stop();
    this.ctx = ctx || 'add';
    $(this.ctx === 'fit' ? 'fs-pane' : 'dm-scan-pane').appendChild($('scan-body'));
    // iOS opens the keyboard only for a focus set inside a tap, and a scan result comes with none. Focused here, inside the tap
    // on "Skanuj", a field without a keyboard (inputmode none) holds the focus; the amount field then takes it over after the
    // scan (openEntryDialog) and iOS shows the keyboard, as when the dialog is opened by a tap.
    if (this.ctx === 'add' && IOS) try { $('scan-kb').focus({ preventScroll: true }); } catch (e) { }
    this.found = false; this.wrong = false; this.msg('');
    $('scan-view').hidden = true;
    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.msg('Podgląd z kamery działa tylko przez https:// lub na localhost. Zrób zdjęcie kodu przyciskiem poniżej.');
      return;
    }
    this.msg('Uruchamiam kamerę…');
    const video = $('scan-video');
    try {
      const [engine, stream] = await Promise.all([
        this.getEngine(),
        navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      ]);
      this.stream = stream;
      if (!this.isOpen()) { this.stop(); return; }
      const track = stream.getVideoTracks()[0];
      try { await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) { }
      video.srcObject = stream; video.setAttribute('playsinline', ''); video.muted = true;
      await video.play();
      $('scan-view').hidden = false;
      this.msg(this.ctx === 'fit' ? 'Szukam kodu… Pokaż aparatowi kod QR z ekranu drugiej osoby (Udostępnij przy treningu albo planie).' : 'Skanuj kod z etykiety produktu albo udostępniony posiłek');
      const loop = async () => {
        if (!this.stream || this.found) return;
        if (video.readyState >= 2 && video.videoWidth) {
          this.n = (this.n || 0) + 1;   // every other frame the whole picture: a QR code shown on a phone is square
          try { const v = await engine.decode(this.grab(video, video.videoWidth, video.videoHeight, this.n % 2 === 0)); if (v && this.accept(v)) return; } catch (e) { console.warn('decode', e); }
        }
        this.timer = setTimeout(loop, 90);
      };
      loop();
    } catch (e) {
      this.stop(); $('scan-view').hidden = true;
      const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      this.msg((denied ? 'Brak zgody na użycie kamery. Zezwól na kamerę w ustawieniach przeglądarki.' : 'Nie udało się uruchomić skanera (' + (e && (e.message || e.name) || 'błąd') + ').') + ' Możesz też zrobić zdjęcie kodu.', 'err');
    }
  },
  stop() {
    clearTimeout(this.timer); this.timer = null;
    if (this.stream) { for (const tr of this.stream.getTracks()) tr.stop(); this.stream = null; }
    const v = $('scan-video'); try { v.pause(); v.srcObject = null; } catch (e) { }
  },
  hit(code) {
    if (this.found) return; this.found = true;
    try { navigator.vibrate && navigator.vibrate(60); } catch (e) { }
    this.stop();
    if (this.ctx === 'fit') scannedFit(code); else scannedInPopup(code);
  },
  async photo(file) {
    if (!file) return;
    this.wrong = false; this.msg('Odczytuję kod ze zdjęcia…');
    try {
      const engine = await this.getEngine();
      const bmp = await createImageBitmap(file);
      // try the centre band first, then the whole photo, scaled down
      for (const full of [false, true]) {
        const v = await engine.decode(this.grab(bmp, bmp.width, bmp.height, full));
        if (v && this.accept(v)) return;
      }
      if (this.wrong) return;
      this.msg('Nie znaleziono kodu na zdjęciu. Zrób zdjęcie z bliska, ostre, z całym kodem w kadrze.', 'err');
    } catch (e) { this.msg('Nie udało się odczytać zdjęcia: ' + (e.message || e), 'err'); }
  }
};
// Scanned product is accepted at once: default amount = last amount used for it, else serving, else 100 g.
function quickAdd(p) {   // (unused since scans open the entry dialog; kept for reference)
  const prev = liveEntries(state).filter(e => e.code && e.code === p.code).sort((a, b) => b.createdAt - a.createdAt)[0];
  const grams = prev ? prev.grams : (p.serv || 100);
  const meal = ui.prefMeal || nowMeal(), now = Date.now();
  const e = { id: uuid(), date: ui.date, meal, code: p.code || null, customId: p.customId || null, name: p.name, brand: p.brand || '', grams,
    per100: { kcal: num(p.kcal, 0), p: num(p.p, 0), f: num(p.f, 0), c: num(p.c, 0) }, createdAt: now, updatedAt: now, deleted: false };
  state.entries.push(e);
  ui.prefMeal = meal; $('search').value = '';
  commit();
  showToast(e);
}
let toastTimer = null;
function showToast(e) {
  ui.toastId = e.id; ui.undoFn = null;
  $('toast-text').textContent = 'Dodano: ' + e.name + ' · ' + qtyLabel(e) + (blind() ? '' : ' · ' + fmt(entryNutrition(e).kcal) + ' kcal') + ' → ' + MEAL_LABELS[e.meal].toLowerCase();
  $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 7000);
}
