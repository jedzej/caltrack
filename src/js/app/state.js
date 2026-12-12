/* ---------- DOM helpers ---------- */
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (x, dec = 0) => Number(x || 0).toLocaleString('pl-PL', { minimumFractionDigits: dec, maximumFractionDigits: dec });
const uuid = () => (crypto && crypto.randomUUID) ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
const todayKey = () => dateKey(new Date());
const DOW = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
const MON = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
function plWpis(n) { if (n === 1) return 'wpis'; const d = n % 10, h = n % 100; return d >= 2 && d <= 4 && (h < 12 || h > 14) ? 'wpisy' : 'wpisów'; }
function longDate(k) { const d = parseKey(k); return DOW[d.getDay()] + ', ' + d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); }
function dayTitle(k) { const t = todayKey(); if (k === t) return 'Dziś'; if (k === addDays(t, -1)) return 'Wczoraj'; if (k === addDays(t, 1)) return 'Jutro'; const d = parseKey(k); return d.getDate() + ' ' + MON[d.getMonth()] + (d.getFullYear() !== parseKey(t).getFullYear() ? ' ' + d.getFullYear() : ''); }

/* ---------- Storage (IndexedDB -> localStorage -> memory) ---------- */
const Store = {
  mode: 'mem', idb: null, mem: {},
  async open() {
    try {
      if (!window.indexedDB) throw new Error('no idb');
      this.idb = await new Promise((res, rej) => {
        let late = false;
        const t = setTimeout(() => { late = true; rej(new Error('idb timeout')); }, 10000);
        const r = indexedDB.open('caltrack', 1);
        r.onupgradeneeded = () => { r.result.createObjectStore('kv'); };
        r.onsuccess = () => { clearTimeout(t); if (late) { try { r.result.close(); } catch (e) { } return; } res(r.result); };
        r.onerror = () => { clearTimeout(t); rej(r.error); };
        r.onblocked = () => { clearTimeout(t); rej(new Error('blocked')); };
      });
      this.mode = 'idb'; return;
    } catch (e) { this.idb = null; }
    try { localStorage.setItem('caltrack:probe', '1'); localStorage.removeItem('caltrack:probe'); this.mode = 'ls'; return; } catch (e) { }
    this.mode = 'mem';
  },
  async get(key) {
    try {
      if (this.mode === 'idb') return await new Promise((res, rej) => { const r = this.idb.transaction('kv', 'readonly').objectStore('kv').get(key); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      if (this.mode === 'ls') { const v = localStorage.getItem('caltrack:' + key); if (!v) return undefined; try { return JSON.parse(v); } catch (e) { return undefined; } }   // corrupt JSON: start fresh, not a read failure
    } catch (e) { console.warn('Store.get', e); throw Object.assign(new Error('odczyt nie powiódł się: ' + (e && e.message || e)), { readFailed: true }); }
    return this.mem[key];
  },
  async set(key, val) {
    if (Demo.on) return;   // demo data: never stored (your own data stays as it was)
    this.mem[key] = val;
    try {
      if (this.mode === 'idb') {
        const copy = JSON.parse(JSON.stringify(val));
        await new Promise((res, rej) => { const tx = this.idb.transaction('kv', 'readwrite'); tx.objectStore('kv').put(copy, key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
      } else if (this.mode === 'ls') localStorage.setItem('caltrack:' + key, JSON.stringify(val));
    } catch (e) { console.warn('Store.set', e); showStorageBanner('Nie udało się zapisać danych w przeglądarce (' + (e && e.name || 'błąd') + '). Zrób eksport, żeby ich nie stracić.'); }
  }
};
function prefGet(k) { try { return localStorage.getItem('caltrack:pref:' + k); } catch (e) { return null; } }
function prefSet(k, v) { try { localStorage.setItem('caltrack:pref:' + k, v); } catch (e) { } }
/* Goal tolerance (per device, localStorage): 'below' = anything up to the goal is fine, or ±2/5/10 % around it. */
const TOL_OPTIONS = [['below', 'Poniżej celu'], ['2', '±2%'], ['5', '±5%'], ['10', '±10%']];
const tolPref = () => { const t = prefGet('tol'); return TOL_OPTIONS.some(o => o[0] === t) ? t : '5'; };
function goalStatus(v, goal) {   // -> 'ok' (green) | 'under' (blue) | 'over' (red) | '' (no goal)
  if (!(goal > 0)) return '';
  const r = v / goal, t = tolPref();
  if (t === 'below') return r <= 1 ? 'ok' : 'over';
  const d = +t / 100;
  return r < 1 - d ? 'under' : r > 1 + d ? 'over' : 'ok';
}
const tolLabel = () => tolPref() === 'below' ? 'do celu' : '±' + tolPref() + '%';

/* ---------- App state ---------- */
let state = defaultState(uuid());
let local = { fileId: null, connected: false, lastSync: 0 };   // device-only, never synced
const ui = { mode: 'eat', view: 'diary', date: todayKey(), prefMeal: null, historyReveal: false, editing: null, product: null, customEditing: null };
const DB = { ready: false, rows: [], normName: [], normFull: [], byCode: new Map(), generated: '', sample: false, error: null };

const mealCfg = () => normMealCfg(state.settings.meals);
function nowMeal() { const d = new Date(); return mealForTime(d.getHours() * 60 + d.getMinutes(), state.settings.meals); }
// Meals shown in pickers: the visible ones, plus the selected one if it is hidden (so an existing entry keeps its meal).
const CLOCK = '<svg class="clk" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
// Clock mark on the current meal (by time of day), only for today.
function mealPickHTML(sel, action, date) {
  const c = mealCfg(), now = date === todayKey() ? nowMeal() : null;
  return MEALS.filter(m => c[m].on || m === sel).map(m => '<button type="button" role="radio" data-action="' + action + '" data-meal="' + m + '" aria-checked="' + (m === sel) + '" aria-label="' + MEAL_LABELS[m] + (m === now ? ' (teraz)' : '') + '"' +
    (m === now ? ' title="Teraz"' : '') + '>' + (m === now ? CLOCK : '') + MEAL_SHORT[m] + '</button>').join('');
}
function saveState() { return Store.set('state', state); }
function saveLocal() { return Store.set('local', local); }
function commit() { saveState(); render(); Sync.schedule(); }
function touchSettings() { state.settings.updatedAt = Date.now(); }

function showStorageBanner(msg) { const b = $('banner-storage'); b.querySelector('.bt').textContent = msg; b.hidden = false; }

