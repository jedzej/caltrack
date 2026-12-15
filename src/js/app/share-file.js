/* ---------- Sharing as PDF ----------
   "Udostępnij jako PDF" (meal, plan, workout): one page with a card for people (drawn on a canvas, no QR code, kept as a JPEG image, so
   Polish letters and the app's fonts need no font embedded) and, for the app, the data as JSON in a stream of its own
   (<< /Type /CalTrack >>, base64 of UTF-8, also linked from the catalog). Chats show the page as the file's preview and keep
   the file as it is (it is sent as a document). "Dodaj → Z pliku" (meal) and the training scanner's "Z pliku PDF" (plan,
   workout) read the data back. */
const PDF_W = 1240;   // card width in px (the page is A4 wide, as tall as the card)
const CARD = { bg: '#ffffff', ink: '#15181a', muted: '#5a625d', hair: '#d9ddd8', accent: '#0a6b4d', soft: '#e3f1ea' };
const cardFont = (w, px, display) => w + ' ' + px + 'px ' + (display ? '"Archivo", "Arial Narrow", Arial, sans-serif' : '"IBM Plex Sans", "Segoe UI", Roboto, Arial, sans-serif');
function fitLine(ctx, text, max) {   // text cut with "…" to max px
  text = String(text || '');
  if (ctx.measureText(text).width <= max) return text;
  let lo = 0, hi = text.length;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ctx.measureText(text.slice(0, m) + '…').width <= max) lo = m; else hi = m - 1; }
  return text.slice(0, lo).trimEnd() + '…';
}
function wrapLines(ctx, text, max, most) {   // words in up to `most` lines, the last one cut with "…"
  const words = String(text || '').split(/\s+/).filter(Boolean), lines = [];
  let cur = '';
  for (let i = 0; i < words.length; i++) {
    const t = cur ? cur + ' ' + words[i] : words[i];
    if (ctx.measureText(t).width <= max || !cur) { cur = t; continue; }
    lines.push(cur); cur = words[i];
    if (lines.length === most - 1) { cur = words.slice(i).join(' '); break; }
  }
  if (cur) lines.push(cur);
  return lines.map((l, i) => i === lines.length - 1 ? fitLine(ctx, l, max) : l);
}
// card = { eyebrow, title, summary, rows: [{ l, sub, r, r2 }], total: { l, r, sub } | null, foot }
function drawCard(card) {
  const W = PDF_W, P = 80, c = document.createElement('canvas'), ctx = c.getContext('2d');
  const font = (w, px, d) => { ctx.font = cardFont(w, px, d); };
  const pass = draw => {
    let y = 0;
    if (draw) { ctx.fillStyle = CARD.bg; ctx.fillRect(0, 0, W, c.height); ctx.fillStyle = CARD.accent; ctx.fillRect(0, 0, W, 18); }
    y = 18 + 64;
    font('800', 26, true); ctx.textBaseline = 'alphabetic';
    if (draw) { ctx.fillStyle = CARD.accent; ctx.letterSpacing = '4px'; ctx.fillText('CALTRACK', P, y); ctx.letterSpacing = '0px'; }
    y += 52;
    font('600', 30); if (draw) { ctx.fillStyle = CARD.muted; ctx.fillText(fitLine(ctx, card.eyebrow.toUpperCase(), W - 2 * P), P, y); }
    font('900', 84, true); if ('fontStretch' in ctx) ctx.fontStretch = 'condensed';
    for (const l of wrapLines(ctx, card.title.toUpperCase(), W - 2 * P, 2)) { y += 92; if (draw) { ctx.fillStyle = CARD.ink; ctx.fillText(l, P, y); } }
    if ('fontStretch' in ctx) ctx.fontStretch = 'normal';
    y += 56; font('500', 32); if (draw) { ctx.fillStyle = CARD.muted; ctx.fillText(fitLine(ctx, card.summary, W - 2 * P), P, y); }
    y += 34; if (draw) { ctx.fillStyle = CARD.ink; ctx.fillRect(P, y, W - 2 * P, 5); }
    y += 5;
    for (const r of card.rows) {
      const top = y, two = !!(r.sub || r.r2);
      font('600', 38); const rw = Math.max(ctx.measureText(r.r || '').width, (font('400', 30), ctx.measureText(r.r2 || '').width));
      const lmax = W - 2 * P - (rw ? rw + 40 : 0);
      y = top + 58;
      if (draw) { font('600', 38); ctx.fillStyle = CARD.ink; ctx.fillText(fitLine(ctx, r.l, lmax), P, y); if (r.r) { ctx.textAlign = 'right'; ctx.fillText(r.r, W - P, y); ctx.textAlign = 'left'; } }
      if (two) {
        y += 44;
        if (draw) { font('400', 30); ctx.fillStyle = CARD.muted; if (r.sub) ctx.fillText(fitLine(ctx, r.sub, lmax), P, y); if (r.r2) { ctx.textAlign = 'right'; ctx.fillText(r.r2, W - P, y); ctx.textAlign = 'left'; } }
      }
      y += 28; if (draw) { ctx.fillStyle = CARD.hair; ctx.fillRect(P, y, W - 2 * P, 2); }
      y += 2;
    }
    if (card.total) {
      y += 24; const h = 150;
      if (draw) {
        ctx.fillStyle = CARD.soft; ctx.fillRect(P, y, W - 2 * P, h);
        font('700', 34); ctx.fillStyle = CARD.ink; ctx.fillText(card.total.l, P + 36, y + 64);
        font('900', 60, true); ctx.fillStyle = CARD.accent; ctx.textAlign = 'right'; ctx.fillText(card.total.r, W - P - 36, y + 72); ctx.textAlign = 'left';
        font('500', 30); ctx.fillStyle = CARD.muted; ctx.fillText(fitLine(ctx, card.total.sub, W - 2 * P - 72), P + 36, y + 120);
      }
      y += h;
    }
    // the foot: where to add it
    y += 64;
    if (draw) { ctx.fillStyle = CARD.hair; ctx.fillRect(P, y - 32, W - 2 * P, 2); }
    font('600', 32); const fl = wrapLines(ctx, card.foot, W - 2 * P, 3);
    fl.forEach((l, i) => { if (draw) { ctx.fillStyle = CARD.ink; ctx.fillText(l, P, y + 40 + i * 46); } });
    y += 40 + (fl.length - 1) * 46 + 72;
    return y;
  };
  c.width = W; c.height = 10; const h = pass(false);
  c.height = Math.ceil(h); pass(true);
  return c;
}
const ascii = s => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xff; return b; };
const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
const pdfText = t => { t = String(t); let h = 'FEFF'; for (let i = 0; i < t.length; i++) h += t.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase(); return '<' + h + '>'; };   // UTF-16BE text string
// A PDF of JPEG pages (pages: [{ jpeg: Uint8Array, w, h }], each A4 wide, as tall as its image), data (an object, or bytes
// already encoded) as base64 in a << /Type /CalTrack >> stream (zip: 'gzip' when the bytes are gzipped, see packPdfData);
// data null: no such stream (object 3 is then an empty dictionary).
function buildPdf(pages, data, title) {
  const pw = 595.28, parts = [], offs = [], n = pages.length;
  let pos = 0;
  const put = b => { parts.push(b); pos += b.length; };
  const obj = (id, dict, stream) => {
    offs[id] = pos;
    if (!stream) { put(ascii(id + ' 0 obj\n' + dict + '\nendobj\n')); return; }
    put(ascii(id + ' 0 obj\n' + dict.replace('%LEN%', stream.length) + '\nstream\n')); put(stream); put(ascii('\nendstream\nendobj\n'));
  };
  put(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));   // %PDF-1.4, then a binary comment
  // 1 catalog, 2 pages, 3 data, 4 info, then per page: page, image, content
  const pageId = i => 5 + i * 3, raw = data instanceof Uint8Array ? data : new TextEncoder().encode(JSON.stringify(data));
  obj(1, '<< /Type /Catalog /Pages 2 0 R' + (data != null ? ' /CalTrack 3 0 R' : '') + ' >>');
  obj(2, '<< /Type /Pages /Kids [' + pages.map((_, i) => pageId(i) + ' 0 R').join(' ') + '] /Count ' + n + ' >>');
  if (data != null) obj(3, '<< /Type /CalTrack' + (data.zip ? ' /Zip /' + data.zip : '') + ' /Length %LEN% >>', ascii(b64(raw))); else obj(3, '<< >>');
  obj(4, '<< /Title ' + pdfText(title) + ' /Creator (CalTrack) /Producer (CalTrack) >>');
  pages.forEach((pg, i) => {
    const id = pageId(i), ph = Math.round(pw * pg.h / pg.w * 100) / 100;
    obj(id, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pw + ' ' + ph + '] /Resources << /XObject << /Im0 ' + (id + 1) + ' 0 R >> >> /Contents ' + (id + 2) + ' 0 R >>');
    obj(id + 1, '<< /Type /XObject /Subtype /Image /Width ' + pg.w + ' /Height ' + pg.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length %LEN% >>', pg.jpeg);
    obj(id + 2, '<< /Length %LEN% >>', ascii('q ' + pw + ' 0 0 ' + ph + ' 0 0 cm /Im0 Do Q'));
  });
  const size = pageId(n), xref = pos;
  put(ascii('xref\n0 ' + size + '\n0000000000 65535 f \n' + offs.slice(1, size).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') +
    'trailer\n<< /Size ' + size + ' /Root 1 0 R /Info 4 0 R >>\nstartxref\n' + xref + '\n%%EOF\n'));
  return new Blob(parts, { type: 'application/pdf' });
}
// Big data (a report's export) gzipped when the browser can: Uint8Array with .zip = 'gzip', else the object as it is.
async function packPdfData(o) {
  const raw = new TextEncoder().encode(JSON.stringify(o));
  if (typeof CompressionStream === 'undefined') return o;
  try { const b = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); b.zip = 'gzip'; return b; }
  catch (e) { return o; }
}
const canvasJpeg = c => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('canvas')), 'image/jpeg', 0.9)).then(b => b.arrayBuffer()).then(a => ({ jpeg: new Uint8Array(a), w: c.width, h: c.height }));
// The share screen's PDF (o from showQR) -> Blob
async function sharePdf(o) {
  try { await Promise.race([Promise.all(['900 84px Archivo', '600 38px "IBM Plex Sans"', '400 30px "IBM Plex Sans"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 1500))]); } catch (e) { }
  return buildPdf([await canvasJpeg(drawCard(o.card))], o.json, o.card.title);
}
const shareFileName = o => 'caltrack-' + fold(o.file || o.heading).replace(/[\s%]+/g, '-') + '.pdf';
// Can this browser hand a PDF to the system share sheet? (navigator.share alone is not enough: some take only text and links)
function canShareFiles() {
  try { return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [new File(['%PDF-'], 'a.pdf', { type: 'application/pdf' })] })); }
  catch (e) { return false; }
}
function downloadPdf(pdf, name) {
  try {
    const url = URL.createObjectURL(pdf), a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
    flash('Pobrano plik ' + name + '.');
  } catch (e) { flash('Nie udało się zapisać pliku. Udostępnij kod QR.'); }
}
// "Udostępnij jako PDF": the system share sheet with the file. Without one ("Pobierz PDF"), or when it refuses the file, the
// file is downloaded. The PDF is ready by the time of the tap (made when the screen opens), so both start in the tap itself.
async function shareFile() {
  const s = ui.qrShare; if (!s) return;
  const pdf = s.pdfBlob || await s.pdf;
  if (!pdf) { flash('Nie udało się przygotować PDF. Udostępnij kod QR.'); return; }
  const name = shareFileName(s);
  if (canShareFiles()) {
    try { await navigator.share({ files: [new File([pdf], name, { type: 'application/pdf' })] }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  downloadPdf(pdf, name);
}
// The object in a CalTrack PDF's << /Type /CalTrack >> stream (gunzipped when /Zip /gzip), or null (not a CalTrack PDF).
async function readPdfPayload(f) {
  if (!f || f.size > 60e6) return null;
  const bytes = new Uint8Array(await f.arrayBuffer());
  let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  if (!s.startsWith('%PDF-')) return null;
  const m = /\/Type\s*\/CalTrack\b([^>]*?)\/Length[^]*?stream\r?\n([A-Za-z0-9+/=\r\n]+?)\r?\nendstream/.exec(s);
  if (!m) return null;
  try {
    const raw = atob(m[2].replace(/\s+/g, '')); let b = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) b[i] = raw.charCodeAt(i);
    if (/\/Zip\s*\/gzip/.test(m[1])) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    return JSON.parse(new TextDecoder().decode(b));
  } catch (e) { return null; }
}
const REPORT_HINT = 'To raport CalTracka. Otworzysz go w Ustawienia → Dane → Otwórz plik do podglądu.';
// A PDF from "Udostępnij jako PDF" (a File) -> its data ({ caltrack: 'posilek' | 'plan' | 'trening', … }) or { err }.
async function readSharePdf(f) {
  const notOurs = { err: 'To nie jest plik PDF udostępniony z CalTracka.' }, o = await readPdfPayload(f);
  if (o && o.caltrack === 'raport') return { err: REPORT_HINT };
  return o && o.v === 1 && Array.isArray(o.items) ? o : notOurs;
}
// A meal from the file -> { date, meal, items } or { err }
function mealFromFile(o) {
  if (o.caltrack === 'plan' || o.caltrack === 'trening') return { err: 'To plik z ' + (o.caltrack === 'plan' ? 'planem treningowym' : 'treningiem') + '. Dodasz go w Ćwicz → ' + (o.caltrack === 'plan' ? 'Plany → Importuj plan' : 'Trening → Skanuj, żeby dołączyć') + ' → Z pliku PDF.' };
  if (o.caltrack !== 'posilek') return { err: 'To nie jest plik PDF udostępniony z CalTracka.' };
  const items = o.items.map(r => r && typeof r === 'object' ? shareItem({ ...r, kcal: r.per100g && r.per100g.kcal, p: r.per100g && r.per100g.protein, f: r.per100g && r.per100g.fat, c: r.per100g && r.per100g.carbs }) : null).filter(Boolean).slice(0, 100);
  if (!items.length) return { err: 'W tym pliku nie ma pozycji do dodania.' };
  return { date: typeof o.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : null, meal: MEALS.includes(o.meal) ? o.meal : null, items };
}
// A plan or workout from the file -> { kind: 'plan' | 'wk', d: { name, items } } or { err }
function fitFromFile(o) {
  if (o.caltrack === 'posilek') return { err: 'To plik z posiłkiem. Dodasz go w Dzienniku: Dodaj → Z pliku.' };
  const kind = o.caltrack === 'plan' ? 'plan' : o.caltrack === 'trening' ? 'wk' : null;
  if (!kind) return { err: 'To nie jest plik PDF udostępniony z CalTracka.' };
  try { return { kind, d: fitFromRows({ v: 1, t: kind, n: o.name, i: fitFileRows(o.items) }, kind) }; }
  catch (e) { return { err: 'W tym pliku nie ma ćwiczeń do dodania.' }; }
}
