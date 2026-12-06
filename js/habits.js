// العبادات اليومية الافتراضية. type: "check" (تم/لم يتم) أو "count" (عدد).
window.HABITS = [
  { key: "prayer",   title: "الصلوات الخمس في وقتها", icon: "🕌", type: "count", unit: "صلاة", target: 5, max: 5 },
  { key: "sunnah",   title: "السنن الرواتب",          icon: "🤲", type: "count", unit: "ركعة", target: 12, max: 12 },
  { key: "quran",    title: "تلاوة القرآن",            icon: "📖", type: "count", unit: "صفحة", target: 5 },
  { key: "baqarah",  title: "قراءة سورة البقرة",       icon: "📗", type: "count", unit: "صفحة", target: 48, max: 48, full: true },
  { key: "morning",  title: "أذكار الصباح",            icon: "🌅", type: "check" },
  { key: "evening",  title: "أذكار المساء",            icon: "🌇", type: "check" },
  { key: "istighfar",title: "الاستغفار والتسبيح",      icon: "📿", type: "count", unit: "مرة", target: 100 },
  { key: "qiyam",    title: "قيام الليل / الوتر",      icon: "🌙", type: "check" },
  { key: "duha",     title: "صلاة الضحى",              icon: "🌤️", type: "check" },
  { key: "sadaqa",   title: "صدقة",                    icon: "💝", type: "check" },
  { key: "qada",     title: "صيام قضاء",               icon: "⏳", type: "check" },
  { key: "fasting",  title: "صيام تطوع",               icon: "🍃", type: "check" },
  { key: "ilm",      title: "طلب العلم",               icon: "🎓", type: "count", unit: "دقيقة", target: 15 },
  { key: "family",   title: "برّ وصلة رحم",            icon: "🏡", type: "check" }
];
window.CUSTOM_CATEGORY = "custom";
window.habitByKey = function (k) {
  return window.HABITS.find(h => h.key === k) || { key: k, title: k === "custom" ? "إنجاز خاص" : k, icon: "✨", type: "check" };
};
// هل تُعدّ العبادة مُنجزة في يومها؟
window.isEntryAchieved = function (e) {
  if (!e || e.deleted_at) return false;
  const h = window.habitByKey(e.category);
  if (e.category === "custom") return true;
  if (h.type === "check") return !!e.done;
  return Number(e.amount || 0) >= (h.target || 1);
};
