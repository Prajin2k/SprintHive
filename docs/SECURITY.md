# SprintHive — Security Architecture & Hardening

> SprintHive enforces server-side authentication, tenant isolation, role-based access control, and private cloud storage across every REST endpoint and Socket.IO channel. No software system is guaranteed vulnerability-free; this document details implemented controls and verified regression coverage.

---

## 1. Authentication & Session Architecture

```mermaid
sequenceDiagram
  participant C as "React Client (Axios)"
  participant S as "Express Auth API"
  participant DB as "MongoDB Atlas"

  C->>S: POST /api/auth/login (email, password)
  S->>DB: Verify bcrypt hash & email verification status
  S-->>C: 200 JSON { accessToken (15m) } + Set-Cookie: refreshToken (HttpOnly, Secure, SameSite)

  C->>S: GET /api/... (Authorization: Bearer accessToken)
  S-->>C: 401 Unauthorized (when accessToken expired)

  C->>S: POST /api/auth/refresh (with HttpOnly refreshToken cookie)
  S->>DB: Verify refreshToken hash & check reuse
  S->>DB: Rotate: invalidate old token, store new token hash
  S-->>C: 200 JSON { accessToken } + Set-Cookie: new refreshToken
```

- **Password Hashing:** `bcryptjs` with strong salt rounds; password changes revoke all active refresh tokens across devices.
- **Short-Lived Access Tokens & Issuer Validation:** JWT access tokens (`JWT_ACCESS_EXPIRES_IN=15m`) are verified for signature, expiration, and issuer (`verifyAccessToken`).
- **Refresh Token Rotation & Reuse Detection:** Refresh tokens (`7d`) are stored hashed in MongoDB and rotated on each `/api/auth/refresh` call. Presenting an already-rotated token triggers reuse detection and clears stored refresh tokens for that user.
- **Cross-Origin Cookie Policy:** Uses `HttpOnly`, `Secure` (in production / `SameSite=None`), and configurable `COOKIE_SAME_SITE` (`lax` for same-origin/same-site domains; `none` for separate Vercel/Render origins).

---

## 2. Role-Based Access Control (RBAC)

Roles are stored **per organization** in `OrganizationMember.role` (not globally on `User`), checked server-side by `requireOrgRole`, `requireProjectRole`, and `requireTaskRole`. Frontend UI visibility never replaces backend enforcement.

| Capability | `owner` | `manager` | `teamlead` | `developer` | `tester` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Delete organization | Yes | No | No | No | No |
| Invite / remove org members & change roles | Yes | Yes | No | No | No |
| Manage organization labels (delete) | Yes | Yes | No | No | No |
| Create / edit organization labels | Yes | Yes | Yes | No | No |
| Create / edit / archive / restore projects | Yes | Yes | Yes | No | No |
| Delete projects | Yes | No | No | No | No |
| Add / remove project members | Yes | Yes | No | No | No |
| Export project PDF reports | Yes | Yes | Yes | No | No |
| Create / edit / delete sprints | Yes | Yes | Yes | No | No |
| Create / delete tasks | Yes | Yes | Yes | No | No |
| Update tasks / move Kanban cards | Yes | Yes | Yes | Yes (assigned/member) | No |
| Report bugs | Yes | Yes | Yes | Yes | Yes |
| Update bug status / details | Yes | Yes | Yes | Assigned only | Own report / verify |
| Delete bugs | Yes | No | No | No | No |
| Comments & task attachments (project members) | Yes | Yes | Yes | Yes | Yes |
| View org analytics & activity | Yes | Yes | Yes | Yes | Yes |

- **Project Membership Isolation:** `owner` and `manager` have organization-wide project access; `teamlead`, `developer`, and `tester` must be explicit members of `project.members` (`mustBeProjectMember: true`) to access or modify a project, its tasks, sprints, bugs, comments, or attachments.

---

## 3. Secure Private Attachment Architecture

```mermaid
sequenceDiagram
  participant U as "Authorized Project Member"
  participant API as "Express File Controller + Multer"
  participant CLD as "Cloudinary (type: authenticated)"

  U->>API: POST /api/tasks/:taskId/files (multipart <= 10 MB)
  API->>API: Validate JWT + Task/Project Membership + MIME Type
  API->>CLD: Upload with type="authenticated" & resource_type ("image" | "raw")
  API->>API: Unlink temp file in finally{} & save File metadata
  API-->>U: 201 Created { url: "/api/tasks/:taskId/files/:fileId/download" }

  U->>API: GET /api/tasks/:taskId/files/:fileId/download
  API->>API: Verify JWT + Task/Project/Org Ownership
  API->>CLD: Generate private_download_url (expires_at = now + 300s)
  API-->>U: 302 Redirect to time-limited signed Cloudinary URL
```

- **No Public Static Attachment Access:** `/uploads/:filename` serves **only** `avatar-*` files with `path.basename()` traversal protection and `X-Content-Type-Options: nosniff`; private task attachments return `403` on `/uploads`.
- **No Ephemeral Disk Fallback in Production:** When `NODE_ENV=production`, `uploadFile()` refuses local disk fallback and returns `503` if Cloudinary is not configured.
- **Enforced URL Expiration:** `getSignedDownloadUrl()` uses `cloudinary.utils.private_download_url()` with a 300-second `expires_at` timestamp (returning `401` after expiration).
- **Oversized & Disallowed Files:** Multer enforces a `10 MB` limit (returning **`413 Payload Too Large`**) and allowlisted MIME types (`400 Bad Request`).
- *Note:* Signed URLs grant temporary bearer access for their 300-second validity window if shared externally during that window.

---

## 4. Security Hardening & Vulnerability Remediation Summary

- **Task-Scoped IDOR Remediation:** Fixed comment and file endpoints so every read, download, and delete verifies `:taskId` -> `Project` -> `Organization` ownership rather than trusting client-supplied resource IDs alone.
- **Socket.IO Hardening:** Removed JWT issuer bypass fallbacks, aligned membership lookups with `OrganizationMember`, enforced `canAccessProjectRoom()`, and implemented socket room eviction on member removal.
- **HTTP Hardening:** Strict CORS allowlist (`corsOriginCheck`) returning `403` for unauthorized origins, `helmet`, tiered `express-rate-limit` (`500` req/15m on `/api`, `20` req/15m on auth endpoints), `express-validator` ID/input validation, and `X-Robots-Tag: noindex, nofollow` on `/api`, `/uploads`, and private frontend routes.
