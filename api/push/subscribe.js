const { db } = require("../../lib/push");
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  try {
    const { subscription, prefs } = req.body || {};
    if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) return res.status(400).json({ error: "A valid Web Push subscription is required." });
    const safePrefs = {
      enabled: !!prefs?.enabled,
      interval: Math.max(15, Math.min(240, Number(prefs?.interval) || 60)),
      start: /^([01]\d|2[0-3]):[0-5]\d$/.test(prefs?.start) ? prefs.start : "08:00",
      end: /^([01]\d|2[0-3]):[0-5]\d$/.test(prefs?.end) ? prefs.end : "22:00",
      timezone: typeof prefs?.timezone === "string" ? prefs.timezone.slice(0, 80) : "Asia/Kolkata",
      goal: Math.max(500, Math.min(7000, Number(prefs?.goal) || 3000)),
      remainingMl: Math.max(0, Math.min(10000, Number(prefs?.remainingMl) || 0)),
      progressDate: /^\d{4}-\d{2}-\d{2}$/.test(prefs?.progressDate) ? prefs.progressDate : new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString()
    };
    await db("paani_push_subscriptions?on_conflict=endpoint", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ endpoint: subscription.endpoint, subscription, prefs: safePrefs })
    });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("Push subscription save failed:", error);
    return res.status(500).json({ error: error.message || "Could not save push subscription." });
  }
};
