---
kind: logging_system
name: Console + Morgan HTTP Access Logging (No Structured Logger)
category: logging_system
scope:
    - '**'
source_files:
    - backend/server.js
    - backend/config/db.js
    - backend/controllers/auth.controller.js
    - backend/controllers/comment.controller.js
    - backend/controllers/file.controller.js
    - backend/controllers/organization.controller.js
    - backend/scripts/wipeDatabase.js
    - backend/package.json
---

## What system/approach is used

The Sprint Hive backend uses a minimal, ad-hoc logging approach with no dedicated structured logging library:

- **HTTP access logs**: `morgan` middleware (`morgan('dev')`) is registered in `backend/server.js` and only enabled when `process.env.NODE_ENV === 'development'`. It emits human-readable request lines to stdout.
- **Application logs**: Every other log line is produced via Node's built-in `console.log`, `console.warn`, and `console.error` calls scattered throughout controllers, services, scripts, and the server entry point. There is no centralized logger module, no log-level abstraction, and no structured JSON output.
- **Frontend**: The React client does not define any logging; it relies on browser developer tools and standard console APIs.

## Key files and packages

- `backend/server.js` — registers `morgan` for development-only HTTP access logging; contains global error handler that prints server errors via `console.error`; startup banner printed via `console.log`.
- `backend/config/db.js` — prints MongoDB connection status and reconnection attempts using `console.log`/`console.error`/`console.warn`.
- `backend/controllers/*.js` — emit operational warnings/errors (e.g., email send failures, token reuse detection, cloudinary fallback) via `console.warn`/`console.error`.
- `backend/scripts/wipeDatabase.js` — CLI-style progress reporting via `console.log`/`console.error`.
- `backend/package.json` — declares `morgan: ^1.10.0` as the only logging-related dependency.

## Architecture and conventions

- **Environment-gated HTTP logging**: `morgan` is wrapped in an `if (process.env.NODE_ENV === 'development')` block so production builds emit no access logs by default.
- **Error handling convention**: The global Express error handler distinguishes between expected client errors (<500) and unexpected server errors (>=500). Only >=500 errors are logged; in development the full error object is printed, while production logs a sanitized message without stack traces.
- **Structured fields**: None. All logs are plain text strings concatenated with template literals or string interpolation.
- **Log levels**: No formal levels exist. Developers use `console.log` for informational output, `console.warn` for recoverable issues (e.g., cloudinary upload fallback), and `console.error` for failures (DB errors, email failures, cron job errors).
- **Socket.io / real-time events**: No explicit logging around socket connections or events beyond what may be emitted by Socket.io itself.

## Conventions and constraints

Observed conventions (descriptive):
- HTTP request/response traffic is logged only in development via `morgan('dev')`.
- Startup information (port, environment, health endpoint URL) is printed once at process start.
- Database lifecycle events (connect, disconnect, reconnect, initial failure) are reported through `console.*`.
- Operational anomalies (email delivery failures, token reuse, file upload fallbacks) are surfaced via `console.warn`.
- Unexpected server errors (status >=500) are captured centrally and logged; sensitive details (stack traces) are suppressed in production.

Constraints enforced by code:
- Production builds do not include HTTP access logs because `morgan` is conditionally mounted based on `NODE_ENV`.
- Production error responses omit stack traces; stacks are included only when `process.env.NODE_ENV === 'development'`.
- No structured logging format, log rotation, or external sink (file, syslog, APM) is configured — all output goes to stdout/stderr.