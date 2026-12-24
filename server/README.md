# Blook API

Independent Next.js App Router backend for Blook. It lives in this directory and does not change or depend on the root frontend. It uses TypeScript route handlers, PostgreSQL on Neon, Prisma 7, Better Auth, Paystack, and Cloudflare R2 signed uploads.

## Requirements

- Node.js 20.9 or newer (Next.js 16).
- A Neon PostgreSQL project.
- Better Auth secret (generate with `openssl rand -base64 32`).
- Paystack secret key to initialize and verify real payments.
- R2 credentials to issue direct upload URLs.
- Google OAuth credentials and Resend credentials are optional until those flows are used.

Copy `.env.example` to `.env` and fill in credentials. Use Neon's **pooled** connection string in `DATABASE_URL` for application traffic and a **direct** connection string in `DIRECT_URL` for Prisma migrations. Keep secrets only in backend environment settings. `CORS_ORIGINS` is a comma-separated exact-origin allowlist; configure the frontend origin without a trailing slash.

## Local setup

```sh
cd server
npm install
cp .env.example .env
npm run prisma:generate
npm run prisma:migrate -- --name init
npm run prisma:seed
npm run dev
```

The API listens on port 3000 by default. Use `PORT=3001 npm run dev` if the frontend already uses 3000. Swagger UI is at `/docs`, the OpenAPI JSON is at `/api/v1/openapi.json`, and `/api/health` checks database readiness. Run `npm run typecheck`, `npm test`, and `npm run build` before deployment.

## Authentication and email

Better Auth owns password hashing, accounts, sessions, verification tokens, password reset, and Google OAuth. Auth endpoints are mounted under `/api/auth/*`. Sign-up accepts `name`, `email`, `password`, and the required additional `username` field. Authenticated API requests use Better Auth's session cookie; browser clients should send credentials and the frontend origin must be in `CORS_ORIGINS` and Better Auth trusted origins. In production use HTTPS and set `BETTER_AUTH_URL` to the backend URL. `RESEND_API_KEY` enables email verification and reset email delivery; in development verification links are printed to the server console. Production email delivery fails closed if Resend is not configured. Set `AUTH_EMAIL_FROM` to a sender verified by Resend.

The role field is only for administrative authorization and vendor UI capability. Customers remain allowed to book even if their account also owns a vendor profile. Vendor ownership is checked against the session user on all write operations.

## Important routes

All application routes are versioned under `/api/v1`.

| Area | Routes |
| --- | --- |
| Profile | `GET/PATCH /users/me`, `GET /users/:username` |
| Vendors | `GET /vendors`, `GET /vendors/:slug`, `POST /vendors/me`, `PATCH /vendors/me/:id` |
| Services and locations | `/services`, `/vendors/me/services`, `/vendors/me/locations` |
| Discovery and social | `GET /feed`, `/posts`, `/posts/:id/like`, `/posts/:id/save`, `/posts/:id/comments`, `/follows/:vendorId` |
| Scheduling | `GET /availability/slots?vendorId=...&serviceId=...&date=YYYY-MM-DD`, `POST /bookings/holds`, `POST /bookings` |
| Payments | `POST /payments/initialize`, `POST /payments/verify`, `POST /payments/refund` (admin), Paystack webhook at `POST /payments/webhook` |
| Reviews | `GET /reviews?vendorId=...`, `POST /reviews` (completed booking required) |
| Messaging | `GET/POST /conversations`, `GET/POST /conversations/:id/messages` |
| Admin | `/admin/vendors`, `/admin/reports`, `/admin/settings`, `/admin/analytics` |

Responses use `{ "success": true, "data": ..., "meta"?: ... }` and errors use `{ "success": false, "error": { "code", "message", "details"? } }`. List endpoints support cursor pagination (`limit`, `cursor`). Prices are integers in the smallest currency unit (NGN kobo).

## Booking concurrency and payments

Create a five-minute hold before creating a booking. A hold is tied to the authenticated customer and exact service/time. Booking creation trusts neither the client price nor deposit: it reads the active service and computes the deposit in integer kobo. Payment initialization uses the stored deposit amount. Payment confirmation only follows a successful Paystack verification or signed webhook whose amount, currency, and reference match the stored payment. Configure Paystack's webhook URL as `https://<backend>/api/v1/payments/webhook` and set `PAYSTACK_WEBHOOK_SECRET` (or the Paystack secret key for legacy HMAC signatures).

Hold checks use a serializable database transaction and the initial PostgreSQL migration installs vendor-scoped advisory-lock triggers to prevent overlapping holds and bookings, including conflicts between an unassigned booking and staff-specific appointments. Run `GET /api/maintenance/expire-holds` with `Authorization: Bearer $CRON_SECRET`; `vercel.json` schedules this every five minutes on Vercel.

Booking cancellation does not automatically refund deposits because cancellation policy is a business decision. Admins can initiate partial or full Paystack refunds with `POST /api/v1/payments/refund`; refund requests, references, provider status, and deductions are recorded and processed webhook deliveries are idempotent.

## Media storage (Cloudflare R2)

`POST /api/v1/uploads/sign` returns a short-lived R2 PUT URL after checking MIME type, file size and purpose. Supported: JPEG, PNG, WebP, AVIF up to 12 MB and MP4/WebM up to 150 MB. The client uploads directly to the returned URL with the returned `Content-Type` header and stores the returned `publicUrl` with the record. Saved media URLs must live under the configured public bucket URL. Upload records must be created only after upload succeeds.

### One-time Cloudflare setup

1. In the Cloudflare dashboard, create an R2 bucket (for example `blook-media`).
2. Enable public access for the bucket. A custom domain (for example `https://media.blook.cyfek.com`) is recommended for production; the `r2.dev` URL works for development. Set that base URL as `CLOUDFLARE_R2_PUBLIC_URL` (no trailing slash, no object path).
3. Create an R2 API token with **Object Read & Write** permission scoped to that bucket. Use its Access Key ID and Secret Access Key for `CLOUDFLARE_R2_ACCESS_KEY_ID` and `CLOUDFLARE_R2_SECRET_ACCESS_KEY`. Set `CLOUDFLARE_R2_ACCOUNT_ID` to the Cloudflare account ID and `CLOUDFLARE_R2_BUCKET_NAME` to the bucket name.
4. Add a CORS policy to the bucket so browsers can upload directly. Include every frontend origin that uploads media (production and preview URLs), and keep `Content-Type` allowed:

```json
[
  {
    "AllowedOrigins": ["http://localhost:3000", "https://blook.cyfek.com", "https://blook-beryl.vercel.app"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

The backend signs uploads with `Content-Type` and `Content-Length` included, so the browser must send exactly the declared file type and size. Uploads fail with a network error if the bucket CORS policy does not allow the frontend origin. If the bucket stays private, the app cannot display returned media URLs and the upload endpoint should instead be extended to proxy signed downloads.

## Deployment

Deploy the `server` directory as its own Vercel project (or another Next.js host). Add the environment variables in the backend project, use Node runtime, run `npm run prisma:deploy` as a release migration step, and deploy the app. Set the frontend's `NEXT_PUBLIC_API_URL` to the backend origin. Set the backend's `FRONTEND_URL` and `CORS_ORIGINS` to the production frontend origin. Configure the Paystack webhook and Resend verified sender against the production backend domain.

## Scope and operational notes

The Prisma schema contains users/auth, vendors, locations/staff, categories, services, posts/media/likes/comments/saves/follows, bookings/holds/availability, payments, reviews, conversations/messages, notifications, reports, platform settings, webhook idempotency, and database-backed rate limit records. The seed data is clearly marked development-only (`example.invalid` accounts without credentials); do not create production users from the seed.

The included tests exercise money arithmetic, time overlap boundaries, working-hour containment, and webhook integrity primitives. Integration tests for session flows, live Neon transactions, concurrent booking requests, and real Paystack deliveries require configured external services and are not run by the pure unit suite.
