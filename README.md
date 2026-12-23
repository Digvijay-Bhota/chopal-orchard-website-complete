# 🍎 Chopal Apple Orchard

[![CI](https://github.com/Digvijay-Bhota/chopal-orchard-website-complete/actions/workflows/ci.yml/badge.svg)](https://github.com/Digvijay-Bhota/chopal-orchard-website-complete/actions/workflows/ci.yml)

A full-stack online shop and admin panel for our apple orchard in Chopal, Shimla,
Himachal Pradesh. Buyers order 5 kg or 10 kg boxes and track them; the owner runs
orders, stock, visits and enquiries from one dashboard.

**Live demo:** https://chopal-orchard-website-complete.vercel.app

> **This is a working demo, not yet a trading shop.** Payments run in Razorpay test
> mode, so no real money moves, and the prices and stock shown are dummy values.

[Screenshots](#-screenshots) · [What it does](#-what-it-does) · [How payment works](#-how-a-payment-works) ·
[Engineering](#-engineering-highlights) · [Run it locally](#-quick-start) ·
[Architecture](ARCHITECTURE.md) · [Go-live checklist](GO_LIVE.md)

## 📸 Screenshots

### The shop

| Home | Buy a box |
|---|---|
| ![Home page with a view from the village](docs/screenshots/hero.jpg) | ![Apple cards in the shop](docs/screenshots/shop.jpg) |

| Order and delivery form | Varieties we grow |
|---|---|
| ![Order summary and delivery form](docs/screenshots/checkout.jpg) | ![Variety cards with photo credits](docs/screenshots/varieties.jpg) |

| Our orchard |
|---|
| ![Our own photos of the orchard and village](docs/screenshots/orchard.jpg) |

### On a phone

| Home | Shop |
|---|---|
| <img src="docs/screenshots/phone-home.jpg" alt="Home page on a phone" width="300"> | <img src="docs/screenshots/phone-shop.jpg" alt="Shop on a phone" width="300"> |

### Owner's admin panel

These come from a local run filled with **made-up orders, buyers and sales figures**.
The live admin panel needs the owner's login.

| Needs attention | Sales |
|---|---|
| ![Admin dashboard: orders to ship, enquiries and visits](docs/screenshots/admin-dashboard.jpg) | ![Admin dashboard: paid revenue and daily chart](docs/screenshots/admin-sales.jpg) |

| Orders | Products and stock |
|---|---|
| ![Admin order search and list](docs/screenshots/admin-orders.jpg) | ![Admin product list with stock](docs/screenshots/admin-products.jpg) |

<sub>Variety photos in the screenshots are from Wikimedia Commons:
[François Nguyen (CC BY 2.0)](https://commons.wikimedia.org/wiki/File:Red_Delicious_%28204%29.jpg),
Ivar Leidus, CC BY-SA 4.0
([Golden Delicious](https://commons.wikimedia.org/wiki/File:Golden_Delicious_apples.jpg),
[Gala](https://commons.wikimedia.org/wiki/File:Royal_Gala_apples_-_whole_and_halved.jpg)),
[Abrahami (CC BY-SA 2.5)](https://commons.wikimedia.org/wiki/File:Red_delicious_red_chief_apple.JPG),
[National Fruit Collection (OGL 2)](https://commons.wikimedia.org/wiki/File:Cross_section_of_Oregon_Spur%2C_National_Fruit_Collection_%28acc._1982-188%29.jpg).
They show the variety, not our own fruit.</sub>

## ✨ What it does

**Customers**
- Buy apples in 5 kg or 10 kg boxes and pay online with Razorpay
- See the delivery charge for their pincode before paying
- Track an order with the order number and phone number
- Trace a box back to its harvest batch
- See the varieties we grow; where there is no photo of one yet, a similar apple is
  shown and the card says which
- Review an apple they bought (shown after the owner approves it)
- Request an orchard visit or send a wholesale enquiry
- Request a farm stay, once the owner opens them (closed for now)

**Owner (admin)**
- Signs in once, then gets an **Admin** button in the site header
- Dashboard with sales, orders to ship, refunds due and low stock
- Order search, filters, status updates, packing slips and CSV export
- Manage products, stock, harvest batches, visits, stay requests, enquiries and reviews
- See emails that failed and send them again

## 💳 How a payment works

```mermaid
sequenceDiagram
    participant B as Buyer
    participant S as Server
    participant D as Database
    participant R as Razorpay
    B->>S: Order details
    S->>D: Lock product, check stock, hold it for 15 minutes
    S->>R: Create payment order (amount worked out on the server)
    B->>R: Pays in Razorpay Checkout
    par whichever arrives first records it
        B->>S: Verify payment
    and
        R->>S: Webhook
    end
    S->>D: Claim the pending order, then take stock
    S-->>B: Confirmation and order number
```

## 🧠 Engineering highlights

| Problem | How it is handled |
|---|---|
| A buyer could fake a "paid" message | Razorpay signatures and the amount are checked on the server |
| A buyer could change the price or delivery charge | Both are worked out on the server; delivery comes from the pincode |
| Browser and webhook report the same payment | Only a pending order can be claimed, so the second report changes nothing |
| Two people buy the last box | Stock changes queue on a database row lock, and checkout holds stock for 15 minutes |
| Money arrives but the order cannot be filled | The order is cancelled and marked "refund required", and the owner is alerted |
| An email could be sent twice, or lost | Each email has a fixed id and a log row; failed ones are listed for resending |
| Someone guesses at orders | Order number and phone are both needed, and guesses are rate limited (Upstash when set up, per server instance otherwise) |
| Outsiders reach admin pages | Admin pages and admin APIs both check for a signed-in admin |

More detail, flow by flow, is in [ARCHITECTURE.md](ARCHITECTURE.md).

## ✅ How it is checked

Every pull request runs a type check, unit tests, a production build and Playwright
browser tests in [GitHub Actions](.github/workflows/ci.yml). The browser tests use an
in-memory database and a stand-in for Razorpay, so they need no accounts and no secrets.

## 🛠️ Built with

| Layer | Tools |
|---|---|
| Web app | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS |
| Data | PostgreSQL (Supabase), Prisma |
| Payments and sign-in | Razorpay, NextAuth |
| Email and limits | Resend, Upstash Redis (optional) |
| Testing and hosting | Node test runner, Playwright, GitHub Actions, Vercel |

## 🚧 Limits today

- Payments are in test mode, and prices and stock are dummy values
- No domain of its own yet, so customer email is not ready
- Buyers have no accounts; they track orders with order number and phone
- Refunds are made by hand in Razorpay; the site only records them
- Three varieties still borrow a similar apple's photo, labelled on the card
- Farm stays stay closed until the owner is ready to host

## 📁 Project Structure

```
app/
├── page.tsx              # Home: shop, delivery steps, orchard, visit and wholesale forms
├── apples/[slug]/        # One page per apple, with metadata and JSON-LD
├── checkout/             # Checkout and order success pages
├── track/                # Order tracking by order number and phone
├── contact/ privacy/ refund/ shipping/ terms/
├── admin/                # Dashboard, orders (with packing slip), products, batches,
│                         # tour bookings, stay requests, wholesale enquiries, reviews,
│                         # emails, login
├── api/                  # Route handlers (shop, payment, admin)
├── layout.tsx, metadata.ts, sitemap.ts, robots.ts
components/               # Page sections; shop/ and admin/ subfolders
lib/                      # Database, orders, payments, validation, email
docs/screenshots/         # Pictures used in this README
scripts/                  # Test data clean-up, run by hand
prisma/                   # schema.prisma, seed.ts, sql/
tests/                    # Playwright browser tests
unit/                     # Unit tests
proxy.ts                  # Admin-only access to /admin pages
next.config.ts            # Security headers
tailwind.config.ts        # Colour palette
vercel.json               # Only main deploys automatically
```

## 🚀 Quick Start

### 1. Clone & Install

Needs Node.js 20.9 or newer.

```bash
git clone https://github.com/Digvijay-Bhota/chopal-orchard-website-complete.git
cd chopal-orchard-website-complete
npm install
```

### 2. Environment Setup

```bash
cp .env.example .env.local
```

[`.env.example`](.env.example) names every variable the code reads and says
which are required. The app reads `.env.local`. Prisma commands (`db:push`,
`db:seed`) do not: give them `DATABASE_URL` and `DIRECT_URL` in `.env` or the
shell.

`EMAIL_FROM` must be a sender on a domain verified in Resend. Without it
customers will not receive email.

`OWNER_ALERT_EMAIL` gets an email for each paid order (also when money needs
refunding), visit request, stay request and wholesale enquiry. Emails that fail, including
when `RESEND_API_KEY` or `OWNER_ALERT_EMAIL` is missing, are listed at
`/admin/emails` to send again.

Apples sell in 5 kg and 10 kg boxes. `MAX_ORDER_KG` (default 50) limits one online order.

Optional settings pause the visit and wholesale forms, and show the legal name,
FSSAI number, GSTIN and grievance contact. Nothing is shown for one that is not set.
`FARM_STAY_OPEN=true` opens farm stay requests; see [GO_LIVE.md](GO_LIVE.md).

`npm run clean:test-data -- --before YYYY-MM-DD` lists test data to remove
before going live; see [GO_LIVE.md](GO_LIVE.md) before deleting anything.

Create the admin login with `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12+ characters)
set in the shell, then `npm run db:seed`.

SQL changes for existing databases are in `prisma/sql/`; apply them by hand
before deploying the code that needs them.

### 3. Database Setup

```bash
# Generate Prisma client
npm run db:generate

# Push schema to Supabase
npm run db:push

# Create or reset the admin login (see ADMIN_EMAIL above)
npm run db:seed
```

### 4. Run Development Server

```bash
npm run dev
# → http://localhost:3000
```

### 5. Build for Production

```bash
npm run build
npm start
```

### 6. Checks

```bash
npm run typecheck
npm test                         # unit tests
npx playwright install chromium  # once
npm run build && npm run test:e2e
```

The browser tests need no database or accounts: their server loads
`tests/fake-prisma.cjs`, which holds made-up records in memory, and
`tests/fake-network.cjs`, which answers for Razorpay and refuses other calls out.

GitHub Actions runs the same checks on every pull request and on pushes to
`main` (`.github/workflows/ci.yml`), using made-up values and no secrets.

## 🌐 Deployment (Vercel + Supabase)

Before taking real orders, follow [GO_LIVE.md](GO_LIVE.md).

### Vercel Setup

1. **Connect Repository** in the Vercel dashboard. Pushes to `main` deploy to
   production; other branches are not deployed (see `vercel.json`).

2. **Configure Environment Variables**
   - Go to Vercel Dashboard → Project Settings → Environment Variables
   - Add the variables named in `.env.example` (not `ADMIN_EMAIL` or `ADMIN_PASSWORD`)

3. **Analytics** (optional): Vercel Analytics and Speed Insights

### Supabase Setup

1. Create new project at [supabase.com](https://supabase.com)
2. Copy connection string for `DATABASE_URL`
3. Enable Row Level Security (RLS) on all tables
4. Set up database backups

### Redis (Upstash, optional)

1. Create Redis database at [upstash.com](https://upstash.com)
2. Copy the REST URL and token. They are used for rate limiting.

### Photos

Add product and batch photos in the admin as `https://` links. Cloudinary and
Unsplash links are requested at a smaller size.

### Security headers

`next.config.ts` sends them on every page, including a Content-Security-Policy.
A new outside script, frame or API called from the browser has to be added there,
or the browser blocks it. Photos may come from any `https://` address.

### Razorpay Setup

1. Create account at [razorpay.com](https://razorpay.com)
2. Generate API keys (Test → Live)
3. Configure webhook URL: `https://YOUR-DOMAIN/api/payment/webhook`
   (events `payment.captured` and `order.paid`)
4. Enable UPI, Cards, NetBanking

### Domain & SSL

The site has no domain of its own yet; the demo runs on the Vercel address. When you have one:

1. Add it to the Vercel project and set the DNS records Vercel shows
2. Set `SITE_URL` in `lib/site.ts` to it. Canonical links, the sitemap and share previews use it
3. Point the Razorpay webhook and the Resend sender at it

## 📷 Photos

The photos in `public/photos` are our own, taken in Chopal, resized and compressed with camera
metadata (including GPS position) removed.

The apple photos on the variety cards and in the shop are the exception: they come from Wikimedia
Commons, are loaded from Wikimedia, and each is credited with its licence where it is shown
(`lib/varietyPhotos.ts`). Where one variety borrows another's photo, the page says so.

## 📝 License

Proprietary — Chopal Apple Orchard. All rights reserved. Photos keep the licences listed above.
