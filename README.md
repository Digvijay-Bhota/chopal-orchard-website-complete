# 🏔️ Chopal Apple Orchard — Premium Website

> Next.js 16 website and shop for an apple orchard in Chopal, Shimla, Himachal Pradesh, India.

## 📁 Project Structure

```
app/
├── page.tsx              # Home: shop, delivery steps, orchard, visit and wholesale forms
├── apples/[slug]/        # One page per apple, with metadata and JSON-LD
├── checkout/             # Checkout and order success pages
├── track/                # Order tracking by order number and phone
├── contact/ privacy/ refund/ shipping/ terms/
├── admin/                # Dashboard, orders (with packing slip), products,
│                         # batches, tour bookings, wholesale enquiries, login
├── api/                  # Route handlers (shop, payment, admin)
├── layout.tsx, metadata.ts, sitemap.ts, robots.ts
components/               # Page sections; shop/ and admin/ subfolders
lib/                      # Database, orders, payments, validation, email
prisma/                   # schema.prisma, seed.ts, sql/
tests/                    # Playwright browser tests
unit/                     # Unit tests
proxy.ts                  # Admin-only access to /admin pages
tailwind.config.ts        # Colour palette
vercel.json               # Only main deploys automatically
```

## 🚀 Quick Start

### 1. Clone & Install

Needs Node.js 20.9 or newer.

```bash
git clone https://github.com/your-org/chopal-orchard.git
cd chopal-orchard
npm install
```

### 2. Environment Setup

Create `.env.local`:

```env
# ── Database ──
DATABASE_URL="postgresql://postgres:[password]@db.[project].supabase.co:5432/postgres"
DIRECT_URL="postgresql://postgres:[password]@db.[project].supabase.co:5432/postgres"

# ── Redis (Upstash, optional) ──
UPSTASH_REDIS_REST_URL="https://[name].upstash.io"
UPSTASH_REDIS_REST_TOKEN="..."

# ── Razorpay ──
RAZORPAY_KEY_ID="rzp_test_..."
RAZORPAY_KEY_SECRET="..."
RAZORPAY_WEBHOOK_SECRET="..."

# ── Resend (order emails) ──
RESEND_API_KEY="re_..."
EMAIL_FROM="Your Shop <orders@your-domain>"

# ── SendGrid and Twilio (optional, admin notifications API only) ──
SENDGRID_API_KEY="SG."
SENDGRID_FROM_EMAIL="orders@chopalorchard.com"
TWILIO_ACCOUNT_SID="AC..."
TWILIO_AUTH_TOKEN="..."
TWILIO_PHONE_NUMBER="+91..."
WHATSAPP_BUSINESS_NUMBER="+91..."

# ── Weather ──
OPENWEATHERMAP_API_KEY="..."

# ── Auth ──
NEXTAUTH_URL="https://chopalorchard.com"
NEXTAUTH_SECRET="..."
```

`EMAIL_FROM` must be a sender on a domain verified in Resend. Without it
customers will not receive email.

Apples sell in 5 kg and 10 kg boxes. `MAX_ORDER_KG` (default 50) limits one online order.

Create the admin login with `ADMIN_EMAIL` and `ADMIN_PASSWORD` (12+ characters)
set, then `npm run db:seed`.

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

## 🌐 Deployment (Vercel + Supabase)

### Vercel Setup

1. **Connect Repository** in the Vercel dashboard. Pushes to `main` deploy to
   production; other branches are not deployed (see `vercel.json`).

2. **Configure Environment Variables**
   - Go to Vercel Dashboard → Project Settings → Environment Variables
   - Add all variables from `.env.local`

3. **Enable Analytics**
   - Vercel Analytics (Web Vitals)
   - Vercel Speed Insights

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

### Razorpay Setup

1. Create account at [razorpay.com](https://razorpay.com)
2. Generate API keys (Test → Live)
3. Configure webhook URL: `https://chopalorchard.com/api/payment/webhook`
   (events `payment.captured` and `order.paid`)
4. Enable UPI, Cards, NetBanking

### Domain & SSL

1. Purchase domain: `chopalorchard.com`
2. Add to Vercel project
3. Configure DNS (CNAME → cname.vercel-dns.com)
4. Auto-SSL via Vercel

## 📊 Performance Targets

| Metric | Target | Tool |
|--------|--------|------|
| LCP | < 2.5s | Lighthouse |
| FID | < 100ms | Lighthouse |
| CLS | < 0.1 | Lighthouse |
| TTFB | < 600ms | Vercel Analytics |
| FCP | < 1.8s | Lighthouse |
| Speed Index | < 3.4s | Lighthouse |

## 🔒 Service Checklist

- [ ] Enable RLS on all Supabase tables
- [ ] Rotate API keys quarterly
- [ ] Enable 2FA on all service accounts

## 📝 License

Proprietary — Chopal Apple Orchard. All rights reserved.
