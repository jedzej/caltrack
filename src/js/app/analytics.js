/* ---------- Analizy: one view with tabs, in both modes ---------- */
const AN_TABS = ['zywienie', 'bilans', 'nawyki', 'treningi', 'ai'];
// The tab: chosen in this session, else the last one chosen in this mode, else Żywienie (Jedz) / Treningi (Ćwicz).
function anTab() {
  const t = ui.anTab || prefGet('an:' + ui.mode);
  return AN_TABS.includes(t) ? t : ui.mode === 'fit' ? 'treningi' : 'zywienie';
}
function renderAnalytics() {
  const tab = ui.anTab = anTab();
  for (const b of $('an-tabs').querySelectorAll('button')) { const on = b.dataset.tab === tab; b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-selected', String(on)); }
  for (const el of document.querySelectorAll('#view-analytics [data-an]')) el.hidden = el.dataset.an !== tab;
  $('an-range').hidden = tab === 'ai';   // Analiza AI has its own range
  if (tab === 'ai') { renderAi(); return; }
  const rg = renderRange($('an-range'), 'anRange', 56);
  if (tab === 'zywienie') renderHistory(rg);
  else if (tab === 'bilans') renderBalanceTab(rg);
  else if (tab === 'nawyki') renderHabitsTab(rg);
  else if (tab === 'treningi') { renderTrainingTab(rg); renderWlog(); }
}
const anWidth = id => Math.max(300, Math.min(640, $(id).clientWidth || 600));
// Bilans i waga
function renderBalanceTab(rg) {
  const W = anWidth('an-bilans'), wChart = weightChartHTML(liveWeights(), rg.from, rg.to, W);
  $('an-bilans').innerHTML = wChart ? '<div class="macro-chart"><div class="mc-head"><b>Waga ciała</b><span class="muted small">pomiary i średnie</span></div>' + wChart + '</div>' : '<div class="empty">Brak pomiarów wagi w wybranym okresie.</div>';
}
// Nawyki
function renderHabitsTab(rg) {
  $('an-nawyki').innerHTML = '<div class="empty">Wkrótce.</div>';
}
// Treningi
function renderTrainingTab(rg) {
  $('an-treningi').innerHTML = '';
}
