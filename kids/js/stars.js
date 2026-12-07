// حساب النجوم والمستويات والأوسمة — مشترك بين واجهة الابن وولي الأمر
(function () {
  const PRAYERS = [
    { key: "fajr", name: "الفجر", icon: "🌄" },
    { key: "dhuhr", name: "الظهر", icon: "☀️" },
    { key: "asr", name: "العصر", icon: "🌤️" },
    { key: "maghrib", name: "المغرب", icon: "🌇" },
    { key: "isha", name: "العشاء", icon: "🌙" }
  ];
  // 0 لم يصلِّ بعد، 1 متأخرة، 2 في وقتها، 3 جماعة في المسجد
  const STATUS = [
    { v: 0, label: "لم أصلِّها بعد", short: "—", icon: "⚪", stars: 0 },
    { v: 1, label: "صليتها متأخر", short: "متأخرة", icon: "🕐", stars: 1 },
    { v: 2, label: "صليتها في وقتها", short: "في وقتها", icon: "⏰", stars: 2 },
    { v: 3, label: "جماعة في المسجد", short: "في المسجد", icon: "🕌", stars: 3 }
  ];
  const FULL_BONUS = 5;        // مكافأة الصلوات الخمس كاملة
  const QURAN_CAP = 20;        // نجمة لكل صفحة حتى 20
  const LEVELS = [
    { min: 0, name: "مبتدئ", icon: "🌱" },
    { min: 150, name: "مثابر", icon: "⭐" },
    { min: 500, name: "متميّز", icon: "🌟" },
    { min: 1200, name: "بطل", icon: "🏅" },
    { min: 2500, name: "قدوة", icon: "👑" },
    { min: 5000, name: "نجم الرحلة", icon: "🏆" }
  ];

  const prayedCount = d => d ? PRAYERS.filter(p => (d[p.key] || 0) > 0).length : 0;
  const isFull = d => prayedCount(d) === 5;
  function dayStars(d) {
    if (!d) return 0;
    const pr = PRAYERS.reduce((s, p) => s + (STATUS[d[p.key] || 0] || STATUS[0]).stars, 0);
    return pr + (isFull(d) ? FULL_BONUS : 0) + Math.min(Number(d.quran_pages || 0), QURAN_CAP);
  }
  const sum = (days, f) => days.reduce((s, d) => s + f(d), 0);

  function level(total) {
    let i = 0; while (i + 1 < LEVELS.length && total >= LEVELS[i + 1].min) i++;
    const cur = LEVELS[i], next = LEVELS[i + 1] || null;
    return { ...cur, index: i, next, toNext: next ? next.min - total : 0,
      pct: next ? Math.round((total - cur.min) / (next.min - cur.min) * 100) : 100 };
  }

  // السلسلة: أيام متتالية بالصلوات الخمس، تنتهي اليوم (أو أمس إن لم يكتمل اليوم بعد)
  function streaks(days, today) {
    const full = new Set(days.filter(isFull).map(d => d.day));
    let cur = 0, d = full.has(today) ? today : D.addDays(today, -1);
    while (full.has(d)) { cur++; d = D.addDays(d, -1); }
    let best = 0, run = 0, prev = null;
    [...full].sort().forEach(x => { run = prev && D.addDays(prev, 1) === x ? run + 1 : 1; best = Math.max(best, run); prev = x; });
    return { current: cur, best };
  }

  function totals(days, today) {
    const s = streaks(days, today);
    const count = (k, v) => sum(days, d => PRAYERS.filter(p => !k || p.key === k).filter(p => (d[p.key] || 0) >= v).length);
    return {
      stars: sum(days, dayStars), pages: sum(days, d => Number(d.quran_pages || 0)),
      prayers: count(null, 1), onTime: count(null, 2), mosque: count(null, 3), fajrMosque: count("fajr", 3),
      fullDays: days.filter(isFull).length, perfectDays: days.filter(d => PRAYERS.every(p => d[p.key] === 3)).length,
      streak: s.current, bestStreak: s.best
    };
  }

  const BADGES = [
    { id: "first", icon: "🎉", name: "البداية", desc: "أول يوم تسجّل فيه", test: t => t.prayers + t.pages > 0 },
    { id: "five", icon: "✋", name: "الخمس كاملة", desc: "صليت الخمس في يوم واحد", test: t => t.fullDays >= 1 },
    { id: "s3", icon: "🔥", name: "ثلاثة أيام", desc: "3 أيام متتالية بالخمس", test: t => t.bestStreak >= 3 },
    { id: "s7", icon: "📅", name: "أسبوع كامل", desc: "7 أيام متتالية بالخمس", test: t => t.bestStreak >= 7 },
    { id: "s30", icon: "🗓️", name: "شهر كامل", desc: "30 يوماً متتالية بالخمس", test: t => t.bestStreak >= 30 },
    { id: "fajr", icon: "🌄", name: "فارس الفجر", desc: "الفجر في المسجد 7 مرات", test: t => t.fajrMosque >= 7 },
    { id: "mosque", icon: "🕌", name: "قلبه معلّق بالمسجد", desc: "50 صلاة في المسجد", test: t => t.mosque >= 50 },
    { id: "perfect", icon: "💎", name: "اليوم الذهبي", desc: "الخمس كلها في المسجد بيوم واحد", test: t => t.perfectDays >= 1 },
    { id: "p100", icon: "📖", name: "صاحب القرآن", desc: "100 صفحة من القرآن", test: t => t.pages >= 100 },
    { id: "khatma", icon: "🏆", name: "الختمة", desc: "604 صفحات = ختمة كاملة", test: t => t.pages >= 604 }
  ];

  function weekSummary(days, start) {
    const end = D.addDays(start, 6);
    const w = days.filter(d => d.day >= start && d.day <= end);
    return { start, end, days: w, stars: sum(w, dayStars), prayers: sum(w, prayedCount), pages: sum(w, d => Number(d.quran_pages || 0)),
      mosque: sum(w, d => PRAYERS.filter(p => d[p.key] === 3).length), fullDays: w.filter(isFull).length };
  }

  window.Stars = { PRAYERS, STATUS, FULL_BONUS, QURAN_CAP, LEVELS, BADGES, prayedCount, isFull, dayStars, level, streaks, totals, weekSummary };
})();
