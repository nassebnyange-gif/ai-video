# Reelframe — AI Video Generator

A production-ready, ChatGPT-style AI video generation web app built with
Next.js 15, TypeScript, Tailwind CSS, and Supabase. Ships with a
provider-agnostic AI video service layer (Veo / Runway / Luma / Kling /
mock), Stripe billing, a credits system, and an admin dashboard.

The app **runs out of the box with zero API keys** using the built-in
`mock` video provider, so you can see the full generate → progress →
result flow immediately, then wire in real credentials as you get them.

---

## 1. Quick start

```bash
npm install
cp .env.example .env.local   # fill in at least the Supabase keys
npm run dev
```

Open http://localhost:3000. With `AI_VIDEO_PROVIDER=mock` (the default),
generation "renders" a real sample video over ~18 seconds so you can
exercise the whole progress/cancel/result UI without any vendor account.

## 2. Required setup

### Supabase (auth + database + storage)
1. Create a project at supabase.com.
2. In the SQL editor, run `supabase/schema.sql` — it creates every table,
   the `handle_new_user` trigger (auto-provisions profile/credits/settings
   on signup), Row Level Security policies, and a `references` storage
   bucket for uploaded images/videos.
3. In Authentication → Providers, enable **Email** and **Google**. For
   Google, set the redirect URL to `<your-domain>/auth/callback`.
4. Copy `Project URL`, `anon public` key, and `service_role` key into
   `.env.local`.

### Stripe (billing)
1. Create two recurring Prices (Pro, Business) in the Stripe dashboard.
2. Add their IDs as `STRIPE_PRICE_ID_PRO` / `STRIPE_PRICE_ID_BUSINESS`.
3. Add a webhook endpoint pointing at `/api/stripe/webhook` listening for
   `checkout.session.completed`, `customer.subscription.updated`, and
   `customer.subscription.deleted`. Copy the signing secret into
   `STRIPE_WEBHOOK_SECRET`.

### AI video provider
Set `AI_VIDEO_PROVIDER` to `veo`, `runway`, `luma`, `kling`, or leave it as
`mock`. Add the matching keys from `.env.example`. See
**Section 4 — Provider architecture** below for how to verify/extend these.

### Rate limiting (optional but recommended for production)
Create a free Upstash Redis database and add its REST URL/token. Without
it, the app falls back to a single-instance in-memory limiter — fine for
local dev, not sufficient across multiple serverless instances.

### Admin dashboard access
Set `ADMIN_EMAILS` (server) and `NEXT_PUBLIC_ADMIN_EMAILS` (client, for
showing the sidebar link) to a comma-separated list of emails.

## 3. Folder structure

```
src/
  app/                     Next.js App Router — pages & API routes
    page.tsx               Main generator screen (the "chat" home)
    login/, signup/        Auth pages
    settings/, billing/,
    history/, favorites/,
    admin/                 One folder per sidebar destination
    api/                   Route handlers (see table below)
    auth/callback/         OAuth + email-confirmation redirect target
    globals.css            Design tokens + the filmstrip progress motif

  components/
    layout/                Sidebar, Topbar, AppShell (shared page chrome)
    generator/              PromptBox, GenerationOptions, SelectChip,
                            GenerationProgress, VideoResult
    ui/                     Small reusable primitives (Button, ...)
    providers/              Client-side context providers (toasts)

  lib/
    supabase/               client.ts (browser), server.ts (server +
                            service-role admin client), middleware.ts
    ai-providers/            THE provider abstraction — see Section 4
    validation.ts           Zod schemas for every API input
    rate-limit.ts           Upstash-backed rate limiting
    credits.ts               Free-tier daily credit accounting
    stripe.ts                Stripe client + plan/price config
    utils.ts                 cn() class merge helper

  hooks/                    useAuth, useVideoGeneration, useCredits
  store/                    generation-store.ts (Zustand — active job state)
  types/                    Shared TypeScript types, kept in sync with
                            supabase/schema.sql

supabase/schema.sql          Full DB schema + RLS policies + storage bucket
middleware.ts                 Root Next.js middleware (session refresh + route guards)
```

### API routes

| Route | Method | Purpose |
|---|---|---|
| `/api/generate` | POST | Validate input, check plan/credits/rate limit, submit to the active AI provider, insert DB row |
| `/api/generate/[id]/status` | GET | Poll provider status, sync progress/result into the DB |
| `/api/generate/[id]/cancel` | POST | Best-effort cancel with the provider, mark row cancelled |
| `/api/videos` | GET | Paginated history for the current user |
| `/api/videos/[id]` | GET/PATCH/DELETE | Single video: read, favorite toggle, delete |
| `/api/favorites` | GET | Favorited videos |
| `/api/credits` | GET | Remaining daily credits for the current user |
| `/api/settings` | GET/PATCH | User preferences |
| `/api/stripe/checkout` | POST | Create a Stripe Checkout session |
| `/api/stripe/webhook` | POST | Sync subscription status from Stripe events |
| `/api/admin/stats` | GET | Dashboard aggregates (email-gated) |

## 4. Provider architecture — swapping AI video vendors

Every vendor implements one interface, `AIVideoProvider`
(`src/lib/ai-providers/types.ts`):

```ts
interface AIVideoProvider {
  submitGeneration(request: GenerationRequest): Promise<{ providerJobId: string }>;
  getStatus(providerJobId: string): Promise<GenerationResult>;
  cancelGeneration(providerJobId: string): Promise<{ cancelled: boolean }>;
}
```

`src/lib/ai-providers/index.ts` is a factory (`getAIProvider()`) that reads
`AI_VIDEO_PROVIDER` from the environment and returns the matching
implementation. **No API route, component, or database call references a
vendor SDK directly** — they only call `getAIProvider()`.

To add a new vendor:
1. Create `src/lib/ai-providers/<name>-provider.ts` implementing the
   interface (the four existing files — `veo`, `runway`, `luma`, `kling`
   — are scaffolded with each vendor's documented async job-submission
   shape; **confirm exact field names against current vendor docs before
   production use**, since these APIs evolve quickly).
2. Register it in `PROVIDER_REGISTRY` inside `index.ts`.
3. Add its keys to `.env.example`.

Nothing else changes — the generate route, status polling, and UI stay
identical regardless of which vendor is active.

## 5. Credits & plans

- **Free**: 3 generations/day (resets at midnight UTC), 720p max.
- **Pro / Business**: unlimited, up to 4K.

Enforced server-side in `/api/generate` via `src/lib/credits.ts`, using the
service-role Supabase client so the client can never bypass the check
(RLS also blocks direct client writes to the `credits` table).

## 6. Security notes

- All API routes check `supabase.auth.getUser()` before doing anything.
- Every input is validated with Zod (`src/lib/validation.ts`) — nothing
  from the client reaches the database or a provider unchecked.
- Generation submission is rate-limited per user (5/min) in addition to
  the daily credit cap; general API calls are capped at 60/min.
- The Supabase **service role key** is only ever imported in
  `lib/supabase/server.ts` → `createAdminClient()`, used solely in Route
  Handlers (never sent to the browser).
- Row Level Security is enabled on every table — even if the anon key
  leaked, a user could only ever read/write their own rows.
- Stripe webhook signature is verified before processing any event.

## 7. Deploying to Vercel

1. Push this repo to GitHub.
2. Import it in Vercel, add all `.env.example` variables as project env
   vars (Production + Preview).
3. Point your Stripe webhook and Supabase Google OAuth redirect at the
   deployed domain.
4. Deploy. `next.config.js` is already configured for image optimization
   against Supabase Storage and the built-in vendor CDNs.

## 8. What's stubbed vs. production-ready

**Production-ready as-is:** auth flow, database schema + RLS, credits
system, rate limiting, input validation, Stripe checkout + webhook sync,
the provider abstraction, and the full UI.

**Needs your credentials/verification before going live:**
- Vendor payload shapes in `veo-provider.ts` / `runway-provider.ts` /
  `luma-provider.ts` / `kling-provider.ts` are written from each vendor's
  publicly documented async-job pattern — double check field names
  against current docs, since video-model APIs change often.
- Image/video upload in `PromptBox.tsx` currently creates a local object
  URL for preview; wire it to `supabase.storage.from('references').upload()`
  and pass the resulting public URL as `referenceImageUrl`.
- Admin access is a simple email allowlist (`ADMIN_EMAILS`) — swap for a
  proper `role` column + policy if you need finer-grained admin tiers.
