<p align="center">
  <img src="./client/public/favicon.svg" alt="SprintHive Agile Hive Logo" width="84" height="84" />
</p>
<h1 align="center">SprintHive</h1>

<p align="center">
  <strong>Plan. Collaborate. Deliver.</strong><br/>
  Agile Project Management &amp; Real-Time Team Collaboration Platform built with the MERN Stack.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/License-MIT-green" alt="MIT License" />
  <img src="https://img.shields.io/badge/Frontend-React%20%2B%20Redux%20Toolkit-blue" alt="Frontend React" />
  <img src="https://img.shields.io/badge/Backend-Node.js%20%2B%20Express-success" alt="Backend Node" />
  <img src="https://img.shields.io/badge/Database-MongoDB-green" alt="Database MongoDB" />
  <img src="https://img.shields.io/badge/Realtime-Socket.io-black" alt="Realtime Socket.io" />
</p>

---

## Overview

**SprintHive** brings projects, tasks, and teams together in one collaborative workspace. Built with the MERN stack and Socket.io, it supports multi-organization workspaces, role-based access control, sprint planning, interactive Kanban boards, bug triage, organization-scoped labels, private file attachments, analytics, and PDF project reports.

---

## Implemented Features

- **Authentication & Security:** Short-lived JWT access tokens, rotating `httpOnly` refresh token cookies with reuse detection, email verification, password reset, and strict CORS allowlisting.
- **Multi-Organization Workspaces & RBAC:** Create organizations, invite members by email, and enforce `Owner`, `Manager`, `Team Lead`, `Developer`, and `Tester` permissions across every endpoint and Socket.io room.
- **Project Lifecycle & Members:** Create, edit, archive, and restore projects; add/remove active organization members with explicit task/bug reassignment handling.
- **Interactive Kanban & Task Management:** Six-column drag-and-drop Kanban board (`@dnd-kit`), optimistic status updates with rollback, task comments, private authenticated file attachments, and `My Tasks` summary.
- **Sprint Planning:** Create, start, edit, and complete sprints with explicit unfinished-task handling (return to backlog or move to a planned sprint).
- **Organization-Scoped Labels:** Create, edit, and delete color labels; assign labels to tasks and filter Kanban boards by label.
- **Bug Tracking Workflow:** Report bugs with reproduction steps, assign to developers, transition statuses (`open` → `in-progress` → `fixed` → `verified` → `closed`), and validate project relationships.
- **Real-Time Notifications & Activity:** Live Socket.io notifications, unread badge, global search, calendar deadline view, analytics charts, and PDF report export.

---

## Tech Stack

- **Frontend:** React 18, Vite 5, Redux Toolkit, React Router 6, Tailwind CSS, `@dnd-kit`, Recharts, `react-big-calendar`, `react-hook-form` + Zod, `socket.io-client`
- **Backend:** Node.js, Express 4, Mongoose 8, Socket.io 4, `jsonwebtoken`, `bcryptjs`, `helmet`, `express-rate-limit`, `express-validator`, `multer`, `pdfkit`, `nodemailer`, `node-cron`, Cloudinary

---

## Installation & Setup

### 1. Clone Repository

```bash
git clone https://github.com/Prajin2k/SprintHive.git
cd sprint-hive
```

### 2. Install Dependencies

```bash
npm install --prefix backend
npm install --prefix client
```

### 3. Configure Environment Variables

Copy `backend/.env.example` to `backend/.env` and configure MongoDB, JWT secrets, `CLIENT_URL`, email delivery (`EMAIL_PROVIDER=brevo` with `BREVO_API_KEY`, `EMAIL_FROM_NAME`, and `EMAIL_FROM` for Render Free HTTPS email, or `EMAIL_PROVIDER=smtp`), and Cloudinary credentials. Never commit `.env` files or secrets.

### 4. Run Locally

```bash
# Terminal 1 — Backend (http://localhost:5000)
npm run dev --prefix backend

# Terminal 2 — Frontend (http://localhost:5173)
npm run dev --prefix client
```

### 5. Run Tests & Production Build

```bash
npm test --prefix backend
npm test --prefix client
npm run build --prefix client
```

---

## Architecture & Security

- **Frontend (`client/`):** React 18 SPA with Vite code-splitting (`React.lazy` routes + vendor chunks), Redux Toolkit state slices, Axios token-refresh interceptor, and Socket.IO client.
- **Backend (`backend/`):** Node.js + Express REST API, Mongoose ODM on MongoDB Atlas, Socket.IO real-time server with JWT + room membership verification, Brevo HTTPS transactional email (`email.service.js`), and authenticated Cloudinary storage (`upload.service.js`).
- **Security Controls:** Short-lived JWT access tokens with `httpOnly` refresh token rotation and reuse detection, strict CORS allowlisting, per-organization and per-project RBAC (`owner`, `manager`, `teamlead`, `developer`, `tester`), IDOR guards, rate limiting, Helmet headers, and `X-Robots-Tag: noindex, nofollow` on private/API routes.

---

## Deployment

- **Frontend:** Deployed on **Vercel** (`Root Directory: client`, `Build Command: npm run build`, `Output Directory: dist`, `VITE_API_URL` pointing to the Render backend).
- **Backend:** Deployed on **Render** (`render.yaml`, `Root Directory: backend`, `Start Command: npm start`, Health Check `/api/health`) backed by **MongoDB Atlas**, **Cloudinary**, and **Brevo HTTPS** email.

---

## Known Limitations

- **Render Free Tier Cold Starts:** Initial API requests after inactivity may experience cold-start latency.
- **Cross-Site Refresh Cookies:** Because Vercel (`sprinthive.vercel.app`) and Render (`sprinthive-api.onrender.com`) use separate domains with `SameSite=None; Secure`, strict privacy browsers (e.g., Safari ITP) may block third-party cookies unless same-site custom subdomains or a reverse proxy are configured.
- **Cloudinary Key Scope:** Standard Cloudinary Free keys use **Master Admin** / **Technical Admin** roles server-side (never exposed to the client) to support `create`, `read`, and `delete` operations.

---

## Author

Built by **Prajin M** — Software & AI Developer  
Portfolio: [https://prajindev.vercel.app/](https://prajindev.vercel.app/)

---

## Live Demo

- **Production App:** [https://sprinthive.vercel.app](https://sprinthive.vercel.app)
- **GitHub Repository:** [https://github.com/Prajin2k/SprintHive](https://github.com/Prajin2k/SprintHive)
