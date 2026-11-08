# AquaTrack API

The backend for AquaTrack: a REST + JSON API that the frontend's service layer
(`src/services/*.ts`) talks to at `/api`, storing everything in **MySQL**.

It runs directly on Node's built-in TypeScript support, with `node:http` and
`node:crypto`. Its only packages are `mysql2` (the database driver) and the
frontend's `zod` (validation). Nothing to compile.

**Requires Node 24** (or 22.18+) and **MySQL 8+ or MariaDB 10.4+** — the MariaDB
bundled with XAMPP works as-is.

## Running it

1. **Start MySQL.** Open the XAMPP Control Panel and click **Start** next to
   MySQL.
2. **Start AquaTrack:**

   ```sh
   npm install        # once
   npm run dev:all    # API on :4000 + web app on :8080. Ctrl+C stops both.
   ```

3. Open <http://localhost:8080>.

On first start the API creates the `aquatrack` database, builds its tables and
fills it with demo data. If MySQL isn't running yet, the API waits for it and
connects as soon as you start it.

**Browse the data** at <http://localhost/phpmyadmin> (start Apache in XAMPP too)
→ `aquatrack`.

| Script                  | What it does                                                                    |
| ----------------------- | ------------------------------------------------------------------------------- |
| `npm run dev:all`       | API and web app together                                                        |
| `npm run dev:api`       | API only, restarting when backend files change                                  |
| `npm run start:api`     | API only, no file watching                                                      |
| `npm run db:reset`      | Drop the `aquatrack` database and recreate it with demo data                    |
| `npm run test:api`      | API tests, in a throwaway `aquatrack_test_*` database that's dropped afterwards |
| `npm run typecheck:api` | Typecheck the backend                                                           |

`db:reset` only ever touches the database named in `DATABASE_URL`, and refuses
MySQL's own system databases. Your other projects' databases are never touched.

### Demo accounts

Every demo account's password is `password`. They aren't shown on the sign-in
page; type them in.

They exist in **development only**. A production database never gets them unless
you explicitly set `SEED_DEMO_DATA=true`; it starts with your own owner account
instead (see [Deploying](#deploying)).

| Email                   | Role                                       |
| ----------------------- | ------------------------------------------ |
| `owner@aquatrack.ph`    | Owner / Manager                            |
| `cashier@aquatrack.ph`  | Cashier                                    |
| `rider@aquatrack.ph`    | Delivery Rider                             |
| `customer@aquatrack.ph` | Customer                                   |
| `rider2@aquatrack.ph`   | Rider — disabled, to show refused sign-ins |

The seed also generates about four and a half years of sales history, so the
dashboard and reports show real trends.

## Accounts and sign-up

- **Customers sign themselves up** at `/signup` with a name, email, mobile
  number, an optional delivery address and a password (at least 8 characters).
  They're signed in straight away. The account goes in `users` (password as a
  scrypt hash) and the name, phone and address in a linked `customers` row.
- **Every order carries a contact number** (`phone` on `POST /orders`), pre-filled
  from the account but editable per order. It's stored on the delivery stop, so
  it's the number the rider sees and calls, and it's returned on the order as
  `contactPhone`.
- **Staff accounts** (owner, cashier, rider) are created only by an owner, on
  the Users page. Sign-up can never create one, whatever the request says.
- A new customer account is never linked to an existing customer record by name
  or phone — that would let a stranger claim someone else's utang and order
  history.

## Configuration

Copy `backend/.env.example` to `backend/.env`, or set real environment
variables (they win over the file). All are optional in development.

| Variable                                      | Default                                    | Notes                                                                                                                                                  |
| --------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `NODE_ENV`                                    | —                                          | `production` enforces the required settings, keeps demo data out, and only logs errors and slow requests                                               |
| `DATABASE_URL`                                | `mysql://root@127.0.0.1:3306/aquatrack`    | XAMPP's defaults. With a password: `mysql://root:secret@127.0.0.1:3306/aquatrack`. **Required in production**                                          |
| `JWT_SECRET`                                  | built-in dev secret                        | **Required in production**, at least 32 characters                                                                                                     |
| `OWNER_EMAIL`, `OWNER_PASSWORD`, `OWNER_NAME` | —                                          | The station owner, created on the first production start (password 12+ characters). **Required for that first start**; ignored once any account exists |
| `CORS_ORIGIN`                                 | `http://localhost:8080` (dev), none (prod) | The web app's address when it's on a different domain from the API. Several: separate with commas                                                      |
| `DATABASE_SSL`                                | off                                        | `true` connects to MySQL over TLS. Most hosted MySQL services require it                                                                               |
| `TRUST_PROXY`                                 | off                                        | `true` behind a reverse proxy or platform load balancer, so rate limits see the real visitor IP                                                        |
| `DB_POOL_SIZE`                                | `10`                                       | Open connections to MySQL. Keep it under your database plan's connection limit                                                                         |
| `SEED_DEMO_DATA`                              | on (dev), off (prod)                       | `true` fills an empty database with the demo accounts and sample sales. For demos only: their password is public                                       |
| `PORT`                                        | `4000`                                     | Most hosts set this for you. Locally, change the proxy target in `vite.config.ts` to match                                                             |
| `TOKEN_TTL_SECONDS`                           | `43200` (12 hours)                         | Session length                                                                                                                                         |
| `STATION_TIMEZONE`                            | `Asia/Manila`                              | Decides what "today", a day's totals and date filters mean                                                                                             |
| `TEST_DATABASE_URL`                           | `DATABASE_URL`                             | Server the tests use; they always create their own database on it                                                                                      |

## How the frontend connects

In development, Vite proxies `/api` to `http://localhost:4000` (see
`vite.config.ts`). Every API response carries an `x-aquatrack-api: 1` header.

**The web app only ever trusts responses carrying that header.** Anything else
(another program on port 4000, a hosting error page) is reported as "Can't reach
the AquaTrack server", never used, and never treated as signing anyone in or out.

**Demo mode is opt-in.** To click through screens without MySQL, put
`VITE_USE_MOCK=true` in `.env.local` and run `npm run dev`: every request is then
answered by the in-memory mock (`src/services/mockDb.ts`), a "Demo mode" badge
stays on screen, and only the demo accounts sign in, with the demo password.
It is never switched on automatically, and production builds don't include it.

**Port 4000 taken by another app?** The API refuses to start and says so. Either
stop the other program, or run AquaTrack's API on a free port (`PORT=4100` in
`backend/.env`) and start the web app with the same port, e.g. `API_PORT=4100 npm run dev`.

In production the web app finds the API at `VITE_API_BASE_URL`, set when the web
app is **built**. Leave it unset (`/api`) when a reverse proxy serves both from one
domain; otherwise set it to the API's full address, e.g. `https://api.example.com/api`.

## Instant updates

When anyone saves a change (a sale, an order, a rider's update), every open
screen that cares refreshes within a fraction of a second. The API pushes a
notice over a WebSocket at **`/api/realtime`**, on the same port and domain as
the API (`src/realtime.ts`); the web app's side is `src/services/realtime.ts`,
used by every `useApiQuery(..., { live: true })`.

- **Notices carry no data**, only which kind of thing changed, e.g.
  `{"type":"changed","topics":["deliveries","orders"]}`. Screens then reload
  through the normal API, with its usual permission checks.
- **Each kind goes only to roles that can see it.** Visitors hear about products
  and the station's details; customers also hear about orders; riders about
  deliveries and orders; cashiers about sales, stock, customers and alerts; the
  owner about everything. Rules: `AUDIENCE` in `src/realtime.ts`.
- **Signing out, or being disabled, stops staff notices on open sockets at once.**
- **Only the web app's own sites may connect** (`CORS_ORIGIN`, or the API's own
  domain), since browsers don't apply CORS to WebSockets.
- **If the socket drops**, the page reconnects by itself (1s, 2s, 4s… up to 30s
  apart), then refreshes once to catch anything missed. While it's down, live
  screens check every 15 seconds instead; while it's up, only every 60 seconds,
  as a safety net.

Adding a new kind of change: give it a topic in `TOPICS` and `AUDIENCE`, and map
its write endpoints in `topicsForChange`.

## How the business works

These are the rules the API enforces.

- **Prices come from the database.** The client sends product ids and
  quantities; any price it sends is ignored.
- **Stock never goes negative**, and every change is written to an audit trail
  (`stock_movements`) with who made it and why. A sale that can't be filled
  fails entirely — no partial writes.
- **Simultaneous actions can't collide.** Stock, utang balances, deliveries and
  owner accounts are row-locked inside transactions, so two cashiers selling the
  last units at the same moment can't both succeed. Deadlocks are retried.
- **Bad data is rejected, not trimmed.** XAMPP's MariaDB runs in non-strict mode;
  AquaTrack's own connections switch strict mode on, without changing the server
  for other apps.
- **Money is stored as integer centavos**, so totals never drift. The API
  speaks pesos.
- **A customer order reserves its stock** and creates a delivery stop,
  unassigned until the owner picks a rider.
- **Marking a delivery delivered records it as a sale** (`channel: "delivery"`),
  exactly once. On utang terms, whatever wasn't collected is charged to the
  customer's ledger. A delivered stop can't be reopened.
- **A failed delivery releases its stock** and cancels the order. Moving it
  back to assigned or in transit reserves the stock again.
- **Riders only see and update their own stops.** Customers only see their own
  orders.
- **Cash over the amount due is change**, not an overpayment — the POS keeps the
  amount tendered for the receipt, and rider collections are capped at what's
  owed.
- **Utang charges may exceed the credit limit** (the POS warns; the station
  decides), but **a payment can never exceed the balance**.
- **Acknowledged alerts stay hidden until the problem comes back** — the stock
  recovers and runs low again, or the alert escalates from low to critical.
- **Sessions end immediately** on sign-out, when an account is disabled, or when
  its role changes. Sign-out ends that user's sessions on every device.
- **The owner can't lock the station out:** they can't disable or demote
  themselves, and the last active owner can't be removed.
- **Sign-in is throttled:** five failed attempts on an email lock it for 15
  minutes.

## Endpoints

All paths are under `/api`. Errors are JSON: `{ "message": "…" }`, written to be
shown to the user as-is.

| Method           | Path                                 | Who                                                            |
| ---------------- | ------------------------------------ | -------------------------------------------------------------- |
| `POST`           | `/auth/login`                        | anyone                                                         |
| `POST`           | `/auth/register`                     | anyone — creates a customer account                            |
| `GET`            | `/auth/me`                           | signed in                                                      |
| `POST`           | `/auth/logout`                       | signed in                                                      |
| `GET`            | `/products`                          | anyone — the storefront is public                              |
| `POST`           | `/products`                          | owner                                                          |
| `PATCH`          | `/products/:id`                      | owner                                                          |
| `POST`           | `/products/:id/adjust`               | owner                                                          |
| `GET`            | `/products/:id/image`                | public: the uploaded photo (`?v=imageVersion` caches for good) |
| `PUT`            | `/products/:id/image`                | owner: `{ image: "data:image/webp;base64,..." }`, max 700 KB   |
| `DELETE`         | `/products/:id/image`                | owner: back to the built-in picture                            |
| `GET`            | `/filters`                           | owner                                                          |
| `POST`           | `/filters/:id/reset`                 | owner                                                          |
| `GET`            | `/alerts`                            | owner, cashier                                                 |
| `POST`           | `/alerts/:id/ack`                    | owner                                                          |
| `GET`            | `/customers?q=`                      | owner, cashier                                                 |
| `GET`            | `/customers/:id`                     | owner, cashier                                                 |
| `POST`           | `/customers`                         | owner, cashier                                                 |
| `PATCH`          | `/customers/:id`                     | owner                                                          |
| `GET`            | `/customers/:id/credit`              | owner, cashier                                                 |
| `POST`           | `/customers/:id/credit/payments`     | owner, cashier                                                 |
| `POST`           | `/sales`                             | owner, cashier                                                 |
| `GET`            | `/sales?from=&to=&q=`                | owner — newest 500                                             |
| `GET`            | `/sales/:id`                         | owner                                                          |
| `GET`            | `/reports/summary`                   | owner                                                          |
| `POST`           | `/orders`                            | customer                                                       |
| `GET`            | `/orders/mine`                       | customer                                                       |
| `GET`            | `/orders/:id`                        | the ordering customer, owner, cashier                          |
| `GET`            | `/deliveries?date=&riderId=&status=` | owner; riders get their own route                              |
| `GET`            | `/deliveries/:id`                    | owner, assigned rider                                          |
| `POST`           | `/deliveries/:id/status`             | owner, assigned rider                                          |
| `POST`           | `/deliveries/:id/collect`            | owner, assigned rider                                          |
| `POST`           | `/deliveries/:id/assign`             | owner                                                          |
| `GET` `POST`     | `/users`                             | owner                                                          |
| `PATCH` `DELETE` | `/users/:id`                         | owner                                                          |
| `GET`            | `/station`                           | anyone: station contact details for the storefront footer      |
| `PATCH`          | `/station`                           | owner, from Settings. Empty fields are hidden in the footer    |
| `GET`            | `/health`                            | anyone                                                         |

`?date=` on deliveries returns that day's stops **plus any still open from
earlier days**, so an undelivered order never drops off the board at midnight.

## Layout

```
backend/
  src/
    index.ts        Node HTTP server; waits for MySQL in development
    app.ts          Routing, authentication, error handling (Web Request → Response)
    config.ts       Settings from environment variables and backend/.env
    context.ts      Shared route types and role groups
    realtime.ts     Instant updates: WebSocket server, topics and who hears them
    routes/         One file per area of the API
    domain/         Business rules shared across routes (stock, utang, sales, accounts, mappers)
    db/             Connection pool and transactions, schema and migrations, seed, reset
    lib/            HTTP helpers, auth (scrypt + JWT), money, station-local dates
  test/             API tests, run in a throwaway MySQL database
  scripts/          dev-all launcher
```

Response types come from the frontend's own `src/services/types.ts`, so if the
API's output drifts from what the UI expects, `npm run typecheck:api` fails.

**Schema changes:** append a new list of statements to `MIGRATIONS` in
`src/db/schema.ts`. Never edit one that has already run — each runs exactly
once, recorded in the `schema_migrations` table. MySQL commits each DDL
statement on its own, so write statements that are safe to re-run
(`CREATE TABLE IF NOT EXISTS`, and so on).

## Deploying

AquaTrack is two pieces deployed separately: the **web app** (this repo's frontend,
which Lovable publishes) and the **API** (this folder), a long-running Node server
with a MySQL database. Lovable's publish does not run the API.

### 1. A MySQL database

Any MySQL 8 or MariaDB 10.4+ works: your host's managed MySQL (Railway,
DigitalOcean, Aiven…), or MySQL on a VPS. Then:

- **Create a dedicated user**, not `root`, with rights on the AquaTrack database
  only. If the provider already created the database, the API uses it as-is.
- Note its connection string for `DATABASE_URL`, e.g.
  `mysql://aquatrack:PASSWORD@db.example.com:3306/aquatrack`. Characters such as
  `@` or `/` in the password must be URL-encoded (`%40`, `%2F`).
- If the provider requires TLS, set `DATABASE_SSL=true`.

Tables are created and upgraded automatically on start (see `src/db/schema.ts`).

### 2. The API

**With Docker** (any VPS, Fly.io, Render, Railway…): the repo root has a
`Dockerfile`.

```bash
docker build -t aquatrack-api .
docker run -d --restart unless-stopped -p 4000:4000 --env-file backend/.env.production aquatrack-api
```

**Without Docker**: Node 22.18 or newer, then from the repo root

```bash
npm ci --omit=dev
NODE_ENV=production node backend/src/index.ts
```

Settings for a first production start (see [Configuration](#configuration)):

```bash
NODE_ENV=production
DATABASE_URL=mysql://aquatrack:PASSWORD@db.example.com:3306/aquatrack
JWT_SECRET=          # node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
OWNER_EMAIL=you@example.com
OWNER_PASSWORD=      # 12+ characters; change it in the app afterwards if you like
OWNER_NAME=Your Name
CORS_ORIGIN=https://your-web-app.example.com
TRUST_PROXY=true     # on most hosting platforms, which sit behind a load balancer
```

On the first start against an empty database the API creates **only** the owner,
the product catalogue (with no stock counted yet) and the water filters, as fresh.
No demo accounts, customers or sales. The owner then sets prices, counts stock and
adds cashiers and riders from the app. Without `OWNER_EMAIL` and `OWNER_PASSWORD`
an empty production database refuses to start, rather than guess.

Point your host's health check at **`GET /api/health`**: it returns 200 only when
the API and MySQL both answer, and 503 otherwise. The Docker image has it built in.

### 3. The web app

**Simplest: let the API server host it.** Run `npm run build:web` (a Node build in
`.output/`), then `npm start`: one server, one address, `/api/*` is the API and every
other path is the web app (`backend/src/web.ts`). No `VITE_API_BASE_URL` or
`CORS_ORIGIN` needed. The Dockerfile does exactly this.

**Or host it elsewhere** (e.g. Lovable): set `VITE_API_BASE_URL` to the API's address
(e.g. `https://api.example.com/api`) in the web app's build settings, then publish, and
put that web app's address in the API's `CORS_ORIGIN`.

### Render + TiDB, step by step

The web app and the API run together as one service on [Render](https://render.com) (`render.yaml`,
Docker, Singapore, free plan) and the database on [TiDB Cloud Serverless](https://tidbcloud.com)
(MySQL-compatible, free tier, Singapore).

0. **GitHub:** put this code in a GitHub repository (plain `git push` is fine; Lovable's GitHub
   connection isn't needed).
1. **TiDB:** create a **Serverless** cluster in **AWS Singapore (ap-southeast-1)**. Open **Connect**,
   generate a password, and note the host, port (4000) and user (`xxxx.root`).
2. **Check TiDB before deploying (recommended):** copy `backend/.env.tidb.example` to
   `backend/.env.tidb`, fill in the address, and run `npm run test:api:tidb`. All tests should pass.
3. **Render:** **New** > **Blueprint** > pick this repo. Render reads `render.yaml` and asks for:
   - `DATABASE_URL`: `mysql://USER:PASSWORD@HOST:4000/aquatrack` (encode special characters in the
     password: `@` = `%40`, `/` = `%2F`, `:` = `%3A`, `#` = `%23`, `?` = `%3F`)
   - `OWNER_NAME`, `OWNER_EMAIL`, `OWNER_PASSWORD` (12+ characters)

   `backend/.env.production` (kept on your computer only) lists them for copying.

4. When the deploy is live, open `https://<service>.onrender.com/api/health`: it should say
   `{"ok":true,"database":"ok"}`. `https://<service>.onrender.com` itself is the app.
5. Sign in with `OWNER_EMAIL` / `OWNER_PASSWORD`, then delete those two variables in Render.

Every `git push` to the repository's main branch redeploys it (`autoDeploy` in `render.yaml`).

**On the free plan** the service sleeps after 15 minutes without visitors, and the next visit takes
about a minute to wake it. Live updates reconnect by themselves once it's up. For an always-on
station, change `plan: free` to `plan: starter` in `render.yaml`.

**TiDB notes:** TiDB doesn't enforce the schema's `CHECK` rules by default; the API enforces the
same rules itself (stock never below zero, valid amounts), so nothing changes for users. Keep an eye
on TiDB's free monthly allowance (Request Units) in its console as the station grows.

### Checklist

- [ ] `NODE_ENV=production`, a fresh random `JWT_SECRET`, and a database user that isn't `root`
- [ ] HTTPS in front of both the web app and the API (hosting platforms do this for you)
- [ ] `/api/health` returns `{"ok":true,"database":"ok"}`
- [ ] Sign in as the owner, set prices, count stock, add staff accounts
- [ ] Database backups on a schedule: your provider's automatic backups, or
      `mysqldump aquatrack > backup.sql` daily

### Good to know

- **Product photos are stored in MySQL** (`product_images`), not on disk, so they survive
  redeploys on hosts that wipe their disk, and are included in every database backup.
  The web app shrinks each photo to about 1200px before upload (typically 50-300 KB).

- **Instant updates need WebSocket support** on whatever sits in front of the API. Hosting
  platforms (Render, Railway, Fly.io) allow it out of the box. Behind your own nginx, pass
  the upgrade through:
  ```nginx
  location /api/ {
      proxy_pass http://127.0.0.1:4000;
      proxy_http_version 1.1;
      proxy_set_header Upgrade $http_upgrade;
      proxy_set_header Connection "upgrade";
      proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
      proxy_read_timeout 120s;
  }
  ```
  Without it nothing breaks: screens fall back to checking every 15 seconds.
- **Run one API server.** Instant updates, like the rate limits, live in that process's
  memory. Several servers would need a shared message bus (e.g. Redis) between them.
- **Rate limits are in-memory**: sign-in locks an email for 15 minutes after 5 wrong
  passwords, and sign-up allows 10 accounts per IP per hour. Both are per process and
  reset on restart, which suits one API server. Several servers would need a shared store.
- **Sessions live in `localStorage`**, as the frontend was built to expect. httpOnly
  cookies are safer against XSS; the switch is contained to `src/services/api.ts`
  and `backend/src/app.ts`.
- **Sign-up has no email verification.** Add it if you need to trust addresses.
