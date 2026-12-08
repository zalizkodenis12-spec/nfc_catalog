import crypto from "crypto";

// SHA-256 хеш секретного заголовка Telegram Webhook.
// Сам токен бота ніде в коді або на GitHub НЕ зберігається (100% захист від витоку).
const EXPECTED_SECRET_HASH = "857e01ca3d02494a2ac50c9c7b4e52f5f0ad9afd0cc936fa42cb1a5438099ad8";

const WELCOME_TEXT =
  "Привіт, це <b>DWS Cards</b> — каталог NFC-карток, який закриває три задачі бізнесу:\n\n" +
  "• зібрати більше 5★ відгуків у Google\n" +
  "• залучити підписників в Instagram і TikTok\n" +
  "• поділитися сайтом, соцмережами чи Wi-Fi в один дотик\n\n" +
  "Тут зібрані всі позиції наших NFC-карток — квадратні, круглі, прямокутні та під власний дизайн — з цінами під будь-який тираж, фотогалереєю та характеристиками.";

function verifyTelegramSecret(headerValue) {
  if (!headerValue || typeof headerValue !== "string") return false;
  const actualHash = crypto.createHash("sha256").update(headerValue).digest("hex");
  try {
    return crypto.timingSafeEqual(
      Buffer.from(actualHash, "hex"),
      Buffer.from(EXPECTED_SECRET_HASH, "hex")
    );
  } catch {
    return false;
  }
}

export default function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method Not Allowed" });
  }

  const secretHeader = req.headers["x-telegram-bot-api-secret-token"];
  if (!verifyTelegramSecret(secretHeader)) {
    return res.status(403).json({ ok: false, error: "Forbidden" });
  }

  const update = req.body || {};
  const message = update.message;
  if (!message || !message.chat || !message.chat.id) {
    return res.status(200).json({ ok: true });
  }

  const chatId = message.chat.id;
  const text = String(message.text || "").trim();
  const fromUsername = String(message.from?.username || "").trim();
  const ownerUsername = String(process.env.OWNER_USERNAME || "SCA_MSTER_190").trim().replace(/^@/, "");
  const isOwner = fromUsername.toLowerCase() === ownerUsername.toLowerCase();

  if (text.startsWith("/start")) {
    const host = req.headers["x-forwarded-host"] || req.headers.host || "";
    const webAppUrl = host ? `https://${host}/` : "";
    const button = webAppUrl
      ? { text: "Відкрити каталог", web_app: { url: webAppUrl } }
      : null;

    if (isOwner) {
      return res.status(200).json({
        method: "sendMessage",
        chat_id: chatId,
        text:
          `Вітаємо, власнику <b>@${fromUsername}</b>! 👑\n\n` +
          `Усі нові заявки з кошика сайту <b>DWS Cards</b> (з ім'ям та Telegram-юзернеймом клієнта) надходитимуть прямо в цей чат.\n\n` +
          `Ваш <code>OWNER_CHAT_ID</code>: <code>${chatId}</code>`,
        parse_mode: "HTML",
        reply_markup: button ? { inline_keyboard: [[button]] } : undefined
      });
    }

    return res.status(200).json({
      method: "sendMessage",
      chat_id: chatId,
      text: WELCOME_TEXT,
      parse_mode: "HTML",
      reply_markup: button ? { inline_keyboard: [[button]] } : undefined
    });
  }

  return res.status(200).json({ ok: true });
}
