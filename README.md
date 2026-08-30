# Kulmiye Online Market — MVP v3

A working MVP that connects customers with local suppliers.

## What works now

- Customer product search
- Category browsing
- Product details
- Supplier registration
- Supplier dashboard
- Add/edit/deactivate products
- Customer inquiries
- Supplier replies
- Supplier location display
- Admin dashboard
- Product/supplier moderation
- Demo data
- Responsive UI

## Test immediately

Open `public/index.html` in a browser. No installation is required for the browser demo.

The browser demo stores data in localStorage, so you can test the complete marketplace flow locally.

## Optional real backend

A starter Node/Express backend is included in `server.js`. It serves the same frontend and exposes a small JSON API. It uses an in-memory store for this MVP starter.

Run:

```bash
npm install
npm start
```

Then open http://localhost:3000

## Telegram integration

A real Telegram bot requires a bot token from BotFather and a continuously running server/webhook. The frontend demo intentionally does not contain a token.

The next production step is to connect the API to Telegram Bot API and PostgreSQL.

## Demo accounts

Customer: use the Customer tab.

Supplier: open Supplier Dashboard.

Admin: open Admin.

This MVP is deliberately payment-free: the customer contacts the supplier, receives a response/location, and buys directly from the supplier.


## Supplier License Verification — v2

Two supplier registration paths are included:

### Supplier self-registration
Supplier Dashboard → `📋 Registration / License`

Required:
- Business name
- Phone
- Category
- Location
- Description
- Business license upload

Application becomes `pending`.

### Admin registration
Admin Dashboard → `➕ Register Supplier`

Admin enters supplier details and uploads the license. Admin-created suppliers are approved immediately in this demo.

### Admin review
Admin Dashboard → `Supplier Applications & Verification`

Admin can:
- View application information
- See license filename
- Approve
- Reject with a mandatory reason

Rejected suppliers see the reason in the Supplier Dashboard and can resubmit.

### Important production note
The browser demo validates the selected license file and records its filename, but does not upload the file to a remote server. The production implementation should upload the actual license to private object storage (S3/Cloudinary/etc.), keep it inaccessible to public users, and enforce admin-only document access.


## v3 — Categories and Admin-Controlled Business Types

Customer experience now starts with **Product Categories**. Customers can:
- Browse category cards
- Select a category
- Search within the selected category
- View products in that category
- Return to all categories

Admin can create, enable, or disable:
- Product categories
- Business types

Both supplier self-registration and admin supplier registration use the admin-managed business types and product categories.

Brand: **Kulmiye Online Market**
