# SprintHive — API & Socket.IO Reference

Base URL: `https://<backend-origin>/api` (local dev: `http://localhost:5000/api`)

All protected routes require `Authorization: Bearer <accessToken>`. Unauthorized requests return `401`; role/membership violations return `403`; validation errors return `422`.

---

## 1. Authentication (`/api/auth`)

| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public (rate-limited) | Register user (`name`, `email`, `password`) and send verification email |
| `GET` | `/api/auth/verify-email/:token` | Public | Verify email address and issue welcome email |
| `POST` | `/api/auth/resend-verification` | Public (rate-limited) | Re-send verification email |
| `POST` | `/api/auth/login` | Public (rate-limited) | Issue `accessToken` (15m) + `HttpOnly` `refreshToken` cookie (7d) |
| `POST` | `/api/auth/refresh` | Cookie (rate-limited) | Rotate `refreshToken` and issue new `accessToken` (reuse detection) |
| `POST` | `/api/auth/logout` | Cookie / Bearer | Clear `refreshToken` cookie and revoke current session token |
| `POST` | `/api/auth/forgot-password` | Public (rate-limited) | Send password reset email |
| `POST` | `/api/auth/reset-password/:token` | Public (rate-limited) | Reset password and revoke all active refresh tokens |
| `GET` | `/api/auth/me` | `protect` | Get authenticated user profile |
| `PATCH` | `/api/auth/me` | `protect` | Update profile name/metadata |
| `POST` | `/api/auth/profile-picture` | `protect` | Upload profile avatar (`avatar` multipart field) |
| `DELETE` | `/api/auth/profile-picture` | `protect` | Remove profile avatar |
| `POST` | `/api/auth/change-password` | `protect` | Change password (`currentPassword`, `newPassword`) and revoke sessions |

---

## 2. Organizations & Invitations (`/api/organizations`)

| Method | Endpoint | Role Scope | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/organizations` | `protect` | Create organization (caller becomes `owner`) |
| `GET` | `/api/organizations` | `protect` | List organizations where caller is active |
| `GET` | `/api/organizations/:orgId` | All org roles | Get organization details & members |
| `DELETE` | `/api/organizations/:orgId` | `owner` | Delete organization and cascade workspace data |
| `POST` | `/api/organizations/:orgId/invite` | `owner`, `manager` | Invite user by email with org role |
| `GET` | `/api/organizations/:orgId/invites` | `owner`, `manager` | List pending invitations |
| `DELETE` | `/api/organizations/:orgId/invites/:inviteId` | `owner`, `manager` | Revoke pending invitation |
| `GET` | `/api/organizations/invites/:token` | Public | Inspect invitation metadata |
| `POST` | `/api/organizations/invites/:token/accept` | `protect` | Accept invitation (also `/invites/id/:inviteId/accept`) |
| `POST` | `/api/organizations/invites/:token/decline` | `protect` | Decline invitation (also `/invites/id/:inviteId/decline`) |
| `PATCH` | `/api/organizations/:orgId/members/:userId` | `owner`, `manager` | Update member role |
| `DELETE` | `/api/organizations/:orgId/members/:userId` | `owner`, `manager` | Remove member and evict active sockets |

---

## 3. Organization Labels (`/api/organizations/:orgId/labels`)

| Method | Endpoint | Role Scope | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/organizations/:orgId/labels` | All org roles | List organization labels |
| `POST` | `/api/organizations/:orgId/labels` | `owner`, `manager`, `teamlead` | Create color label (`name`, `color`) |
| `PATCH` | `/api/organizations/:orgId/labels/:labelId` | `owner`, `manager`, `teamlead` | Update label name/color |
| `DELETE` | `/api/organizations/:orgId/labels/:labelId` | `owner`, `manager` | Delete label without deleting tasks |

---

## 4. Projects & Members (`/api/projects`)

| Method | Endpoint | Role Scope | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/projects?orgId=...` | All org roles | List accessible projects in organization |
| `POST` | `/api/projects` | `owner`, `manager`, `teamlead` | Create project (`name`, `organizationId`, dates, priority) |
| `GET` | `/api/projects/:projectId` | Project member / `owner` / `manager` | Get project details |
| `PATCH` | `/api/projects/:projectId` | Project admin (`owner`, `manager`, `teamlead`) | Update project details/status/dates |
| `PATCH` | `/api/projects/:projectId/archive` | Project admin | Archive project |
| `PATCH` | `/api/projects/:projectId/restore` | Project admin | Restore archived project |
| `DELETE` | `/api/projects/:projectId` | `owner` | Permanently delete project |
| `POST` | `/api/projects/:projectId/members` | `owner`, `manager` | Add active organization member to project |
| `DELETE` | `/api/projects/:projectId/members/:userId` | `owner`, `manager` | Remove project member (with safe assignment handling) |
| `GET` | `/api/projects/:projectId/report?format=pdf` | `owner`, `manager`, `teamlead` | Generate PDF project report (`application/pdf`) |

---

## 5. Sprints (`/api/projects/:projectId/sprints`)

| Method | Endpoint | Role Scope | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/projects/:projectId/sprints` | Project member | List sprints and progress stats |
| `POST` | `/api/projects/:projectId/sprints` | Project admin | Create sprint (`name`, `goal`, `startDate`, `endDate`) |
| `GET` | `/api/projects/:projectId/sprints/:sprintId` | Project member | Get single sprint details |
| `PATCH` | `/api/projects/:projectId/sprints/:sprintId` | Project admin | Update sprint, start, or complete (handles unfinished tasks) |
| `DELETE` | `/api/projects/:projectId/sprints/:sprintId` | Project admin | Delete non-active sprint |
| `POST` | `/api/projects/:projectId/sprints/:sprintId/tasks` | Project admin | Assign task to sprint |
| `DELETE` | `/api/projects/:projectId/sprints/:sprintId/tasks/:taskId` | Project admin | Remove task from sprint back to backlog |

---

## 6. Tasks & Bugs (`/api/projects/:projectId/tasks` & `/bugs`)

| Method | Endpoint | Role Scope | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/projects/:projectId/tasks` | Project member | List/filter project tasks |
| `POST` | `/api/projects/:projectId/tasks` | Project admin | Create task (`title`, `status`, `priority`, `sprint`, `labels`) |
| `PATCH` | `/api/projects/:projectId/tasks/bulk-status` | `owner`, `manager`, `teamlead`, `developer` | Bulk update Kanban status/order |
| `GET` | `/api/projects/:projectId/tasks/:taskId` | Project member | Get task details |
| `PATCH` | `/api/projects/:projectId/tasks/:taskId` | `owner`, `manager`, `teamlead`, `developer` | Update task fields, status, assignee, sprint, or labels |
| `DELETE` | `/api/projects/:projectId/tasks/:taskId` | Project admin | Delete task |
| `GET` | `/api/projects/:projectId/bugs` | Project member | List project bugs |
| `POST` | `/api/projects/:projectId/bugs` | All project roles | Report bug |
| `GET` | `/api/projects/:projectId/bugs/:bugId` | Project member | Get bug details |
| `PATCH` | `/api/projects/:projectId/bugs/:bugId` | Role-gated (assignee/reporter/admin) | Update bug status or fields |
| `DELETE` | `/api/projects/:projectId/bugs/:bugId` | `owner` | Delete bug |

---

## 7. Comments & Private Attachments (`/api/tasks/:taskId/...`)

| Method | Endpoint | Role Scope | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/tasks/:taskId/comments` | Task project member | List task comments |
| `POST` | `/api/tasks/:taskId/comments` | Task project member | Add comment |
| `DELETE` | `/api/tasks/:taskId/comments/:commentId` | Task project member (author/admin) | Delete task-scoped comment |
| `GET` | `/api/tasks/:taskId/files` | Task project member | List attachments with protected download URLs |
| `POST` | `/api/tasks/:taskId/files` | Task project member | Upload attachment (`file` multipart `<= 10 MB`; `413` if oversized) |
| `GET` | `/api/tasks/:taskId/files/:fileId/download` | Task project member | Redirect (`302`) to 300s expiring signed Cloudinary URL |
| `DELETE` | `/api/tasks/:taskId/files/:fileId` | Task project member (uploader/admin) | Delete attachment from MongoDB and Cloudinary |

---

## 8. Workspace Feeds, Search, Notifications & Health

| Method | Endpoint | Auth / Scope | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/my-tasks?orgId=...` | All org roles | Assigned tasks + server-aggregated due/overdue/completed summary |
| `GET` | `/api/analytics?orgId=...` | All org roles | Organization & project progress analytics |
| `GET` | `/api/activities?orgId=...` | All org roles | Organization audit & activity timeline |
| `GET` | `/api/search?orgId=...&q=...` | All org roles | Authorized global search across projects, tasks, and members |
| `GET` | `/api/notifications` | `protect` | List user notifications (plus `/unread-count`, `PATCH /read-all`, `PATCH /:id/read`, `DELETE /:id`) |
| `GET` | `/api/health` | Public (`noindex`) | API health check (`200 OK`) |

---

## 9. Socket.IO Events

- **Handshake Auth:** `{ auth: { token: "<JWT>", orgId: "<orgId>" } }` — validates JWT signature, expiration, and issuer (`verifyAccessToken`).
- **Client -> Server Rooms:**
  - `join_workspace` / `leave_workspace` (`workspaceId` — requires active org membership)
  - `join_project` / `leave_project` (`projectId` — requires `canAccessProjectRoom`)
  - `join:task` / `leave:task` (`taskId` — requires `canAccessProjectRoom` on parent project)
- **Server -> Client Broadcasts:**
  - `task:updated` (emitted to `task:<taskId>`)
  - `notification:new` (emitted to `user:<userId>`)
