<div align="center">
  <img src="docs/assets/hero-banner.svg" alt="SprintHive — Agile Project Management &amp; Real-Time Collaboration (Plan. Collaborate. Deliver.)" width="100%" />

  <br /><br />

  <p>
    <a href="https://sprinthive.vercel.app/"><strong>Live Demo</strong></a> ·
    <a href="docs/ARCHITECTURE.md"><strong>Architecture</strong></a> ·
    <a href="docs/API.md"><strong>API Reference</strong></a> ·
    <a href="docs/SECURITY.md"><strong>Security</strong></a> ·
    <a href="docs/TESTING.md"><strong>Testing</strong></a> ·
    <a href="docs/DEPLOYMENT.md"><strong>Deployment</strong></a> ·
    <a href="https://prajindev.vercel.app/"><strong>Developer Portfolio</strong></a>
  </p>

  <p>
    <a href="https://github.com/Prajin2k/SprintHive/actions/workflows/ci.yml">
      <img src="https://github.com/Prajin2k/SprintHive/actions/workflows/ci.yml/badge.svg?branch=main" alt="SprintHive CI" />
    </a>
    <img src="https://img.shields.io/badge/React-18-0F172A?style=flat-square&logo=react&logoColor=61DAFB" alt="React 18" />
    <img src="https://img.shields.io/badge/Vite-5-0F172A?style=flat-square&logo=vite&logoColor=646CFF" alt="Vite 5" />
    <img src="https://img.shields.io/badge/Redux_Toolkit-2-0F172A?style=flat-square&logo=redux&logoColor=A78BFA" alt="Redux Toolkit 2" />
    <img src="https://img.shields.io/badge/Tailwind_CSS-3-0F172A?style=flat-square&logo=tailwindcss&logoColor=38BDF8" alt="Tailwind CSS 3" />
    <img src="https://img.shields.io/badge/Node.js-20%2B-0F172A?style=flat-square&logo=node.js&logoColor=10B981" alt="Node.js 20+" />
    <img src="https://img.shields.io/badge/Express-4-0F172A?style=flat-square&logo=express&logoColor=F8FAFC" alt="Express 4" />
    <img src="https://img.shields.io/badge/MongoDB-Atlas-0F172A?style=flat-square&logo=mongodb&logoColor=10B981" alt="MongoDB Atlas" />
    <img src="https://img.shields.io/badge/Socket.IO-4-0F172A?style=flat-square&logo=socket.io&logoColor=FBBF24" alt="Socket.IO 4" />
    <img src="https://img.shields.io/badge/JWT-Rotation-0F172A?style=flat-square&logo=jsonwebtokens&logoColor=F59E0B" alt="JWT Rotation" />
    <img src="https://img.shields.io/badge/Cloudinary-Private_Storage-0F172A?style=flat-square&logo=cloudinary&logoColor=60A5FA" alt="Cloudinary" />
    <img src="https://img.shields.io/badge/Brevo-HTTPS_Email-0F172A?style=flat-square&color=10B981&labelColor=0F172A" alt="Brevo HTTPS Email" />
  </p>
</div>

---

## Engineering Highlights

| Engineering Area | Verified Result | Verification Basis |
| :--- | :--- | :--- |
| **Multi-Tenant Isolation & IDOR** | Organization & project boundary enforcement on every REST route and Socket.IO room | `phase1.security.test.js`, `phase2.rbac-and-workflows.test.js` |
| **5-Role Access Control** | Server-side `owner`, `manager`, `teamlead`, `developer`, `tester` permission matrix | `rbac.middleware.js` + `phase2.rbac-and-workflows.test.js` |
| **Private File Storage** | Authenticated Cloudinary storage with **300s** expiring signed URLs and **HTTP 413** (`>10 MB`) rejection | `file.controller.js` + `phase1.security.test.js` + live production check |
| **Session & Token Security** | Short-lived access JWTs (`15m`) + rotating `HttpOnly` refresh cookies (`7d`) with reuse detection | `auth.controller.js` + `phase1.security.test.js` |
| **Real-Time Collaboration** | JWT-authenticated Socket.IO rooms with membership checks and member-removal eviction | `socket/index.js` + 2-session live `wss://` production check |
| **Automated Test Coverage** | **23/23** backend tests (`node --test`), **9/9** frontend unit tests, **0** ESLint warnings/errors | Fresh local execution (`npm test` & `npm run lint`) |

---

## Overview

**SprintHive** is a full-stack Agile project management and real-time team collaboration SaaS platform built with React 18, Redux Toolkit, Node.js, Express, MongoDB Atlas, and Socket.IO. It unifies multi-organization workspaces, sprint planning, interactive Kanban boards, bug tracking, private cloud attachments, analytics dashboards, and PDF project reporting under strict server-side multi-tenant access control.

### Problem & Solution

| Challenge | How SprintHive Addresses It |
| :--- | :--- |
| Teams lack unified visibility across sprints, Kanban boards, and bugs | Combines sprint lifecycles, 6-column drag-and-drop Kanban boards, bug triage, and PDF reporting in one workspace |
| Multi-organization SaaS apps risk cross-tenant and cross-project leaks | Resolves `OrganizationMember` and `Project.members` server-side on every REST endpoint and Socket.IO room join |
| Different engineering roles require distinct operational boundaries | Enforces five per-organization roles (`owner`, `manager`, `teamlead`, `developer`, `tester`) in Express middleware |
| Manual status updates slow down distributed teams | Broadcasts `task:updated` and `notification:new` events in real time over JWT-authenticated Socket.IO rooms |
| Public file URLs expose private project attachments | Stores attachments as `type: 'authenticated'` in Cloudinary and redirects authorized downloads to `300s` expiring signed URLs |
| Cloud free tiers block outbound SMTP and wipe local disk uploads | Uses Brevo HTTPS transactional email (`443`) and persistent Cloudinary cloud storage in production |

---

## Application Screenshots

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
</table>

<details>
<summary>Additional Screenshots (Analytics, Authentication &amp; Mobile Responsive View)</summary>

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/analytics.webp" alt="SprintHive Analytics Dashboard (Local Demo)" />
      <p align="center"><sub><strong>Analytics &amp; Metrics</strong> (Local Demo) — Task and bug distributions</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/login.webp" alt="SprintHive Login Page (Local Demo)" />
      <p align="center"><sub><strong>Authentication</strong> (Local Demo) — Branded login with refresh cookie flow</sub></p>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="docs/screenshots/mobile-landing.webp" alt="SprintHive Mobile Responsive View (Production)" width="42%" />
      <p align="center"><sub><strong>Mobile Responsive View</strong> (Production, 390×844) — Zero horizontal overflow</sub></p>
    </td>
  </tr>
</table>

</details>

---

## Core Features & Agile Workflow

- **Multi-Organization Workspaces:** Create isolated organizations, invite members via hashed email tokens, manage pending invitations, switch workspaces, and assign per-organization roles.
- **Project Lifecycle & Membership:** Create, edit, archive, restore, and delete projects; manage `project.members` with explicit assignment checks on removal; export PDF reports (`pdfkit`).
- **Sprint Planning & Backlog:** Create, edit, start, and complete sprints with date validation, backlog assignment, and explicit handling of unfinished tasks on sprint completion.
- **6-Column Kanban Board:** Drag-and-drop (`@dnd-kit`) across `backlog` → `todo` → `in-progress` → `code-review` → `testing` → `completed`, with priorities, due dates, organization-scoped labels, comments, and private attachments.
- **Bug Tracking:** Report bugs with severity/priority and linked tasks, assign developers, and transition through `open` → `in-progress` → `fixed` → `verified` → `closed`.
- **Analytics, Calendar & Global Search:** Organization/project metrics (Recharts), calendar deadline view (`react-big-calendar`), activity audit log, and permission-scoped search.

---

## System & Multi-Tenant Architecture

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

- **Architecture & Lifecycles:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) documents the multi-tenant hierarchy, MongoDB entity relationships, Kanban update flow, authentication rotation, attachment signing, and Socket.IO room authorization.
- **Security Controls & RBAC Matrix:** [docs/SECURITY.md](docs/SECURITY.md) details the 5-role permission matrix, IDOR remediation, Cloudinary `300s` signed URL enforcement, and rate limiting.
- **REST & Socket.IO Reference:** [docs/API.md](docs/API.md) documents all implemented endpoints, role scopes, and WebSocket events.

---

## Technology Stack

- **Frontend:** React 18, Vite 5, Redux Toolkit 2, React Router 6, Tailwind CSS 3, `@dnd-kit`, Recharts 2, `react-big-calendar`, `react-hook-form`, Zod, Axios, `socket.io-client`, Lucide React
- **Backend:** Node.js (`>=20.0.0`), Express 4, Mongoose 8, Socket.IO 4, `jsonwebtoken`, `bcryptjs`, `helmet`, `express-rate-limit`, `express-validator`, `multer`, `pdfkit`, `nodemailer`, `node-cron`, Cloudinary SDK 2, Brevo HTTPS API
- **Testing & CI:** Node.js test runner (`node --test`), ESLint 9 (flat config), GitHub Actions CI (`mongo:7` service container)
- **Deployment:** Vercel (frontend), Render (backend), MongoDB Atlas (database), Cloudinary (private storage), Brevo (transactional email)

---

## Engineering & Performance Improvements

- **Route & Chart Code Splitting:** Lazy-loaded application pages, analytics charts (`charts-vendor`), and calendar views (`calendar-vendor`) in Vite 5 so the production build completes with zero chunk-size warnings (`client/vite.config.js`).
- **Server-Side Task Aggregation:** `/api/my-tasks` computes due, overdue, and completed summary counts on the server with accurate timezone bounds rather than truncating client-side lists.
- **Private Attachment & Favicon Hardening:** Eliminated unauthenticated static `/uploads` exposure for attachments, enforced `private_download_url()` 300-second TTLs, added `413` handling for `>10 MB` uploads, and excluded all favicon/icon routes from Vercel SPA rewrites (`client/vercel.json`).

---

## Project Structure

```text
sprint-hive/
├── .github/workflows/ci.yml   # GitHub Actions CI (backend + MongoDB 7, frontend lint/test/build)
├── backend/
│   ├── config/                # MongoDB connection (db.js)
│   ├── controllers/           # Auth, org, project, sprint, task, bug, comment, file, label, analytics
│   ├── middlewares/           # JWT protect, RBAC, Multer upload, validation
│   ├── models/                # 13 Mongoose schemas + index registry
│   ├── routes/                # Express REST route definitions
│   ├── services/              # Brevo/SMTP email, Cloudinary upload, notifications
│   ├── socket/                # Socket.IO auth & room authorization
│   ├── tests/                 # 4 test suites (23 tests)
│   └── server.js
├── client/
│   ├── public/                # Favicons (16-512px, SVG, ICO), manifest, og-image, robots.txt, sitemap.xml
│   ├── src/                   # Components, hooks, pages, Redux store, API/Socket services
│   ├── eslint.config.js
│   ├── vercel.json
│   └── vite.config.js
├── docs/
│   ├── assets/                # Official SprintHive logo, hero-banner.svg, github-social-preview.png
│   ├── screenshots/           # Production & isolated local demo WebP screenshots
│   ├── API.md
│   ├── ARCHITECTURE.md
│   ├── DEPLOYMENT.md
│   ├── SECURITY.md
│   └── TESTING.md
├── render.yaml
└── README.md
```

---

## Getting Started

```powershell
# 1. Clone and install dependencies
git clone https://github.com/Prajin2k/SprintHive.git
cd sprint-hive
npm install --prefix backend
npm install --prefix client

# 2. Configure environment variables (see docs/DEPLOYMENT.md for full table)
Copy-Item backend\.env.example backend\.env

# 3. Start backend (http://localhost:5000) and frontend (http://localhost:5173)
npm run dev --prefix backend
npm run dev --prefix client
```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the complete environment variable reference and production hosting architecture.

---

## Testing & Quality Assurance

| Check | Command | Result | Scope |
| :--- | :--- | :--- | :--- |
| **Backend Suites** | `npm test --prefix backend` | **23 / 23 passed** | 8 mocked email unit tests + 15 integration/security tests against isolated MongoDB |
| **Frontend Unit Tests** | `npm test --prefix client` | **9 / 9 passed** | `bugSlice`, `labelSlice`, `resolveApiBaseUrl`, `resolveSocketUrl` |
| **Frontend Lint** | `npm run lint --prefix client` | **0 errors / 0 warnings** | ESLint 9 flat config |
| **Frontend Build** | `npm run build --prefix client` | **Passed** | Vite 5 production bundle (`0` chunk-size warnings) |

Detailed test matrices and live production verification results (including documented Windows Playwright WebKit TLS and second-inbox limitations) are in [docs/TESTING.md](docs/TESTING.md).

---

## Deployment & Known Limitations

- **Hosting:** Frontend on **Vercel** (`https://sprinthive.vercel.app/`), Backend & Socket.IO on **Render** (`https://sprinthive-api.onrender.com`), Database on **MongoDB Atlas**, Storage on **Cloudinary**, Email via **Brevo**.
- **Known Limitations:**
  - **Render Free Tier Cold Starts:** Initial requests after inactivity experience cold-start latency.
  - **Cross-Origin Refresh Cookies (Safari ITP):** Separate Vercel and Render origins use `SameSite=None; Secure`; strict Safari ITP settings may block third-party cookies unless same-site custom domains or a reverse proxy are used. Windows Playwright WebKit hit an `SSL connect error`, leaving Safari unverified.
  - **Single-Node Socket.IO:** Real-time rooms run in-memory on one Node.js instance without a Redis pub/sub adapter.
  - **Cloudinary Key Scope:** Server-side Free plan key runs with Master Admin permissions; folder-scoped permissions are recommended if supported by the plan.

---

## Developer

Built by **Prajin M** — Software & AI Developer (independent project).

- **Portfolio:** [https://prajindev.vercel.app/](https://prajindev.vercel.app/)
- **GitHub:** [https://github.com/Prajin2k](https://github.com/Prajin2k)
- **LinkedIn:** [https://www.linkedin.com/in/prajin2k/](https://www.linkedin.com/in/prajin2k/)
- **Live Application:** [https://sprinthive.vercel.app/](https://sprinthive.vercel.app/)
