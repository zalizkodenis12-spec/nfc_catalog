import crypto from "crypto";

function parseAndVerifyInitData(initData, botToken) {
  if (!initData || typeof initData !== "string" || !botToken) return null;
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get("hash");
    if (!hash) return null;

    params.delete("hash");
    const pairs = [];
    for (const [key, val] of params.entries()) {
      pairs.push(`${key}=${val}`);
    }
    pairs.sort();
    const dataCheckString = pairs.join("\n");

    const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
    const expectedHash = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

    if (!crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(expectedHash, "hex"))) {
      return null;
    }

    const userRaw = params.get("user");
    return userRaw ? JSON.parse(userRaw) : null;
  } catch {
    return null;
  }
}

function formatKyivDate(fallbackStr) {
  if (fallbackStr && typeof fallbackStr === "string") {
    return fallbackStr;
  }
  const now = new Date();
  const parts = new Intl.DateTimeFormat("uk-UA", {
    timeZone: "Europe/Kyiv",
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).formatToParts(now);

  const get = (t) => parts.find((p) => p.type === t)?.value || "00";
  return `${get("day")}.${get("month")}.${get("year")}, ${get("hour")}:${get("minute")}:${get("second")}`;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method Not Allowed" });
  }

  const botToken = String(process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const ownerChatId = String(process.env.OWNER_CHAT_ID || "").trim();

  if (!botToken || !ownerChatId) {
    return res.status(503).json({
      ok: false,
      error: "Bot token or OWNER_CHAT_ID is not configured on the server"
    });
  }

  const body = req.body || {};
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0) {
    return res.status(400).json({ ok: false, error: "Cart is empty" });
  }

  const tgUser = parseAndVerifyInitData(body.initData, botToken);
  const tgFullName = tgUser ? [tgUser.first_name, tgUser.last_name].filter(Boolean).join(" ").trim() : "";
  const tgUsername = tgUser && tgUser.username ? `@${tgUser.username}` : "";

  const customerName = String(tgFullName || body.customerName || "Не вказано").trim();
  const customerUsername = String(tgUsername || body.customerUsername || "не вказано").trim();
  const wishes = String(body.wishes || "").trim() || "не вказано";
  const total = Number(body.total) || 0;
  const dateStr = formatKyivDate(body.clientDateStr);

  const orderLines = items
    .map((item) => {
      const name = String(item.name || "Товар").trim();
      const qty = Math.max(1, Number(item.qty) || 1);
      const subtotal = Number(item.subtotal) || 0;
      return `— ${name} × ${qty} шт — ${subtotal} грн`;
    })
    .join("\n");

  const text =
    `🚀 НОВА ЗАЯВКА З САЙТУ DWS Cards!\n\n` +
    `👤 Клієнт: ${customerName}\n` +
    `💬 Telegram: ${customerUsername}\n` +
    `🛒 Замовлення:\n` +
    `${orderLines}\n` +
    `💰 Разом: ${total} грн\n` +
    `📝 Побажання: ${wishes}\n\n` +
    `🕐 Дата та час: ${dateStr}`;

  try {
    const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: ownerChatId,
        text
      })
    });
    const tgData = await tgRes.json();
    if (!tgData || !tgData.ok) {
      return res.status(502).json({ ok: false, error: tgData?.description || "Telegram API error" });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}
