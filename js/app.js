// واجهة تطبيق «رحلتي إلى الله»
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const view = $("#view");
  let settings = { ...Store.DEFAULT_SETTINGS };
  const state = { day: D.todayISO(), weekOf: D.todayISO(), month: D.todayISO().slice(0, 7), dayEntries: [] };

  // ---------- عناصر عامة ----------
  function toast(msg, ms = 2600) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, ms); }
  function setStatus(kind, text) { const el = $("#save-status"); el.className = "save-status " + kind; el.textContent = text; }
  function openModal(html) { $("#modal-body").innerHTML = html; $("#modal").hidden = false; }
  function closeModal() { $("#modal").hidden = true; $("#modal-body").innerHTML = ""; }
  $("#modal").addEventListener("click", e => { if (e.target.id === "modal" || e.target.closest("[data-close]")) closeModal(); });
  const visibleHabits = () => HABITS.filter(h => !h.noCard && !(settings.hidden_habits || []).includes(h.key));
  const isExcusedDay = () => !!(state.dayEntries.find(e => e.category === EXCUSED_CATEGORY && !e.deleted_at) || {}).done;
  const countedHabits = () => visibleHabits().filter(h => !(h.excusable && isExcusedDay()));

  // ---------- الحفظ التلقائي (طابور لكل عنصر لتجنب التكرار) ----------
  const queues = {};
  function autoSave(key, entry, delay = 500) {
    const q = queues[key] || (queues[key] = { timer: null, running: false, latest: null });
    q.latest = entry;
    setStatus("saving", "جارٍ الحفظ…");
    clearTimeout(q.timer);
    q.timer = setTimeout(() => flush(key), delay);
  }
  async function flush(key) {
    const q = queues[key]; if (q.running || !q.latest) return;
    q.running = true;
    const entry = q.latest; q.latest = null;
    try {
      const saved = await Store.saveEntry(entry);
      // حدّث المعرّف في الحالة الحالية حتى تكون التعديلات التالية تحديثاً لا إدراجاً
      if (!entry.id) entry.id = saved.id;
      if (q.latest && !q.latest.id) q.latest.id = saved.id;
      setStatus("ok", "تم الحفظ ✓ " + D.nowHM());
    } catch (err) {
      console.error(err);
      if (!q.latest) q.latest = entry;
      setStatus("err", "تعذّر الحفظ — سيُعاد المحاولة");
      setTimeout(() => flush(key), 4000);
    } finally { q.running = false; if (q.latest) flush(key); }
  }
  window.addEventListener("beforeunload", e => { if (Object.values(queues).some(q => q.latest || q.running)) { e.preventDefault(); e.returnValue = ""; } });

  // ---------- صفحة اليوم ----------
  async function renderToday() {
    const day = state.day;
    view.innerHTML = `<div class="loading">جارٍ التحميل…</div>`;
    state.dayEntries = await Store.listEntries({ from: day, to: day });
    const showQada = true;
    state.qadaBase = showQada ? (await Store.listEntries({})).filter(e => e.category === "qada" && e.done && e.entry_date !== day).length : 0;
    const get = k => state.dayEntries.find(e => e.category === k);
    const excused = isExcusedDay();
    const habits = countedHabits();
    const done = habits.filter(h => isEntryAchieved(get(h.key))).length;
    const pct = habits.length ? Math.round(done / habits.length * 100) : 0;
    const isToday = day === D.todayISO();
    view.innerHTML = `
      <section class="day-head card">
        <button class="icon-btn" data-day="1" aria-label="اليوم التالي">›</button>
        <div class="day-title">
          <strong>${isToday ? "اليوم — " : ""}${esc(D.long(day))}</strong>
          <small>${esc(D.hijri(day))}</small>
          <input type="date" id="day-pick" value="${day}" max="${D.todayISO()}" aria-label="اختر التاريخ">
        </div>
        <button class="icon-btn" data-day="-1" aria-label="اليوم السابق">‹</button>
      </section>
      <section class="card excuse-row ${excused ? "on" : ""}">
        <label class="switch-row"><input type="checkbox" id="excused" ${excused ? "checked" : ""}> 🌸 يوم عذر شرعي</label>
        <small class="muted">${excused ? "لا تُحسب الصلوات والصيام في هذا اليوم" : "عند التفعيل لا تُحسب الصلوات والصيام"}</small>
      </section>
      <section class="card progress-card">
        <div class="ring" style="--p:${pct}"><span>${pct}٪</span></div>
        <div><h2>إنجاز اليوم</h2><p id="done-count">${done} من ${habits.length} عبادات مكتملة</p></div>
      </section>
      ${showQada ? `<section class="card qada-card" id="qada-card"></section>` : ""}
      <section class="habits">${visibleHabits().map(h => excused && h.excusable ? excusedCard(h) : habitCard(h, get(h.key))).join("")}</section>
      <section class="card">
        <h2>إنجازات خاصة</h2>
        <form id="custom-form" class="custom-form">
          <input name="title" required maxlength="120" placeholder="مثال: حفظت آية، زرت مريضاً، ختمت كتاباً…">
          <textarea name="notes" rows="2" maxlength="1000" placeholder="ملاحظات (اختياري)"></textarea>
          <button class="btn primary" type="submit">إضافة الإنجاز</button>
        </form>
        <ul class="custom-list">${state.dayEntries.filter(e => e.category === "custom").map(customItem).join("") || `<li class="muted">لا توجد إنجازات خاصة لهذا اليوم بعد.</li>`}</ul>
      </section>`;
    $("#day-pick").addEventListener("change", e => { if (e.target.value) { state.day = e.target.value; renderToday(); } });
    view.querySelectorAll("[data-day]").forEach(b => b.addEventListener("click", () => {
      const n = D.addDays(state.day, Number(b.dataset.day)); if (n > D.todayISO()) return; state.day = n; renderToday();
    }));
    view.querySelectorAll(".habit:not(.excused)").forEach(bindHabit);
    $("#excused").addEventListener("change", async ev => {
      let e = state.dayEntries.find(x => x.category === EXCUSED_CATEGORY);
      if (!e) { e = { entry_date: state.day, category: EXCUSED_CATEGORY, title: "يوم عذر شرعي", done: false }; }
      e.done = ev.target.checked;
      setStatus("saving", "جارٍ الحفظ…");
      try { await Store.saveEntry(e); setStatus("ok", "تم الحفظ ✓ " + D.nowHM()); renderToday(); }
      catch (err) { setStatus("err", "تعذّر الحفظ"); toast(err.message); ev.target.checked = !ev.target.checked; }
    });
    renderQada();
    $("#custom-form").addEventListener("submit", async e => {
      e.preventDefault(); const f = e.target;
      const entry = { entry_date: state.day, category: "custom", title: f.title.value.trim(), notes: f.notes.value.trim(), done: true };
      if (!entry.title) return;
      setStatus("saving", "جارٍ الحفظ…");
      try { await Store.saveEntry(entry); setStatus("ok", "تم الحفظ ✓ " + D.nowHM()); toast("أُضيف الإنجاز، بارك الله فيك"); renderToday(); }
      catch (err) { setStatus("err", "تعذّر الحفظ"); toast(err.message); }
    });
    view.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => editEntry(state.dayEntries.find(e => e.id === b.dataset.edit), renderToday)));
    view.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
      const e = state.dayEntries.find(x => x.id === b.dataset.del);
      if (!confirm("حذف هذا الإنجاز؟ يمكنك استرجاعه من صفحة السجل.")) return;
      await Store.deleteEntry(e); toast("حُذف — يمكن استرجاعه من السجل"); renderToday();
    }));
  }

  // ---------- أيام القضاء ----------
  function renderQada() {
    const box = $("#qada-card"); if (!box) return;
    const total = Math.max(0, Number(settings.qada_total || 0));
    const todayDone = !!(state.dayEntries.find(e => e.category === "qada") || {}).done;
    const done = state.qadaBase + (todayDone ? 1 : 0);
    const remaining = Math.max(0, total - done);
    const pct = total ? Math.min(100, Math.round(done / total * 100)) : 0;
    box.innerHTML = `
      <div class="qada-head"><h2>⏳ أيام القضاء</h2>
        <label class="qada-total">المطلوب <input type="number" inputmode="numeric" min="0" max="3650" id="qada-total" value="${total || ""}" placeholder="0"></label></div>
      ${total ? `<div class="qada-remaining"><b>${remaining}</b><span>${remaining === 0 ? "أتممت القضاء، ما شاء الله 🤍" : "يوماً متبقياً"}</span></div>
        ${isExcusedDay() || remaining === 0 && !todayDone ? "" : `<button class="btn small ${todayDone ? "" : "primary"}" id="qada-today">${todayDone ? "✓ صمت قضاءً هذا اليوم (إلغاء)" : "صمت قضاءً هذا اليوم"}</button>`}`
        : `<p class="muted">اكتب عدد الأيام التي عليك قضاؤها.</p>`}`;
    const inp = $("#qada-total");
    inp.addEventListener("change", () => { settings.qada_total = Math.max(0, Math.floor(Number(inp.value) || 0)); saveSettingsSoon(); renderQada(); });
    const tb = $("#qada-today");
    if (tb) tb.addEventListener("click", async () => {
      let e = state.dayEntries.find(x => x.category === "qada");
      if (!e) { e = { entry_date: state.day, category: "qada", title: "صيام قضاء", done: false }; state.dayEntries.push(e); }
      e.done = !e.done; renderQada();
      setStatus("saving", "جارٍ الحفظ…");
      try { const saved = await Store.saveEntry(e); if (!e.id) e.id = saved.id; setStatus("ok", "تم الحفظ ✓ " + D.nowHM()); }
      catch (err) { e.done = !e.done; renderQada(); setStatus("err", "تعذّر الحفظ"); toast(err.message); }
    });
  }

  function excusedCard(h) {
    return `<article class="habit card excused" data-key="${h.key}"><div class="habit-toggle"><span class="h-ico">${h.icon}</span><span class="h-title">${esc(h.title)}</span><span class="pill soft">معفى</span></div></article>`;
  }

  function habitCard(h, e) {
    const achieved = isEntryAchieved(e);
    if (h.type === "check") {
      return `<article class="habit card ${achieved ? "done" : ""}" data-key="${h.key}">
        <button class="habit-toggle" aria-pressed="${achieved}"><span class="h-ico">${h.icon}</span><span class="h-title">${esc(h.title)}</span><span class="check">${achieved ? "✓" : ""}</span></button>
      </article>`;
    }
    const v = Number(e?.amount || 0);
    const w = Math.min(100, Math.round(v / (h.target || 1) * 100));
    return `<article class="habit card count ${achieved ? "done" : ""}" data-key="${h.key}">
      <div class="h-row"><span class="h-ico">${h.icon}</span><span class="h-title">${esc(h.title)}</span><span class="h-target">الهدف ${h.target} ${esc(h.unit)}</span></div>
      <div class="stepper">
        <button class="step" data-step="1" aria-label="زيادة">+</button>
        <input type="number" inputmode="numeric" min="0" ${h.max ? `max="${h.max}"` : ""} value="${v}" aria-label="${esc(h.title)}">
        <button class="step" data-step="-1" aria-label="نقصان">−</button>
        <span class="unit">${esc(h.unit)}</span>
        ${h.full ? `<button class="btn small full-btn" data-full="1">✓ كاملة</button>` : ""}
      </div>
      <div class="bar"><i style="width:${w}%"></i></div>
    </article>`;
  }

  function bindHabit(card) {
    const h = habitByKey(card.dataset.key);
    const getEntry = () => {
      let e = state.dayEntries.find(x => x.category === h.key);
      if (!e) { e = { entry_date: state.day, category: h.key, title: h.title, unit: h.unit || null, done: false, amount: null, notes: "" }; state.dayEntries.push(e); }
      return e;
    };
    const refresh = () => {
      const e = getEntry(); const ach = isEntryAchieved(e);
      if (h.key === "qada") renderQada();
      card.classList.toggle("done", ach);
      if (h.type === "check") { const b = card.querySelector(".habit-toggle"); b.setAttribute("aria-pressed", ach); b.querySelector(".check").textContent = ach ? "✓" : ""; }
      else card.querySelector(".bar i").style.width = Math.min(100, Math.round(Number(e.amount || 0) / (h.target || 1) * 100)) + "%";
      const hs = countedHabits(); const n = hs.filter(x => isEntryAchieved(state.dayEntries.find(y => y.category === x.key))).length;
      const pct = hs.length ? Math.round(n / hs.length * 100) : 0;
      $("#done-count").textContent = `${n} من ${hs.length} عبادات مكتملة`;
      const ring = $(".ring"); ring.style.setProperty("--p", pct); ring.querySelector("span").textContent = pct + "٪";
    };
    if (h.type === "check") {
      card.querySelector(".habit-toggle").addEventListener("click", () => { const e = getEntry(); e.done = !e.done; refresh(); autoSave(state.day + h.key, e, 300); });
    } else {
      const input = card.querySelector("input");
      const set = val => { const e = getEntry(); let n = Math.max(0, Math.floor(Number(val) || 0)); if (h.max) n = Math.min(h.max, n); e.amount = n; e.done = n >= (h.target || 1); input.value = n; refresh(); autoSave(state.day + h.key, e); };
      card.querySelectorAll(".step").forEach(b => b.addEventListener("click", () => set(Number(input.value || 0) + Number(b.dataset.step) * (h.key === "istighfar" ? 33 : 1))));
      input.addEventListener("input", () => set(input.value));
      const fb = card.querySelector("[data-full]"); if (fb) fb.addEventListener("click", () => set(Number(input.value) >= h.target ? 0 : h.target));
    }
  }

  function customItem(e) {
    return `<li class="custom-item"><div><strong>✨ ${esc(e.title)}</strong>${e.notes ? `<p>${esc(e.notes)}</p>` : ""}</div>
      <div class="row-actions"><button class="link" data-edit="${e.id}">تعديل</button><button class="link danger" data-del="${e.id}">حذف</button></div></li>`;
  }

  // ---------- نافذة التعديل والسجل ----------
  function editEntry(e, after) {
    const h = habitByKey(e.category);
    openModal(`<h2>تعديل: ${esc(h.icon)} ${esc(e.title || h.title)}</h2>
      <form id="edit-form" class="form">
        <label>التاريخ <input type="date" name="entry_date" value="${e.entry_date}" max="${D.todayISO()}" required></label>
        ${e.category === "custom" ? `<label>العنوان <input name="title" value="${esc(e.title)}" required maxlength="120"></label>` : ""}
        ${h.type === "count" ? `<label>الكمية (${esc(h.unit)}) <input type="number" name="amount" min="0" value="${e.amount ?? 0}"></label>` : ""}
        ${h.type === "check" && e.category !== "custom" ? `<label class="switch-row"><input type="checkbox" name="done" ${e.done ? "checked" : ""}> تم الإنجاز</label>` : ""}
        <label>ملاحظات <textarea name="notes" rows="3" maxlength="1000">${esc(e.notes)}</textarea></label>
        <div class="actions"><button class="btn primary">حفظ التعديل</button><button type="button" class="btn" data-close>إلغاء</button></div>
      </form>`);
    $("#edit-form").addEventListener("submit", async ev => {
      ev.preventDefault(); const f = ev.target;
      const upd = { ...e, entry_date: f.entry_date.value, notes: f.notes.value.trim() };
      if (f.title) upd.title = f.title.value.trim();
      if (f.amount) { upd.amount = Number(f.amount.value || 0); upd.done = upd.amount >= (h.target || 1); }
      if (f.done) upd.done = f.done.checked;
      try { await Store.saveEntry(upd); closeModal(); toast("تم حفظ التعديل"); after && after(); }
      catch (err) { toast(err.message.includes("duplicate") ? "يوجد سجل لهذه العبادة في ذلك التاريخ مسبقاً" : err.message); }
    });
  }

  const OPS = { INSERT: "إنشاء", UPDATE: "تعديل", DELETE: "حذف", RESTORE: "استرجاع" };
  async function showVersions(e, after) {
    const vs = await Store.listVersions(e.id);
    const h = habitByKey(e.category);
    const desc = d => [d.title && d.category === "custom" ? d.title : "", h.type === "count" && d.category !== "custom" ? `${d.amount ?? 0} ${h.unit}` : (d.done ? "تم" : "لم يتم"), d.notes ? `«${d.notes}»` : "", d.deleted_at ? "(محذوف)" : ""].filter(Boolean).join(" — ");
    openModal(`<h2>سجل التعديلات</h2><p class="muted">${esc(h.icon)} ${esc(e.title || h.title)} — ${esc(D.long(e.entry_date))}</p>
      <ul class="versions">${vs.map((v, i) => `<li><div><strong>${OPS[v.op] || v.op}</strong> <small>${esc(D.fmtDateTime(v.changed_at))}</small><p>${esc(desc(v.data))}</p></div>
        ${i === 0 ? `<span class="pill">الحالية</span>` : `<button class="btn small" data-ver="${i}">استرجاع</button>`}</li>`).join("") || `<li class="muted">لا يوجد سجل</li>`}</ul>
      <div class="actions"><button class="btn" data-close>إغلاق</button></div>`);
    $("#modal-body").querySelectorAll("[data-ver]").forEach(b => b.addEventListener("click", async () => {
      try { await Store.restoreVersion(e, vs[Number(b.dataset.ver)]); closeModal(); toast("تم استرجاع النسخة"); after && after(); }
      catch (err) { toast(err.message); }
    }));
  }

  // ---------- صفحة السجل ----------
  const hist = { from: D.addDays(D.todayISO(), -30), to: D.todayISO(), cat: "", q: "", deleted: false };
  async function renderHistory() {
    view.innerHTML = `
      <section class="card">
        <h2>سجل الإنجازات</h2>
        <form id="hist-filter" class="filters">
          <label>من <input type="date" name="from" value="${hist.from}"></label>
          <label>إلى <input type="date" name="to" value="${hist.to}"></label>
          <label>النوع <select name="cat"><option value="">الكل</option>${HABITS.map(h => `<option value="${h.key}" ${hist.cat === h.key ? "selected" : ""}>${h.icon} ${esc(h.title)}</option>`).join("")}<option value="custom" ${hist.cat === "custom" ? "selected" : ""}>✨ إنجاز خاص</option></select></label>
          <label>بحث <input name="q" value="${esc(hist.q)}" placeholder="كلمة في العنوان أو الملاحظات"></label>
          <label class="switch-row"><input type="checkbox" name="deleted" ${hist.deleted ? "checked" : ""}> المحذوفات فقط</label>
        </form>
        <div class="actions wrap"><button class="btn" id="exp-csv">⬇️ تصدير CSV</button><button class="btn" id="exp-xlsx">⬇️ تصدير Excel</button></div>
      </section>
      <section id="hist-list"><div class="loading">جارٍ التحميل…</div></section>`;
    const form = $("#hist-filter");
    form.addEventListener("input", () => { hist.from = form.from.value; hist.to = form.to.value; hist.cat = form.cat.value; hist.q = form.q.value; hist.deleted = form.deleted.checked; loadList(); });
    let current = [];
    const filtered = () => current;
    $("#exp-csv").addEventListener("click", () => Exporter.csv(filtered().filter(e => !e.deleted_at), `rihlati_${hist.from}_${hist.to}.csv`));
    $("#exp-xlsx").addEventListener("click", async () => { try { await Exporter.xlsx(filtered().filter(e => !e.deleted_at), `rihlati_${hist.from}_${hist.to}.xlsx`); } catch (e) { toast(e.message); } });
    async function loadList() {
      let rows = await Store.listEntries({ from: hist.from || undefined, to: hist.to || undefined, includeDeleted: true });
      rows = rows.filter(e => (hist.deleted ? !!e.deleted_at : !e.deleted_at) && (!hist.cat || e.category === hist.cat))
        .filter(e => !hist.q || ((e.title || "") + " " + (e.notes || "")).includes(hist.q))
        .filter(e => e.category === "custom" || e.done || Number(e.amount) > 0 || e.notes || e.deleted_at)
        .sort((a, b) => b.entry_date.localeCompare(a.entry_date) || (b.updated_at || "").localeCompare(a.updated_at || ""));
      current = rows;
      const groups = {}; rows.forEach(e => (groups[e.entry_date] = groups[e.entry_date] || []).push(e));
      $("#hist-list").innerHTML = Object.keys(groups).map(d => `
        <div class="card day-group"><h3>${esc(D.long(d))}</h3><ul class="hist-items">${groups[d].map(e => {
          const h = habitByKey(e.category);
          const val = e.category === "custom" ? esc(e.title) : `${esc(h.title)} — ${h.type === "count" ? `${e.amount ?? 0} ${esc(h.unit)}` : (e.done ? "تم ✓" : "لم يتم")}`;
          return `<li><div><span>${h.icon}</span> ${val}${e.notes && e.category !== "custom" ? `<p class="muted">${esc(e.notes)}</p>` : e.category === "custom" && e.notes ? `<p class="muted">${esc(e.notes)}</p>` : ""}<small class="muted">آخر تعديل: ${esc(D.fmtDateTime(e.updated_at))}</small></div>
          <div class="row-actions">${e.deleted_at ? `<button class="link" data-restore="${e.id}">استرجاع</button>` : `<button class="link" data-edit="${e.id}">تعديل</button><button class="link danger" data-del="${e.id}">حذف</button>`}<button class="link" data-ver="${e.id}">السجل</button></div></li>`;
        }).join("")}</ul></div>`).join("") || `<div class="card muted">لا توجد سجلات في هذه الفترة.</div>`;
      const find = id => rows.find(e => e.id === id);
      $("#hist-list").querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => editEntry(find(b.dataset.edit), loadList)));
      $("#hist-list").querySelectorAll("[data-ver]").forEach(b => b.addEventListener("click", () => showVersions(find(b.dataset.ver), loadList)));
      $("#hist-list").querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => { if (!confirm("حذف هذا السجل؟ يمكن استرجاعه لاحقاً.")) return; await Store.deleteEntry(find(b.dataset.del)); toast("حُذف"); loadList(); }));
      $("#hist-list").querySelectorAll("[data-restore]").forEach(b => b.addEventListener("click", async () => {
        try { await Store.restoreEntry(find(b.dataset.restore)); toast("تم الاسترجاع"); loadList(); } catch (err) { toast(err.message.includes("duplicate") ? "يوجد سجل آخر لنفس العبادة في هذا اليوم" : err.message); }
      }));
    }
    loadList();
  }

  // ---------- التقرير الأسبوعي ----------
  function reportBody(s, title, prev) {
    const diff = prev ? s.score - prev.score : null;
    return `
      <section class="card stats">
        <div class="stat"><b>${s.score}٪</b><span>نسبة الإنجاز</span>${diff !== null ? `<em class="${diff >= 0 ? "up" : "down"}">${diff >= 0 ? "▲" : "▼"} ${Math.abs(diff)}٪ عن الفترة السابقة</em>` : ""}</div>
        <div class="stat"><b>${s.activeDays}/${s.days}</b><span>أيام النشاط</span></div>
        <div class="stat"><b>${s.custom.length}</b><span>إنجازات خاصة</span></div>
      </section>
      <section class="card"><p class="encourage">${esc(Reports.encouragement(s.score))}</p>
        ${s.best && s.best.pct > 0 ? `<p>🌟 أفضل عبادة: <b>${esc(s.best.habit.title)}</b> (${s.best.pct}٪)</p>` : ""}
        ${s.weakest && s.weakest.pct < 100 ? `<p>🎯 تحتاج اهتماماً: <b>${esc(s.weakest.habit.title)}</b> (${s.weakest.pct}٪)</p>` : ""}
      </section>
      <section class="card"><h2>تفصيل العبادات</h2>
        <table class="report-table"><thead><tr><th>العبادة</th><th>الأيام</th><th>المجموع</th><th class="bar-col">النسبة</th></tr></thead><tbody>
        ${s.rows.map(r => `<tr><td>${r.habit.icon} ${esc(r.habit.title)}</td><td>${r.daysDone}/${r.eligible}</td><td>${r.habit.type === "count" ? `${r.total} ${esc(r.habit.unit)}` : "—"}</td><td class="bar-col"><div class="bar"><i style="width:${r.pct}%"></i></div></td></tr>`).join("")}
        </tbody></table></section>
      ${s.custom.length ? `<section class="card"><h2>الإنجازات الخاصة</h2><ul class="plain">${s.custom.map(c => `<li>✨ <b>${esc(D.short(c.entry_date))}</b>: ${esc(c.title)}${c.notes ? ` — <span class="muted">${esc(c.notes)}</span>` : ""}</li>`).join("")}</ul></section>` : ""}`;
  }

  async function renderWeek() {
    const { start, end } = D.weekRange(state.weekOf);
    const prevR = D.weekRange(D.addDays(start, -1));
    const all = await Store.listEntries({ from: prevR.start, to: end });
    const s = Reports.summarize(all.filter(e => e.entry_date >= start), start, end, settings.hidden_habits);
    const prev = Reports.summarize(all.filter(e => e.entry_date < start), prevR.start, prevR.end, settings.hidden_habits);
    const isCurrent = end >= D.todayISO();
    view.innerHTML = `
      <section class="card period-head">
        <button class="icon-btn" data-w="7" ${isCurrent ? "disabled" : ""} aria-label="الأسبوع التالي">›</button>
        <div><h2>التقرير الأسبوعي</h2><p>${esc(D.long(start))} — ${esc(D.long(end))}</p></div>
        <button class="icon-btn" data-w="-7" aria-label="الأسبوع السابق">‹</button>
      </section>
      <section class="card week-strip">${s.perDay.map(d => `<div class="wday" title="${d.done} عبادات"><span>${esc(D.dayName(d.date))}</span><i style="--p:${d.pct}"></i><b>${d.pct}٪${d.excused ? " 🌸" : ""}</b></div>`).join("")}</section>
      ${reportBody(s, "التقرير الأسبوعي", prev)}
      <section class="card">
        <p class="muted">📧 يُرسل هذا التقرير إلى بريدك في Outlook كل جمعة الساعة ${esc(settings.weekly_report_time)} بتوقيت دبي ${settings.weekly_report_enabled && !settings.alerts_paused ? "" : "(الإرسال موقوف حالياً من الإعدادات)"} — بعد إكمال ربط البريد في المرحلة 3.</p>
        <div class="actions wrap"><button class="btn" id="copy-rep">📋 نسخ نص التقرير</button><button class="btn" id="exp-w">⬇️ Excel</button><button class="btn" id="exp-wc">⬇️ CSV</button></div>
      </section>`;
    view.querySelectorAll("[data-w]").forEach(b => b.addEventListener("click", () => { state.weekOf = D.addDays(state.weekOf, Number(b.dataset.w)); renderWeek(); }));
    const weekEntries = all.filter(e => e.entry_date >= start);
    $("#copy-rep").addEventListener("click", async () => { const t = Reports.textReport(s, "التقرير الأسبوعي — رحلتي إلى الله"); try { await navigator.clipboard.writeText(t); toast("نُسخ التقرير"); } catch (e) { openModal(`<textarea class="copy-area" rows="14">${esc(t)}</textarea><div class="actions"><button class="btn" data-close>إغلاق</button></div>`); } });
    $("#exp-w").addEventListener("click", async () => { try { await Exporter.xlsx(weekEntries, `rihlati_week_${start}.xlsx`); } catch (e) { toast(e.message); } });
    $("#exp-wc").addEventListener("click", () => Exporter.csv(weekEntries, `rihlati_week_${start}.csv`));
  }

  // ---------- التقارير الشهرية ----------
  async function renderMonth() {
    const ym = state.month;
    const r = D.monthRange(ym);
    const [y, m] = ym.split("-").map(Number);
    const prevYm = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
    const nextYm = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
    const pr = D.monthRange(prevYm);
    const all = await Store.listEntries({ from: pr.start, to: r.end });
    const end = r.end > D.todayISO() ? D.todayISO() : r.end;
    const entries = all.filter(e => e.entry_date >= r.start);
    const s = Reports.summarize(entries, r.start, end < r.start ? r.start : end, settings.hidden_habits);
    const prev = Reports.summarize(all.filter(e => e.entry_date < r.start), pr.start, pr.end, settings.hidden_habits);
    const pctByDay = Object.fromEntries(s.perDay.map(d => [d.date, d.pct]));
    const lead = (D.weekday(r.start) + 1) % 7; // السبت أول الأسبوع
    const cells = Array(lead).fill(`<div class="cal-cell empty"></div>`).concat(D.eachDay(r.start, r.end).map(d => {
      const p = pctByDay[d]; const future = d > D.todayISO();
      return `<div class="cal-cell ${future ? "future" : ""}" style="--p:${p || 0}" title="${p ?? 0}٪"><span>${Number(d.slice(8))}</span></div>`;
    }));
    view.innerHTML = `
      <section class="card period-head">
        <button class="icon-btn" data-m="${nextYm}" ${nextYm > D.todayISO().slice(0, 7) ? "disabled" : ""} aria-label="الشهر التالي">›</button>
        <div><h2>التقرير الشهري</h2><p>${esc(D.monthName(ym))}</p><input type="month" id="m-pick" value="${ym}" max="${D.todayISO().slice(0, 7)}"></div>
        <button class="icon-btn" data-m="${prevYm}" aria-label="الشهر السابق">‹</button>
      </section>
      <section class="card"><div class="cal-head">${["سبت", "أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة"].map(x => `<span>${x}</span>`).join("")}</div><div class="calendar">${cells.join("")}</div>
        <div class="legend"><span>أقل</span><i style="--p:0"></i><i style="--p:25"></i><i style="--p:50"></i><i style="--p:75"></i><i style="--p:100"></i><span>أكثر</span></div></section>
      ${reportBody(s, "التقرير الشهري", prev)}
      <section class="card"><div class="actions wrap"><button class="btn" id="copy-m">📋 نسخ نص التقرير</button><button class="btn" id="exp-m">⬇️ Excel</button><button class="btn" id="exp-mc">⬇️ CSV</button></div></section>`;
    view.querySelectorAll("[data-m]").forEach(b => b.addEventListener("click", () => { state.month = b.dataset.m; renderMonth(); }));
    $("#m-pick").addEventListener("change", e => { if (e.target.value) { state.month = e.target.value; renderMonth(); } });
    $("#copy-m").addEventListener("click", async () => { const t = Reports.textReport(s, `التقرير الشهري — ${D.monthName(ym)}`); try { await navigator.clipboard.writeText(t); toast("نُسخ التقرير"); } catch (e) { openModal(`<textarea class="copy-area" rows="14">${esc(t)}</textarea><div class="actions"><button class="btn" data-close>إغلاق</button></div>`); } });
    $("#exp-m").addEventListener("click", async () => { try { await Exporter.xlsx(entries, `rihlati_${ym}.xlsx`); } catch (e) { toast(e.message); } });
    $("#exp-mc").addEventListener("click", () => Exporter.csv(entries, `rihlati_${ym}.csv`));
  }

  // ---------- الإعدادات ----------
  let settingsTimer = null;
  function saveSettingsSoon() {
    setStatus("saving", "جارٍ حفظ الإعدادات…");
    clearTimeout(settingsTimer);
    settingsTimer = setTimeout(async () => {
      try { await Store.saveSettings(settings); setStatus("ok", "حُفظت الإعدادات ✓"); Notify.start(() => settings); }
      catch (e) { setStatus("err", "تعذّر حفظ الإعدادات"); toast(e.message); }
    }, 400);
  }

  function renderSettings() {
    const perm = Notify.permission();
    const permText = { granted: "مسموح ✓", denied: "مرفوض — فعّلها من إعدادات المتصفح", default: "لم تُطلب بعد", unsupported: "غير مدعومة في هذا المتصفح" }[perm];
    const s = settings;
    view.innerHTML = `
      <section class="card">
        <h2>الحساب والتخزين</h2>
        ${Store.mode === "local"
          ? `<p>📱 <b>الوضع المحلي:</b> تُحفظ البيانات تلقائياً في هذا المتصفح فقط. بعد ربط Supabase (المرحلة 2) ستُحفظ في قاعدة بيانات خاصة بتسجيل دخول، ويمكن نقل هذه البيانات إليها.</p>`
          : `<p>☁️ متصل بقاعدة البيانات كـ <b dir="ltr">${esc(Store.user && Store.user.email)}</b></p><div class="actions wrap"><button class="btn" id="migrate">نقل البيانات المحلية إلى السحابة</button><button class="btn danger" id="logout">تسجيل الخروج</button></div>`}
      </section>

      <section class="card">
        <h2>التنبيهات</h2>
        <label class="switch-row big"><input type="checkbox" data-s="alerts_paused" ${s.alerts_paused ? "checked" : ""}> ⏸️ إيقاف جميع التنبيهات مؤقتاً</label>
        <fieldset ${s.alerts_paused ? "disabled" : ""}>
          <label class="switch-row"><input type="checkbox" data-s="daily_reminder_enabled" ${s.daily_reminder_enabled ? "checked" : ""}> التذكير اليومي</label>
          <div class="times">${(s.reminder_times || []).map((t, i) => `<span class="time-chip"><input type="time" data-time="${i}" value="${t}"><button class="link danger" data-rm="${i}" aria-label="حذف الموعد">✕</button></span>`).join("")}
            <button class="btn small" id="add-time">+ موعد</button></div>
          <hr>
          <label class="switch-row"><input type="checkbox" id="bn" ${s.browser_notifications ? "checked" : ""} ${perm === "unsupported" ? "disabled" : ""}> إشعارات المتصفح/الجوال</label>
          <p class="muted">الصلاحية: ${permText}. تظهر الإشعارات حين يكون التطبيق مفتوحاً أو مثبتاً ونشطاً.</p>
          <button class="btn small" id="test-n">🔔 إشعار تجريبي</button>
          <hr>
          <label class="switch-row"><input type="checkbox" data-s="calendar_reminders_enabled" ${s.calendar_reminders_enabled ? "checked" : ""}> تذكيرات يومية في Outlook Calendar</label>
          <label class="switch-row"><input type="checkbox" data-s="weekly_report_enabled" ${s.weekly_report_enabled ? "checked" : ""}> إرسال التقرير الأسبوعي كل جمعة</label>
          <label>وقت إرسال التقرير (الجمعة، بتوقيت دبي) <input type="time" data-s="weekly_report_time" value="${s.weekly_report_time}"></label>
          <label>بريد Outlook لاستلام التقرير <input type="email" dir="ltr" data-s="report_email" value="${esc(s.report_email)}" placeholder="name@outlook.com"></label>
          <p class="muted">ربط Outlook يتم عبر Make بتسجيل الدخول الرسمي من Microsoft (OAuth) — لا نطلب كلمة المرور ولا نخزّنها. (المرحلة 3)</p>
        </fieldset>
      </section>

      <section class="card">
        <h2>العبادات المعروضة</h2>
        <div class="habit-toggles">${HABITS.filter(h => !h.noCard).map(h => `<label class="switch-row"><input type="checkbox" data-habit="${h.key}" ${(s.hidden_habits || []).includes(h.key) ? "" : "checked"}> ${h.icon} ${esc(h.title)}</label>`).join("")}</div>
      </section>

      <section class="card">
        <h2>البيانات</h2>
        <div class="actions wrap"><button class="btn" id="all-xlsx">⬇️ تصدير الكل Excel</button><button class="btn" id="all-csv">⬇️ تصدير الكل CSV</button><button class="btn" id="backup">💾 نسخة احتياطية JSON</button></div>
      </section>
      <p class="muted center">رحلتي إلى الله — الإصدار 1.0</p>`;

    view.querySelectorAll("[data-s]").forEach(el => el.addEventListener("change", () => {
      settings[el.dataset.s] = el.type === "checkbox" ? el.checked : el.value;
      saveSettingsSoon();
      if (el.dataset.s === "alerts_paused") renderSettings();
    }));
    view.querySelectorAll("[data-time]").forEach(el => el.addEventListener("change", () => { settings.reminder_times[Number(el.dataset.time)] = el.value; settings.reminder_times.sort(); saveSettingsSoon(); }));
    view.querySelectorAll("[data-rm]").forEach(el => el.addEventListener("click", () => { settings.reminder_times.splice(Number(el.dataset.rm), 1); saveSettingsSoon(); renderSettings(); }));
    $("#add-time").addEventListener("click", () => { settings.reminder_times = [...(settings.reminder_times || []), "12:00"].sort(); saveSettingsSoon(); renderSettings(); });
    view.querySelectorAll("[data-habit]").forEach(el => el.addEventListener("change", () => {
      const set = new Set(settings.hidden_habits || []); el.checked ? set.delete(el.dataset.habit) : set.add(el.dataset.habit);
      settings.hidden_habits = [...set]; saveSettingsSoon();
    }));
    $("#bn").addEventListener("change", async e => {
      if (e.target.checked) {
        const p = await Notify.requestPermission();
        if (p !== "granted") { e.target.checked = false; toast(p === "denied" ? "رُفضت الصلاحية — فعّلها من إعدادات المتصفح" : "لم تُمنح الصلاحية"); renderSettings(); return; }
        await Notify.registerSW();
      }
      settings.browser_notifications = e.target.checked; saveSettingsSoon(); renderSettings();
    });
    $("#test-n").addEventListener("click", async () => {
      const p = await Notify.requestPermission();
      if (p !== "granted") return toast("يجب السماح بالإشعارات أولاً");
      const ok = await Notify.show("رحلتي إلى الله", "هذا إشعار تجريبي — التنبيهات تعمل ✓");
      toast(ok ? "أُرسل الإشعار التجريبي" : "تعذّر عرض الإشعار");
    });
    const allEntries = () => Store.listEntries({});
    $("#all-xlsx").addEventListener("click", async () => { try { await Exporter.xlsx(await allEntries(), `rihlati_all_${D.todayISO()}.xlsx`); } catch (e) { toast(e.message); } });
    $("#all-csv").addEventListener("click", async () => Exporter.csv(await allEntries(), `rihlati_all_${D.todayISO()}.csv`));
    $("#backup").addEventListener("click", async () => {
      const data = { exported_at: new Date().toISOString(), entries: await Store.listEntries({ includeDeleted: true }), settings };
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })); a.download = `rihlati_backup_${D.todayISO()}.json`; a.click();
    });
    if ($("#logout")) $("#logout").addEventListener("click", async () => { await Store.signOut(); location.reload(); });
    if ($("#migrate")) $("#migrate").addEventListener("click", async () => {
      const b = Store.localBackup();
      if (!b.entries.length) return toast("لا توجد بيانات محلية في هذا المتصفح");
      if (!confirm(`نقل ${b.entries.length} سجل من هذا المتصفح إلى السحابة؟`)) return;
      try { await Store.importEntries(b.entries); toast("تم نقل البيانات ✓"); } catch (e) { toast(e.message); }
    });
  }

  // ---------- تسجيل الدخول ----------
  function renderLogin() {
    document.body.classList.add("auth");
    view.innerHTML = `<section class="card login">
      <img src="icons/icon.svg" alt="" class="login-icon"><h2>تسجيل الدخول</h2>
      <p class="muted">هذا التطبيق خاص، الدخول بالحساب المسجّل فقط.</p>
      <form id="login" class="form">
        <label>البريد الإلكتروني <input type="email" name="email" dir="ltr" required autocomplete="username"></label>
        <label>كلمة المرور <input type="password" name="password" dir="ltr" required autocomplete="current-password"></label>
        <button class="btn primary">دخول</button>
        <p id="login-err" class="error" hidden></p>
      </form></section>`;
    $("#login").addEventListener("submit", async e => {
      e.preventDefault(); const f = e.target; const err = $("#login-err"); err.hidden = true;
      try { await Store.signIn(f.email.value.trim(), f.password.value); location.hash = "#/today"; location.reload(); }
      catch (x) { err.textContent = x.message === "Invalid login credentials" ? "البريد أو كلمة المرور غير صحيحة" : x.message; err.hidden = false; }
    });
  }

  // ---------- التوجيه ----------
  const routes = { today: renderToday, history: renderHistory, week: renderWeek, month: renderMonth, settings: renderSettings };
  async function route() {
    const name = (location.hash.replace("#/", "") || "today").split("?")[0];
    const fn = routes[name] || renderToday;
    document.querySelectorAll(".tabbar a").forEach(a => a.classList.toggle("active", a.dataset.route === (routes[name] ? name : "today")));
    try { await fn(); } catch (e) { console.error(e); view.innerHTML = `<div class="card error">حدث خطأ: ${esc(e.message)}</div>`; }
    view.focus({ preventScroll: true }); window.scrollTo(0, 0);
  }

  async function boot() {
    $("#mode-badge").textContent = Store.mode === "local" ? "الوضع المحلي" : "متصل بالسحابة";
    let step = "تحميل مكتبة قاعدة البيانات";
    try {
      const u = await Store.init();
      if (!u) { renderLogin(); return; }
      step = "قراءة الإعدادات من قاعدة البيانات";
      settings = await Store.getSettings();
    } catch (e) {
      console.error(e);
      const m = String(e && e.message || e);
      let hint = "";
      if (/does not exist|Could not find the table|schema cache/i.test(m)) hint = "الجداول غير موجودة: شغّل ملف supabase/schema.sql في SQL Editor.";
      else if (/Invalid API key|apikey|JWT/i.test(m)) hint = "المفتاح العام غير صحيح في js/config.js.";
      else if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) hint = "تعذّر الوصول إلى خادم Supabase: تحقق من الإنترنت أو من رابط المشروع.";
      else if (/permission denied|row-level security/i.test(m)) hint = "صلاحيات الجداول غير مكتملة: أعد تشغيل schema.sql.";
      view.innerHTML = `<div class="card error"><h2>تعذّر الاتصال</h2><p>الخطوة: ${esc(step)}</p><p>${esc(hint)}</p><p class="muted" dir="ltr">${esc(m)}</p>
        <div class="actions wrap"><button class="btn" onclick="location.reload()">إعادة المحاولة</button><button class="btn" id="boot-logout">تسجيل الخروج</button></div></div>`;
      const lo = document.getElementById("boot-logout"); if (lo) lo.onclick = async () => { try { await Store.signOut(); } catch (x) {} localStorage.clear(); location.reload(); };
      return;
    }
    window.addEventListener("hashchange", route);
    route();
    Notify.registerSW();
    Notify.start(() => settings);
  }
  window.RihlaApp = { get settings() { return settings; } };
  boot();
})();
