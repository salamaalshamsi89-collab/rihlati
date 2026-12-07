// طبقة البيانات: Supabase (نفس مشروع «رحلتي») أو وضع التجربة ?demo=1 داخل المتصفح
(function () {
  const cfg = window.RIHLA_CONFIG || {};
  const DOMAIN = "@rihlati.kids";
  const FIELDS = ["day", "fajr", "dhuhr", "asr", "maghrib", "isha", "quran_pages", "quran_where"];
  const pick = d => Object.fromEntries(FIELDS.map(k => [k, d[k] ?? (k === "quran_where" ? null : 0)]));
  const check = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  const toEmail = login => { const l = String(login || "").trim().toLowerCase(); return l.includes("@") ? l : l + DOMAIN; };

  // ---------------- Supabase ----------------
  let sb = null, user = null;
  function loadScript(src) {
    return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("تعذّر تحميل مكتبة Supabase")); document.head.appendChild(s); });
  }
  const Cloud = {
    mode: "cloud",
    async init() {
      if (sb) return user;
      if (!window.supabase) await loadScript("../vendor/supabase-2.120.0.js");
      // مفتاح تخزين مستقل حتى لا يتداخل دخول الابن مع دخولك في «رحلتي»
      sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "rihlati-kids-auth" } });
      const { data } = await sb.auth.getSession();
      user = data.session ? data.session.user : null;
      return user;
    },
    async signIn(login, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email: toEmail(login), password });
      if (error) throw new Error(/invalid/i.test(error.message) ? "اسم الدخول أو كلمة المرور غير صحيحة" : error.message);
      user = data.user; return user;
    },
    async signOut() { await sb.auth.signOut(); user = null; },
    async profile() {
      const rows = check(await sb.from("kids_members").select("*").order("created_at"));
      const me = rows.find(r => r.user_id === user.id);
      return me ? { role: "child", me } : { role: "parent", children: rows.filter(r => r.parent_id === user.id) };
    },
    async listDays(uid, from, to) {
      let q = sb.from("kids_days").select("*").eq("user_id", uid).order("day");
      if (from) q = q.gte("day", from);
      if (to) q = q.lte("day", to);
      return check(await q);
    },
    async saveDay(d) {
      return check(await sb.from("kids_days").upsert({ user_id: user.id, ...pick(d) }, { onConflict: "user_id,day" }).select().single());
    },
    async addChild(login, name) { return check(await sb.rpc("kids_add_child", { p_login: login, p_name: name })); },
    async updateChild(uid, patch) { return check(await sb.from("kids_members").update(patch).eq("user_id", uid).select().single()); },
    async removeChild(uid) { check(await sb.from("kids_members").delete().eq("user_id", uid)); }
  };

  // ---------------- وضع التجربة (بيانات وهمية في المتصفح) ----------------
  const DK = "rihlati_kids_demo";
  const PARENT = "demo-parent";
  function demoDb() {
    let db; try { db = JSON.parse(localStorage.getItem(DK)); } catch (e) { db = null; }
    if (db) return db;
    const today = D.todayISO(), days = [];
    const kids = [{ user_id: "demo-obaid", parent_id: PARENT, name: "عبيد", weekly_goal: 150, reward: "طلعة مع الوالد يوم الجمعة", created_at: "1" },
                  { user_id: "demo-thiyab", parent_id: PARENT, name: "ذياب", weekly_goal: 150, reward: "", created_at: "2" }];
    let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    kids.forEach((k, ki) => { for (let i = 12; i >= 1; i--) {
      const d = { user_id: k.user_id, day: D.addDays(today, -i), quran_where: null };
      ["fajr", "dhuhr", "asr", "maghrib", "isha"].forEach(p => d[p] = Math.min(3, Math.floor(rnd() * (ki ? 3.6 : 4.4))));
      d.quran_pages = Math.floor(rnd() * (ki ? 4 : 8)); days.push(d);
    } });
    db = { as: PARENT, members: kids, days };
    localStorage.setItem(DK, JSON.stringify(db)); return db;
  }
  const save = db => localStorage.setItem(DK, JSON.stringify(db));
  const Demo = {
    mode: "demo",
    async init() { user = { id: demoDb().as }; return user; },
    async signIn() { return user; },
    async signOut() { localStorage.removeItem(DK); user = null; },
    switchTo(id) { const db = demoDb(); db.as = id; save(db); },
    async profile() {
      const db = demoDb(); const me = db.members.find(m => m.user_id === user.id);
      return me ? { role: "child", me } : { role: "parent", children: db.members.filter(m => m.parent_id === user.id) };
    },
    async listDays(uid, from, to) {
      return demoDb().days.filter(d => d.user_id === uid && (!from || d.day >= from) && (!to || d.day <= to)).sort((a, b) => a.day.localeCompare(b.day));
    },
    async saveDay(d) {
      const db = demoDb(), t = D.todayISO();
      if (!db.members.some(m => m.user_id === user.id)) throw new Error("التسجيل للأبناء فقط");
      if (d.day > t || d.day < D.addDays(t, -1)) throw new Error("يمكن التسجيل لليوم وأمس فقط");
      const row = { user_id: user.id, ...pick(d), updated_at: new Date().toISOString() };
      const i = db.days.findIndex(x => x.user_id === user.id && x.day === d.day);
      if (i >= 0) db.days[i] = row; else db.days.push(row);
      save(db); return row;
    },
    async addChild(login, name) {
      const db = demoDb(), id = "demo-" + toEmail(login).split("@")[0];
      let m = db.members.find(x => x.user_id === id);
      if (m) m.name = name; else db.members.push(m = { user_id: id, parent_id: user.id, name, weekly_goal: 150, reward: "", created_at: String(Date.now()) });
      save(db); return m;
    },
    async updateChild(uid, patch) { const db = demoDb(); const m = db.members.find(x => x.user_id === uid); Object.assign(m, patch); save(db); return m; },
    async removeChild(uid) { const db = demoDb(); db.members = db.members.filter(x => x.user_id !== uid); save(db); }
  };

  const demo = new URLSearchParams(location.search).has("demo") || !(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);
  const backend = demo ? Demo : Cloud;
  window.KStore = {
    DOMAIN, PARENT,
    get mode() { return backend.mode; },
    get user() { return user; },
    init: () => backend.init(), signIn: (l, p) => backend.signIn(l, p), signOut: () => backend.signOut(),
    profile: () => backend.profile(), listDays: (u, f, t) => backend.listDays(u, f, t), saveDay: d => backend.saveDay(d),
    addChild: (l, n) => backend.addChild(l, n), updateChild: (u, p) => backend.updateChild(u, p), removeChild: u => backend.removeChild(u),
    switchTo: id => backend.switchTo && backend.switchTo(id)
  };
})();
