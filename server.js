const express = require("express");
const path = require("path");
const db = require("./data");

const app = express();
app.use(express.json({ limit: "15mb" }));
app.use(express.static(path.join(__dirname, "public")));

const { categories, businessTypes, suppliers, products, inquiries } = db;

// ---------- Categories & business types ----------
app.get("/api/categories", (req, res) => res.json(categories.filter(c => c.enabled)));
app.get("/api/admin/categories", (req, res) => res.json(categories));
app.post("/api/admin/categories", (req, res) => {
  const c = { id: Date.now(), enabled: true, ...req.body };
  categories.push(c); res.status(201).json(c);
});
app.post("/api/admin/categories/:id/toggle", (req, res) => {
  const c = categories.find(x => x.id == req.params.id);
  if (!c) return res.status(404).json({ error: "Category not found" });
  c.enabled = !c.enabled; res.json(c);
});

app.get("/api/business-types", (req, res) => res.json(businessTypes.filter(b => b.enabled)));
app.get("/api/admin/business-types", (req, res) => res.json(businessTypes));
app.post("/api/admin/business-types", (req, res) => {
  const b = { id: Date.now(), enabled: true, ...req.body };
  businessTypes.push(b); res.status(201).json(b);
});

// ---------- Products ----------
app.get("/api/products", (req, res) => {
  const q = (req.query.q || "").toLowerCase().trim();
  const category = (req.query.category || "").toLowerCase().trim();
  let list = products;
  if (category) list = list.filter(p => p.category.toLowerCase() === category);
  if (q) list = list.filter(p => `${p.name} ${p.category} ${p.description}`.toLowerCase().includes(q));
  res.json(list);
});
app.get("/api/products/:id", (req, res) => {
  const p = products.find(x => x.id == req.params.id);
  if (!p) return res.status(404).json({ error: "Product not found" });
  res.json(p);
});

// ---------- Inquiries ----------
app.post("/api/inquiries", (req, res) => {
  const inquiry = { id: Date.now(), ...req.body, status: "open", createdAt: new Date().toISOString(), messages: [] };
  inquiries.push(inquiry);
  db.emitInquiry(inquiry);
  res.status(201).json(inquiry);
});
app.get("/api/inquiries", (req, res) => res.json(inquiries));
app.post("/api/inquiries/:id/reply", (req, res) => {
  const i = inquiries.find(x => x.id == req.params.id);
  if (!i) return res.status(404).json({ error: "Inquiry not found" });
  i.messages.push({ from: "supplier", text: req.body.text, at: new Date().toISOString() });
  i.status = "replied"; res.json(i);
});

// ---------- Suppliers ----------
app.get("/api/suppliers", (req, res) => res.json(suppliers));
app.post("/api/suppliers", (req, res) => {
  const s = { id: Date.now(), ...req.body, status: "pending", rejectionReason: null };
  suppliers.push(s);
  db.emitSupplierApplication(s);
  res.status(201).json(s);
});
app.post("/api/admin/suppliers", (req, res) => {
  const s = { id: Date.now(), ...req.body, status: "approved", rejectionReason: null, registeredBy: "admin" };
  suppliers.push(s); res.status(201).json(s);
});
app.post("/api/admin/suppliers/:id/approve", (req, res) => {
  const s = suppliers.find(x => x.id == req.params.id);
  if (!s) return res.status(404).json({ error: "Supplier not found" });
  s.status = "approved"; s.rejectionReason = null; res.json(s);
});
app.post("/api/admin/suppliers/:id/reject", (req, res) => {
  const s = suppliers.find(x => x.id == req.params.id);
  if (!s) return res.status(404).json({ error: "Supplier not found" });
  if (!req.body.reason?.trim()) return res.status(400).json({ error: "Rejection reason required" });
  s.status = "rejected"; s.rejectionReason = req.body.reason.trim(); res.json(s);
});

// ---------- Health check (used by Render) ----------
app.get("/healthz", (req, res) => res.json({ ok: true }));

app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Kulmiye Online Market backend running on http://localhost:${PORT}`);

  // Start the Telegram bot in the same process, sharing the same data store,
  // as long as a token has been provided via environment variable.
  if (process.env.TELEGRAM_BOT_TOKEN) {
    const createBot = require("./bot");
    createBot(app);
  } else {
    console.log("TELEGRAM_BOT_TOKEN not set — Telegram bot disabled. Set it in your environment to enable it.");
  }
});
