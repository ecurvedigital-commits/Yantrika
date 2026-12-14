# Yantrika — Inventory, BOM Planning & QR Stock Control

Yantrika is a production-grade, full-stack inventory and production-planning system for workshops that manufacture layered yantras. It combines a hardened **Node.js + Express + MongoDB (Replica Set)** backend with a modern **React 19 + Vite 8 + Tailwind 4** frontend and a **QR-based inbound/outbound** mobile workflow.

---

## Architecture

```text
Yantrika/
├── client/                 # React 19 + Vite 8 + Tailwind 4 + React Query + Recharts
│   ├── src/
│   │   ├── components/     # Sidebar, InventoryLayout, Modal, QrLabelModal, BubbleIcon, LottieBadge
│   │   ├── context/        # AuthContext (cookie session + auto-refresh), ThemeContext (dark mode)
│   │   ├── pages/          # Login, Dashboard, Materials, Yantras, Orders, Alerts, Scan, Labels, Movements, Users
│   │   └── services/       # API client (credentials: include, CSRF header, 401 auto-refresh)
│   ├── Dockerfile
│   └── .env.example
├── server/                 # Node.js (ESM) + Express 5 + Mongoose 9 + Pino + Sharp + GridFS
│   ├── src/
│   │   ├── config/         # Zod env validation, Pino redacted logger, MongoDB connection
│   │   ├── middleware/     # Auth (JWT), RBAC, CSRF, Mongo-backed rate limits, Multer, Zod, Sanitize
│   │   ├── models/         # User, RefreshToken (TTL), Material, Yantra, Order, StockMovement (append-only), AuditLog
│   │   ├── services/       # Transactional stock/order/BOM/QR/GridFS services
│   │   ├── controllers/    # Thin HTTP handlers
│   │   ├── routes/         # /api/v1/* endpoints
│   │   └── validators/     # Strict Zod schemas
│   ├── scripts/            # seed.js, local-replset.js (single-node MongoDB replica set)
│   ├── test/               # Vitest + Supertest integration tests
│   ├── Dockerfile
│   └── .env.example
├── docker-compose.yml      # MongoDB 8 (rs0) + Server + Client (Nginx)
└── .github/workflows/ci.yml
```

---

## How to Run (Windows PowerShell)

### Option A: Local Development (using built-in local replica set)

MongoDB transactions require a replica set. A helper script (`npm run db:local`) starts a persistent single-node replica set on `127.0.0.1:27018` using your local MongoDB binary.

1. **Install dependencies** (from the repository root):
   ```powershell
   npm install
   npm --prefix server install
   npm --prefix client install
   ```

2. **Configure environment files**:
   ```powershell
   Copy-Item server\.env.example server\.env
   Copy-Item client\.env.example client\.env
   ```
   Generate a strong `JWT_ACCESS_SECRET` and paste it into `server\.env`:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
   ```

3. **Start the local MongoDB replica set** (Terminal 1):
   ```powershell
   npm run db:local
   ```

4. **Seed initial users & sample inventory** (Terminal 2, first time only):
   ```powershell
   npm run seed
   ```

5. **Start both API and Frontend** (Terminal 2):
   ```powershell
   npm run dev
   ```
   - **Frontend**: `http://localhost:5173`
   - **Backend API**: `http://localhost:4050` (`/api/health`, `/api/ready`, `/api/v1/*`)

### Option B: Docker Compose

1. Create a root `.env` with `JWT_ACCESS_SECRET` (at least 32 random chars).
2. Run:
   ```powershell
   docker compose up --build -d
   docker compose exec server node scripts/seed.js
   ```
   - **App**: `http://localhost:8080`
   - **API**: `http://localhost:4000`

### Option C: Production MongoDB (Atlas or Windows Service Replica Set)

Because Yantrika uses **MongoDB multi-document transactions** (for atomic POS billing, Goods Receipts, and BOM consumption), production requires a **MongoDB Replica Set** (MongoDB Atlas M0/M10+ is a replica set out of the box):

1. **MongoDB Atlas (Recommended for Cloud)**:
   - Create a cluster on MongoDB Atlas, allow-list your server IP, and copy the `mongodb+srv://...` connection string.
   - Copy `server\.env.production.example` to `server\.env` and set `MONGODB_URI`, `JWT_ACCESS_SECRET`, `CORS_ORIGINS`, `APP_URL`, and `COOKIE_SECURE=true` (requires HTTPS).
   - Seed once and start the server:
     ```powershell
     npm --prefix server run seed
     npm --prefix server start
     ```

2. **Local Windows MongoDB 8.0 Service (Self-Hosted Production)**:
   - Open `C:\Program Files\MongoDB\Server\8.0\bin\mongod.cfg` as Administrator and add:
     ```yaml
     replication:
       replSetName: "rs0"
     ```
   - Restart the `MongoDB` Windows service, then initialize the replica set once:
     ```powershell
     Restart-Service MongoDB
     mongosh --eval "rs.initiate({_id:'rs0',members:[{_id:0,host:'127.0.0.1:27017'}]})"
     ```
   - Set `MONGODB_URI=mongodb://127.0.0.1:27017/yantrika?replicaSet=rs0` in `server\.env`, then run `npm run seed` and `npm --prefix server start`.

---

## Default Seeded Logins

> **Security reminder:** Change all seeded passwords immediately after your first login.

| Role | User ID | Email | Default Password | Access |
| :--- | :--- | :--- | :--- | :--- |
| `admin` | `VASU001` | `vasu@yantrika.in` | `Yantrika@123` | Full access, user management, QR token rotation |
| `manager` | `MGR001` | `meera@yantrika.in` | `Manager@1234` | Inventory, BOMs, orders, alerts, labels, CSV export |
| `dealer` | `DLR001` | `rohan@yantrika.in` | `Dealer@12345` | QR scanning, inbound/outbound, order material issue |

---

## Scripts

- `npm run dev` — Runs `server` (watch mode) and `client` (Vite HMR) concurrently
- `npm run db:local` — Starts local MongoDB replica set `rs0` on port `27018`
- `npm run seed` — Seeds admin/manager/dealer users, 6 materials, Om Yantra, and `ORD-001`
- `npm run lint` — Runs ESLint across `server` and `client`
- `npm test` — Runs Vitest + Supertest API tests and React Testing Library scan tests
- `npm run build` — Builds `client/dist` for production

---

## REST API (`/api/v1`)

- **Auth**: `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/password`
- **Materials**: `GET /materials`, `GET /materials/:id`, `POST /materials`, `PATCH /materials/:id`, `DELETE /materials/:id`, `POST /materials/:id/image`, `DELETE /materials/:id/image`
- **Yantras**: `GET /yantras`, `GET /yantras/:id`, `POST /yantras`, `PATCH /yantras/:id`, `DELETE /yantras/:id`, `POST /yantras/:id/image`, `DELETE /yantras/:id/image`
- **Orders**: `GET /orders`, `GET /orders/:id`, `POST /orders`, `PATCH /orders/:id`, `DELETE /orders/:id`, `POST /orders/:id/status`, `POST /orders/:id/issue-materials`
- **Movements**: `GET /movements`, `GET /movements/export` (CSV), `POST /movements`, `POST /movements/adjust`
- **QR**: `GET /qr/:token/resolve`, `GET /qr/:entityType/:id/image?format=png|svg`, `POST /qr/:token/regenerate`, `POST /qr/:entityType/:id/regenerate`
- **Dashboard & Alerts**: `GET /dashboard`, `GET /alerts`
- **Users (Admin)**: `GET /users`, `GET /users/dealers`, `POST /users`, `PATCH /users/:id`, `POST /users/:id/password`
- **System & Media**: `GET /api/health`, `GET /api/ready`, `GET /api/images/:id`

---

## Security Checklist

| Control | Implementation |
| :--- | :--- |
| Password hashing | `bcrypt` (cost 12) in `server/src/services/user.service.js` |
| Session tokens | Short-lived JWT access (`15m`) + rotating refresh token (`7d`) in `httpOnly`, `SameSite=Strict` cookies (`auth.service.js`) |
| Refresh reuse detection | Token family revocation on reuse (`auth.service.js`) |
| Account lockout | 5 failed attempts lock account for 15 minutes with generic error message (`auth.service.js`) |
| CSRF protection | Double-submit cookie (`yk_csrf`) + `X-CSRF-Token` header verified with `crypto.timingSafeEqual` (`middleware/csrf.js`) |
| Security headers | `helmet` strict CSP, HSTS (prod), `noSniff`, `frameguard: deny`, `referrerPolicy` (`app.js`) |
| CORS | Strict `CORS_ORIGINS` env allow-list with `credentials: true` (`app.js`) |
| Rate limiting | MongoDB-backed `express-rate-limit` (global, login IP, login IP+account, refresh, scan, upload) + `express-slow-down` (`middleware/rateLimit.js`) |
| Input validation | Strict Zod schemas on `params`, `query`, `body` rejecting unknown keys (`validators/schemas.js`) |
| Injection & pollution | `express-mongo-sanitize`, `hpp`, `mongoose.set("strictQuery", true)`, CSV formula neutralization (`utils/csv.js`) |
| Payload & timeout limits | `10kb` JSON body limit, request timeout (`30s`), `x-powered-by` disabled (`app.js`) |
| Upload hardening | `multer` memory storage (5 MB), magic-byte `file-type` verification, SVG blocked, `sharp` re-encoding to WebP with EXIF stripped (`services/image.service.js`) |
| Stock integrity | MongoDB transactions + atomic conditional `findOneAndUpdate({ stock: { $gte: qty } })` + unique `idempotencyKey` (`services/movement.service.js`) |
| Audit & logging | Append-only `StockMovement`, `AuditLog`, redacted `pino` structured logs with `X-Request-Id` (`config/logger.js`) |
| Env fail-fast | Startup Zod validation rejecting missing/weak secrets (`config/env.js`) |
| Container security | Non-root `yantrika` user in `server/Dockerfile` |
