/* ---------- Ustawienia → Analiza AI ----------
   1. what to share (checkboxes, device prefs) and the date range; 2. what to analyse: a direction (a short line on top, its
   points under it while it is chosen), a saved prompt (synced in settings.aiPrompts) or your own prompt (can be saved under a name).
   "Udostępnij do czatu z AI" hands the Markdown file (aiReport) to the system share sheet; "Kopiuj" / "Pobierz" as fallbacks. */
const AI_DEF_SCOPES = { meals: true, weights: true, goals: true, workouts: true, plans: false };
function aiScopes() {
  let s = null; try { s = JSON.parse(prefGet('ai:scopes') || 'null'); } catch (e) { }
  const o = {}; for (const k of AI_SCOPE_KEYS) o[k] = s && typeof s[k] === 'boolean' ? s[k] : AI_DEF_SCOPES[k];
  return o;
}
const aiSaved = () => (state.settings.aiPrompts || []);
function aiChoice() {   // 'd:<direction>' | 'p:<saved prompt id>' | 'own'
  const c = prefGet('ai:dir') || 'd:' + AI_DIRS[0].id;
  if (c.startsWith('d:') && AI_DIRS.some(d => 'd:' + d.id === c)) return c;
  if (c.startsWith('p:') && aiSaved().some(p => 'p:' + p.id === c)) return c;
  return c === 'own' ? c : 'd:' + AI_DIRS[0].id;
}
const AI_SCOPE_SHORT = { meals: 'posiłki', weights: 'waga', goals: 'cele', workouts: 'treningi', plans: 'plany' };
// The task for the file: { title, text } or { err }
function aiTask() {
  const c = aiChoice();
  if (c.startsWith('d:')) { const d = AI_DIRS.find(x => 'd:' + x.id === c); return { title: d.title, text: d.short + '\n\n' + d.points.map((p, i) => (i + 1) + '. ' + p).join('\n') }; }
  if (c.startsWith('p:')) { const p = aiSaved().find(x => 'p:' + x.id === c); return { title: p.name, text: p.text }; }
  const t = $('ai-text').value.trim();
  return t ? { title: 'Moje pytanie', text: t.slice(0, AI_TASK_MAX) } : { err: 'Wpisz swój prompt albo wybierz kierunek analizy.' };
}
function aiBuild() {
  const r = getRange('aiRange', 28), sc = aiScopes(), task = aiTask();
  if (task.err) return { err: task.err };
  if (!AI_SCOPE_KEYS.some(k => sc[k])) return { err: 'Zaznacz, które dane udostępnić.' };
  return { ...aiReport(state, { from: r.from, to: r.to, scopes: sc, task, today: todayKey(), bandOrder: fitPref('bands') }), name: 'caltrack-analiza-' + r.from + '_' + r.to + '.md' };
}
// What the direction needs; a warning when some of it is not shared (nothing is checked for you).
function aiNeedsHTML(d, sc) {
  const miss = d.needs.filter(k => !sc[k]), label = k => '„' + AI_SCOPES.find(s => s[0] === k)[1] + '”';
  return miss.length ? '<div class="ai-warn" role="note"><b>Brakuje danych do tej analizy:</b> ' + miss.map(label).join(', ') + '. Zaznacz je wyżej w „Dane do udostępnienia”, inaczej analiza będzie niepełna.</div>'
    : '<div class="muted small">Potrzebne dane: ' + d.needs.map(k => AI_SCOPE_SHORT[k]).join(', ') + '.</div>';
}
let aiHtml = { scopes: '', dirs: '' };   // re-render only on change: keeps an armed "Usuń"
function renderAi() {
  if (ui.view !== 'analytics' || ui.anTab !== 'ai') return;
  const sc = aiScopes(), c = aiChoice();
  const sh = AI_SCOPES.map(([k, l, d]) => '<label class="ai-scope"><input type="checkbox" data-ai-scope="' + k + '"' + (sc[k] ? ' checked' : '') + '><span><b>' + l + '</b><small>' + d + '</small></span></label>').join('');
  if (sh !== aiHtml.scopes) { $('ai-scopes').innerHTML = sh; aiHtml.scopes = sh; }
  renderRange($('ai-range'), 'aiRange', 28);
  const card = (id, title, short, body, cls) => '<div class="ai-dir' + (cls || '') + (c === id ? ' on' : '') + '"><button type="button" role="radio" aria-checked="' + (c === id) + '" data-action="ai-dir" data-id="' + esc(id) + '"><i aria-hidden="true"></i><span><b>' + esc(title) + '</b><small>' + esc(short) + '</small></span></button>' +
    (body && c === id ? '<div class="ai-more">' + body + '</div>' : '') + '</div>';   // the points only under the chosen one
  const dh = AI_DIRS.map(d => card('d:' + d.id, d.title, d.short, '<ol>' + d.points.map(p => '<li>' + esc(p) + '</li>').join('') + '</ol>' + aiNeedsHTML(d, sc))).join('') +
    aiSaved().map(p => card('p:' + p.id, p.name, p.text.length > 90 ? p.text.slice(0, 88).trimEnd() + '…' : p.text, '<p class="ai-ptext">' + esc(p.text) + '</p><div class="row"><button type="button" class="btn sm" data-action="ai-edit" data-id="' + esc(p.id) + '">Edytuj</button><button type="button" class="btn sm danger" data-action="ai-del" data-id="' + esc(p.id) + '" data-arm-label="Usunąć?">Usuń</button></div>', ' saved')).join('') +
    card('own', 'Własny prompt', 'Napisz, o co chcesz zapytać; możesz go zapisać na później.', '', ' own');
  if (dh !== aiHtml.dirs) { $('ai-dirs').innerHTML = dh; aiHtml.dirs = dh; }
  $('ai-own').hidden = c !== 'own';
  if (document.activeElement !== $('ai-text') && !$('ai-text').value) $('ai-text').value = prefGet('ai:own') || '';
  const b = aiBuild(), n = b.counts;
  $('ai-count').textContent = b.err ? b.err : 'W zakresie: ' + [sc.meals && n.mealDays + ' dni z posiłkami (' + n.entries + ' ' + plWpis(n.entries) + ')', sc.weights && n.weights + ' ważeń', sc.workouts && n.workouts + ' treningów', sc.plans && n.plans + ' planów'].filter(Boolean).join(', ') +
    '. Plik: ok. ' + fmt(Math.max(1, Math.round(b.md.length / 1000))) + ' tys. znaków (≈ ' + fmt(Math.max(1, Math.round(b.md.length / 3500))) + ' tys. tokenów).';
}
function aiMsg(text, ok) { const m = $('ai-msg'); m.className = 'msg' + (ok ? ' ok' : text ? ' err' : ''); m.textContent = text || ''; }
async function aiShare() {
  const b = aiBuild(); if (b.err) { aiMsg(b.err); return; }
  const text = 'Przeanalizuj moje dane z CalTracka z załączonego pliku. Kontekst, zadanie i dane są w pliku.';
  for (const type of ['text/markdown', 'text/plain']) {
    const f = new File([b.md], type === 'text/plain' ? b.name.replace(/\.md$/, '.txt') : b.name, { type });
    let ok = false; try { ok = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { }
    if (!ok) continue;
    try { await navigator.share({ files: [f], title: 'CalTrack: dane do analizy', text }); aiMsg(''); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  aiDownload(b, 'Ta przeglądarka nie udostępnia plików, więc pobrano ' + b.name + '. Dołącz go w czacie z AI.');
}
function aiDownload(b, note) {
  b = b || aiBuild(); if (b.err) { aiMsg(b.err); return; }
  if (download(b.name, b.md, 'text/markdown;charset=utf-8')) aiMsg(note || 'Pobrano ' + b.name + '.', true); else aiMsg('Nie udało się zapisać pliku. Skopiuj go do schowka.');
}
function aiCopy() {
  const b = aiBuild(); if (b.err) { aiMsg(b.err); return; }
  const done = () => aiMsg('Skopiowano. Wklej w czacie z AI.', true);
  try { navigator.clipboard.writeText(b.md).then(done, () => aiMsg('Nie udało się skopiować. Pobierz plik.')); } catch (e) { aiMsg('Nie udało się skopiować. Pobierz plik.'); }
}
function aiSave() {
  const text = $('ai-text').value.trim(), name = $('ai-name').value.trim().slice(0, 60), m = $('ai-own-msg');
  m.className = 'msg err';
  if (!text) { m.textContent = 'Najpierw wpisz prompt.'; return; }
  if (!name) { m.textContent = 'Podaj nazwę, pod którą go zapisać.'; $('ai-name').focus(); return; }
  const list = aiSaved().slice(), same = list.find(p => p.name.toLowerCase() === name.toLowerCase());
  if (same) { same.text = text.slice(0, AI_TASK_MAX); same.name = name; } else list.push({ id: uuid(), name, text: text.slice(0, AI_TASK_MAX) });
  state.settings.aiPrompts = normAiPrompts(list); touchSettings();
  const id = (same || list[list.length - 1]).id;
  prefSet('ai:dir', 'p:' + id); $('ai-text').value = ''; $('ai-name').value = ''; prefSet('ai:own', '');
  m.className = 'msg'; m.textContent = '';
  aiMsg(same ? 'Zaktualizowano prompt „' + name + '”.' : 'Zapisano prompt „' + name + '”.', true);
  commit();
}
function aiAction(a, t) {
  switch (a) {
    case 'ai-dir': {
      const id = t.dataset.id; prefSet('ai:dir', id); aiMsg('');
      renderAi(); if (id === 'own') $('ai-text').focus(); return true;
    }
    case 'ai-edit': {
      const p = aiSaved().find(x => x.id === t.dataset.id); if (!p) return true;
      prefSet('ai:dir', 'own'); $('ai-text').value = p.text; $('ai-name').value = p.name; prefSet('ai:own', p.text);
      renderAi(); $('ai-text').focus(); return true;
    }
    case 'ai-del': {
      if (!armed(t)) return true;
      const p = aiSaved().find(x => x.id === t.dataset.id);
      state.settings.aiPrompts = aiSaved().filter(x => x.id !== t.dataset.id); touchSettings();
      if (p) aiMsg('Usunięto prompt „' + p.name + '”.', true);
      commit(); return true;
    }
    case 'ai-save': aiSave(); return true;
    case 'ai-share': aiShare(); return true;
    case 'ai-copy': aiCopy(); return true;
    case 'ai-download': aiDownload(); return true;
  }
  return false;
}
$('ai-scopes').addEventListener('change', ev => {
  const k = ev.target.dataset.aiScope; if (!k) return;
  const sc = aiScopes(); sc[k] = ev.target.checked; prefSet('ai:scopes', JSON.stringify(sc)); aiMsg(''); renderAi();
});
{ let t = null; $('ai-text').addEventListener('input', () => { $('ai-own-msg').textContent = ''; clearTimeout(t); t = setTimeout(() => { prefSet('ai:own', $('ai-text').value); renderAi(); }, 300); }); }
