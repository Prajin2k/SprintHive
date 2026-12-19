# SprintHive — Testing & Production Verification Evidence

## 1. Automated Test Suites

| Suite | Command | Scope & Type | Result |
| :--- | :--- | :--- | :--- |
| **Backend Email Tests** (`backend/tests/email.service.test.js`) | `npm test --prefix backend` | Mocked unit tests (`node:test`): Brevo HTTPS API headers/payload, `400`/`401`/`403`/`429`/`5xx`, timeouts, zero-retry policy, SMTP compatibility, no token/key log leakage | **8/8 Passed** |
| **Phase 1 Security Suite** (`backend/tests/phase1.security.test.js`) | `npm test --prefix backend` | Integration tests against isolated MongoDB: CORS allow/block, comment/file IDOR, `/uploads` 403 guard, HTTP `413` oversized upload, PDF export, Socket.IO JWT issuer & room auth, refresh-token reuse detection | **6/6 Passed** |
| **Phase 2 RBAC & Workflow Suite** (`backend/tests/phase2.rbac-and-workflows.test.js`) | `npm test --prefix backend` | Integration tests: 5-role project & bug RBAC, task relationships, `/my-tasks` >10 task summary aggregation, profile/avatar/password session revocation | **4/4 Passed** |
| **Phase 3 Core Features Suite** (`backend/tests/phase3.core-features.test.js`) | `npm test --prefix backend` | Integration tests: project lifecycle & member removal, org labels CRUD, sprint lifecycle & unfinished task handling, Socket.IO notifications & scoped search/analytics | **5/5 Passed** |
| **Frontend Unit Tests** (`client/src/**/*.test.js`) | `npm test --prefix client` | Unit tests: `bugSlice`, `labelSlice`, `resolveApiBaseUrl`, `resolveSocketUrl` | **9/9 Passed** |
| **Frontend ESLint** | `npm run lint --prefix client` | ESLint 9 flat config (`--max-warnings 0`) | **0 Errors / 0 Warnings** |
| **Frontend Production Build** | `npm run build --prefix client` | Vite 5 production bundle (`dist/`) | **Passed (0 chunk warnings)** |

---

## 2. Live Production Verification (`sprinthive.vercel.app` & `sprinthive-api.onrender.com`)

Performed against live deployed services using isolated temporary QA data (subsequently deleted):

- **Infrastructure & CORS:** Render `/api/health` (`200 OK`), MongoDB Atlas `sprinthive` DB read/write, authorized CORS (`200`/`204`), unauthorized origin rejection (`403`).
- **Authentication & Brevo Email:** Live registration (`201`), live Brevo verification email delivery & verification (`200`), login (`HttpOnly`, `Secure`, `SameSite=None`), refresh-token rotation (`200`), forgot-password API (`200`), profile update (`200`), and logout (`200`).
- **Cross-Browser Playwright Auth Persistence:** **Chromium** and **Firefox 162.0** both passed login -> `/app` -> full page reload persistence -> logout.
- **Cloudinary Private Storage & HTTP 413:** Verified PNG, JPG, TXT, and PDF uploads (`201`), authorized signed downloads (`302` -> `200 OK`, including `1,278 bytes` valid `%PDF-`), **300-second TTL expiration** (verified `401 Unauthorized` at `366s` and `200 OK` on freshly generated signed URLs), unauthenticated rejection (`401`), cross-project IDOR rejection (`404`), >10 MB rejection (`413`), avatar upload/removal (`200`), and deletion cleanup (`404` post-delete).
- **Real-Time Socket.IO:** Verified unauthenticated rejection (`Authentication error`) and 2-session `task:updated` synchronization over `wss://sprinthive-api.onrender.com`.
- **SEO & Responsive Viewports:** Verified `200 OK` across `/`, `/sitemap.xml`, `/robots.txt`, `/favicon.svg`, `/og-image.png`, `/google677a61f04be6063b.html`, `X-Robots-Tag: noindex, nofollow` on `/app` & auth routes, and zero horizontal overflow at `360x800`, `390x844`, `768x1024`, `1024x768`, and `1440x900`.

---

## 3. Documented Verification Limitations

- **Windows Playwright WebKit:** Encountered a Windows Playwright WebKit TLS `SSL connect error` during navigation; Safari third-party `SameSite=None` cookie behavior in production has not been verified on macOS/iOS Safari.
- **Multi-User Second-Inbox Flows:** Live second-inbox invitation acceptance and password-reset token completion were verified by automated backend integration suites rather than interactive second-mailbox clicks in production.
