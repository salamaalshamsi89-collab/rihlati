// طبقة البيانات: تعمل محلياً (localStorage) أو عبر Supabase حسب config.js
(function () {
  const cfg = window.RIHLA_CONFIG || {};
  const DEFAULT_SETTINGS = {
    alerts_paused: false,            // إيقاف كل التنبيهات مؤقتاً
    browser_notifications: false,    // إشعارات المتصفح/الجوال
    daily_reminder_enabled: true,    // التذكير اليومي
    reminder_times: ["05:30", "21:00"],
    calendar_reminders_enabled: true, // تذكيرات Outlook Calendar (عبر Make)
    weekly_report_enabled: true,     // التقرير الأسبوعي كل جمعة
    weekly_report_time: "20:00",
    report_email: "",
    hidden_habits: [],
    qada_total: 0                    // عدد أيام القضاء المطلوبة
  };

  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() :
    "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }));
  const nowTs = () => new Date().toISOString();
  const ENTRY_FIELDS = ["id", "entry_date", "category", "title", "amount", "unit", "done", "notes", "created_at", "updated_at", "deleted_at"];
  const pick = e => Object.fromEntries(ENTRY_FIELDS.filter(k => k in e).map(k => [k, e[k]]));

  // ---------------- الوضع المحلي ----------------
  const K = { entries: "rihla_entries", versions: "rihla_versions", settings: "rihla_settings" };
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  const Local = {
    mode: "local",
    async init() { return { id: "local", email: null }; },
    async signIn() { throw new Error("الوضع المحلي لا يحتاج تسجيل دخول"); },
    async signOut() {},
    async listEntries({ from, to, includeDeleted = false } = {}) {
      return read(K.entries, []).filter(e =>
        (includeDeleted || !e.deleted_at) && (!from || e.entry_date >= from) && (!to || e.entry_date <= to));
    },
    async saveEntry(entry, op) {
      const all = read(K.entries, []);
      const ts = nowTs();
      let row = all.find(e => e.id === entry.id) ||
        (!entry.id && entry.category !== "custom" ? all.find(e => !e.deleted_at && e.entry_date === entry.entry_date && e.category === entry.category) : null);
      const isNew = !row;
      if (row) { const keepId = row.id; Object.assign(row, pick(entry), { id: keepId, updated_at: ts }); }
      else { row = Object.assign({ id: uuid(), created_at: ts, deleted_at: null }, pick(entry), { updated_at: ts }); if (!entry.id) row.id = uuid(); all.push(row); }
      write(K.entries, all);
      const versions = read(K.versions, []);
      versions.push({ id: Date.now() + Math.random(), entry_id: row.id, op: op || (isNew ? "INSERT" : "UPDATE"), data: { ...row }, changed_at: ts });
      write(K.versions, versions.slice(-5000));
      return { ...row };
    },
    async listVersions(entryId) {
      return read(K.versions, []).filter(v => v.entry_id === entryId).sort((a, b) => b.changed_at.localeCompare(a.changed_at));
    },
    async getSettings() { return { ...DEFAULT_SETTINGS, ...read(K.settings, {}) }; },
    async saveSettings(s) { write(K.settings, s); return s; },
    async importEntries(rows) { const all = read(K.entries, []); const ids = new Set(all.map(e => e.id)); rows.forEach(r => { if (!ids.has(r.id)) all.push(r); }); write(K.entries, all); }
  };

  // ---------------- وضع Supabase ----------------
  let sb = null, user = null;
  function loadScript(src) {
    return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("تعذّر تحميل مكتبة Supabase")); document.head.appendChild(s); });
  }
  const check = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

  const Cloud = {
    mode: "cloud",
    async init() {
      if (!window.supabase) await loadScript("vendor/supabase-2.120.0.js");
      sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
      const { data } = await sb.auth.getSession();
      user = data.session ? data.session.user : null;
      return user;
    },
    async signIn(email, password) {
      const data = check(await sb.auth.signInWithPassword({ email, password }));
      user = data.user; return user;
    },
    async signOut() { await sb.auth.signOut(); user = null; },
    async listEntries({ from, to, includeDeleted = false } = {}) {
      let q = sb.from("entries").select("*").order("entry_date", { ascending: false }).order("created_at", { ascending: false }).limit(10000);
      if (from) q = q.gte("entry_date", from);
      if (to) q = q.lte("entry_date", to);
      if (!includeDeleted) q = q.is("deleted_at", null);
      return check(await q);
    },
    async saveEntry(entry) {
      const row = pick(entry);
      delete row.created_at; delete row.updated_at;
      if (!row.id && row.category !== "custom") { // عبادة لها سجل واحد في اليوم
        const ex = check(await sb.from("entries").select("id").eq("entry_date", row.entry_date).eq("category", row.category).is("deleted_at", null).limit(1));
        if (ex[0]) row.id = ex[0].id;
      }
      if (row.id) {
        const id = row.id; delete row.id;
        return check(await sb.from("entries").update(row).eq("id", id).select().single());
      }
      return check(await sb.from("entries").insert(row).select().single());
    },
    async listVersions(entryId) {
      return check(await sb.from("entry_versions").select("*").eq("entry_id", entryId).order("changed_at", { ascending: false }));
    },
    async getSettings() {
      const rows = check(await sb.from("settings").select("data").eq("user_id", user.id));
      return { ...DEFAULT_SETTINGS, ...(rows[0] ? rows[0].data : {}) };
    },
    async saveSettings(s) {
      check(await sb.from("settings").upsert({ user_id: user.id, data: s }, { onConflict: "user_id" }));
      return s;
    },
    async importEntries(rows) {
      const clean = rows.map(r => { const x = pick(r); delete x.updated_at; return x; });
      for (let i = 0; i < clean.length; i += 200) check(await sb.from("entries").upsert(clean.slice(i, i + 200), { onConflict: "id", ignoreDuplicates: true }));
    }
  };

  const backend = (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) ? Cloud : Local;

  window.Store = {
    DEFAULT_SETTINGS,
    get mode() { return backend.mode; },
    get user() { return backend.mode === "local" ? { id: "local" } : user; },
    init: () => backend.init(),
    signIn: (e, p) => backend.signIn(e, p),
    signOut: () => backend.signOut(),
    listEntries: o => backend.listEntries(o),
    saveEntry: (e, op) => backend.saveEntry(e, op),
    deleteEntry: e => backend.saveEntry({ ...e, deleted_at: nowTs() }, "DELETE"),
    restoreEntry: e => backend.saveEntry({ ...e, deleted_at: null }, "RESTORE"),
    restoreVersion: (current, version) => {
      const d = version.data;
      return backend.saveEntry({ ...current, title: d.title, amount: d.amount, unit: d.unit, done: d.done, notes: d.notes, entry_date: d.entry_date, deleted_at: d.deleted_at || null }, "RESTORE");
    },
    listVersions: id => backend.listVersions(id),
    getSettings: () => backend.getSettings(),
    saveSettings: s => backend.saveSettings(s),
    // نقل البيانات المحلية إلى السحابة بعد ربط Supabase
    localBackup: () => ({ entries: read(K.entries, []), settings: read(K.settings, null) }),
    importEntries: rows => backend.importEntries(rows)
  };
})();
