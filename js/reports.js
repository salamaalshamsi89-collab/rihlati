// حساب إحصاءات التقارير الأسبوعية والشهرية
(function () {
  function summarize(entries, start, end, hidden = []) {
    const days = D.eachDay(start, end);
    const habits = HABITS.filter(h => !hidden.includes(h.key));
    const byDayCat = {};
    entries.forEach(e => { if (!e.deleted_at && e.category !== "custom") byDayCat[e.entry_date + "|" + e.category] = e; });

    const rows = habits.map(h => {
      let daysDone = 0, total = 0;
      days.forEach(d => { const e = byDayCat[d + "|" + h.key]; if (e) { if (isEntryAchieved(e)) daysDone++; total += Number(e.amount || 0); } });
      return { habit: h, daysDone, total, pct: Math.round(daysDone / days.length * 100) };
    });
    const perDay = days.map(d => {
      const done = habits.filter(h => isEntryAchieved(byDayCat[d + "|" + h.key])).length;
      return { date: d, done, pct: habits.length ? Math.round(done / habits.length * 100) : 0 };
    });
    const custom = entries.filter(e => !e.deleted_at && e.category === "custom").sort((a, b) => a.entry_date.localeCompare(b.entry_date));
    const score = perDay.length ? Math.round(perDay.reduce((s, d) => s + d.pct, 0) / perDay.length) : 0;
    const activeDays = perDay.filter(d => d.done > 0).length;
    const best = rows.slice().sort((a, b) => b.pct - a.pct)[0];
    const weakest = rows.slice().sort((a, b) => a.pct - b.pct)[0];
    return { start, end, days: days.length, rows, perDay, custom, score, activeDays, best, weakest };
  }

  function encouragement(score) {
    if (score >= 85) return "ما شاء الله، أسبوع مبارك! «أحبّ الأعمال إلى الله أدومها وإن قلّ».";
    if (score >= 60) return "أداء طيب، استمر وزد قليلاً في ما قصّرت فيه.";
    if (score >= 30) return "بداية جيدة، اختر عبادة واحدة وثبّتها هذا الأسبوع.";
    return "لا تيأس، كل يوم فرصة جديدة للقرب من الله. ابدأ بخطوة صغيرة.";
  }

  function textReport(s, title) {
    const lines = [`${title}`, `الفترة: ${D.long(s.start)} — ${D.long(s.end)}`, `نسبة الإنجاز العامة: ${s.score}٪ | أيام النشاط: ${s.activeDays} من ${s.days}`, ""];
    s.rows.forEach(r => lines.push(`${r.habit.icon} ${r.habit.title}: ${r.daysDone}/${s.days} يوم${r.habit.type === "count" ? ` — المجموع ${r.total} ${r.habit.unit}` : ""}`));
    if (s.custom.length) { lines.push("", "إنجازات خاصة:"); s.custom.forEach(c => lines.push(`• ${D.short(c.entry_date)}: ${c.title}${c.notes ? " — " + c.notes : ""}`)); }
    lines.push("", encouragement(s.score));
    return lines.join("\n");
  }

  window.Reports = { summarize, encouragement, textReport };
})();
