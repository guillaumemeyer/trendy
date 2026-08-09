# Platform setup — manual bootstrap

Standard operating procedure for bringing Trendy up with **real credentials** on **local**, **staging**, and **production**.

## Purpose and scope

**In scope**

- One-time machine and host setup
- Vendor account credentials and `.env` wiring
- Docker Compose stack (PocketBase, Hermes, cloudflared)
- Back-office and storefront process start
- Cloudflare tunnel + DNS (staging / production)
- Stripe webhook endpoint registration
- Minimal health verification (services up, auth works)

**Out of scope**

- Day-to-day product gates (trend approve/dismiss, strategy/store review, refresh proposals)
- Full product smoke path (detect → store → live)
- Backups, incident response, secret rotation cadence (beyond bootstrap hygiene)
- Mock / graceful-degradation paths as a success mode — this SOP assumes **all keys are real**

**Hosting model (staging & production)**

One Docker Compose host runs PocketBase, Hermes, and `cloudflared`. Public traffic reaches the host via a **Cloudflare tunnel**. Back-office and storefront currently run as **Bun processes** on the same host (or an adjacent host that can reach PocketBase/Hermes); they are not yet first-class Compose services (see root `README.md`).

---

## 1. Prerequisites (shared)

| Requirement | Notes |
|---|---|
| [Bun](https://bun.sh) ≥ 1.3 | Apps and monorepo scripts |
| Docker + Docker Compose | PocketBase, Hermes, cloudflared |
| `openssl` | Generate platform secrets |
| `curl` | Health checks |
| Git clone of this repo | Operator machine or deploy host |
| Vendor console access | See §2 |
| Domain name | Staging and production only (`TRENDY_DOMAIN_NAME`) |

```bash
# On the machine that will run the stack
git clone <repo-url> trendy && cd trendy
bun install
cp .env.example .env
```

---

## 2. Vendor accounts and secrets map

Obtain each credential in the vendor console, then set the matching env var(s) in `.env` (never commit real values).

| Service | Where to get it | Credential | Env var(s) | Consumed by |
|---|---|---|---|---|
| **xAI (SpaceXAI)** | [console.x.ai](https://console.x.ai) (API keys) | API key for `grok-4.5` | `XAI_API_KEY` | Hermes container |
| **Hermes gateway auth** | Self-generated (see §3) | Bearer shared with apps | `HERMES_API_KEY` | Hermes (`API_SERVER_KEY`), back-office, storefront, pipeline CLI |
| **PocketBase URL** | Your host | Base URL | `POCKETBASE_URL` | Apps, Hermes, CLI |
| **PocketBase admin** | Chosen by operator | Superuser email/password | `PB_ADMIN_EMAIL`, `PB_ADMIN_PASSWORD` | PocketBase entrypoint bootstrap; app fallback auth |
| **PocketBase encryption** | Self-generated (see §3) | Encryption key | `PB_ENCRYPTION_KEY` | PocketBase |
| **PocketBase service token** | After first PB boot (see §5) | Auth token (not admin password) | `PB_SERVICE_TOKEN` | Hermes, apps (preferred over admin login) |
| **Root domain** | Your DNS/registrar | Apex domain | `TRENDY_DOMAIN_NAME` | Seeded into `settings.domains`; Cloudflare routing |
| **SerpApi** | [serpapi.com](https://serpapi.com) dashboard | API key | `SERPAPI_API_KEY` | Hermes / trend sources (Google Trends) |
| **X (Twitter) API** | [developer.x.com](https://developer.x.com) | API v2 **bearer** token | `X_API_KEY` | Hermes / trend sources |
| **DataForSEO** | [dataforseo.com](https://dataforseo.com) | API login + password | `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD` | Hermes (SEO data) |
| **GA4** | Google Analytics Admin | Measurement ID (`G-…`) used as property id for gtag | `GA4_PROPERTY_ID` | Storefront gtag; Hermes analytics env |
| **GCP** | Google Cloud Console | Project + service account with GA4 / Search Console API access | `GCP_PROJECT_ID`, `GCP_SERVICE_ACCOUNT_EMAIL`, `GCP_SERVICE_ACCOUNT_KEY` | Hermes (reporting APIs) |
| **Cloudflare** | Cloudflare dashboard | API token, Account ID, Zone ID, Tunnel token | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_TUNNEL_TOKEN` | `cloudflared`; go-live tunnel helpers |
| **Stripe** | [dashboard.stripe.com](https://dashboard.stripe.com) → Developers | Secret key, publishable key, webhook signing secret | `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, optional `STRIPE_PRICE_PREFIX` | Storefront checkout + webhook; live approval wiring |
| **Printful** | [developers.printful.com](https://developers.printful.com) / store API | API token | `PRINTFUL_API_TOKEN`, optional `PRINTFUL_MOCKUP_RATE_LIMIT_MS` | POD package / fulfillment |
| **SMTP** | Your mail provider | Host, port, user, app password | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Transactional order email |

**Optional dashboard-user override** (defaults to `PB_ADMIN_*` via migration seed):

| Env | Purpose |
|---|---|
| `PB_DASHBOARD_EMAIL` | Back-office login user email (role `super_user`) |
| `PB_DASHBOARD_PASSWORD` | Back-office login password |

**Also set for all environments**

| Env | Typical value |
|---|---|
| `HERMES_BASE_URL` | Local: `http://localhost:8643`; on Compose network from other containers use service name if needed |
| `LOG_LEVEL` | `info` |
| `NODE_ENV` | `development` (local) / `production` (staging+prod hosts) |

> **Note:** `CLOUDFLARE_ACCOUNT_ID` and `STRIPE_PUBLISHABLE_KEY` are used by application code but may be missing from `.env.example`. Add them to `.env` manually.

---

## 3. Generate platform secrets

Run on a trusted machine; paste results into `.env`.

### 3.1 Hermes API key

```bash
openssl rand -hex 32
# → HERMES_API_KEY=<output>
```

Use the **same** value for the Hermes container and all apps that call `:8643`.

### 3.2 PocketBase encryption key

```bash
openssl rand -base64 32
# → PB_ENCRYPTION_KEY=<output>
```

### 3.3 Admin / dashboard passwords

Choose strong unique passwords for `PB_ADMIN_PASSWORD` (and `PB_DASHBOARD_PASSWORD` if different). Do not leave `change-me-admin-password`.

### 3.4 Service token (after PocketBase is up)

`PB_SERVICE_TOKEN` cannot be filled before the first PocketBase boot. Complete §5 after `make up` (or equivalent).

---

## 4. Fill `.env` (shared procedure)

1. Copy the example file if you have not already: `cp .env.example .env`
2. Set every variable from the map in §2 (real values).
3. For **local**, use localhost URLs:

   ```env
   TRENDY_DOMAIN_NAME=localhost
   POCKETBASE_URL=http://localhost:8080
   HERMES_BASE_URL=http://localhost:8643
   ```

4. For **staging / production**, use public HTTPS origins that match DNS and tunnel ingress (see §7–§8). Inside Compose, Hermes may need `POCKETBASE_URL=http://pocketbase:8080` (Compose service DNS); apps on the host typically use `http://127.0.0.1:8080` or the public URL depending on network layout.
5. Leave `PB_SERVICE_TOKEN` empty until §5, then restart consumers after setting it.
6. Confirm `.env` is git-ignored and never committed.

---

## 5. PocketBase service token

**When:** After PocketBase is healthy on first boot.

**Why:** Hermes and apps prefer a scoped service auth token over logging in as admin (`packages/pocketbase`).

### Procedure

1. Open the PocketBase Admin UI: `http://localhost:8080/_/` (or the host’s exposed `:8080`).
2. Sign in with `PB_ADMIN_EMAIL` / `PB_ADMIN_PASSWORD` (created by `docker/pocketbase/entrypoint.sh` via `superuser upsert`).
3. Create an auth token for service use:
   - Prefer a **dedicated superuser** used only by automation (same Admin UI → superusers), **or**
   - Authenticate via API and capture the token:

   ```bash
   curl -s -X POST "${POCKETBASE_URL}/api/collections/_superusers/auth-with-password" \
     -H 'Content-Type: application/json' \
     -d "{\"identity\":\"${PB_ADMIN_EMAIL}\",\"password\":\"${PB_ADMIN_PASSWORD}\"}"
   ```

   Copy the `token` field from the JSON response.
4. Set `PB_SERVICE_TOKEN=<token>` in `.env`.
5. Restart processes that read env at start (Hermes container, back-office, storefront):

   ```bash
   docker compose up -d --force-recreate hermes
   # restart bun apps if already running
   ```

**Token lifetime:** PocketBase auth tokens expire. When callers start failing with 401, re-run auth and update `PB_SERVICE_TOKEN`, or temporarily rely on `PB_ADMIN_EMAIL` / `PB_ADMIN_PASSWORD` (supported fallback in the client).

**Dashboard user:** Migration `1700000013_seed_dashboard_user.js` seeds a `users` record with `role: super_user` from `PB_DASHBOARD_*` or `PB_ADMIN_*`. Use that account at the back-office login (`http://localhost:3002`), not necessarily the PocketBase `_superusers` UI account (same credentials if you left the defaults aligned).

---

## 6. Local environment

Applies on a developer workstation. Tunnel DNS is optional; Stripe webhooks need a public URL or the Stripe CLI.

### 6.1 Bootstrap steps

1. Complete §1–§4 with local URLs.
2. Start infrastructure:

   ```bash
   make up          # docker compose up -d --build
   ```

3. Wait for health:

   ```bash
   curl -sf http://localhost:8080/api/health
   curl -sf -H "Authorization: Bearer ${HERMES_API_KEY}" http://localhost:8643/health
   ```

4. Complete §5 (`PB_SERVICE_TOKEN`), recreate Hermes if needed.
5. (Optional but recommended for schema changes) `make migrate`
6. Start apps:

   ```bash
   make dev         # back-office :3002 + storefront :3001 (background)
   # or: make dev-backoffice / make dev-storefront
   ```

7. Log in to the back-office: `http://localhost:3002` with dashboard credentials (§5).

### 6.2 Local Stripe webhook

Checkout completion requires `POST /webhooks/stripe` with a valid signing secret.

1. Install [Stripe CLI](https://stripe.com/docs/stripe-cli).
2. Forward events to the local storefront:

   ```bash
   stripe listen --forward-to localhost:3001/webhooks/stripe
   ```

3. Put the CLI-printed signing secret into `STRIPE_WEBHOOK_SECRET` and restart the storefront.
4. Use **test mode** Stripe keys (`sk_test_…`, `pk_test_…`) in local `.env`.

### 6.3 Local Cloudflare

Not required for pure localhost. `cloudflared` in Compose will fail without a real `CLOUDFLARE_TUNNEL_TOKEN` (expected; `restart: "no"`). Leave Cloudflare vars empty only if you accept that the tunnel container exits — for this SOP’s “all real keys” bar on a machine that will later mirror prod, still populate API token / account / zone; tunnel token can wait until you exercise public ingress.

### 6.4 Local verification checklist

- [ ] `GET /api/health` on PocketBase → success  
- [ ] Hermes `/health` with `Authorization: Bearer $HERMES_API_KEY` → success  
- [ ] Back-office loads and accepts dashboard login  
- [ ] Storefront responds on `:3001`  
- [ ] `PB_SERVICE_TOKEN` set; no 401s from Hermes→PB in `docker compose logs hermes`  
- [ ] Stripe CLI forwarding when testing checkout  

---

## 7. Staging environment

Same stack as production, with staging domain and **test** Stripe/Printful credentials where available.

### 7.1 Host preparation

1. Provision a single Linux host with Docker Compose, Bun, and git.
2. Clone the repo; run `bun install`.
3. Create `.env` from §2–§4 with:
   - `TRENDY_DOMAIN_NAME=<staging-domain>` (e.g. `staging.example.com`)
   - `NODE_ENV=production` (or staging-specific if you split configs)
   - Stripe **test** keys; Printful token for a non-prod store if you have one
4. Open no public app ports if traffic is tunnel-only; ensure the host can reach vendor APIs outbound.

### 7.2 Cloudflare zone, token, and tunnel

1. Add the staging zone in Cloudflare (nameservers at registrar if needed).
2. Create an **API token** with permissions to manage DNS on that zone and tunnel/account APIs as required by your Cloudflare plan. Set:
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID` (Account home → account id)
   - `CLOUDFLARE_ZONE_ID` (zone overview)
3. Create a Cloudflare Tunnel (Zero Trust / Networks → Tunnels), name it consistently (code looks for tunnel name **`trendy`** on go-live helpers).
4. Install/run via token: copy the tunnel **token** → `CLOUDFLARE_TUNNEL_TOKEN`.
5. Configure tunnel **public hostnames / ingress** so that:
   - `backoffice.<TRENDY_DOMAIN_NAME>` → back-office process (e.g. `http://127.0.0.1:3002` or the host service URL)
   - apex / root storefront host → storefront (e.g. `http://127.0.0.1:3001`)
6. DNS: CNAME (or route) records for apex and `backoffice` through the tunnel as Cloudflare documents for your tunnel type.

### 7.3 Start stack on the host

```bash
make up
# complete §5 service token against this host’s PocketBase
make migrate   # if needed
# run apps under a process manager (systemd, etc.)
bun run --cwd apps/backoffice dev   # or production start script when available
bun run --cwd apps/storefront dev
```

Point Compose env so Hermes reaches PocketBase (`POCKETBASE_URL=http://pocketbase:8080` inside the Compose network). Apps on the host use a reachable PocketBase URL.

### 7.4 Stripe webhook (staging)

1. Stripe Dashboard → Developers → Webhooks → Add endpoint.
2. URL: `https://<storefront-public-host>/webhooks/stripe`
3. Events: at least `checkout.session.completed` (order pipeline).
4. Copy **Signing secret** → `STRIPE_WEBHOOK_SECRET`.
5. Restart storefront after updating `.env`.

### 7.5 Staging verification

- [ ] Tunnel is healthy in Cloudflare; `backoffice.<domain>` and storefront host resolve  
- [ ] PocketBase and Hermes health checks pass (from host or private network)  
- [ ] HTTPS back-office login works  
- [ ] Stripe test webhook deliveries show as succeeded in the Stripe Dashboard  
- [ ] SMTP accepts a test message if you will exercise order email  

---

## 8. Production environment

Mirror staging with **live** vendor credentials and stricter secret handling.

### 8.1 Differences from staging

| Topic | Production expectation |
|---|---|
| Domain | Real `TRENDY_DOMAIN_NAME` customers will use |
| Stripe | **Live** keys (`sk_live_…`, `pk_live_…`) and live webhook endpoint |
| Printful | Production store API token |
| GA4 / GCP | Production property and service account with least privilege |
| Secrets | Strong unique values; restricted host access; no shared staging `.env` |
| `cloudflared` | Must stay running; Compose `CLOUDFLARE_TUNNEL_TOKEN` set |
| Data | Dedicated PocketBase volume; do not reuse staging `pb_data` |

### 8.2 Bootstrap steps

1. Fresh host (or deliberately promoted host); install Docker, Bun, clone release revision.
2. Create production `.env` with all §2 secrets (live).
3. `make up` → §5 service token → restart Hermes.
4. Start back-office and storefront under a process manager; enable restart on failure.
5. Confirm Cloudflare tunnel ingress:
   - `backoffice.<domain>` → back-office
   - storefront host → storefront (`/<slug>` path multi-tenant)
6. Register **live** Stripe webhook: `https://<storefront-host>/webhooks/stripe` → set `STRIPE_WEBHOOK_SECRET`.
7. Confirm Printful token belongs to the production store.
8. Confirm SMTP `EMAIL_FROM` uses a domain allowed by your provider (SPF/DKIM outside this SOP).

### 8.3 Production verification

- [ ] Hermes health with production `HERMES_API_KEY`  
- [ ] PocketBase health; admin UI reachable only as you intend (prefer not exposing `:8080` publicly if tunnel/apps suffice)  
- [ ] Back-office HTTPS login  
- [ ] Storefront HTTPS serves legal pages `/terms`, `/privacy`  
- [ ] Stripe live webhook endpoint status OK  
- [ ] `docker compose ps` shows pocketbase + hermes healthy; cloudflared running  
- [ ] No real secrets in git (`bun test tests/secret-leak.test.ts` in CI)  

---

## 9. Per-vendor short procedures

### 9.1 xAI API key

1. Open the xAI API console and create an API key.
2. Set `XAI_API_KEY` in `.env` (must be visible to the Hermes container).
3. Restart Hermes: `docker compose up -d --force-recreate hermes`.

### 9.2 SerpApi

1. Create a SerpApi account; copy the API key from the dashboard.
2. Set `SERPAPI_API_KEY`.
3. Used for Google Trends detection via Hermes / `packages/serpapi`.

### 9.3 X API v2 bearer

1. In the X developer portal, create a project/app with access to APIs you need for trends.
2. Create a **Bearer Token** (OAuth 2.0 app-only).
3. Set `X_API_KEY` (this is the bearer, not consumer secret).
4. Do not reuse any rotated/compromised legacy credentials referenced in project history.

### 9.4 DataForSEO

1. Create a DataForSEO account; open API credentials.
2. Set `DATAFORSEO_LOGIN` and `DATAFORSEO_PASSWORD`.
3. Restart Hermes so the agent environment picks them up.

### 9.5 GA4 + GCP service account

1. Create (or select) a GA4 property; note the **Measurement ID** (`G-…`) → `GA4_PROPERTY_ID` (used by storefront gtag helpers).
2. In Google Cloud: create a project → `GCP_PROJECT_ID`.
3. Create a service account; grant access needed for GA4 Data API / Search Console as you enable those agent features.
4. Create a JSON key; put the JSON (or the provider’s expected encoding) in `GCP_SERVICE_ACCOUNT_KEY`, and the SA email in `GCP_SERVICE_ACCOUNT_EMAIL`.
5. Optionally mirror ids into PocketBase `settings` keys `analytics.*` via Admin UI if operators maintain them there as well as env.

### 9.6 Cloudflare (API + tunnel)

1. Zone active on Cloudflare for `TRENDY_DOMAIN_NAME`.
2. API token → `CLOUDFLARE_API_TOKEN`; account id → `CLOUDFLARE_ACCOUNT_ID`; zone id → `CLOUDFLARE_ZONE_ID`.
3. Create tunnel named **`trendy`** (matches go-live helper lookup).
4. Tunnel run token → `CLOUDFLARE_TUNNEL_TOKEN` (Compose `cloudflared` service).
5. Ingress: `backoffice.<domain>` and storefront hostname to local app ports.
6. Restart: `docker compose up -d cloudflared`.

### 9.7 Stripe

1. Dashboard → Developers → API keys → copy secret + publishable keys.
2. Set `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`.
3. Optional: `STRIPE_PRICE_PREFIX` (default `trendy_`).
4. Webhooks → endpoint `https://<storefront>/webhooks/stripe` (or Stripe CLI locally) → `STRIPE_WEBHOOK_SECRET`.
5. Restart storefront after any webhook secret change.

### 9.8 Printful

1. Printful dashboard → Stores → API (or Developers) → create token for the target store.
2. Set `PRINTFUL_API_TOKEN`.
3. Optional: `PRINTFUL_MOCKUP_RATE_LIMIT_MS` (default `6000`) if you need to pace mockup API calls.

### 9.9 SMTP

1. Create a transactional mailbox or SMTP credential at your provider.
2. Set `SMTP_HOST`, `SMTP_PORT` (often `587`), `SMTP_USER`, `SMTP_PASS`.
3. Set `EMAIL_FROM` to an identity the provider is allowed to send as.
4. Restart storefront (sends order confirmation after paid webhooks).

---

## 10. Process quick reference

| Action | Command / location |
|---|---|
| Install deps | `make install` / `bun install` |
| Start Docker stack | `make up` |
| Stop stack | `make down` |
| Logs | `make logs` |
| Migrations | `make migrate` |
| Dev apps | `make dev` |
| Hermes jobs (cron) | Seeded on Hermes first boot (`docker/hermes/entrypoint.sh`); inspect via Hermes API jobs endpoints with `HERMES_API_KEY` |
| Env template | `.env.example` → `.env` |

Default ports: PocketBase **8080**, Hermes **8643**, storefront **3001**, back-office **3002**.

---

## 11. Secrets hygiene

- Keep production and staging secrets in separate `.env` files or a secret manager; never commit them.
- Root `.gitignore` must continue to ignore `.env`.
- CI runs `tests/secret-leak.test.ts` to fail builds that introduce credential-like strings in tracked files.
- Rotate `HERMES_API_KEY`, Stripe webhook secrets, and PB tokens if leaked; recreate tunnel tokens in Cloudflare if exposed.
- Prefer least-privilege Cloudflare and GCP tokens limited to this project’s zone/APIs.

---

## 12. Applicability matrix

| Manual operation | Local | Staging | Production |
|---|---|---|---|
| Install Bun + Docker | ✅ | ✅ | ✅ |
| `bun install` + `.env` | ✅ | ✅ | ✅ |
| Generate `HERMES_API_KEY` / `PB_ENCRYPTION_KEY` | ✅ | ✅ | ✅ |
| All vendor real keys | ✅ | ✅ | ✅ (live) |
| `make up` (PB + Hermes) | ✅ | ✅ | ✅ |
| PocketBase service token (§5) | ✅ | ✅ | ✅ |
| Start back-office + storefront | ✅ | ✅ | ✅ |
| Cloudflare tunnel + DNS | Optional | ✅ | ✅ |
| Stripe webhook endpoint | CLI forward | Public HTTPS | Public HTTPS live |
| SMTP configured | ✅ | ✅ | ✅ |

---

## Related docs

- Root [`README.md`](../../README.md) — quickstart and architecture summary  
- [`docs/plans/trendy-prd.md`](../plans/trendy-prd.md) — product/technical source of truth  
- [`.env.example`](../../.env.example) — env template  
- `docker-compose.yml` — service topology  
