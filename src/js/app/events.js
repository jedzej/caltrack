/* ---------- Events ---------- */
document.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-action]');
  if (!t) return;
  const a = t.dataset.action;
  if (demoAction(a, t) || fitAction(a, t) || aiAction(a, t)) return;
  switch (a) {
    case 'w-more': ui.wMore = !ui.wMore; renderMeasure(); break;   // the older weigh-ins of the list
    case 'wseries': {   // the weight chart's legend: hide / show a series
      const s = t.dataset.s, hs = new Set(local.wHide || []);
      if (hs.has(s)) hs.delete(s); else hs.add(s);
      local.wHide = [...hs]; saveLocal(); if (ui.view === 'analytics') renderAnalytics(); else renderMeasure(); break;
    }
    case 'nav': {
      ui.view = t.dataset.view; ui.daySum = false; if (ui.view !== 'analytics') ui.historyReveal = false;
      if (FIT_VIEWS.includes(ui.view)) ui.mode = 'fit'; else if (EAT_VIEWS.includes(ui.view)) ui.mode = 'eat';
      if (ui.view !== 'settings') prefSet('view:' + ui.mode, ui.view);
      if (ui.view === 'workout') { ui.wkId = null; ui.wkSummary = null; }
      render(); scrollTop(); break;
    }
    case 'add-open': openMulti(ui.date, nowMeal()); break;
    case 'toggle-cycle':   // the weight goal then goes by whole cycles (or back to 7 / 14 days): worked out again now
      state.settings.cycle = !state.settings.cycle; if (!state.settings.cycle) delete state.settings.cycle; touchSettings();
      if (state.settings.wgoal && state.settings.wgoal.on) runAutoGoal(true);
      commit(); break;
    case 'wavg-mode': {   // the weight chart's legend with cycles: the mean shown (weekly or of each cycle), or none
      const m = t.dataset.m === 'cycle' ? 'cycle' : 'week', hs = new Set(local.wHide || []);
      if ((local.wAvg === 'cycle' ? 'cycle' : 'week') === m && !hs.has('avg')) hs.add('avg'); else { hs.delete('avg'); local.wAvg = m; }
      local.wHide = [...hs]; saveLocal(); if (ui.view === 'analytics') renderAnalytics(); else renderMeasure(); break;
    }
    case 'meas-tab': ui.cycSel = null; ui.measTab = t.dataset.tab; prefSet('measTab', ui.measTab); renderMeasure(); break;
    case 'cyc-ph': ui.cycSel = t.dataset.k; renderMeasure(); break;   // Pomiar → Cykl: a phase's tip
    case 'c-more': ui.cMore = !ui.cMore; renderMeasure(); break;   // the older cycles of the list
    case 'cycle-del': if (armed(t)) {   // every record of that day (another device may hold its own)
      const now = Date.now();
      for (const c of state.cycles || []) if (c.date === t.dataset.date && !c.deleted) { c.deleted = true; c.updatedAt = now; }
      if (state.settings.wgoal && state.settings.wgoal.on) runAutoGoal(true);
      commit(); flash('Usunięto początek cyklu z ' + dmy(t.dataset.date) + '.');
    } break;
    case 'toggle-blind': state.settings.blindMode = !state.settings.blindMode; ui.historyReveal = false; touchSettings(); commit(); break;
    case 'goto-sync': ui.view = 'settings'; ui.stab = 'dane'; render(); $('sync-section').scrollIntoView({ block: 'start' }); break;
    case 'date-prev': ui.date = addDays(ui.date, -1); render(); break;
    case 'date-next': ui.date = addDays(ui.date, 1); render(); break;
    case 'date-today': ui.date = todayKey(); render(); break;
    case 'cal-open': { ui.calPick = null; $('cal-today-btn').textContent = 'Przejdź do dziś'; calMealMode(false); const d = parseKey(ui.date); ui.calMonth = [d.getFullYear(), d.getMonth()]; renderCal(); openDialog($('dlg-cal')); break; }
    case 'pick-cal': {   // the calendar for a day picker in the add sheet / its "Kopiuj" tab / a shared meal
      const f = t.dataset.for, sets = {
        copy: k => { ui.copy.date = k; renderCopy(); } };
      const sel = ui.copy && ui.copy.date;
      if (!sel || !sets[f]) break;
      ui.calPick = { sel, set: sets[f] }; $('cal-today-btn').textContent = 'Dziś'; calMealMode(false);
      const d = parseKey(sel); ui.calMonth = [d.getFullYear(), d.getMonth()]; renderCal(); openDialog($('dlg-cal')); break;
    }
    case 'cal-prev': case 'cal-next': { let [y, m] = ui.calMonth; m += a === 'cal-next' ? 1 : -1; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } ui.calMonth = [y, m]; renderCal(); break; }
    case 'cal-day': case 'cal-today': {
      const k = a === 'cal-today' ? todayKey() : t.dataset.date, p = ui.calPick;
      if (p && p.keep) { p.set(k); p.sel = k; renderCal(); break; }   // the add sheet's "when": stays open for the meal, "Gotowe" closes it
      closeDialog($('dlg-cal')); ui.calPick = null;
      if (p) { p.set(k); break; }
      ui.date = k; render(); scrollTop(); break;
    }
    case 'goto-day': ui.date = t.dataset.date; ui.view = 'diary'; ui.daySum = false; render(); scrollTop(); break;
    case 'scan-again': { const c = ui.lastScan; hideToast(); openMulti(c ? c.date : ui.date, c ? c.meal : nowMeal(), 'scan', c && c.target); break; }
    case 'toast-close': hideToast(); break;
    case 'toast-undo': {
      if (ui.undoFn) { const fn = ui.undoFn; ui.undoFn = null; fn(); hideToast(); break; }
      if (ui.undoIds) { const now = Date.now(); for (const e of state.entries) if (ui.undoIds.includes(e.id)) { e.deleted = !!ui.undoAdd; e.updatedAt = now; } ui.undoIds = null; commit(); hideToast(); break; }
      const e = state.entries.find(x => x.id === ui.toastId); if (e) { e.deleted = true; e.updatedAt = Date.now(); commit(); } hideToast(); break;
    }
    case 'delete-meal': case 'delete-day': {
      if (!armed(t)) break;
      const items = liveEntries(state, ui.date).filter(e => a === 'delete-day' || e.meal === t.dataset.meal), now = Date.now();
      if (a === 'delete-day') ui.daySum = false;
      for (const e of items) { e.deleted = true; e.updatedAt = now; }
      commit();
      flash('Usunięto ' + items.length + ' ' + plWpis(items.length) + (a === 'delete-day' ? ' z dnia ' + dayTitle(ui.date).toLowerCase() : ' z posiłku ' + MEAL_LABELS[t.dataset.meal].toLowerCase()) + '.', items.map(e => e.id));
      break;
    }
    case 'toast-edit': { const e = state.entries.find(x => x.id === ui.toastId); hideToast(); if (e && !e.deleted) openEntryDialog(entryProduct(e), e); break; }
    case 'add-to-meal': openMulti(ui.date, t.dataset.meal); break;   // from the diary: straight to the multi-add sheet
    case 'meal-menu': openMealActions(t.dataset.meal); break;
    case 'pick': { const p = productCache[Number(t.dataset.idx)]; if (p) openEntryDialog(p); break; }
    case 'edit-entry': { const e = state.entries.find(x => x.id === t.dataset.id); if (e) openEntryDialog(entryProduct(e), e); break; }
    case 'quick': setEntryUnit(0, +t.dataset.g); updatePreview(); break;
    case 'quick-unit': setEntryUnit(+t.dataset.u, +t.dataset.n); updatePreview(); break;
    case 'entry-unit-pick': { const sel = $('entry-unit'); if (sel.value !== t.dataset.i) { sel.value = t.dataset.i; sel.dispatchEvent(new Event('change')); } break; }
    case 'entry-swap': openEntrySwap(); break;
    case 'entry-swap-undo': if (ui.entrySwap) swapEntryProduct(ui.entrySwap.orig); break;
    case 'entry-auto-undo': {   // back to the unit the number was typed in ("Jednak 100 kromek")
      const a = ui.entryAuto; if (!a) break;
      ui.entryAuto = null; ui.entryAutoOff = true; $('de-auto').hidden = true; $('entry-unit').classList.remove('auto');
      ui.entryUnit = a.i; $('entry-unit').value = String(a.i); updatePreview(); $('entry-grams').focus();
      break;
    }
    case 'cal-cancel': calWhenCancel(); closeDialog($('dlg-cal')); break;
    case 'multi-when': {   // the add sheet's day and meal (or, data-which="cp", the "Kopiuj" source): the calendar with the meals under it, in a modal over the sheet
      const m = ui.multi, o = m && (t.dataset.which === 'cp' ? m.cp : m); if (!o) break;
      ui.calPick = { sel: o.date, keep: true, obj: o, orig: { date: o.date, meal: o.meal }, set: k => { o.date = k; if (o === m.cp) o.off = new Set(); renderMultiPickers(); } };
      $('cal-today-btn').textContent = 'Dziś'; calMealMode(true);
      const d = parseKey(o.date); ui.calMonth = [d.getFullYear(), d.getMonth()]; renderCal(); renderMultiPickers(); openDialog($('dlg-cal')); break;
    }
    case 'multi-meal': ui.multi.meal = t.dataset.meal; renderMultiPickers(); if (ui.multi.mode === 'search' && !$('dm-search').value.trim()) renderMultiSearch(); break;
    case 'dm-mode': setMultiMode(t.dataset.mode); break;
    case 'mcp-meal': ui.multi.cp.meal = t.dataset.meal; ui.multi.cp.off = new Set(); renderMultiPickers(); break;
    case 'dm-pick': {   // product from the popup search -> the usual entry dialog, preset to the popup's day and meal
      const m = ui.multi, p = m && m.found[+t.dataset.idx]; if (!p) break;
      const back = popupBack(m);
      closeDialog($('dlg-multi')); ui.multi = null;
      if (m.target === 'recipe') openEntryDialog(p, null, { recipe: true });
      else { ui.date = m.date; ui.prefMeal = m.meal; openEntryDialog(p); }
      ui.entryBack = back; break;
    }
    case 'dm-recipe': {
      const m = ui.multi, r = m && liveRecipes().find(x => x.id === t.dataset.id); if (!r || !r.items.length) break;
      if (m.target === 'recipe') { closeDialog($('dlg-multi')); ui.multi = null; draftAdd(portionItems(r).map(i => recipeItem(i, i.grams)), '„' + r.name + '” (' + r.items.length + ' poz.)'); break; }
      const ids = addRecipeItems(r, m.date, m.meal, 1 / (r.portions || 1));
      closeDialog($('dlg-multi')); ui.date = m.date; ui.view = 'diary'; ui.daySum = false; ui.multi = null;
      commit();
      { const el = document.querySelector('#day-meals .meal[data-meal="' + m.meal + '"]'); if (el) el.scrollIntoView({ block: 'start' }); }
      flash('Dodano „' + r.name + '” (' + ids.length + ' poz.) → ' + MEAL_LABELS[m.meal].toLowerCase(), ids, true);
      break;
    }
    case 'multi-del': multiDelete(+t.dataset.i); break;
    case 'multi-alt': openAlt(+t.dataset.i); break;
    case 'multi-edit': editMultiRow(+t.dataset.i); break;
    case 'por-open': openPortions(); break;
    case 'por-pick': ui.por[t.dataset.k] = +t.dataset.v; renderPortions(); document.querySelector('#por-grid [data-k="' + t.dataset.k + '"][aria-pressed="true"]').focus(); break;
    case 'por-ok': applyPortions(); break;
    case 'multi-pick': {
      if (ui.alt.entry) { const c = ui.alt.list[+t.dataset.j]; closeDialog($('dlg-alt')); swapEntryProduct(c); break; }
      const r = ui.multi.rows[ui.alt.i], c = ui.alt.list[+t.dataset.j];
      if (r && c) { r.p = c; ui.multi.picks[r.raw] = prodKey(c); (ui.multi.pickP || (ui.multi.pickP = {}))[prodKey(c)] = c; const b = c.basic ? c : r.basic, g = Math.max(1, Math.round(gramsFor(r.item, c, b))); r.full = { grams: g, portion: portionFor(r.item, c, b, g) }; scaleMultiRow(r, multiF(ui.multi)); }
      closeDialog($('dlg-alt')); renderMultiList(); break;
    }
    // "Kopiuj z…" / "Kopiuj do…": the other meal starts on the same day (the one before or after it); day and meal can be changed
    case 'copy-from': { const m = t.dataset.meal; openMulti(ui.date, m, 'copy', null, { date: ui.date, meal: otherMeal(ui.date, m, -1) }); break; }
    case 'copy-to': { const m = t.dataset.meal; openMulti(ui.date, otherMeal(ui.date, m, 1), 'copy', null, { date: ui.date, meal: m }); break; }
    case 'share-meal': shareMeal(t.dataset.meal); break;
    case 'hist-heat-key': prefSet('histHeatKey', t.dataset.k); renderAnalytics(); break;
    case 'day-info': if (!t.closest('.blind-bar')) openDayInfo(); break;
    case 'day-sum-close': ui.daySum = false; render(); scrollTop(); break;
    case 'heat-page': ui.heatPage = Math.max(0, +t.dataset.p || 0); ui.heatSel = null; renderAnalytics(); break;
    case 'heat-day': ui.heatSel = ui.heatSel === t.dataset.date ? null : t.dataset.date; renderAnalytics(); break;
    case 'hist-meal-key': prefSet('histMealKey', t.dataset.k); renderAnalytics(); break;
    case 'hist-meal-focus': prefSet('histMealFocus', prefGet('histMealFocus') === t.dataset.m ? '' : t.dataset.m); renderAnalytics(); break;
    case 'hist-meal-pct': prefSet('histMealPct', t.dataset.v); renderAnalytics(); break;
    case 'qr-share-file': shareFile(); break;
    case 'report-gen': reportGenerate(); break;
    case 'recipe-save': openRecipeDialog(null, t.dataset.meal); break;
    case 'recipe-edit': { const r = liveRecipes().find(x => x.id === t.dataset.id); if (r) openRecipeEditor(r); break; }
    case 'recipe-new': openRecipeEditor(null); break;
    case 'meal-eaten': {
      const now = Date.now(), list = liveEntries(state, ui.date).filter(e => e.meal === t.dataset.meal && e.planned);
      for (const e of list) { delete e.planned; e.updatedAt = now; }
      commit(); flash('Odhaczono ' + list.length + ' poz. jako zjedzone.');
      break;
    }
    case 'banner-close': t.closest('.banner').hidden = true; break;
    case 'entry-eaten': {
      const e = ui.editing && state.entries.find(x => x.id === ui.editing.id); if (!e) break;
      const g = Math.round(entryGrams() * 10) / 10, u = entryUnitObj();
      if (g > 0 && g <= 10000) { e.grams = g; if (u.g === 1) delete e.portion; else e.portion = normPortion({ n: num($('entry-grams').value, 0), one: u.one, few: u.few, many: u.many, g: u.g }); }
      delete e.planned; e.updatedAt = Date.now(); ui.editing = null; closeDialog($('dlg-entry')); commit();
      break;
    }
    case 'fav-toggle': if (ui.product) { const on = toggleFav(ui.product); renderFavBtn(); flash(on ? 'Dodano do ulubionych.' : 'Usunięto z ulubionych.'); } break;
    case 'fav-recipe': { const r = liveRecipes().find(x => x.id === t.dataset.id); if (r) { const on = toggleFav(recipeAsProduct(r)); flash(on ? 'Przepis w ulubionych.' : 'Usunięto z ulubionych.'); } break; }
    case 'rd-add': ui.recipeDraft.name = $('rd-name').value; ui.recipeDraft.portions = Math.max(1, Math.round(num($('rd-portions').value, 1))); openMulti(null, null, null, 'recipe'); break;
    case 'rd-del': ui.recipeDraft.name = $('rd-name').value; ui.recipeDraft.portions = Math.max(1, Math.round(num($('rd-portions').value, 1))); ui.recipeDraft.items.splice(+t.dataset.i, 1); renderRecipeEditor(); break;
    case 'rd-cancel': ui.recipeDraft = null; renderRecipes(); scrollTop(); break;
    case 'rd-save': saveRecipeDraft(); break;
    case 'rd-delete': if (armed(t)) { const r = (state.recipes || []).find(x => x.id === ui.recipeDraft.id); if (r) { r.deleted = true; r.updatedAt = Date.now(); } ui.recipeDraft = null; commit(); scrollTop(); flash('Usunięto przepis.'); } break;
    case 'recipe-delete': if (armed(t)) { const r = (state.recipes || []).find(x => x.id === ui.recipeEdit.id); if (r) { r.deleted = true; r.updatedAt = Date.now(); } ui.recipeEdit = null; closeDialog($('dlg-recipe')); commit(); flash('Usunięto przepis.'); } break;
    case 'recipe-use': { const r = liveRecipes().find(x => x.id === t.dataset.id); if (r) { openCopy('import', null, portionItems(r)); ui.copy.label = r.name + ((r.portions || 1) > 1 ? ' · 1 porcja' : ''); renderCopy(); } break; }
    case 'copy-day': ui.copy.date = t.dataset.date; renderCopy(); break;
    case 'copy-meal': ui.copy.meal = t.dataset.meal; renderCopy(); break;
    case 'entry-meal': ui.entryMeal = t.dataset.meal; renderEntryMeals(); break;
    case 'entry-when': {   // the entry dialog's day and meal: the same calendar-with-meals modal as the add sheet's
      ui.calPick = { sel: ui.entryDate, keep: true, entry: true, orig: { date: ui.entryDate, meal: ui.entryMeal }, set: k => { ui.entryDate = k; renderEntryMeals(); } };
      $('cal-today-btn').textContent = 'Dziś'; calMealMode(true);
      const d = parseKey(ui.entryDate); ui.calMonth = [d.getFullYear(), d.getMonth()]; renderCal(); renderEntryMeals(); openDialog($('dlg-cal')); break;
    }
    case 'weight-del': if (armed(t)) {   // every record of that day, or another one (e.g. from an import) would show up instead
      const w = (state.weights || []).find(x => x.id === t.dataset.id), now = Date.now();
      if (w) {
        for (const x of state.weights) if (x.date === w.date && !x.deleted) { x.deleted = true; x.updatedAt = now; }
        // automatic goals worked out from this weigh-in go with it (a typo like 120 kg must not leave a 1270 kcal goal);
        // the goal is then worked out again from the weigh-ins left (or the earlier one stays in force)
        const from = (state.goalLog || []).filter(g => !g.deleted && g.source === 'auto' && g.meta && g.meta.wDate === w.date);
        for (const g of from) { g.deleted = true; g.updatedAt = now; }
        if (from.length) { if (state.settings.wgoal && state.settings.wgoal.on) runAutoGoal(true); syncCurrentGoal(); }
        commit();
        if (from.length) { const g = goalAt(state, todayKey()); flash('Usunięto ważenie i cel kalorii policzony z niego.' + (g && g.kcal > 0 ? ' Cel teraz: ' + fmt(g.kcal) + ' kcal.' : '')); }
      }
    } break;
    case 'entry-delete': if (armed(t)) { const e = state.entries.find(x => x.id === ui.editing.id); if (e) { e.deleted = true; e.updatedAt = Date.now(); } ui.editing = null; closeDialog($('dlg-entry')); commit(); } break;
    case 'dlg-close': closeDialog(t.closest('dialog')); break;
    case 'wg-help': openDialog($('dlg-wghelp')); break;
    case 'wg-bf': renderWgBf(); openDialog($('dlg-wgbf')); break;
    case 'check-open': openCheck(); break;
    case 'check-details': $('dc-details').hidden = false; t.hidden = true; break;
    case 'history-reveal': ui.historyReveal = true; renderAnalytics(); break;
    case 'an-cal-day': ui.anCalSel = ui.anCalSel === t.dataset.date ? null : t.dataset.date; renderAnalytics(); break;
    case 'meal-size-key': prefSet('mealSizeKey', t.dataset.k); renderAnalytics(); break;
    case 'day-mark': {   // the Diary and Analizy → Bilans: not everything recorded / a whole day / the mark removed
      const k = t.dataset.date, v = t.dataset.v;
      setDayMark(k, v === 'none' ? null : v === 'part');
      commit();
      if (v === 'part') flash(dayTitle(k) + ': niepełny zapis, dzień nie liczy się do średnich.', () => { setDayMark(k, null); commit(); });
      break;
    }
    case 'diet-pick': prefSet('diet', t.dataset.k); ui.dietOpen = null; renderAnalytics(); break;
    case 'diet-rule': ui.dietOpen = ui.dietOpen === t.dataset.id ? null : t.dataset.id; renderAnalytics(); break;
    case 'habit-key': prefSet('habitKey', t.dataset.k); renderAnalytics(); break;
    case 'an-tab': ui.anTab = t.dataset.tab; prefSet('an:' + ui.mode, ui.anTab); renderAnalytics(); break;
    case 'custom-new': openCustomForm(null, ''); break;
    case 'custom-new-from-search': { const q = $('dm-search').value.trim(); closeDialog($('dlg-multi')); ui.multi = null; ui.recipeDraft = null; ui.view = 'recipes'; render(); openCustomForm(null, q); break; }
    case 'custom-edit': openCustomForm(state.customProducts.find(p => p.id === t.dataset.id)); break;
    case 'custom-cancel': $('custom-form').hidden = true; break;
    case 'custom-delete': if (armed(t)) { const cp = state.customProducts.find(p => p.id === ui.customEditing); if (cp) { cp.deleted = true; cp.updatedAt = Date.now(); } $('custom-form').hidden = true; commit(); } break;
    case 'tol': prefSet('tol', t.dataset.tol); renderSettings(); break;
    case 'range-preset': { const k = t.dataset.range; ui[k] = { days: +t.dataset.days }; saveRange(k); render(); break; }
    case 'wipe-open': {
      const n = liveEntries(state).length, w = dayWeights(state.weights).length, c = state.customProducts.filter(x => !x.deleted).length;
      $('wipe-summary').innerHTML = 'Zostanie usunięte: <b>' + n + '</b> ' + plWpis(n) + ' w dzienniku, <b>' + w + '</b> pomiarów wagi, <b>' + c + '</b> własnych produktów, <b>' + liveRecipes().length + '</b> przepisów, <b>' + liveWorkouts(state).length + '</b> treningów, <b>' + livePlans().length + '</b> planów. Tego nie da się cofnąć.';
      $('wipe-text').value = ''; $('wipe-go').disabled = true; $('wipe-msg').textContent = '';
      $('wipe-confirm').hidden = false; $('wipe-open').hidden = true; $('wipe-text').focus(); break;
    }
    case 'wipe-cancel': $('wipe-confirm').hidden = true; $('wipe-open').hidden = false; break;
    case 'wipe-go': {
      if (!/^usu[nń]$/i.test($('wipe-text').value.trim())) break;
      const now = Date.now();
      // records are removed for good; wipedAt (synced with the settings) keeps Google Drive / other devices from bringing them back
      for (const k of RECORD_KEYS) state[k] = [];
      state.settings.wipedAt = now;
      state.settings.wgoal = normWGoal(null); ui.goalEdit = null; ui.autoErr = null;
      Rest.stop(); ui.wkId = null; ui.planDraft = null;
      state.settings.goals = { ...NO_GOALS }; state.settings.blindMode = false; touchSettings();
      for (const k of ['tol', 'theme', 'dlayout', 'range:histRange', 'range:anRange', 'an:eat', 'an:fit', 'range:measRange', 'range:aiRange', 'ai:scopes', 'ai:dir', 'ai:own', 'demo:ask']) { try { localStorage.removeItem('caltrack:pref:' + k); } catch (e) { } }
      delete ui.anRange; delete ui.anTab; delete ui.measRange; applyTheme();
      ui.date = todayKey();
      $('wipe-confirm').hidden = true; $('wipe-open').hidden = false;
      commit();
      $('wipe-msg').className = 'msg ok'; $('wipe-msg').textContent = 'Wszystkie dane zostały usunięte.';
      break;
    }
    case 'goals-mode': ui.goalsMode = t.dataset.mode; $('g-msg').textContent = ''; renderGoalsCalc(); break;
    case 'goal-kind': ui.goalKind = t.dataset.kind === savedGoalKind() ? null : t.dataset.kind; ui.goalEdit = null; $('g-msg').textContent = ''; $('wg-msg').textContent = ''; renderSettings(); break;
    case 'stab': ui.stab = t.dataset.tab; prefSet('stab', ui.stab); renderSettings(); scrollTop(); break;
    case 'goal-hist-open': renderGoalHist(); openDialog($('dlg-ghist')); break;
    case 'goal-edit': if ($('dlg-ghist').open) closeDialog($('dlg-ghist')); ui.goalEdit = t.dataset.date; ui.goalKind = null; $('g-msg').textContent = ''; renderSettings(); $('goals-form').scrollIntoView({ block: 'start', behavior: 'smooth' }); break;
    case 'goal-cancel': ui.goalEdit = null; ui.goalKind = null; $('g-msg').textContent = ''; renderSettings(); break;
    case 'goal-del': if (armed(t)) { const g = (state.goalLog || []).find(x => x.date === t.dataset.date && !x.deleted); if (g) { g.deleted = true; g.updatedAt = Date.now(); } if (ui.goalEdit === t.dataset.date) ui.goalEdit = null; syncCurrentGoal(); commit(); flash('Usunięto cel. Te dni mają teraz cel obowiązujący wcześniej.'); } break;
    case 'wg-auto': {   // "auto" on fat or carbs: that one gets the rest of the calories; switching it off puts "auto" on the other
      const k = t.dataset.k, mode = ui.wgMode === k ? (k === 'c' ? 'f' : 'c') : k, prev = ui.wgMode, calc = num($('wg-' + prev).value.replace(',', '.'), NaN);
      ui.wgDraft = readWGoal(mode);
      if (ui.wgDraft[prev] == null && calc >= 0) ui.wgDraft[prev] = calc;   // the macro leaving "auto" keeps its calculated grams to start from
      renderWGoal(true); break;
    }
    case 'wg-save': {
      const wg = readWGoal(), msg = $('wg-msg'), bad = wgRangeErr(wg);
      if (bad) { msg.className = 'msg err'; msg.textContent = bad; break; }
      state.settings.wgoal = wg; ui.wgDraft = null; ui.goalKind = null; touchSettings();
      const r = state.settings.wgoal.on ? runAutoGoal(true, true) : null;
      commit();
      msg.className = 'msg ' + (r && r.err && !r.needWeight ? 'err' : 'ok');
      msg.textContent = !state.settings.wgoal.on ? 'Najpierw zapisz cel wagowy.' : r && r.needWeight ? 'Zapisano. Cel kalorii policzę po ważeniu (zakładka Pomiar).' : r && r.err ? 'Zapisano cel wagowy, ale nie da się jeszcze wyliczyć kalorii (szczegóły niżej).' : 'Nowy cel od dziś: ' + fmt(r.kcal) + ' kcal.';
      break;
    }
    case 'theme': prefSet('theme', t.dataset.themeVal); applyTheme(); renderSettings(); break;
    case 'meal-toggle': { const key = ui.date + '|' + t.dataset.meal; (ui.mealOpen || (ui.mealOpen = {}))[key] = { v: t.getAttribute('aria-expanded') !== 'true', at: Date.now() }; renderDiary(); break; }
    case 'sync-connect': Sync.connect(); break;
    case 'sync-now': Sync.run('manual', true); break;
    case 'sync-relogin': Sync.relogin(); break;
    case 'sync-disconnect': if (armed(t)) Sync.disconnect(); break;
    case 'export-json': {
      const ok = download('caltrack-' + todayKey() + '.json', exportJSON(), 'application/json');
      if (!ok) { showExport(); }
      break;
    }
    case 'export-csv': download('caltrack-dziennik-' + todayKey() + '.csv', toCSV(state), 'text/csv;charset=utf-8'); break;
    case 'export-hide': $('exp-box').hidden = true; break;
    case 'export-copy': {
      const ta = $('exp-text'), m = $('exp-msg');
      const fallback = () => { ta.focus(); ta.select(); m.className = 'msg'; m.textContent = 'Zaznaczono tekst. Skopiuj go skrótem Ctrl+C (Cmd+C).'; };
      try { navigator.clipboard.writeText(ta.value).then(() => { m.className = 'msg ok'; m.textContent = 'Skopiowano.'; }, fallback); } catch (e) { fallback(); }
      break;
    }
    case 'drive-link-copy': {
      const o = $('drive-link').textContent, sel = () => { const r = document.createRange(); r.selectNodeContents($('drive-link')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
      try { navigator.clipboard.writeText(o).then(() => { t.textContent = 'Skopiowano'; setTimeout(() => { t.textContent = 'Kopiuj'; }, 1500); }, sel); } catch (e) { sel(); }
      break;
    }
    case 'howto-copy': {
      const o = $('howto-origin').textContent, sel = () => { const r = document.createRange(); r.selectNodeContents($('howto-origin')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
      try { navigator.clipboard.writeText(o).then(() => { t.textContent = 'Skopiowano'; setTimeout(() => { t.textContent = 'Kopiuj'; }, 1500); }, sel); } catch (e) { sel(); }
      break;
    }
    case 'imp-mine': importAnswer('mine'); break;
    case 'imp-other': importAnswer('preview'); break;
    case 'imp-cancel': importAnswer('cancel'); break;
    case 'import-paste': { const v = $('imp-text').value.trim(); if (!v) { $('imp-msg').className = 'msg err'; $('imp-msg').textContent = 'Wklej najpierw dane JSON.'; } else { importText(v); $('imp-text').value = ''; } break; }
  }
});
function showExport() { $('exp-text').value = exportJSON(); $('exp-box').hidden = false; $('exp-msg').textContent = ''; $('exp-text').focus(); }
function openCustomForm(cp, presetName) {
  ui.customEditing = cp ? cp.id : null;
  $('cp-name').value = cp ? cp.name : (presetName || '');
  for (const k of ['kcal', 'p', 'f', 'c']) $('cp-' + k).value = cp ? numIn(cp[k]) : '';
  $('cp-delete').hidden = !cp; disarm($('cp-delete'));
  $('cp-msg').textContent = '';
  $('custom-form').hidden = false;
  $('custom-form').scrollIntoView({ block: 'center' });
  $('cp-name').focus();
}
$('custom-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const name = $('cp-name').value.trim(), kcal = num($('cp-kcal').value, NaN);
  if (!name) { $('cp-msg').textContent = 'Podaj nazwę produktu.'; return; }
  if (!(kcal >= 0) || kcal > 950) { $('cp-msg').textContent = 'Podaj kalorie w 100 g (0–950).'; return; }
  const vals = { name, kcal: Math.round(kcal), p: num($('cp-p').value, 0), f: num($('cp-f').value, 0), c: num($('cp-c').value, 0), updatedAt: Date.now() };
  if (ui.customEditing) { const cp = state.customProducts.find(p => p.id === ui.customEditing); if (cp) Object.assign(cp, vals); }
  else state.customProducts.push({ id: uuid(), ...vals, deleted: false });
  $('custom-form').hidden = true;
  commit();
});
$('entry-form').addEventListener('submit', (ev) => { ev.preventDefault(); saveEntry(); });
$('entry-grams').addEventListener('input', () => { ui.entryTyped = true; autoGrams(); updatePreview(); });
// A unit change converts the amount (2 kromki -> 70 g) unless you typed the amount yourself: then the number stays (100 -> 100 g).
$('entry-unit').addEventListener('change', () => {
  const g = entryGrams(), i = +$('entry-unit').value, u = ui.entryUnits[i];
  if (ui.entryAuto) { ui.entryAuto = null; ui.entryAutoOff = true; $('de-auto').hidden = true; $('entry-unit').classList.remove('auto'); }   // a unit picked by hand after the switch is meant
  if (ui.entryTyped) { ui.entryUnit = i; updatePreview(); return; }
  setEntryUnit(i, g > 0 ? (u.g === 1 ? Math.round(g * 10) / 10 : Math.round(g / u.g * 4) / 4) : '');
  updatePreview();
});
$('weight-form').addEventListener('submit', saveWeight);
$('cycle-form').addEventListener('submit', saveCycle);
document.addEventListener('submit', ev => {   // Ustawienia → Trening → Twoje gumy: "+ Własna guma" (name + colour, synced in settings)
  if (ev.target.id !== 'band-new') return;
  ev.preventDefault();
  const name = $('bn-name').value.replace(/[<>&"']/g, '').trim();
  if (!name) { $('bn-name').focus(); flash('Podaj nazwę gumy.'); return; }
  const k = 'c:' + uuid().replace(/[^a-z0-9]/g, '').slice(0, 10);
  state.settings.bands = normBands((state.settings.bands || []).concat({ k, name, color: $('bn-color').value }));
  touchSettings(); setCustomBands(state.settings.bands);
  const l = fitPref('bands'); l.push(k); prefSet('fit:bands', l.join(',')); setBandOrder(l);
  commit(); renderFitSettings();
});
/* Chart cursor: drag a finger / move the mouse over a chart to see the day and value. Charts with the same data-sync
   (the History charts) share one cursor. Releasing the finger / clicking pins it and adds a "Zobacz dzień" link to the diary. */
(() => {
  let cur = null, down = false;   // cur = { key, pinned, primary: svg, items: [{ svg, wrap, tip, line }] }
  const hide = () => { if (!cur) return; for (const it of cur.items) { it.tip.remove(); it.line.remove(); } cur = null; };
  const tipsOf = svg => { try { return JSON.parse(svg.dataset.tip); } catch (e) { return []; } };
  const place = (it, t, link) => {
    const svg = it.svg, rect = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, wr = it.wrap.getBoundingClientRect();
    it.line.setAttribute('x1', t[0]); it.line.setAttribute('x2', t[0]); it.line.setAttribute('y1', svg.dataset.pt); it.line.setAttribute('y2', svg.dataset.pb);
    it.tip.innerHTML = '<b>' + esc(t[1]) + '</b>' + (t[2] ? '<span class="' + esc(t[3] || '') + '">' + esc(t[2]) + '</span>' : '') +
      (Array.isArray(t[5]) ? t[5].map(r => '<span class="tr" style="--mc:var(' + (String(r[2]).startsWith('--') ? esc(r[2]) : '--meal-' + esc(r[2])) + ')"><i></i>' + esc(r[0]) + '<em>' + esc(r[1]) + '</em></span>').join('') : '') +
      (link && t[4] ? '<button type="button" class="tip-go" data-action="goto-day" data-date="' + esc(t[4]) + '">Zobacz dzień ›</button>' : '');
    it.tip.classList.toggle('pinned', !!link);
    const px = rect.left - wr.left + t[0] / vb.width * rect.width, tw = it.tip.offsetWidth;
    it.tip.style.left = Math.max(4, Math.min(wr.width - tw - 4, px - tw / 2)) + 'px';
  };
  const show = (ev, pin) => {
    const svg = ev.target.closest && ev.target.closest('svg[data-tip]'); if (!svg) return;
    const tips = tipsOf(svg); if (!tips.length) return;
    const rect = svg.getBoundingClientRect(), x = (ev.clientX - rect.left) / rect.width * svg.viewBox.baseVal.width;
    let best = tips[0]; for (const t of tips) if (Math.abs(t[0] - x) < Math.abs(best[0] - x)) best = t;
    const grp = svg.dataset.sync ? [...document.querySelectorAll('svg[data-tip][data-sync="' + svg.dataset.sync + '"]')].filter(s => s.getClientRects().length) : [svg];
    if (!cur || cur.primary !== svg && !cur.items.some(it => it.svg === svg) || cur.items.some(it => !it.svg.isConnected)) {
      hide();
      cur = { items: grp.map(s => {
        const wrap = s.closest('.chart-wrap'), tip = document.createElement('div'), line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        tip.className = 'chart-tip'; tip.setAttribute('role', 'status'); wrap.appendChild(tip); line.setAttribute('class', 'tip-line'); s.appendChild(line);
        return { svg: s, wrap, tip, line };
      }) };
    }
    cur.primary = svg; cur.key = best[4]; cur.pinned = !!pin;
    for (const it of cur.items) {
      const t = it.svg === svg ? best : best[4] ? tipsOf(it.svg).find(u => u[4] === best[4]) : null;
      it.tip.hidden = !t; it.line.style.display = t ? '' : 'none';
      if (t) place(it, t, pin && it.svg === svg);
    }
  };
  document.addEventListener('pointermove', ev => {
    const onChart = ev.target.closest && ev.target.closest('svg[data-tip]');
    if (onChart) { if (!cur || !cur.pinned || down) show(ev, false); }
    else if (cur && !cur.pinned && ev.pointerType === 'mouse' && !(ev.target.closest && ev.target.closest('.chart-tip'))) hide();
  });
  document.addEventListener('pointerdown', ev => {
    if (ev.target.closest && ev.target.closest('.chart-tip')) return;   // tapping the "Zobacz dzień" link
    if (ev.target.closest && ev.target.closest('svg[data-tip]')) { down = true; show(ev, false); } else hide();
  });
  document.addEventListener('pointerup', ev => { if (!down) return; down = false; if (ev.target.closest && ev.target.closest('svg[data-tip]')) show(ev, true); else if (cur) show({ target: cur.primary, clientX: ev.clientX }, true); });
  document.addEventListener('selectstart', ev => { const el = ev.target.nodeType === 1 ? ev.target : ev.target.parentElement; if (el && el.closest('.chart-wrap')) ev.preventDefault(); });   // no browser text selection while dragging over a chart
  document.addEventListener('pointercancel', () => { down = false; if (cur && !cur.pinned) hide(); });   // the finger started scrolling the page
  document.addEventListener('click', ev => { if (ev.target.closest && ev.target.closest('.tip-go')) setTimeout(hide, 0); });
})();
document.addEventListener('change', ev => {   // date range inputs
  const el = ev.target; if (!el.dataset || !el.dataset.range || !/^\d{4}-\d{2}-\d{2}$/.test(el.value)) return;
  const k = el.dataset.range, r = ui[k]; if (!r) return;
  r.days = null; r[el.dataset.end] = el.value > todayKey() ? todayKey() : el.value;
  if (r.from > r.to) { if (el.dataset.end === 'from') r.to = r.from; else r.from = r.to; }
  if (daysBetween(r.from, r.to) > 730) r.from = addDays(r.to, -730);   // keep charts readable: max 2 years
  saveRange(k);
  render();
});
$('copy-form').addEventListener('submit', confirmCopy);
$('meal-rows').addEventListener('change', ev => {   // meal visibility and times (synced settings)
  const el = ev.target, c = mealCfg(), msg = $('meal-msg');
  msg.className = 'msg'; msg.textContent = '';
  if (el.dataset.mealOn) {
    c[el.dataset.mealOn].on = el.checked;
    if (!MEALS.some(m => c[m].on)) { el.checked = true; msg.className = 'msg err'; msg.textContent = 'Przynajmniej jeden posiłek musi być widoczny.'; return; }
  } else if (el.dataset.mealTime) {
    if (!/^\d{2}:\d{2}$/.test(el.value)) return;
    c[el.dataset.mealTime].time = el.value;
  } else return;
  state.settings.meals = c; touchSettings(); commit();
});
$('recipe-form').addEventListener('submit', saveRecipe);
$('multi-form').addEventListener('submit', confirmMulti);
$('da-search').addEventListener('input', () => {
  clearTimeout(multiTimer);
  multiTimer = setTimeout(() => {
    const q = $('da-search').value.trim();
    if (ui.alt.entry) { ui.alt.list = q ? searchProducts(q, 60).items : ui.alt.base.slice(); renderAlt(); $('da-list').scrollTop = 0; return; }
    const r = ui.multi && ui.multi.rows[ui.alt.i];
    ui.alt.list = q ? [...searchRecipes(q).filter(x => x.items.length).map(recipeAsProduct), ...searchProducts(q, 60).items] : (r ? r.cands.slice() : []);
    renderAlt(); $('da-list').scrollTop = 0;
  }, 150);
});
$('recipe-editor').addEventListener('input', ev => {
  const d = ui.recipeDraft; if (!d) return;
  if (ev.target.id === 'rd-name') { d.name = ev.target.value; return; }
  if (ev.target.id === 'rd-portions') { d.portions = Math.max(1, Math.min(50, Math.round(num(ev.target.value, 1)))); $('rd-sum').textContent = rdSumText(d); return; }
  const i = ev.target.dataset.rdQ; if (i == null || !d.items[+i]) return;
  const e = d.items[+i], q = num(String(ev.target.value).replace(',', '.'), 0);
  if (!(q > 0)) return;
  if (e.portion) { const g = Math.round(q * e.portion.g * 10) / 10; if (g <= 10000) { e.portion = { ...e.portion, n: q }; e.grams = g; } }
  else if (q <= 10000) e.grams = q;
  rdRefreshRow(d, +i);
});
$('recipe-editor').addEventListener('change', ev => {   // unit of a recipe item: keep the amount, convert it
  const d = ui.recipeDraft, i = ev.target.dataset && ev.target.dataset.rdU; if (!d || i == null || !d.items[+i]) return;
  const e = d.items[+i], u = rdUnits(e)[+ev.target.value];
  if (!u || u.g === 1) delete e.portion;
  else e.portion = normPortion({ n: Math.max(0.25, Math.round(e.grams / u.g * 4) / 4), one: u.one, few: u.few, many: u.many, g: u.g });
  if (e.portion) e.grams = Math.round(e.portion.n * e.portion.g * 10) / 10;
  const inp = document.querySelector('[data-rd-q="' + i + '"]');
  if (inp) inp.value = numIn(e.portion ? e.portion.n : e.grams);
  rdRefreshRow(d, +i);
});
$('dm-search').addEventListener('input', () => {
  const v = $('dm-search').value, sh = /[#&]share=([A-Za-z0-9_-]+)/.exec(v);   // a pasted share link opens the import dialog
  const dl = /[#&]drive=([^&\s]+)/.exec(v); if (dl) { $('dm-search').value = ''; applyDriveLink(dl[1]); return; }   // a pasted Drive setup link
  if (sh) { const m = ui.multi; closeDialog($('dlg-multi')); ui.multi = null; openShareCode(sh[1], m && m.target !== 'recipe' ? { date: m.date, meal: m.meal } : null); return; }   // to the sheet's day and meal
  clearTimeout(multiTimer); multiTimer = setTimeout(() => { renderMultiSearch(); $('dm-results').scrollTop = 0; }, 120);
});
$('multi-text').addEventListener('input', () => { clearTimeout(multiTimer); multiTimer = setTimeout(parseMulti, 250); });
// Any text field: getting focus selects its whole value, so typing replaces it. Done after the tap (Safari moves the caret on
// mouseup/touchend), and only when focus arrives, so a second tap still places the caret.
const SELECT_TYPES = new Set(['text', 'search', 'number', 'tel', 'email', 'url', 'password', '']);
function selectAll(el) { try { el.setSelectionRange(0, el.value.length); } catch (e) { try { el.select(); } catch (e2) { } } }
document.addEventListener('focusin', ev => {
  const el = ev.target;
  if (!(el instanceof HTMLInputElement) || !SELECT_TYPES.has(el.type) || el.readOnly || !el.value) return;
  selectAll(el); setTimeout(() => { if (document.activeElement === el) selectAll(el); }, 0);
  const up = e => { if (document.activeElement === el) { e.preventDefault(); selectAll(el); } };
  el.addEventListener('mouseup', up, { once: true }); el.addEventListener('touchend', () => setTimeout(() => { if (document.activeElement === el) selectAll(el); }, 0), { once: true });
  setTimeout(() => el.removeEventListener('mouseup', up), 500);
});
$('dcp-list').addEventListener('change', ev => {
  const i = ev.target.dataset.copyOn, c = ui.copy; if (i == null || !c) return;
  if (ev.target.checked) c.off.delete(+i); else c.off.add(+i);
  renderCopy();
});
$('dm-cp-move').addEventListener('change', ev => { if (ui.multi && ui.multi.cp) { ui.multi.cp.move = ev.target.checked; renderMultiCopy(); } });
$('dm-cp-list').addEventListener('change', ev => {
  const i = ev.target.dataset.mcpOn, m = ui.multi; if (i == null || !m || !m.cp) return;
  if (ev.target.checked) m.cp.off.delete(+i); else m.cp.off.add(+i);
  renderMultiCopy();
});
$('dcp-list').addEventListener('input', ev => {
  const i = ev.target.dataset.copyG, c = ui.copy; if (i == null || !c || c.mode !== 'import') return;
  const g = num(ev.target.value, 0), e = c.items[+i]; if (!e || !(g > 0 && g <= 10000)) return;
  e.grams = g; e.portion = null;
  const pq = $('dcp-pq' + i); if (pq) pq.hidden = true;
  const k = $('dcp-k' + i); if (k) k.textContent = fmt(entryNutrition(e).kcal) + ' kcal';
  const tot = $('dcp-tot'); if (tot) tot.textContent = fmt(sumEntries(c.items.filter((x, j) => !c.off.has(j))).kcal);
});
window.addEventListener('hashchange', handleShareHash);
$('day-bar').addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target === $('day-bar')) { ev.preventDefault(); openDayInfo(); } });
$('w-date').addEventListener('change', () => { $('w-kg').value = ''; renderMeasure(); });
$('measure-content').addEventListener('change', ev => { if (ev.target.id === 'bmi-h') saveHeight(); });
$('measure-content').addEventListener('keydown', ev => { if (ev.target.id === 'bmi-h' && ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); } });
$('cx-type').addEventListener('change', () => { $('cx-unit-f').hidden = $('cx-type').value !== 'c'; });
$('dlg-entry').addEventListener('close', () => { ui.editing = null; ui.entryRow = null; const b = ui.entryBack; ui.entryBack = null; if (b) reopenPopup(b); });
// iOS on-screen keyboard: hide the bottom nav while a text field is focused, and undo the page shift iOS leaves behind.
const isField = el => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(button|checkbox|radio|file|submit|range|color)$/.test(el.type)));
let kbT = null;
document.addEventListener('focusin', e => { if (isField(e.target)) { clearTimeout(kbT); document.documentElement.classList.add('kb'); } });
document.addEventListener('focusout', () => {
  clearTimeout(kbT);
  kbT = setTimeout(() => { if (!isField(document.activeElement)) { document.documentElement.classList.remove('kb'); if (window.scrollY) window.scrollTo(0, 0); } }, 120);
});
if (window.visualViewport) visualViewport.addEventListener('resize', () => { if (!isField(document.activeElement) && window.scrollY) window.scrollTo(0, 0); });
function goalsFromForm() {   // -> { g } or { err }
  if ((ui.goalsMode || 'g') === 'g') {
    const p = num($('g-p').value, NaN), f = num($('g-f').value, NaN), c = num($('g-c').value, NaN);
    if (![p, f, c].every(v => v >= 0)) return { err: 'Wpisz białko, tłuszcz i węglowodany w gramach.' };
    return { g: { kcal: Math.round(4 * p + 9 * f + 4 * c), p, f, c } };
  }
  const kcal = Math.round(num($('g-kcal').value, NaN)), pp = num($('g-pp').value, NaN), fp = num($('g-fp').value, NaN), cp = num($('g-cp').value, NaN);
  if (!(kcal > 0)) return { err: 'Wpisz cel kalorii.' };
  if (![pp, fp, cp].every(v => v >= 0)) return { err: 'Wpisz procenty dla białka, tłuszczu i węglowodanów.' };
  if (Math.abs(pp + fp + cp - 100) > 0.5) return { err: 'Procenty sumują się do ' + fmt(pp + fp + cp) + '%, a powinny do 100%.' };
  return { g: { kcal, ...macroGramsFromPct(kcal, pp, fp, cp) } };
}
function renderGoalsCalc() {
  const mode = ui.goalsMode || 'g';
  $('gm-g').setAttribute('aria-pressed', String(mode === 'g')); $('gm-pct').setAttribute('aria-pressed', String(mode === 'pct'));
  $('goals-g').hidden = mode !== 'g'; $('goals-pct').hidden = mode !== 'pct';
  const r = goalsFromForm(), el = $(mode === 'g' ? 'g-calc-g' : 'g-calc-pct');
  const empty = (mode === 'g' ? ['g-p', 'g-f', 'g-c'] : ['g-kcal']).every(id => !$(id).value.trim());   // nothing typed yet: a prompt, not an error
  el.classList.toggle('err', !!r.err && !empty);
  const n = r.err && needsAt(todayKey(), intakeByDay(), liveWeights()), hint = n && !n.uncertain && n.tdee > 0 ? ' Twoje zapotrzebowanie to ok. ' + fmt(Math.round(n.tdee / 10) * 10) + ' kcal dziennie.' : '';
  el.innerHTML = r.err ? esc(r.err + hint) : mode === 'g'
    ? '= <b>' + fmt(r.g.kcal) + ' kcal</b> <span class="muted">(4 kcal/g białka i węglowodanów, 9 kcal/g tłuszczu)</span>'
    : '= białko <b>' + fmt(r.g.p) + ' g</b> · tłuszcz <b>' + fmt(r.g.f) + ' g</b> · węglow. <b>' + fmt(r.g.c) + ' g</b>';
}
$('wipe-text').addEventListener('input', () => { $('wipe-go').disabled = !/^usu[nń]$/i.test($('wipe-text').value.trim()); });
$('wgbf-form').addEventListener('input', renderWgBf);
$('wgbf-form').addEventListener('submit', ev => {   // the calculated range into the form, saved as with "Zapisz cel wagowy"
  ev.preventDefault();
  const r = renderWgBf(); if (!r.target) return;
  $('wg-min').value = String(r.min).replace('.', ','); $('wg-max').value = String(r.max).replace('.', ',');
  closeDialog($('dlg-wgbf')); $('wg-save').click();
});
$('goals-form').addEventListener('input', () => { $('g-msg').textContent = ''; renderGoalsCalc(); });
{ let t = null; $('wgoal-set').addEventListener('input', () => { clearTimeout(t); t = setTimeout(renderWgCalc, 150); }); }   // the "auto" macro and the kcal follow what is typed
$('goals-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const ed = ui.goalEdit && liveGoals(state).find(x => x.date === ui.goalEdit);
  const none = (ui.goalKind || (ed ? (ed.none ? 'none' : 'kcal') : savedGoalKind())) === 'none', r = none ? { g: { none: true } } : goalsFromForm();
  if (r.err) { $('g-msg').className = 'msg err'; $('g-msg').textContent = r.err; return; }
  const date = /^\d{4}-\d{2}-\d{2}$/.test($('g-from').value) ? $('g-from').value : todayKey();
  if (!ui.goalEdit && state.settings.wgoal.on) { state.settings.wgoal = { ...state.settings.wgoal, on: false }; touchSettings(); }   // a new manual goal ends the weight goal
  saveGoalRec(date, r.g, 'manual', ui.goalEdit);
  const was = ui.goalEdit; ui.goalEdit = null; ui.goalKind = null; commit();
  $('g-msg').className = 'msg ok'; $('g-msg').textContent = (none ? 'Zapisano: tylko zliczanie' : 'Zapisano cele') + (date === GOAL_START ? ' od początku.' : date === todayKey() && !was ? ' od dziś.' : ' od ' + dmy(date) + '.');
});
$('client-id').addEventListener('change', () => { const v = extractClientId($('client-id').value); $('client-id').value = v; state.settings.driveClientId = v; saveState(); Sync.client = null; renderSettings(); });
$('dm-file').addEventListener('change', async (ev) => {   // "Dodaj → Z pliku": a meal PDF from "Udostępnij jako PDF"
  const f = ev.target.files && ev.target.files[0]; ev.target.value = ''; if (!f) return;
  const msg = $('dm-file-msg'), o = await readSharePdf(f).catch(() => ({ err: 'Nie udało się odczytać pliku.' }));
  const r = o.err ? o : mealFromFile(o), m = ui.multi; if (!m) return;
  if (r.err) { msg.className = 'msg err'; msg.textContent = r.err; return; }
  closeDialog($('dlg-multi')); ui.multi = null;
  ui.view = 'diary'; ui.daySum = false; render();
  openCopy('import', r.meal, r.items, m.target === 'recipe' ? null : { date: m.date, meal: m.meal }, r.date);   // like a scanned code: to the sheet's day and meal
});
$('fs-file').addEventListener('change', async (ev) => {   // the training scanner's "Z pliku PDF": a plan or workout
  const f = ev.target.files && ev.target.files[0]; ev.target.value = ''; if (!f) return;
  const msg = $('fs-file-msg'), o = await readSharePdf(f).catch(() => ({ err: 'Nie udało się odczytać pliku.' }));
  const r = o.err ? o : fitFromFile(o);
  if (r.err) { msg.className = 'msg err'; msg.textContent = r.err; return; }
  closeDialog($('dlg-fscan'));
  if (r.kind === 'plan') openPlanCode(null, r.d); else openLinkCode('join', r.d, false);
});
$('dlg-fscan').addEventListener('close', () => { $('fs-file-msg').textContent = ''; });
$('imp-file').addEventListener('change', (ev) => {
  const f = ev.target.files && ev.target.files[0]; if (!f) return;
  const r = new FileReader(); r.onload = () => { importText(String(r.result), f.name); ev.target.value = ''; }; r.onerror = () => { $('imp-msg').className = 'msg err'; $('imp-msg').textContent = 'Nie udało się odczytać pliku.'; }; r.readAsText(f);
});
let lastFocusSync = 0;
function onFocusSync() { if (!local.connected || document.visibilityState === 'hidden') return; if (Date.now() - lastFocusSync < 20000) return; lastFocusSync = Date.now(); Sync.run('focus'); }
window.addEventListener('focus', onFocusSync);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') ui._hiddenAt = Date.now(); if (document.visibilityState === 'visible') { if (ui.view === 'diary' || ui.view === 'analytics' || ui.view === 'workout') render(); Rest.tick(); onFocusSync(); } });
window.addEventListener('online', () => { if (local.connected) Sync.run('online'); });
window.addEventListener('offline', () => { if (local.connected) Sync.set('offline'); });

