// أدوات التاريخ بتوقيت دبي (Asia/Dubai). نستخدم سلاسل YYYY-MM-DD لتجنب مشاكل المناطق الزمنية.
(function () {
  const TZ = (window.RIHLA_CONFIG && window.RIHLA_CONFIG.TIMEZONE) || "Asia/Dubai";
  const pad = n => String(n).padStart(2, "0");

  function todayISO() {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
    const g = t => parts.find(p => p.type === t).value;
    return `${g("year")}-${g("month")}-${g("day")}`;
  }
  function nowHM() {
    return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  }
  function toDate(iso) { const [y, m, d] = iso.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); }
  function fromDate(dt) { return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`; }
  function addDays(iso, n) { const d = toDate(iso); d.setUTCDate(d.getUTCDate() + n); return fromDate(d); }
  function weekday(iso) { return toDate(iso).getUTCDay(); } // 0=الأحد ... 5=الجمعة 6=السبت
  // الأسبوع يبدأ السبت وينتهي الجمعة (يوم إرسال التقرير)
  function weekRange(iso) {
    const wd = weekday(iso);
    const back = (wd + 1) % 7; // السبت=0
    const start = addDays(iso, -back);
    return { start, end: addDays(start, 6) };
  }
  function monthRange(ym) { // "YYYY-MM"
    const [y, m] = ym.split("-").map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { start: `${ym}-01`, end: `${ym}-${pad(last)}`, days: last };
  }
  function daysBetween(a, b) { return Math.round((toDate(b) - toDate(a)) / 86400000); }
  function eachDay(start, end) { const out = []; for (let d = start; d <= end; d = addDays(d, 1)) out.push(d); return out; }
  const fmtLong = new Intl.DateTimeFormat("ar-AE", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const fmtShort = new Intl.DateTimeFormat("ar-AE", { day: "numeric", month: "short", timeZone: "UTC" });
  const fmtDay = new Intl.DateTimeFormat("ar-AE", { weekday: "short", timeZone: "UTC" });
  const fmtMonth = new Intl.DateTimeFormat("ar-AE", { month: "long", year: "numeric", timeZone: "UTC" });
  const fmtHijri = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  function fmtDateTime(ts) {
    if (!ts) return "";
    return new Intl.DateTimeFormat("ar-AE", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }).format(new Date(ts));
  }

  window.D = {
    TZ, todayISO, nowHM, addDays, weekday, weekRange, monthRange, daysBetween, eachDay, fmtDateTime,
    long: iso => fmtLong.format(toDate(iso)),
    short: iso => fmtShort.format(toDate(iso)),
    dayName: iso => fmtDay.format(toDate(iso)),
    monthName: ym => fmtMonth.format(toDate(ym + "-01")),
    hijri: iso => { try { return fmtHijri.format(toDate(iso)); } catch (e) { return ""; } }
  };
})();
