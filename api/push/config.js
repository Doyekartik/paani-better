module.exports = (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  if (!process.env.VAPID_PUBLIC_KEY) return res.status(503).json({ error: "Push server is not configured", publicKey: null });
  return res.status(200).json({ publicKey: process.env.VAPID_PUBLIC_KEY });
};
