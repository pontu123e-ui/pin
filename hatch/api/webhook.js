// api/webhook.js
let latestData = null;

const DISCORD_WEBHOOK_URL =
  process.env.DISCORD_WEBHOOK_URL ||
  "https://discord.com/api/webhooks/1584806948224901120/MM4cf3ZU11-Fa3RlllToZ6dHTswiVngtUcYYm_d3wmbo4poLbWUWU8s6iLBTNzKO2Y0K";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method === "GET") {
    if (!latestData) {
      return res.status(200).json({
        status: "waiting",
        message: "Menunggu data webhook pertama masuk",
      });
    }
    return res.status(200).json({
      status: "ok",
      updatedAt: Date.now(),
      data: latestData,
    });
  }

  if (req.method === "POST") {
    const payload = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    latestData = payload;

    try {
      await fetch(DISCORD_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      console.error("Gagal forward ke Discord:", err);
    }

    return res.status(200).json({ success: true });
  }

  return res.status(405).json({ error: "Method not allowed" });
}
