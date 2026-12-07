// واجهة «أبطال رحلتي» — للابن: تسجيل الصلوات والقرآن، ولولي الأمر: المتابعة والتقارير
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = n => String(Number(n || 0));
  const view = $("#view");
  const S = Stars;
  const st = { profile: null, day: D.todayISO(), weekOf: D.todayISO(), month: D.todayISO().slice(0, 7), days: [], childTab: "week" };

  function toast(msg, ms = 2600) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => t.hidden = true, ms); }
  function setStatus(kind, text) { const el = $("#save-status"); el.className = "save-status " + kind; el.textContent = text; }
  function celebrate(text) {
    const c = $("#celebrate"); c.innerHTML = `<div class="burst">${"⭐🌟✨".repeat(4).split("").filter(x => x.trim()).map((s, i) => `<i style="--i:${i}">${s}</i>`).join("")}</div><p>${esc(text)}</p>`;
    c.hidden = false; clearTimeout(c._h); c._h = setTimeout(() => c.hidden = true, 2400);
  }
  $("#celebrate").addEventListener("click", () => $("#celebrate").hidden = true);

  // ---------- مكوّنات مشتركة ----------
  const statusIcon = v => S.STATUS[v || 0].icon;
  function weekGrid(days, start) {
    const byDay = Object.fromEntries(days.map(d => [d.day, d]));
    const today = D.todayISO();
    const rows = D.eachDay(start, D.addDays(start, 6)).map(day => {
      const d = byDay[day], future = day > today;
      return `<tr class="${future ? "future" : ""} ${day === today ? "is-today" : ""}">
        <th>${esc(D.dayName(day))}<small>${esc(D.short(day))}</small></th>
        ${S.PRAYERS.map(p => `<td title="${esc(S.STATUS[d ? d[p.key] || 0 : 0].label)}">${future ? "" : statusIcon(d && d[p.key])}</td>`).join("")}
        <td>${future ? "" : num(d ? d.quran_pages : 0)}</td>
        <td class="stars-col">${future ? "" : num(S.dayStars(d))}</td></tr>`;
    }).join("");
    return `<div class="table-wrap"><table class="week-grid"><thead><tr><th></th>${S.PRAYERS.map(p => `<th>${p.name}</th>`).join("")}<th>📖</th><th>⭐</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="legend">${S.STATUS.slice(1).reverse().map(s => `${s.icon} ${s.short}`).join(" · ")} · ⚪ لم تُسجَّل</p>`;
  }
  function weekNav(start) {
    const end = D.addDays(start, 6), cur = D.weekRange(D.todayISO()).start;
    return `<section class="card period-head">
      <button class="icon-btn" data-wk="7" ${start >= cur ? "disabled" : ""} aria-label="الأسبوع التالي">›</button>
      <div><strong>${start === cur ? "هذا الأسبوع" : "الأسبوع"}</strong><br><small class="muted">${esc(D.short(start))} — ${esc(D.short(end))}</small></div>
      <button class="icon-btn" data-wk="-7" aria-label="الأسبوع السابق">‹</button></section>`;
  }
  function bindWeekNav(rerender) {
    view.querySelectorAll("[data-wk]").forEach(b => b.addEventListener("click", () => { st.weekOf = D.addDays(st.weekOf, Number(b.dataset.wk)); rerender(); }));
  }
  function goalCard(member, wk, mine) {
    const pct = Math.min(100, Math.round(wk.stars / member.weekly_goal * 100));
    const done = wk.stars >= member.weekly_goal;
    return `<section class="card goal ${done ? "won" : ""}">
      <div class="goal-head"><h2>${done ? "🎉 حققت هدف الأسبوع!" : "🎯 هدف الأسبوع"}</h2><b dir="ltr">⭐ ${num(wk.stars)} / ${num(member.weekly_goal)}</b></div>
      <div class="bar big"><i style="width:${pct}%"></i></div>
      ${member.reward ? `<p class="reward">🎁 المكافأة: ${esc(member.reward)}</p>` : ""}
      ${!done && mine ? `<p class="muted">باقي لك ${num(member.weekly_goal - wk.stars)} نجمة — الأسبوع ينتهي يوم الجمعة</p>` : ""}
    </section>`;
  }
  function statsCards(t) {
    return `<div class="stats">
      <div class="stat"><b>${num(t.stars)}</b><span>⭐ نجمة</span></div>
      <div class="stat"><b>${num(t.streak)}</b><span>🔥 أيام متتالية</span></div>
      <div class="stat"><b>${num(t.pages)}</b><span>📖 صفحة</span></div>
      <div class="stat"><b>${num(t.mosque)}</b><span>🕌 في المسجد</span></div>
      <div class="stat"><b>${num(t.fullDays)}</b><span>✋ أيام كاملة</span></div>
      <div class="stat"><b>${num(t.bestStreak)}</b><span>🏅 أطول سلسلة</span></div></div>`;
  }
  function levelBlock(total) {
    const lv = S.level(total);
    return `<div class="level"><span class="lv-ico">${lv.icon}</span><div><strong>المستوى: ${esc(lv.name)}</strong>
      <div class="bar"><i style="width:${lv.pct}%"></i></div>
      <small class="muted">${lv.next ? `باقي ${num(lv.toNext)} نجمة للمستوى «${esc(lv.next.name)}» ${lv.next.icon}` : "وصلت أعلى مستوى، ما شاء الله!"}</small></div></div>`;
  }
  function badgesGrid(t) {
    return `<div class="badges">${S.BADGES.map(b => { const ok = b.test(t);
      return `<div class="badge ${ok ? "got" : ""}"><span>${b.icon}</span><b>${esc(b.name)}</b><small>${esc(b.desc)}</small></div>`; }).join("")}</div>`;
  }

  // ================= واجهة الابن =================
  const saveQ = { timer: null, running: false, pending: null };
  function queueSave(day) {
    saveQ.pending = { ...day }; setStatus("saving", "جارٍ الحفظ…");
    clearTimeout(saveQ.timer); saveQ.timer = setTimeout(flushSave, 350);
  }
  async function flushSave() {
    if (saveQ.running || !saveQ.pending) return;
    saveQ.running = true; const d = saveQ.pending; saveQ.pending = null;
    try { await KStore.saveDay(d); setStatus("ok", "تم الحفظ ✓"); }
    catch (e) { console.error(e); setStatus("err", "تعذّر الحفظ"); toast(e.message); if (!saveQ.pending) { saveQ.pending = d; setTimeout(flushSave, 4000); } }
    finally { saveQ.running = false; if (saveQ.pending) flushSave(); }
  }
  window.addEventListener("beforeunload", e => { if (saveQ.pending || saveQ.running) { e.preventDefault(); e.returnValue = ""; } });

  const emptyDay = day => ({ day, fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0, quran_pages: 0, quran_where: null });
  async function loadMyDays() { st.days = await KStore.listDays(KStore.user.id); }
  const myDay = day => st.days.find(d => d.day === day);
  function upsertLocal(d) { const i = st.days.findIndex(x => x.day === d.day); if (i >= 0) st.days[i] = d; else st.days.push(d); }

  async function kidToday() {
    const me = st.profile.me, today = D.todayISO();
    if (st.day !== today && st.day !== D.addDays(today, -1)) st.day = today;
    await loadMyDays();
    const draw = () => {
      const d = myDay(st.day) || emptyDay(st.day);
      const t = S.totals(st.days, today), wk = S.weekSummary(st.days, D.weekRange(today).start);
      const done = S.prayedCount(d);
      view.innerHTML = `
        <section class="card hello">
          <div><h2>السلام عليكم يا ${esc(me.name)} 👋</h2><p class="muted">${esc(D.long(st.day))} · ${esc(D.hijri(st.day))}</p></div>
          <div class="hello-stats"><span class="chip">🔥 ${num(t.streak)}</span><span class="chip gold">⭐ ${num(S.dayStars(d))}</span></div>
        </section>
        <div class="seg day-seg" role="tablist">
          <button class="${st.day === today ? "on" : ""}" data-setday="${today}">اليوم</button>
          <button class="${st.day !== today ? "on" : ""}" data-setday="${D.addDays(today, -1)}">أمس</button>
        </div>
        <section class="card">
          <div class="sec-head"><h2>🕌 صلواتي</h2><span class="pill ${done === 5 ? "ok" : ""}">${num(done)} / 5</span></div>
          <div class="prayers">${S.PRAYERS.map(p => prayerRow(p, d[p.key] || 0)).join("")}</div>
          <p class="hint">🕌 المسجد = 3 نجوم · ⏰ في وقتها = 2 · 🕐 متأخرة = 1 · الخمس كاملة = +5</p>
        </section>
        <section class="card quran">
          <div class="sec-head"><h2>📖 قراءة القرآن</h2><span class="muted">نجمة لكل صفحة</span></div>
          <div class="stepper big"><button class="step" data-q="-1" aria-label="أنقص صفحة">−</button>
            <input id="q-pages" type="number" inputmode="numeric" min="0" max="604" value="${d.quran_pages || 0}" aria-label="عدد الصفحات"><span class="unit">صفحة</span>
            <button class="step" data-q="1" aria-label="زد صفحة">+</button></div>
          <div class="quick">${[1, 2, 5, 10].map(n => `<button class="btn small" data-qa="${n}">+${num(n)}</button>`).join("")}</div>
          <label>وين وصلت؟ <input id="q-where" maxlength="120" placeholder="مثال: سورة الكهف صفحة 300" value="${esc(d.quran_where || "")}"></label>
        </section>
        ${goalCard(me, wk, true)}
        <section class="card">${levelBlock(t.stars)}</section>`;

      view.querySelectorAll("[data-setday]").forEach(b => b.addEventListener("click", () => { st.day = b.dataset.setday; draw(); }));
      view.querySelectorAll("[data-pr]").forEach(b => b.addEventListener("click", () => {
        const [key, v] = b.dataset.pr.split(":"); const cur = myDay(st.day) || emptyDay(st.day);
        const before = S.prayedCount(cur);
        const nd = { ...cur, [key]: cur[key] === Number(v) ? 0 : Number(v) };
        upsertLocal(nd); queueSave(nd); draw();
        if (before < 5 && S.prayedCount(nd) === 5) celebrate(`ما شاء الله يا ${me.name}! صليت الخمس +${S.FULL_BONUS} نجوم`);
        else if (nd[key] === 3) toast("بارك الله فيك، صلاة في المسجد ⭐⭐⭐");
      }));
      const setPages = n => { const cur = myDay(st.day) || emptyDay(st.day); const nd = { ...cur, quran_pages: Math.max(0, Math.min(604, n | 0)) }; upsertLocal(nd); queueSave(nd); draw(); };
      view.querySelectorAll("[data-q]").forEach(b => b.addEventListener("click", () => setPages(Number($("#q-pages").value || 0) + Number(b.dataset.q))));
      view.querySelectorAll("[data-qa]").forEach(b => b.addEventListener("click", () => { setPages(Number($("#q-pages").value || 0) + Number(b.dataset.qa)); toast("أحسنت! كل حرف بعشر حسنات 📖"); }));
      $("#q-pages").addEventListener("change", e => setPages(Number(e.target.value || 0)));
      $("#q-where").addEventListener("input", e => { const cur = myDay(st.day) || emptyDay(st.day); const nd = { ...cur, quran_where: e.target.value.trim() || null }; upsertLocal(nd); queueSave(nd); });
    };
    draw();
  }
  function prayerRow(p, v) {
    return `<div class="prayer ${v ? "done s" + v : ""}">
      <div class="p-name"><span>${p.icon}</span><b>${p.name}</b></div>
      <div class="p-opts">${[3, 2, 1].map(x => `<button class="opt ${v === x ? "on" : ""}" data-pr="${p.key}:${x}" aria-pressed="${v === x}" aria-label="${p.name}: ${S.STATUS[x].label}">${S.STATUS[x].icon}<small>${S.STATUS[x].short}</small></button>`).join("")}</div>
    </div>`;
  }

  async function kidWeek() {
    await loadMyDays();
    const start = D.weekRange(st.weekOf).start, wk = S.weekSummary(st.days, start);
    view.innerHTML = `${weekNav(start)}
      ${goalCard(st.profile.me, wk, start === D.weekRange(D.todayISO()).start)}
      <section class="card">${weekGrid(st.days, start)}</section>
      <section class="card"><div class="stats">
        <div class="stat"><b>${num(wk.prayers)}</b><span>صلاة من 35</span></div>
        <div class="stat"><b>${num(wk.mosque)}</b><span>🕌 في المسجد</span></div>
        <div class="stat"><b>${num(wk.pages)}</b><span>📖 صفحة</span></div></div></section>`;
    bindWeekNav(kidWeek);
  }

  async function kidBadges() {
    await loadMyDays();
    const t = S.totals(st.days, D.todayISO());
    view.innerHTML = `<section class="card">${levelBlock(t.stars)}</section>
      <section class="card">${statsCards(t)}</section>
      <section class="card"><h2>🏅 أوسمتي</h2>${badgesGrid(t)}</section>
      <section class="card center"><p class="muted">مسجّل باسم ${esc(st.profile.me.name)}</p><button class="btn" id="logout">تسجيل الخروج</button></section>`;
    $("#logout").addEventListener("click", logout);
  }

  // ================= واجهة ولي الأمر =================
  async function parentHome() {
    const kids = st.profile.children, today = D.todayISO();
    if (!kids.length) {
      view.innerHTML = `<section class="card center"><h2>أهلاً بك 👋</h2><p>لم تُضِف أبناءك بعد.</p><a class="btn primary" href="#/settings">إضافة ابن</a></section>`;
      return;
    }
    view.innerHTML = `<div class="loading">جارٍ التحميل…</div>`;
    const all = await Promise.all(kids.map(k => KStore.listDays(k.user_id)));
    view.innerHTML = `<p class="muted center">${esc(D.long(today))}</p>` + kids.map((k, i) => {
      const days = all[i], d = days.find(x => x.day === today), t = S.totals(days, today), lv = S.level(t.stars);
      const wk = S.weekSummary(days, D.weekRange(today).start), pct = Math.min(100, Math.round(wk.stars / k.weekly_goal * 100));
      return `<a class="card kid-card" href="#/child/${encodeURIComponent(k.user_id)}">
        <div class="kid-head"><h2>${esc(k.name)}</h2><span class="chip">${lv.icon} ${esc(lv.name)}</span><span class="chip">🔥 ${num(t.streak)}</span></div>
        <div class="today-row">${S.PRAYERS.map(p => `<div class="tp ${d && d[p.key] ? "on" : ""}"><span>${statusIcon(d && d[p.key])}</span><small>${p.name}</small></div>`).join("")}</div>
        <p class="kid-line">اليوم: ${num(S.prayedCount(d))} من 5 صلوات · 📖 ${num(d ? d.quran_pages : 0)} صفحة${d && d.quran_where ? ` (${esc(d.quran_where)})` : ""} · ⭐ ${num(S.dayStars(d))}</p>
        <div class="goal-mini"><span>هدف الأسبوع</span><div class="bar"><i style="width:${pct}%"></i></div><b dir="ltr">${num(wk.stars)}/${num(k.weekly_goal)}</b></div>
        <span class="more">التفاصيل والتقارير ‹</span></a>`;
    }).join("");
  }

  async function parentChild(uid) {
    const k = st.profile.children.find(c => c.user_id === uid);
    if (!k) { location.hash = "#/home"; return; }
    view.innerHTML = `<div class="loading">جارٍ التحميل…</div>`;
    const days = await KStore.listDays(uid), today = D.todayISO(), t = S.totals(days, today);
    const draw = () => {
      let body = "";
      if (st.childTab === "week") {
        const start = D.weekRange(st.weekOf).start, wk = S.weekSummary(days, start);
        body = `${weekNav(start)}${goalCard(k, wk, false)}<section class="card">${weekGrid(days, start)}</section>
          <section class="card"><div class="stats"><div class="stat"><b>${num(wk.prayers)}</b><span>صلاة من 35</span></div>
          <div class="stat"><b>${num(wk.mosque)}</b><span>🕌 في المسجد</span></div><div class="stat"><b>${num(wk.pages)}</b><span>📖 صفحة</span></div></div></section>`;
      } else if (st.childTab === "month") body = monthView(days);
      else body = `<section class="card">${levelBlock(t.stars)}</section><section class="card">${statsCards(t)}</section><section class="card"><h2>🏅 الأوسمة</h2>${badgesGrid(t)}</section>`;
      view.innerHTML = `<section class="card child-top"><a href="#/home" class="link">› رجوع</a><h2>${esc(k.name)}</h2></section>
        <div class="seg">${[["week", "الأسبوع"], ["month", "الشهر"], ["badges", "الإنجازات"]].map(([v, l]) => `<button class="${st.childTab === v ? "on" : ""}" data-tab="${v}">${l}</button>`).join("")}</div>${body}`;
      view.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => { st.childTab = b.dataset.tab; draw(); }));
      bindWeekNav(draw);
      view.querySelectorAll("[data-mo]").forEach(b => b.addEventListener("click", () => {
        const [y, m] = st.month.split("-").map(Number); const dt = new Date(Date.UTC(y, m - 1 + Number(b.dataset.mo), 1));
        st.month = dt.toISOString().slice(0, 7); draw(); }));
    };
    draw();
  }

  function monthView(days) {
    const ym = st.month, r = D.monthRange(ym), today = D.todayISO();
    const md = days.filter(d => d.day >= r.start && d.day <= r.end);
    const byDay = Object.fromEntries(md.map(d => [d.day, d]));
    const elapsed = D.eachDay(r.start, r.end).filter(x => x <= today).length;
    const sumF = f => md.reduce((s, d) => s + f(d), 0);
    const prayers = sumF(S.prayedCount), possible = elapsed * 5;
    const onTime = sumF(d => S.PRAYERS.filter(p => d[p.key] >= 2).length), mosque = sumF(d => S.PRAYERS.filter(p => d[p.key] === 3).length);
    const pct = possible ? Math.round(prayers / possible * 100) : 0;
    const lead = (D.weekday(r.start) + 1) % 7;
    const cells = Array(lead).fill(`<span class="cal-cell empty"></span>`).concat(D.eachDay(r.start, r.end).map(x => {
      const d = byDay[x], p = d ? S.prayedCount(d) * 20 : 0;
      return `<span class="cal-cell ${x > today ? "future" : ""}" style="--p:${p}" title="${esc(D.short(x))}: ${S.prayedCount(d)}/5 · ${d ? d.quran_pages : 0} صفحة">${Number(x.slice(8))}</span>`;
    }));
    const cur = today.slice(0, 7);
    return `<section class="card period-head"><button class="icon-btn" data-mo="1" ${ym >= cur ? "disabled" : ""} aria-label="الشهر التالي">›</button>
        <strong>${esc(D.monthName(ym))}</strong><button class="icon-btn" data-mo="-1" aria-label="الشهر السابق">‹</button></section>
      <section class="card"><div class="stats">
        <div class="stat"><b>${num(pct)}٪</b><span>من الصلوات</span></div>
        <div class="stat"><b>${num(possible ? Math.round(onTime / possible * 100) : 0)}٪</b><span>⏰ في وقتها</span></div>
        <div class="stat"><b>${num(mosque)}</b><span>🕌 في المسجد</span></div>
        <div class="stat"><b>${num(sumF(d => Number(d.quran_pages || 0)))}</b><span>📖 صفحة</span></div>
        <div class="stat"><b>${num(md.filter(S.isFull).length)}</b><span>✋ أيام كاملة</span></div>
        <div class="stat"><b>${num(sumF(S.dayStars))}</b><span>⭐ نجمة</span></div></div></section>
      <section class="card"><div class="cal-head">${["سبت", "أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة"].map(x => `<span>${x}</span>`).join("")}</div>
        <div class="calendar">${cells.join("")}</div>
        <p class="legend">لون اليوم = عدد الصلوات المسجّلة (الأغمق = الخمس كاملة)</p></section>`;
  }

  async function parentSettings() {
    const kids = st.profile.children;
    view.innerHTML = `
      <section class="card"><h2>👦 أبنائي</h2>
        ${kids.length ? kids.map(k => `<form class="kid-edit form" data-uid="${esc(k.user_id)}">
          <label>الاسم <input name="name" value="${esc(k.name)}" maxlength="40" required></label>
          <label>هدف الأسبوع (نجوم) <input name="weekly_goal" type="number" min="10" max="2000" value="${k.weekly_goal}" required></label>
          <label>المكافأة عند تحقيق الهدف <input name="reward" maxlength="200" value="${esc(k.reward)}" placeholder="مثال: طلعة يوم الجمعة"></label>
          <div class="actions"><button class="btn primary">حفظ</button><button type="button" class="btn danger" data-remove>إزالة الربط</button></div></form>`).join("<hr>")
          : `<p class="muted">لا يوجد أبناء مضافون بعد.</p>`}
      </section>
      <section class="card"><h2>➕ إضافة ابن</h2>
        <form id="add-kid" class="form">
          <label>اسم دخول الابن <input name="login" dir="ltr" placeholder="obaid" required autocapitalize="none"></label>
          <label>الاسم الظاهر <input name="name" placeholder="عبيد" maxlength="40" required></label>
          <button class="btn primary">إضافة</button></form>
        <details class="help"><summary>كيف أنشئ حساب الابن؟</summary>
          <ol><li>افتح Supabase ← Authentication ← Users ← Add user ← Create new user.</li>
          <li>البريد: اسم الدخول + <code dir="ltr">@rihlati.kids</code> مثل <code dir="ltr">obaid@rihlati.kids</code>، وكلمة مرور، وفعّل Auto Confirm User.</li>
          <li>ارجع هنا واكتب <code dir="ltr">obaid</code> ثم «إضافة».</li>
          <li>الابن يدخل من جواله باسم الدخول <code dir="ltr">obaid</code> وكلمة المرور.</li></ol></details>
      </section>
      <section class="card"><h2>⭐ كيف تُحسب النجوم</h2><ul class="plain-list">
        <li>🕌 الصلاة في المسجد: 3 نجوم · ⏰ في وقتها: 2 · 🕐 متأخرة: 1</li>
        <li>✋ الصلوات الخمس كاملة في اليوم: +${S.FULL_BONUS}</li>
        <li>📖 نجمة لكل صفحة قرآن (حتى ${num(S.QURAN_CAP)} في اليوم)</li>
        <li>يسجّل الابن لليوم وأمس فقط، ولا يستطيع تعديل الأيام الأقدم.</li></ul></section>
      <section class="card center"><button class="btn" id="logout">تسجيل الخروج</button></section>`;
    view.querySelectorAll(".kid-edit").forEach(f => {
      f.addEventListener("submit", async e => { e.preventDefault(); const fd = new FormData(f);
        try { await KStore.updateChild(f.dataset.uid, { name: fd.get("name").trim(), weekly_goal: Number(fd.get("weekly_goal")), reward: fd.get("reward").trim() });
          await refreshProfile(); toast("تم الحفظ ✓"); } catch (err) { toast(err.message); } });
      f.querySelector("[data-remove]").addEventListener("click", async () => {
        if (!confirm("إزالة ربط هذا الابن؟ تبقى بياناته محفوظة ويمكن ربطه مرة أخرى.")) return;
        try { await KStore.removeChild(f.dataset.uid); await refreshProfile(); toast("أُزيل الربط"); parentSettings(); } catch (err) { toast(err.message); } });
    });
    $("#add-kid").addEventListener("submit", async e => { e.preventDefault(); const fd = new FormData(e.target);
      try { const m = await KStore.addChild(fd.get("login"), fd.get("name").trim()); await refreshProfile(); toast(`أُضيف ${m.name} ✓`); parentSettings(); }
      catch (err) { toast(err.message); } });
    $("#logout").addEventListener("click", logout);
  }

  // ================= الدخول والتوجيه =================
  async function refreshProfile() { st.profile = await KStore.profile(); }
  async function logout() { await KStore.signOut(); st.profile = null; if (KStore.mode === "demo") location.reload(); else renderLogin(); }

  function renderLogin(msg) {
    document.body.className = "auth"; $("#who").textContent = "";
    view.innerHTML = `<section class="card login"><img src="icons/icon.svg" class="login-icon" alt=""><h2>أبطال رحلتي</h2>
      <p class="muted">سجّل صلواتك وقراءتك واجمع النجوم ⭐</p>
      <form id="login" class="form"><label>اسم الدخول <input name="login" dir="ltr" autocomplete="username" autocapitalize="none" required placeholder="obaid"></label>
        <label>كلمة المرور <input name="password" type="password" autocomplete="current-password" required></label>
        <p class="error" id="login-err">${esc(msg || "")}</p><button class="btn primary">دخول</button></form>
      <p class="muted small">ولي الأمر: ادخل ببريدك وكلمة مرورك في «رحلتي إلى الله».</p></section>`;
    $("#login").addEventListener("submit", async e => { e.preventDefault(); const fd = new FormData(e.target);
      const btn = e.target.querySelector("button"); btn.disabled = true;
      try { await KStore.signIn(fd.get("login"), fd.get("password")); await start(); }
      catch (err) { $("#login-err").textContent = err.message; btn.disabled = false; } });
  }

  function setupNav() {
    const child = st.profile.role === "child";
    document.body.className = child ? "kid" : "parent";
    $("#who").textContent = child ? st.profile.me.name : "ولي الأمر";
    $("#tabbar").innerHTML = (child
      ? [["today", "☀️", "اليوم"], ["week", "📅", "أسبوعي"], ["badges", "🏅", "أوسمتي"]]
      : [["home", "👨‍👦‍👦", "أبنائي"], ["settings", "⚙️", "الإعدادات"]])
      .map(([r, i, l]) => `<a href="#/${r}" data-route="${r}"><span class="ico">${i}</span><span>${l}</span></a>`).join("");
    $("#tabbar").style.gridTemplateColumns = `repeat(${child ? 3 : 2}, 1fr)`;
  }

  function demoBar() {
    if (KStore.mode !== "demo") return;
    const opts = [[KStore.PARENT, "ولي الأمر"], ...JSON.parse(localStorage.getItem("rihlati_kids_demo")).members.map(m => [m.user_id, m.name])];
    $("#demo-bar").hidden = false;
    $("#demo-bar").innerHTML = `<span>وضع التجربة — الدخول كـ:</span>${opts.map(([id, n]) => `<button class="${KStore.user.id === id ? "on" : ""}" data-as="${esc(id)}">${esc(n)}</button>`).join("")}`;
    $("#demo-bar").querySelectorAll("[data-as]").forEach(b => b.addEventListener("click", async () => { KStore.switchTo(b.dataset.as); location.hash = ""; await start(); }));
  }

  async function route() {
    if (!st.profile) return;
    const [r, arg] = (location.hash.replace(/^#\//, "") || "").split("/");
    const child = st.profile.role === "child";
    const valid = child ? ["today", "week", "badges"] : ["home", "settings", "child"];
    const name = valid.includes(r) ? r : valid[0];
    document.querySelectorAll("#tabbar a").forEach(a => a.classList.toggle("active", a.dataset.route === name || (name === "child" && a.dataset.route === "home")));
    try {
      if (child) await ({ today: kidToday, week: kidWeek, badges: kidBadges })[name]();
      else if (name === "child") await parentChild(decodeURIComponent(arg || ""));
      else await ({ home: parentHome, settings: parentSettings })[name]();
    } catch (e) { console.error(e); view.innerHTML = `<section class="card error">حدث خطأ: ${esc(e.message)}</section>`; }
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", () => { if (route.lastHash !== location.hash) { route.lastHash = location.hash; st.weekOf = D.todayISO(); } route(); });

  async function start() {
    try {
      const u = await KStore.init();
      if (!u) return renderLogin();
      await refreshProfile();
      setupNav(); demoBar(); await route();
    } catch (e) { console.error(e); renderLogin(e.message); }
  }

  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
  start();
})();
