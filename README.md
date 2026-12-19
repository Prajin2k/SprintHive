<div align="center">
  <img src="docs/assets/sprinthive-logo.svg" alt="SprintHive Agile Hive Logo" width="76" height="76" />
  <h1>SprintHive</h1>
  <p><strong>Plan. Collaborate. Deliver.</strong></p>
  <p>
    A full-stack Agile project management and real-time team collaboration SaaS platform featuring multi-organization workspaces, role-based access control, sprint planning, interactive Kanban boards, bug tracking, and secure private cloud attachments.
  </p>

  <p>
    <a href="https://sprinthive.vercel.app/"><strong>Live Demo</strong></a> ·
    <a href="docs/ARCHITECTURE.md"><strong>Architecture</strong></a> ·
    <a href="docs/API.md"><strong>API Reference</strong></a> ·
    <a href="docs/SECURITY.md"><strong>Security</strong></a> ·
    <a href="docs/TESTING.md"><strong>Testing</strong></a> ·
    <a href="https://prajindev.vercel.app/"><strong>Portfolio</strong></a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 18" />
    <img src="https://img.shields.io/badge/Redux_Toolkit-2-764ABC?style=flat-square&logo=redux&logoColor=white" alt="Redux Toolkit" />
    <img src="https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 20+" />
    <img src="https://img.shields.io/badge/Express-4-000000?style=flat-square&logo=express&logoColor=white" alt="Express 4" />
    <img src="https://img.shields.io/badge/MongoDB-Atlas-47A248?style=flat-square&logo=mongodb&logoColor=white" alt="MongoDB Atlas" />
    <img src="https://img.shields.io/badge/Socket.IO-4-010101?style=flat-square&logo=socket.io&logoColor=white" alt="Socket.IO 4" />
    <img src="https://img.shields.io/badge/Cloudinary-Private_Storage-3448C5?style=flat-square&logo=cloudinary&logoColor=white" alt="Cloudinary" />
    <img src="https://img.shields.io/badge/Brevo-HTTPS_Email-0B996E?style=flat-square" alt="Brevo HTTPS Email" />
  </p>
</div>

---

## Overview

**SprintHive** brings organizations, projects, sprints, and engineering teams together in one collaborative workspace. Built with React 18, Redux Toolkit, Node.js, Express, MongoDB Atlas, and Socket.IO, it combines multi-tenant workspace isolation, five-role access control, real-time synchronization, authenticated Cloudinary attachments, and PDF project reporting.

### Problem & Solution

| Challenge | How SprintHive Addresses It |
| :--- | :--- |
| Teams lack centralized project, sprint, and bug visibility | Unifies project lifecycles, sprint planning, 6-column Kanban boards, and bug triage in one workspace |
| Multiple organizations and projects require strict data isolation | Enforces per-organization and per-project membership checks (`OrganizationMember`, `Project.members`) on every route and Socket.IO room |
| Different team responsibilities require distinct permissions | Enforces five organization roles (`owner`, `manager`, `teamlead`, `developer`, `tester`) server-side |
| Manual status updates cause team communication delays | Broadcasts task updates and in-app notifications in real time over authenticated Socket.IO rooms |
| Shared project files risk unauthorized public exposure | Stores attachments in authenticated Cloudinary storage and serves 300-second expiring signed download URLs |
| Ephemeral cloud containers block SMTP and lose local uploads | Uses Brevo HTTPS transactional email (`443`) and persistent Cloudinary cloud storage |

---

## Core Features

- **Organization Management:** Create multi-organization workspaces, invite members by email, manage pending invitations, assign roles, switch active organizations, and isolate workspace data.
- **Project Management:** Create, edit, archive, and restore projects; manage project members with explicit assignment handling; export PDF project reports (`pdfkit`).
- **Sprint Management:** Create, edit, start, and complete sprints with date validation, backlog-to-sprint assignment, progress tracking, and explicit unfinished-task handling.
- **Kanban & Task Management:** Six-column drag-and-drop Kanban board (`@dnd-kit`), priorities, due dates, organization-scoped labels, task comments, private file attachments, and `My Tasks` summary.
- **Bug Tracking:** Report bugs with severity/priority and linked tasks, assign developers, transition statuses (`open` -> `in-progress` -> `fixed` -> `verified` -> `closed`), and record activity history.
- **Team Collaboration & Notifications:** Real-time Socket.IO task updates and notifications, global search, calendar deadline view, and organization activity timelines.
- **Analytics & Reporting:** Organization and project completion metrics, task/bug distributions, and PDF report exports.
- **Authentication & Security:** Email verification, password recovery, short-lived JWT access tokens with issuer validation, rotating `HttpOnly` refresh cookies with reuse detection, rate limiting, and strict CORS.

---

## Screenshots

> Public landing screenshots were captured from the live production deployment (`https://sprinthive.vercel.app/`). Authenticated workspace screenshots were captured in an isolated local demonstration environment using synthetic project data.

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/landing.webp" alt="SprintHive Public Landing Page (Production)" />
      <p align="center"><sub><strong>Public Landing Page</strong> (Production) — Agile Hive identity and interactive preview</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/dashboard.webp" alt="SprintHive Organization Dashboard (Local Demo)" />
      <p align="center"><sub><strong>Organization Dashboard</strong> (Local Demo) — Task summary, progress, and activity</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/kanban-board.webp" alt="SprintHive Kanban Board (Local Demo)" />
      <p align="center"><sub><strong>Interactive Kanban Board</strong> (Local Demo) — 6-column drag-and-drop with labels</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/sprints.webp" alt="SprintHive Sprint Management (Local Demo)" />
      <p align="center"><sub><strong>Sprint Planning</strong> (Local Demo) — Active sprint progress and backlog</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/analytics.webp" alt="SprintHive Analytics Dashboard (Local Demo)" />
      <p align="center"><sub><strong>Analytics &amp; Metrics</strong> (Local Demo) — Task and bug distributions</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/mobile-landing.webp" alt="SprintHive Mobile Responsive View (Production)" />
      <p align="center"><sub><strong>Mobile Responsive View</strong> (Production, 390x844) — Zero horizontal overflow</sub></p>
    </td>
  </tr>
</table>

---

## System Architecture

```mermaid
flowchart LR
  User["Team Members"] -->|"HTTPS"| Vercel["Vercel Frontend\nReact 18 · Redux Toolkit · Vite 5"]
  Vercel -->|"REST API + HttpOnly Cookie\nStrict CORS"| Render["Render Backend\nNode.js · Express 4"]
  Vercel <-->|"WSS / Socket.IO\nJWT + Room Auth"| Socket["Socket.IO Server"]

  Render --> Auth["JWT & RBAC\nMiddleware"]
  Auth --> API["Controllers & Services\nOrgs · Projects · Sprints · Tasks · Bugs"]
  Socket <--> API

  API -->|"Mongoose 8"| Atlas[("MongoDB Atlas")]
  API -->|"Authenticated Signed URLs"| Cloud["Cloudinary"]
  API -->|"HTTPS /v3/smtp/email"| Brevo["Brevo Email"]
```

- **Multi-Tenant Isolation & RBAC:** Detailed in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — covers organization/project hierarchies, entity relationships, Agile workflows, and real-time Socket.IO room authorization.
- **Security Hardening:** Detailed in [docs/SECURITY.md](docs/SECURITY.md) — covers JWT refresh-token rotation, the 5-role permission matrix, IDOR remediation, private Cloudinary signed URLs (`300s` TTL), and Socket.IO room eviction.
- **API & Socket.IO Reference:** Detailed in [docs/API.md](docs/API.md) — covers all REST endpoints, auth/role requirements, and WebSocket events.

---

## Technology Stack

- **Frontend:** React 18, Vite 5, Redux Toolkit 2, React Router 6, Tailwind CSS 3, `@dnd-kit`, Recharts 2, `react-big-calendar`, `react-hook-form`, Zod, Axios, `socket.io-client`, Lucide React
- **Backend:** Node.js (`>=20.0.0`), Express 4, Mongoose 8, Socket.IO 4, `jsonwebtoken`, `bcryptjs`, `helmet`, `express-rate-limit`, `express-validator`, `multer`, `pdfkit`, `nodemailer`, `node-cron`, Cloudinary SDK 2, Brevo HTTPS API
- **Testing & Tooling:** Node.js test runner (`node --test`), Playwright (Chromium & Firefox), ESLint 9 (flat config)
- **Deployment:** Vercel (frontend), Render (backend), MongoDB Atlas (database), Cloudinary (private attachments), Brevo (transactional email)

---

## Testing & Verification Summary

Full evidence is documented in [docs/TESTING.md](docs/TESTING.md):

- **Backend Automated Suites (`npm test --prefix backend`):** **23/23 passed** (8 mocked Brevo/SMTP unit tests + 15 integration/security tests against isolated local MongoDB covering CORS, IDOR, HTTP `413`, PDF reports, Socket.IO JWT/rooms, RBAC, labels, and sprints).
- **Frontend Unit Tests (`npm test --prefix client`):** **9/9 passed** (`bugSlice`, `labelSlice`, `apiBase` URL/Socket resolution).
- **Frontend Lint & Build:** ESLint 9 passed (`0` errors, `0` warnings); Vite production build passed (`0` chunk-size warnings).
- **Live Production Checks (`sprinthive.vercel.app` & `sprinthive-api.onrender.com`):** Verified MongoDB Atlas read/write, strict CORS, Brevo verification email delivery, Chromium & Firefox login/reload persistence, 2-session Socket.IO sync, private PNG/JPG/TXT/PDF signed downloads, `300s` signed URL expiration (`401` after `366s`), HTTP `413` oversized rejection, and SEO/canonical/`noindex` headers.

---

## Project Directory Structure

```text
sprint-hive/
├── backend/
│   ├── config/          # MongoDB connection (db.js)
│   ├── controllers/     # Auth, org, project, sprint, task, bug, comment, file, label, analytics
│   ├── middlewares/     # JWT protect, RBAC, Multer upload, validation
│   ├── models/          # 13 Mongoose schemas + index registry
│   ├── routes/          # Express REST route definitions
│   ├── services/        # Brevo/SMTP email, Cloudinary upload, notifications
│   ├── socket/          # Socket.IO auth & room authorization
│   ├── tests/           # Unit, integration, and security regression suites
│   ├── utils/           # AppError, asyncHandler, tokenUtils, emailTemplates
│   ├── .env.example
│   ├── package.json
│   └── server.js
├── client/
│   ├── public/          # Static favicons, manifest, og-image, robots.txt, sitemap.xml
│   ├── src/
│   │   ├── components/  # BrandLogo, BrandLoader, Kanban, Sprints, Bugs, Labels, Layout
│   │   ├── hooks/       # useAuth, useOrg, useProject, useTask
│   │   ├── pages/       # LandingPage, Auth pages, Dashboard, Projects, Analytics, Settings
│   │   ├── services/    # Axios instance, refresh queue, Socket.IO client, API modules
│   │   ├── store/       # Redux Toolkit store and slices
│   │   └── utils/       # apiBase URL normalization + tests
│   ├── eslint.config.js
│   ├── vercel.json
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js
├── docs/
│   ├── assets/          # Official SprintHive SVG logo
│   ├── screenshots/     # Production and synthetic demo WebP screenshots
│   ├── API.md
│   ├── ARCHITECTURE.md
│   ├── SECURITY.md
│   └── TESTING.md
├── render.yaml
└── README.md
```

---

## Installation & Local Development (Windows PowerShell)

### Prerequisites

- **Node.js `>=20.0.0`** and **npm**
- **MongoDB** (local MongoDB instance or MongoDB Atlas URI)
- **Cloudinary** account (required in production; optional in local development, where uploads fall back to local disk)
- **Brevo** API key or SMTP credentials (optional in local development, where emails log to the backend console)

### Setup & Commands

```powershell
# 1. Clone and install dependencies
git clone https://github.com/Prajin2k/SprintHive.git
cd sprint-hive
npm install --prefix backend
npm install --prefix client

# 2. Configure environment variables (copy .env.example -> .env and fill placeholders)
Copy-Item backend\.env.example backend\.env

# 3. Run backend (http://localhost:5000) and frontend (http://localhost:5173) in separate terminals
npm run dev --prefix backend
npm run dev --prefix client

# 4. Run tests, lint, and production build
npm test --prefix backend
npm test --prefix client
npm run lint --prefix client
npm run build --prefix client
```

---

## Environment Variables

| Variable | Side | Required | Purpose & Safe Placeholder |
| :--- | :--- | :---: | :--- |
| `PORT` | Backend | Optional | HTTP port (`5000` local, `10000` Render) |
| `NODE_ENV` | Backend | Yes | `development`, `test`, or `production` |
| `MONGO_URI` | Backend | Yes | MongoDB URI (`mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/sprinthive?...`) |
| `JWT_ACCESS_SECRET` | Backend | Yes | Secret for 15m access JWTs (`<64-char-random-hex>`) |
| `JWT_REFRESH_SECRET` | Backend | Yes | Secret for 7d refresh JWTs (`<64-char-random-hex>`) |
| `JWT_ACCESS_EXPIRES_IN` | Backend | Optional | Access token TTL (`15m`) |
| `JWT_REFRESH_EXPIRES_IN` | Backend | Optional | Refresh token TTL (`7d`) |
| `CLIENT_URL` | Backend | Yes | Allowed frontend origin (`http://localhost:5173` or `https://sprinthive.vercel.app`) |
| `CORS_ORIGINS` | Backend | Optional | Comma-separated extra allowed origins |
| `TRUST_PROXY` | Backend | Prod | `true` behind Render/reverse proxy |
| `COOKIE_SAME_SITE` | Backend | Prod | `lax` (same-site) or `none` (cross-site HTTPS) |
| `EMAIL_PROVIDER` | Backend | Prod | `brevo` (HTTPS API) or `smtp` (Nodemailer) |
| `BREVO_API_KEY` | Backend | If Brevo | Brevo v3 transactional API key (`<brevo-api-key>`) |
| `EMAIL_FROM_NAME` | Backend | Optional | Sender display name (`SprintHive`) |
| `EMAIL_FROM` | Backend | Prod | Verified sender address (`noreply@yourdomain.com`) |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_SECURE` | Backend | If SMTP | Nodemailer SMTP host, port, credentials, and TLS flag |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Backend | Prod | Cloudinary credentials for private attachments and avatars |
| `VITE_API_URL` | Frontend | Prod | Backend origin (`https://sprinthive-api.onrender.com`; leave empty locally for Vite proxy) |

---

## Deployment & Known Limitations

- **Deployment Topology:** Frontend on **Vercel** (`client/`, Vite build, `vercel.json` SPA rewrites & `X-Robots-Tag: noindex, nofollow` on private routes); Backend on **Render** (`render.yaml`, `backend/`, `/api/health`); Database on **MongoDB Atlas**; Storage on **Cloudinary**; Email via **Brevo**.
- **Known Limitations:**
  - **Render Free Tier Cold Starts:** Initial API requests after inactivity incur cold-start latency.
  - **Safari / Cross-Site Cookies:** `sprinthive.vercel.app` and `sprinthive-api.onrender.com` are separate origins using `SameSite=None; Secure`; strict Safari ITP settings may block third-party cookies unless same-site custom subdomains or a reverse proxy are used. Windows Playwright WebKit also hit an `SSL connect error`, leaving Safari unverified.
  - **Live Second-Inbox Verification:** Invitation acceptance and password-reset link completion are verified by automated integration suites rather than live second-mailbox clicks in production.
  - **Cloudinary Key Scope:** Standard Free keys run server-side with **Master Admin** permissions; narrowing to folder-scoped `create`/`read`/`delete` policies is recommended if supported by the Cloudinary plan.

---

## Author

Developed by **Prajin M** — Software & AI Developer (independent project).

- **Portfolio:** [https://prajindev.vercel.app/](https://prajindev.vercel.app/)
- **GitHub:** [https://github.com/Prajin2k](https://github.com/Prajin2k)
- **LinkedIn:** [https://www.linkedin.com/in/prajin2k/](https://www.linkedin.com/in/prajin2k/)
- **Live Application:** [https://sprinthive.vercel.app/](https://sprinthive.vercel.app/)
