const { webpush, configurePush, db } = require("../../lib/push");
function localParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const values = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return { minutes: Number(values.hour) * 60 + Number(values.minute), day: new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date) };
}
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).json({ error: "Unauthorized" });
  try {
    configurePush();
    const rows = await db("paani_push_subscriptions?select=endpoint,subscription,prefs,last_sent_at");
    const now = new Date(); let sent = 0, skipped = 0, expired = 0;
    for (const row of rows || []) {
      const p = row.prefs || {};
      if (!p.enabled) { skipped++; continue; }
      let local;
      try { local = localParts(now, p.timezone || "Asia/Kolkata"); } catch { local = localParts(now, "Asia/Kolkata"); }
      const remainingMl = p.progressDate === local.day ? Number(p.remainingMl) : Number(p.goal || 3000);
      if (remainingMl <= 0) { skipped++; continue; }
      const [sh, sm] = (p.start || "08:00").split(":").map(Number), [eh, em] = (p.end || "22:00").split(":").map(Number);
      const start = sh * 60 + sm, end = eh * 60 + em;
      const inWindow = start <= end ? local.minutes >= start && local.minutes <= end : local.minutes >= start || local.minutes <= end;
      if (!inWindow) { skipped++; continue; }
      const last = row.last_sent_at ? new Date(row.last_sent_at).getTime() : 0;
      if (last && now.getTime() - last < Math.max(15, Number(p.interval) || 60) * 60000) { skipped++; continue; }
      try {
        await webpush.sendNotification(row.subscription, JSON.stringify({ title: "A little water break 💧", body: `You've got ${Math.round(remainingMl).toLocaleString("en-IN")} ml left in today's goal. Take a few sips when you're ready.`, url: "/", tag: "paani-scheduled-reminder" }), { TTL: 1800, urgency: "normal" });
        await db(`paani_push_subscriptions?endpoint=eq.${encodeURIComponent(row.endpoint)}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ last_sent_at: now.toISOString() }) });
        sent++;
      } catch (error) {
        if (error.statusCode === 404 || error.statusCode === 410) {
          await db(`paani_push_subscriptions?endpoint=eq.${encodeURIComponent(row.endpoint)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } }); expired++;
        } else { console.error("Scheduled push failed:", error); skipped++; }
      }
    }
    return res.status(200).json({ ok: true, checked: rows?.length || 0, sent, skipped, expired });
  } catch (error) {
    console.error("Reminder delivery job failed:", error);
    return res.status(500).json({ error: error.message || "Reminder delivery failed." });
  }
};
