// Telegram bot for Kulmiye Online Market.
// Shares the same in-memory data store as the REST API (see data.js).
//
// Two run modes:
//  - Webhook mode (used automatically on Render): Telegram pushes updates
//    to a URL we register, so there's never more than one listener fighting
//    over updates. This avoids the "409 Conflict: terminated by other
//    getUpdates request" error that long-polling can hit when a host
//    restarts/redeploys and briefly runs two instances.
//  - Long-polling mode (used automatically for local development, i.e. when
//    no public URL is known): simpler to run with `npm start` on your laptop.
//
// Required env var: TELEGRAM_BOT_TOKEN
// Optional env var: ADMIN_CHAT_ID   (numeric Telegram chat id for admin notifications)
// Auto-detected:     RENDER_EXTERNAL_URL (Render sets this automatically for web services)
//                     or PUBLIC_URL as a manual override for other hosts.

const TelegramBot = require("node-telegram-bot-api");
const db = require("./data");

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID || null;
const PUBLIC_URL = (process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL || "").replace(/\/$/, "");

// A transient Telegram API hiccup shouldn't crash the whole server.
process.on("unhandledRejection", (err) => {
  console.error("Unhandled rejection (ignored):", err && err.message ? err.message : err);
});

// createBot(app) wires the bot into the given Express app (needed for
// webhook mode) and returns the bot instance. `app` may be omitted when
// falling back to polling.
module.exports = function createBot(app) {
  let bot;

  if (PUBLIC_URL && app) {
    // ---- Webhook mode ----
    bot = new TelegramBot(TOKEN); // no polling
    const webhookPath = `/telegram-webhook/${TOKEN}`;
    const webhookUrl = `${PUBLIC_URL}${webhookPath}`;

    app.post(webhookPath, (req, res) => {
      bot.processUpdate(req.body);
      res.sendStatus(200);
    });

    bot.setWebHook(webhookUrl)
      .then(() => console.log(`Telegram bot running in webhook mode: ${webhookUrl}`))
      .catch(err => console.error("Failed to set Telegram webhook:", err.message));
  } else {
    // ---- Long-polling mode (local development fallback) ----
    bot = new TelegramBot(TOKEN, { polling: true });
    console.log("Telegram bot running in long-polling mode (no public URL detected).");
  }

// Per-chat conversation state, e.g. { step: "awaiting_inquiry_text", productId: 3 }
const sessions = new Map();
function getSession(chatId) {
  if (!sessions.has(chatId)) sessions.set(chatId, {});
  return sessions.get(chatId);
}

const money = (n) => Number(n).toLocaleString();

// ---------------- Menus ----------------
function mainMenuKeyboard() {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: "🛍️ Browse Categories", callback_data: "menu:categories" }],
        [{ text: "🔎 Search Products", callback_data: "menu:search" }],
        [{ text: "🏬 Register as Supplier", callback_data: "menu:register_supplier" }],
      ],
    },
  };
}

function categoriesKeyboard() {
  const cats = db.categories.filter(c => c.enabled);
  const rows = cats.map(c => [{ text: c.name, callback_data: `cat:${c.name}` }]);
  rows.push([{ text: "⬅️ Back", callback_data: "menu:main" }]);
  return { reply_markup: { inline_keyboard: rows } };
}

function productsListKeyboard(list) {
  const rows = list.slice(0, 20).map(p => [
    { text: `${p.name} — ${money(p.price)} ETB`, callback_data: `prod:${p.id}` },
  ]);
  rows.push([{ text: "⬅️ Back to Categories", callback_data: "menu:categories" }]);
  return { reply_markup: { inline_keyboard: rows } };
}

function productDetailKeyboard(p) {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: "✉️ Send Inquiry to Supplier", callback_data: `inquire:${p.id}` }],
        [{ text: "⬅️ Back", callback_data: `cat:${p.category}` }],
      ],
    },
  };
}

function productCard(p) {
  const s = db.suppliers.find(x => x.business === p.supplier);
  const stockLine = p.status === "few" ? "⚠️ Few left" : p.status === "out" ? "❌ Out of stock" : "✅ Available";
  return (
    `*${p.name}*\n` +
    `${p.description}\n\n` +
    `💰 Price: ${money(p.price)} ETB\n` +
    `📦 Stock: ${stockLine} (${p.quantity})\n` +
    `🏪 Supplier: ${p.supplier}${s ? ` (${s.status})` : ""}\n` +
    `📍 Location: ${p.location}`
  );
}

// ---------------- Commands ----------------
bot.setMyCommands([
  { command: "start", description: "Open the main menu" },
  { command: "categories", description: "Browse product categories" },
  { command: "search", description: "Search products, e.g. /search laptop" },
  { command: "help", description: "How to use this bot" },
]).catch(err => console.error("Failed to set bot commands:", err.message));

bot.onText(/^\/start\b/, (msg) => {
  sessions.delete(msg.chat.id);
  bot.sendMessage(
    msg.chat.id,
    "👋 Welcome to *Kulmiye Online Market*!\n\nFind local suppliers and products, then contact them directly — no payment needed through this bot.",
    { parse_mode: "Markdown", ...mainMenuKeyboard() }
  );
});

bot.onText(/^\/help\b/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    "Use /categories to browse, /search <keyword> to find products, or just tap the buttons from /start."
  );
});

bot.onText(/^\/categories\b/, (msg) => {
  bot.sendMessage(msg.chat.id, "📂 Choose a category:", categoriesKeyboard());
});

bot.onText(/^\/search(?:\s+(.+))?$/, (msg, match) => {
  const q = (match[1] || "").toLowerCase().trim();
  if (!q) {
    getSession(msg.chat.id).step = "awaiting_search_text";
    return bot.sendMessage(msg.chat.id, "Type a keyword to search for (e.g. \"laptop\", \"phone\"):");
  }
  runSearch(msg.chat.id, q);
});

function runSearch(chatId, q) {
  const results = db.products.filter(p =>
    `${p.name} ${p.category} ${p.description}`.toLowerCase().includes(q)
  );
  if (!results.length) {
    return bot.sendMessage(chatId, `No products matched "${q}". Try another keyword or /categories.`);
  }
  bot.sendMessage(chatId, `Results for "${q}":`, productsListKeyboard(results));
}

// ---------------- Plain text messages (multi-step flows) ----------------
bot.on("message", (msg) => {
  if (!msg.text || msg.text.startsWith("/")) return;
  const chatId = msg.chat.id;
  const session = getSession(chatId);

  if (session.step === "awaiting_search_text") {
    session.step = null;
    return runSearch(chatId, msg.text.toLowerCase().trim());
  }

  if (session.step === "awaiting_inquiry_text") {
    const product = db.products.find(p => p.id === session.productId);
    session.step = null;
    if (!product) return bot.sendMessage(chatId, "That product is no longer available.");

    const inquiry = {
      id: Date.now(),
      productId: product.id,
      productName: product.name,
      supplier: product.supplier,
      customerName: msg.from.username ? `@${msg.from.username}` : (msg.from.first_name || "Telegram user"),
      customerContact: `telegram:${chatId}`,
      message: msg.text,
      status: "open",
      createdAt: new Date().toISOString(),
      messages: [],
    };
    db.inquiries.push(inquiry);
    db.emitInquiry(inquiry);

    return bot.sendMessage(
      chatId,
      `✅ Your inquiry about *${product.name}* was sent to *${product.supplier}*.\nThey'll be notified and can follow up with you.`,
      { parse_mode: "Markdown", ...mainMenuKeyboard() }
    );
  }

  if (session.step === "awaiting_supplier_reg") {
    session.step = null;
    const parts = msg.text.split(",").map(s => s.trim());
    const [business, phone, category, location, description] = parts;
    if (!business || !phone || !category || !location) {
      return bot.sendMessage(
        chatId,
        "Please send it as: Business Name, Phone, Category, Location, Description\n\nTry again with /start → Register as Supplier."
      );
    }
    const supplier = {
      id: Date.now(),
      business, phone, category, location,
      description: description || "",
      status: "pending",
      licenseName: null,
      rejectionReason: null,
      registeredBy: "telegram",
    };
    db.suppliers.push(supplier);
    db.emitSupplierApplication(supplier);
    return bot.sendMessage(
      chatId,
      `📋 Application submitted for *${business}*. Status: pending admin review.\n\nNote: license upload isn't supported via Telegram yet — an admin will follow up about verification.`,
      { parse_mode: "Markdown", ...mainMenuKeyboard() }
    );
  }
});

// ---------------- Button callbacks ----------------
bot.on("callback_query", (query) => {
  const chatId = query.message.chat.id;
  const data = query.data;
  bot.answerCallbackQuery(query.id).catch(() => {});

  if (data === "menu:main") {
    return bot.editMessageText("Main menu:", {
      chat_id: chatId, message_id: query.message.message_id, ...mainMenuKeyboard(),
    }).catch(() => bot.sendMessage(chatId, "Main menu:", mainMenuKeyboard()));
  }

  if (data === "menu:categories") {
    return bot.editMessageText("📂 Choose a category:", {
      chat_id: chatId, message_id: query.message.message_id, ...categoriesKeyboard(),
    }).catch(() => bot.sendMessage(chatId, "📂 Choose a category:", categoriesKeyboard()));
  }

  if (data === "menu:search") {
    getSession(chatId).step = "awaiting_search_text";
    return bot.sendMessage(chatId, "Type a keyword to search for:");
  }

  if (data === "menu:register_supplier") {
    getSession(chatId).step = "awaiting_supplier_reg";
    return bot.sendMessage(
      chatId,
      "Send your details as one message, comma-separated:\n\n" +
      "`Business Name, Phone, Category, Location, Description`\n\n" +
      "Example: `ABC Electronics, 0911223344, Electronics, Jijiga Main Market, Phone and accessories shop`",
      { parse_mode: "Markdown" }
    );
  }

  if (data.startsWith("cat:")) {
    const category = data.slice(4);
    const list = db.products.filter(p => p.category === category);
    if (!list.length) return bot.sendMessage(chatId, `No products in ${category} yet.`, categoriesKeyboard());
    return bot.sendMessage(chatId, `📦 ${category}:`, productsListKeyboard(list));
  }

  if (data.startsWith("prod:")) {
    const id = Number(data.slice(5));
    const p = db.products.find(x => x.id === id);
    if (!p) return bot.sendMessage(chatId, "Product not found.");
    return bot.sendMessage(chatId, productCard(p), { parse_mode: "Markdown", ...productDetailKeyboard(p) });
  }

  if (data.startsWith("inquire:")) {
    const id = Number(data.slice(8));
    const p = db.products.find(x => x.id === id);
    if (!p) return bot.sendMessage(chatId, "Product not found.");
    getSession(chatId).step = "awaiting_inquiry_text";
    getSession(chatId).productId = id;
    return bot.sendMessage(chatId, `Type your question or message for *${p.supplier}* about *${p.name}*:`, { parse_mode: "Markdown" });
  }
});

// ---------------- Admin notifications ----------------
// Fired whenever an inquiry is created via the website OR the bot.
db.onInquiry((inquiry) => {
  if (!ADMIN_CHAT_ID) return;
  bot.sendMessage(
    ADMIN_CHAT_ID,
    `📨 New inquiry\nProduct: ${inquiry.productName || inquiry.product || "-"}\nSupplier: ${inquiry.supplier || "-"}\nFrom: ${inquiry.customerName || inquiry.name || "-"}\nMessage: ${inquiry.message || inquiry.text || "-"}`
  ).catch(err => console.error("Failed to notify admin of inquiry:", err.message));
});

// Fired whenever a supplier applies via the website OR the bot.
db.onSupplierApplication((s) => {
  if (!ADMIN_CHAT_ID) return;
  bot.sendMessage(
    ADMIN_CHAT_ID,
    `🏬 New supplier application\nBusiness: ${s.business}\nCategory: ${s.category}\nLocation: ${s.location}\nStatus: ${s.status}`
  ).catch(err => console.error("Failed to notify admin of application:", err.message));
});

bot.on("polling_error", (err) => console.error("Telegram polling error:", err.message));
bot.on("webhook_error", (err) => console.error("Telegram webhook error:", err.message));

if (!ADMIN_CHAT_ID) {
  console.log("ADMIN_CHAT_ID not set — admin notifications disabled.");
}

  return bot;
};
