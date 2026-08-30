// Shared in-memory data store.
// Both server.js (REST API) and bot.js (Telegram bot) require this module,
// so they operate on the exact same in-memory arrays within one process.

let categories = [
  { id: 1, name: "Mobile Phones", enabled: true },
  { id: 2, name: "Computers", enabled: true },
  { id: 3, name: "Electronics", enabled: true },
];

let businessTypes = [
  { id: 1, name: "Electronics Retailer", enabled: true },
  { id: 2, name: "Computer Shop", enabled: true },
];

let suppliers = [
  { id: 1, business: "ABC Electronics", category: "Electronics", location: "Jijiga Main Market", status: "approved", licenseName: "abc-license.pdf", licenseData: null, rejectionReason: null, registeredBy: "admin" },
  { id: 2, business: "City Mobile", category: "Electronics", location: "Jijiga Stadium Road", status: "approved", licenseName: "city-license.pdf", licenseData: null, rejectionReason: null, registeredBy: "supplier" },
  { id: 3, business: "Hodan Computer", category: "Computers", location: "Jijiga Main Market", status: "pending", licenseName: "hodan-license.pdf", licenseData: null, rejectionReason: null, registeredBy: "supplier" },
];

let products = [
  { id: 1, name: "Samsung Galaxy A15", category: "Mobile Phones", price: 8500, quantity: 7, status: "available", supplier: "ABC Electronics", location: "Jijiga Main Market", description: "128GB, new, warranty available." },
  { id: 2, name: "iPhone 13", category: "Mobile Phones", price: 42000, quantity: 2, status: "few", supplier: "City Mobile", location: "Jijiga Stadium Road", description: "128GB, excellent condition." },
  { id: 3, name: "HP Laptop 15", category: "Computers", price: 38500, quantity: 4, status: "available", supplier: "Hodan Computer", location: "Jijiga Main Market", description: "Core i5 laptop for office and study." },
];

let inquiries = [];

// Simple event hooks so bot.js can push Telegram notifications
// whenever something interesting happens via the REST API (website),
// and vice versa.
const listeners = { inquiry: [], supplierApplication: [] };
function onInquiry(fn) { listeners.inquiry.push(fn); }
function onSupplierApplication(fn) { listeners.supplierApplication.push(fn); }
function emitInquiry(inq) { listeners.inquiry.forEach(fn => { try { fn(inq); } catch (e) { console.error(e); } }); }
function emitSupplierApplication(s) { listeners.supplierApplication.forEach(fn => { try { fn(s); } catch (e) { console.error(e); } }); }

module.exports = {
  categories, businessTypes, suppliers, products, inquiries,
  onInquiry, onSupplierApplication, emitInquiry, emitSupplierApplication,
};
