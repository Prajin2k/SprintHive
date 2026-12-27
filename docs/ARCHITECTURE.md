# SprintHive — System & Multi-Tenant Architecture

## 1. High-Level System Architecture

SprintHive separates its **React 18 + Vite** single-page application (hosted on **Vercel**) from its **Node.js + Express + Socket.IO** backend (hosted on **Render**), backed by **MongoDB Atlas**, **Cloudinary** (authenticated private storage), and **Brevo** (HTTPS transactional email).

```mermaid
flowchart LR
  User["End Users / Team Members"] -->|"HTTPS (SPA)"| Vercel["Vercel Frontend\nReact 18 · Redux Toolkit · Vite"]
  Vercel -->|"REST API (JSON + HttpOnly Cookie)\nStrict CORS Allowlist"| Render["Render Backend\nNode.js · Express 4"]
  Vercel <-->|"WSS / Socket.IO\nJWT + Room Membership"| Socket["Socket.IO Server"]

  Render --> Auth["JWT & Refresh Rotation\nMiddleware"]
  Render --> RBAC["Organization & Project\nRBAC Middleware"]
  Auth --> Services["Controllers & Domain Services\nOrgs · Projects · Sprints · Tasks · Bugs · PDFKit"]
  RBAC --> Services
  Socket <--> Services

  Services -->|"Mongoose 8 ODM"| Atlas[("MongoDB Atlas\nsprinthive database")]
  Services -->|"Signed Upload / Private Download URLs"| Cloud["Cloudinary\nAuthenticated Storage"]
  Services -->|"HTTPS POST /v3/smtp/email"| Brevo["Brevo Transactional Email"]
```

---

## 2. Multi-Tenant SaaS & Data Hierarchy

SprintHive isolates all workspace data by **Organization**:

- **Authentication vs. Tenant Isolation:** `protect` verifies *who* the user is (`User._id`). `resolveOrgMembership` (`OrganizationMember` collection, falling back to `Organization.members[]` only when no `OrganizationMember` record exists) verifies *which organization* they belong to and their role in that organization. A single user can hold different roles across different organizations.
- **Organization-Scoped Resources:** Projects, Labels, Activities, Analytics, and Global Search are strictly scoped to the verified `organization` ID.
- **Project-Scoped Resources:** Sprints, Tasks, Bugs, Comments, and Attachments belong to a `Project` (and its parent `Organization`). Even within the same organization, `developer` and `tester` roles cannot access projects unless listed in `project.members` (`mustBeProjectMember: true`), whereas `owner` and `manager` hold organization-level project visibility.
- **Task-Scoped Resources:** Comments and File attachments verify that the resource belongs to the requested `:taskId`, whose parent `Project` and `Organization` the caller is authorized to access.

```mermaid
flowchart TD
  Org["Organization"] -->|"1..N"| OrgMem["OrganizationMember\n(role · status)"]
  Org -->|"1..N"| Label["Label\n(org-scoped)"]
  Org -->|"1..N"| Invite["Invite\n(hashed token · expiry)"]
  Org -->|"1..N"| Project["Project\n(members[])"]
  Project -->|"1..N"| Sprint["Sprint"]
  Project -->|"1..N"| Task["Task\n(labels[] · sprint · assignedTo)"]
  Project -->|"1..N"| Bug["Bug\n(task · assignedTo · reportedBy)"]
  Task -->|"1..N"| Comment["Comment"]
  Task -->|"1..N"| File["File\n(cloudinaryPublicId · provider)"]
  Org -->|"Audit Trail"| Activity["Activity"]
  User["User"] -->|"1..N"| Notif["Notification"]
```

---

## 3. Database Entity Relationships

SprintHive persists separate Mongoose collections in MongoDB Atlas for `users`, `organizations`, `organizationmembers`, `invites`, `projects`, `sprints`, `tasks`, `bugs`, `comments`, `files`, `labels`, `notifications`, and `activities`:

```mermaid
erDiagram
  USER ||--o{ ORGANIZATION_MEMBER : holds
  ORGANIZATION ||--o{ ORGANIZATION_MEMBER : has
  ORGANIZATION ||--o{ INVITE : issues
  ORGANIZATION ||--o{ LABEL : defines
  ORGANIZATION ||--o{ PROJECT : owns
  PROJECT ||--o{ SPRINT : schedules
  PROJECT ||--o{ TASK : contains
  PROJECT ||--o{ BUG : tracks
  SPRINT ||--o{ TASK : groups
  TASK ||--o{ COMMENT : has
  TASK ||--o{ FILE : attaches
  TASK }o--o{ LABEL : tagged_with
  USER ||--o{ NOTIFICATION : receives
  ORGANIZATION ||--o{ ACTIVITY : logs
```

- **Cascading & Safe Cleanup:** Deleting a label removes label references without deleting tasks. Removing a project member checks active assignments safely. Deleting an organization cleans up its dependent projects, sprints, tasks, bugs, comments, and activities.

---

## 4. Agile Workflow Lifecycle

```mermaid
flowchart LR
  Org["Create Organization\n& Invite Members"] --> Proj["Create Project\n& Add Members"]
  Proj --> Sprint["Create Sprint\n(planned)"]
  Proj --> Tasks["Create Backlog Tasks\n& Assign Labels"]
  Tasks --> AssignSprint["Move Tasks to Sprint\n& Start Sprint (active)"]
  AssignSprint --> Board["Kanban Transitions:\nbacklog -> todo -> in-progress -> code-review -> testing -> completed"]
  Board --> Bugs["Bug Tracking:\nopen -> in-progress -> fixed -> verified -> closed"]
  Bugs --> Complete["Complete Sprint\n(Return unfinished tasks to backlog or planned sprint)"]
  Complete --> Report["Analytics Dashboard\n& PDF Project Report"]
```

---

## 5. Real-Time Socket.IO Collaboration Architecture

1. **Handshake Authentication (`backend/socket/index.js`):** Every Socket.IO connection passes the short-lived JWT access token in `socket.handshake.auth.token`. The server calls `verifyAccessToken(token)` (enforcing signature, expiration, and issuer). Missing or invalid tokens fail with `Authentication error`.
2. **Room Authorization:**
   - Automatic `user:${userId}` personal room for notifications.
   - `org:${orgId}` (via `auth.orgId`) and `workspace:${workspaceId}` (via `join_workspace`) verify active membership via `getOrgMemberRole()`.
   - `project:${projectId}` (via `join_project`) and `task:${taskId}` (via `join:task`) verify `canAccessProjectRoom()`, rejecting archived projects/tasks and non-members (`developer`/`tester` must be in `project.members`).
3. **Member Removal & Eviction:** When a member is removed from an organization or project, active sockets are evicted from the corresponding `org:` / `workspace:` / `project:` rooms so they cannot continue receiving protected events.

```mermaid
sequenceDiagram
  participant A as "User A (Browser)"
  participant API as "Express REST API + RBAC"
  participant DB as "MongoDB Atlas"
  participant IO as "Socket.IO Server"
  participant B as "User B (Authorized Room Member)"

  A->>API: PATCH /api/projects/:projectId/tasks/:taskId
  API->>API: Verify JWT + Project Membership + Role
  API->>DB: Persist task update
  API->>IO: Emit task:updated to task:<taskId>
  IO-->>B: Broadcast task:updated
  B->>B: Update Redux store & Kanban UI
```

---

## 6. Kanban Task Update Lifecycle

1. **User Action:** User drags or updates a task card in the React `@dnd-kit` Kanban board (`KanbanBoard.jsx`), dispatching a Redux Toolkit async thunk (`taskSlice.js`).
2. **REST Request & Middleware:** Axios sends `PATCH /api/projects/:projectId/tasks/:taskId` (or `PATCH /api/projects/:projectId/tasks/bulk-status`) with `Authorization: Bearer <accessToken>`.
3. **Authorization Chain:** `protect` validates the JWT; `requireProjectRole` verifies active `OrganizationMember` status, project membership (`mustBeProjectMember` for `teamlead`, `developer`, `tester`), and permitted role (`owner`, `manager`, `teamlead`, `developer`).
4. **Persistence & Side Effects:** `task.controller.js` updates the `Task` document in MongoDB, writes an `Activity` audit entry, creates assignee `Notification` records when applicable, and emits `task:updated` / `notification:new` via Socket.IO.
5. **Client Sync:** Authorized clients in `task:<taskId>` receive the event and refresh Redux state without polling.

---

## 7. Authentication & Refresh Token Lifecycle

```mermaid
sequenceDiagram
  participant C as "React Client (Axios)"
  participant API as "Express Auth Controller"
  participant DB as "MongoDB Atlas (User)"

  C->>API: POST /api/auth/login
  API->>DB: Verify bcrypt password & isEmailVerified
  API-->>C: 200 { accessToken (15m) } + Set-Cookie: refreshToken (HttpOnly, Secure, SameSite)

  C->>API: API Call (expired accessToken)
  API-->>C: 401 Unauthorized
  C->>API: POST /api/auth/refresh (HttpOnly cookie)
  API->>DB: Verify hashed refreshToken & detect reuse
  API->>DB: Rotate token hash in User.refreshTokens[]
  API-->>C: 200 { new accessToken } + Set-Cookie: rotated refreshToken
```

---

## 8. Secure Attachment Lifecycle

1. **Upload:** `POST /api/tasks/:taskId/files` passes `protect`, `requireTaskRole`, `multer` (`10 MB` max; `413` on overflow; MIME allowlist), and uploads to Cloudinary with `type: 'authenticated'` (or local disk in non-production dev when Cloudinary is unset; `503` in production if Cloudinary is missing). Temporary Multer files are unlinked in `finally{}`.
2. **Authorized Download:** `GET /api/tasks/:taskId/files/:fileId/download` verifies task -> project -> organization ownership and issues a `302` redirect to `cloudinary.utils.private_download_url()` with a `300`-second `expires_at` timestamp (`401` after expiry).
3. **Static Guard:** `/uploads/:filename` serves only `avatar-*` files with `path.basename()` sanitization and `X-Content-Type-Options: nosniff`; task attachments return `403`.

---

## 9. Analytics & Reporting Lifecycle

- **Organization & Project Analytics (`GET /api/analytics?orgId=...`):** Scoped to the caller's verified `OrganizationMember` context; aggregates task status distributions, bug counts, and sprint completion metrics across accessible projects using Mongoose queries.
- **PDF Project Reports (`GET /api/projects/:projectId/report?format=pdf`):** Restricted to `owner`, `manager`, and `teamlead` roles; streams a generated `application/pdf` summary via `pdfkit` with sanitized `Content-Disposition` headers.
- **Limitations:** Aggregations execute on demand against MongoDB collections rather than pre-computed OLAP tables; Socket.IO runs as a single-node server without a Redis pub/sub adapter.

## 6. Transactional Email & Notification Architecture

- **Primary Provider (`EMAIL_PROVIDER=brevo`):** Uses native Node.js `fetch` against `POST https://api.brevo.com/v3/smtp/email` over HTTPS (`443`), making it compatible with Render Free Tier where outbound SMTP ports (`25`, `465`, `587`) are blocked.
- **SMTP Compatibility (`EMAIL_PROVIDER=smtp`):** Retains Nodemailer SMTP transport for environments allowing outbound SMTP.
- **Safe Failure Handling:** Request timeouts (`EMAIL_TIMEOUT_MS`, default `10000 ms`), non-retry on `POST` timeouts/`429`/`5xx` to prevent duplicate emails, sanitized logs (never logging verification tokens or API keys), and no silent console fallback in production (`503` if misconfigured).
- **In-App Notifications:** `NotificationBell.jsx` receives real-time `notification:new` events for organization invitations, task assignments, comments, and deadline reminders (`node-cron` daily check in non-test environments).
