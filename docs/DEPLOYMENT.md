# SprintHive — Onboarding & Production Deployment Guide

## 1. Local Development Setup

### Prerequisites
- **Node.js `>=20.0.0`** (matches `backend/package.json` `engines.node`) and **npm**
- **MongoDB** (local MongoDB Community Server or MongoDB Atlas cluster)
- **Optional in dev:** Cloudinary credentials (falls back to local disk in `NODE_ENV=development`) and Brevo/SMTP credentials (logs emails to backend console in `NODE_ENV=development`)

### Installation & Startup (Windows PowerShell)

```powershell
git clone https://github.com/Prajin2k/SprintHive.git
cd sprint-hive
npm install --prefix backend
npm install --prefix client

Copy-Item backend\.env.example backend\.env
# Edit backend\.env with your local MONGO_URI and JWT secrets

npm run dev --prefix backend   # http://localhost:5000
npm run dev --prefix client    # http://localhost:5173 (proxies /api -> localhost:5000)
```

### Verification Commands

```powershell
npm test --prefix backend      # 23 backend unit, integration & security tests
npm test --prefix client       # 9 frontend Redux/URL unit tests
npm run lint --prefix client   # ESLint 9 flat config (--max-warnings 0)
npm run build --prefix client  # Vite 5 production build -> client/dist
```

---

## 2. Production Deployment Architecture

| Component | Platform | Root / Config | Notes |
| :--- | :--- | :--- | :--- |
| **Frontend SPA** | Vercel | `client/` (`client/vercel.json`) | Vite build (`dist/`), SPA rewrites excluding favicons/SEO files, `X-Robots-Tag: noindex, nofollow` on `/login`, `/register`, `/app/*` |
| **Backend API & Socket.IO** | Render | `backend/` (`render.yaml`) | `npm start` (`node server.js`), health check `/api/health`, `TRUST_PROXY=true` |
| **Database** | MongoDB Atlas | `MONGO_URI` (`/sprinthive`) | Dedicated DB user with `readWrite` on `sprinthive` |
| **Private Storage** | Cloudinary | `CLOUDINARY_*` | `type: authenticated` uploads; `300s` expiring signed download URLs; no local disk fallback in production |
| **Transactional Email** | Brevo HTTPS API | `EMAIL_PROVIDER=brevo` | HTTPS `POST /v3/smtp/email` on port `443` (avoids Render Free outbound SMTP port blocks) |

---

## 3. Environment Variables Reference

Never commit `.env` files or real credentials. See `backend/.env.example` and `client/.env.example` for safe templates.

| Variable | Side | Required | Purpose |
| :--- | :--- | :---: | :--- |
| `NODE_ENV` | Backend | Yes | `development`, `test`, or `production` |
| `PORT` | Backend | Optional | `5000` (local) / `10000` (Render) |
| `MONGO_URI` | Backend | Yes | MongoDB connection string including `/sprinthive` |
| `JWT_ACCESS_SECRET` | Backend | Yes | Secret for `15m` access JWTs |
| `JWT_REFRESH_SECRET` | Backend | Yes | Secret for `7d` refresh JWTs |
| `CLIENT_URL` | Backend | Yes | Primary frontend origin (`https://sprinthive.vercel.app`) |
| `CORS_ORIGINS` | Backend | Optional | Comma-separated additional allowed origins (no trailing slash) |
| `TRUST_PROXY` | Backend | Prod | `true` behind Render reverse proxy |
| `COOKIE_SAME_SITE` | Backend | Prod | `none` for cross-origin Vercel + Render (`Secure` required); `lax` for same-site |
| `EMAIL_PROVIDER` | Backend | Prod | `brevo` (recommended) or `smtp` |
| `BREVO_API_KEY` | Backend | If Brevo | Transactional email API key |
| `EMAIL_FROM_NAME`, `EMAIL_FROM` | Backend | Prod | Verified sender name and address |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Backend | Prod | Required for attachments and avatars in production |
| `VITE_API_URL` | Frontend | Prod | Backend origin (`https://sprinthive-api.onrender.com`; unset locally) |

---

## 4. Production Hosting Limitations

- **Render Free Tier Cold Starts:** Free web services spin down after inactivity, causing initial request latency on wake-up.
- **Cross-Origin Refresh Cookies (Safari ITP):** Separate Vercel and Render origins use `SameSite=None; Secure`; browsers with strict third-party cookie blocking (such as Safari ITP) may block cross-site refresh cookies unless a same-site custom domain or reverse proxy is configured.
- **Single-Instance Socket.IO:** Socket.IO runs in-memory on a single Node.js instance without a Redis adapter.
- **Brevo Free Tier Quotas:** Subject to Brevo daily transactional email limits.
