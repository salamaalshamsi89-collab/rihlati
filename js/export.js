// تصدير البيانات إلى CSV أو Excel (xlsx)
(function () {
  const HEAD = ["التاريخ", "اليوم", "العبادة/الإنجاز", "العنوان", "تم", "الكمية", "الوحدة", "ملاحظات", "أُنشئ", "آخر تعديل"];
  function toRows(entries) {
    return entries.slice().sort((a, b) => a.entry_date.localeCompare(b.entry_date)).map(e => {
      const h = habitByKey(e.category);
      return [e.entry_date, D.dayName(e.entry_date), h.title, e.title || h.title, isEntryAchieved(e) ? "نعم" : "لا",
        e.amount ?? "", e.unit || h.unit || "", e.notes || "", D.fmtDateTime(e.created_at), D.fmtDateTime(e.updated_at)];
    });
  }
  function download(blob, name) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function csv(entries, name = "rihlati.csv") {
    const esc = v => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const body = [HEAD, ...toRows(entries)].map(r => r.map(esc).join(",")).join("\r\n");
    download(new Blob(["﻿" + body], { type: "text/csv;charset=utf-8" }), name); // BOM ليظهر العربي صحيحاً في Excel
  }
  function loadXLSX() {
    if (window.XLSX) return Promise.resolve();
    return new Promise((res, rej) => { const s = document.createElement("script"); s.src = "vendor/xlsx.full.min.js"; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  }
  async function xlsx(entries, name = "rihlati.xlsx") {
    try { await loadXLSX(); } catch (e) { throw new Error("تعذّر تحميل مكتبة Excel، جرّب تصدير CSV"); }
    const ws = XLSX.utils.aoa_to_sheet([HEAD, ...toRows(entries)]);
    ws["!cols"] = [12, 10, 22, 22, 6, 8, 8, 30, 20, 20].map(w => ({ wch: w }));
    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.utils.book_append_sheet(wb, ws, "الإنجازات");
    XLSX.writeFile(wb, name);
  }
  window.Exporter = { csv, xlsx, toRows, HEAD };
})();
