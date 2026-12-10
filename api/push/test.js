const { webpush, configurePush } = require("../../lib/push");
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  try {
    configurePush();
    const subscription = req.body?.subscription;
    if (!subscription?.endpoint || !subscription?.keys) return res.status(400).json({ error: "Enable reminders on this device first." });
    await webpush.sendNotification(subscription, JSON.stringify({ title: "Paani · Test notification 💧", body: "It works! Your device can receive Paani notifications. You're all set for a little water break.", url: "/", tag: "paani-test-" + Date.now() }), { TTL: 60, urgency: "high" });
    return res.status(200).json({ ok: true, sent: true });
  } catch (error) {
    console.error("Test push failed:", error);
    const status = error.statusCode === 410 || error.statusCode === 404 ? 410 : 500;
    return res.status(status).json({ error: status === 410 ? "This device subscription expired. Turn reminders off and on again." : error.message || "Push delivery failed." });
  }
};
