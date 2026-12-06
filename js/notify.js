// إشعارات المتصفح: تُعرض عند توفر الصلاحية. التذكير يعمل والتطبيق مفتوح (أو مثبّت ونشط)،
// أما التنبيه والتطبيق مغلق تماماً فيأتي من Outlook Calendar (المرحلة 3) أو Web Push (المرحلة 4).
(function () {
  let swReg = null, timer = null;
  const supported = () => "Notification" in window;
  async function registerSW() {
    if (!("serviceWorker" in navigator)) return null;
    try { swReg = await navigator.serviceWorker.register("sw.js"); } catch (e) { swReg = null; }
    return swReg;
  }
  async function requestPermission() {
    if (!supported()) return "unsupported";
    if (Notification.permission === "granted") return "granted";
    return await Notification.requestPermission();
  }
  async function show(title, body) {
    if (!supported() || Notification.permission !== "granted") return false;
    const opts = { body, icon: "icons/icon-192.png", badge: "icons/icon-192.png", dir: "rtl", lang: "ar", tag: "rihla-" + Date.now() };
    try {
      const reg = swReg || (navigator.serviceWorker && await navigator.serviceWorker.getRegistration());
      if (reg) { await reg.showNotification(title, opts); return true; }
    } catch (e) { /* نجرب الطريقة المباشرة */ }
    try { new Notification(title, opts); return true; } catch (e) { return false; }
  }
  const MESSAGES = [
    "حان وقت وِردك اليومي، سجّل إنجازاتك 🤍",
    "«ألا بذكر الله تطمئن القلوب» — هل قرأت أذكارك اليوم؟",
    "خطوة صغيرة اليوم أقرب إلى الله، لا تنسَ تسجيل إنجازك."
  ];
  function start(getSettings) {
    clearInterval(timer);
    const tick = () => {
      const s = getSettings();
      if (!s || s.alerts_paused || !s.browser_notifications || !s.daily_reminder_enabled) return;
      const hm = D.nowHM(), day = D.todayISO();
      (s.reminder_times || []).forEach(t => {
        const key = `rihla_notified_${day}_${t}`;
        if (hm >= t && hm < addMin(t, 30) && !localStorage.getItem(key)) {
          localStorage.setItem(key, "1");
          show("رحلتي إلى الله", MESSAGES[Math.floor(Math.random() * MESSAGES.length)]);
        }
      });
    };
    tick(); timer = setInterval(tick, 30000);
  }
  function addMin(hm, m) { const [h, mi] = hm.split(":").map(Number); const t = Math.min(h * 60 + mi + m, 1439); return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"); }
  window.Notify = { supported, registerSW, requestPermission, show, start, permission: () => supported() ? Notification.permission : "unsupported" };
})();
