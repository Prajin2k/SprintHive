---
kind: error_handling
name: Express Backend Error Handling with AppError, asyncHandler, and Global Error Middleware
category: error_handling
scope:
    - '**'
source_files:
    - backend/utils/AppError.js
    - backend/utils/asyncHandler.js
    - backend/server.js
    - backend/middlewares/auth.middleware.js
    - backend/middlewares/rbac.middleware.js
    - backend/middlewares/validate.middleware.js
    - backend/controllers/auth.controller.js
    - client/src/store/axiosSetup.js
    - client/src/services/api.js
---

## System Overview

The Sprint Hive backend uses a consistent, layered error-handling architecture built around three core primitives: a custom `AppError` class, an `asyncHandler` wrapper for async Express handlers, and a single global error-handling middleware. The client (React/Vite) handles HTTP errors via Axios interceptors that implement automatic token refresh on 401 responses.

## Core Components

### Custom Error Class (`backend/utils/AppError.js`)
- Extends native `Error` to attach `statusCode`, optional machine-readable `errorCode`, and an `isOperational = true` flag distinguishing expected application errors from unexpected crashes.
- Uses `Error.captureStackTrace` to preserve stack traces in development.
- Designed to be thrown directly from controllers/middlewares; never caught locally — propagated to the global handler.

### Async Handler Wrapper (`backend/utils/asyncHandler.js`)
- Wraps async route handlers so any thrown/rejected promise is automatically passed to `next(err)`.
- Eliminates repetitive try/catch blocks in every controller function.
- Used consistently across all controllers and middlewares (e.g., `auth.controller.js`, `rbac.middleware.js`).

### Global Error Middleware (`backend/server.js`)
- Single `(err, req, res, next)` middleware at the bottom of the middleware chain.
- Extracts `statusCode` (defaults to 500) and `message` from the error object.
- Logs only server errors (status ≥ 500); suppresses noisy logs for expected auth failures (401).
- In development, includes full `stack`; in production, omits stack traces to avoid leaking internals.
- Always returns `{ success: false, message }` plus optional `errorCode`.

### Validation Error Handling (`backend/middlewares/validate.middleware.js`)
- Uses `express-validator`'s `validationResult` to collect field-level validation errors.
- Short-circuits with a 422 JSON response containing an `errors` array of `{ field, message }` objects.
- Placed after validation chains in route definitions.

### Authentication & RBAC Errors (`backend/middlewares/auth.middleware.js`, `backend/middlewares/rbac.middleware.js`)
- `protect` middleware throws `AppError(401)` for missing/expired/invalid tokens, with distinct messages for expired vs invalid access tokens.
- `restrictTo` and RBAC middlewares (`requireOrgRole`, `requireProjectRole`, `requireTaskRole`, `requireMinOrgRole`) throw `AppError(403)` with role-hierarchy-aware messages.
- Role hierarchy defined as `['tester', 'developer', 'teamlead', 'manager', 'owner']`.

### Controller Error Patterns (`backend/controllers/auth.controller.js`)
- All handlers are wrapped with `asyncHandler`.
- Business-rule violations throw `AppError` with appropriate status codes:
  - 409 for duplicate email registration
  - 400 for invalid/expired verification or reset tokens
  - 401 for wrong password, missing refresh token, reuse detection
  - 403 for unverified account, deactivated account, insufficient role
  - 404 for user not found
- Some operations use generic responses to prevent enumeration (e.g., forgot password, resend verification return the same message regardless of whether the email exists).

### Client-Side Error Handling (`client/src/store/axiosSetup.js`)
- Axios instance created in `client/src/services/api.js` with `withCredentials: true` to send httpOnly refresh cookies.
- Request interceptor attaches Bearer token from Redux state.
- Response interceptor implements single-flight refresh: on 401, calls `/api/auth/refresh` once, retries the original request with new token, clears auth and redirects to `/login` if refresh fails.
- Guards against redirect loops and cascading redirects when many requests fail simultaneously.

## Architecture & Conventions

1. **Throw, don't catch**: Controllers and middlewares throw `AppError` rather than returning error responses directly. Errors flow through `asyncHandler` → `next(err)` → global handler.
2. **Structured error payloads**: Every error response follows `{ success: false, message, ...optional errorCode }`. Success responses follow `{ success: true, message, ...data }`.
3. **Machine-readable error codes**: Optional `errorCode` field (e.g., `EMAIL_NOT_VERIFIED`) enables frontend branching without parsing human-readable messages.
4. **Environment-aware logging**: Stack traces only in development; production logs minimal messages to avoid leaking sensitive data.
5. **Validation separation**: Input validation errors are handled by a dedicated middleware, separate from business logic errors.
6. **Rate limiting errors**: Handled by `express-rate-limit` with custom JSON messages, applied globally on `/api` and more strictly on auth routes.
7. **404 handling**: A catch-all `app.use((req, res) => ...)` middleware returns a structured 404 JSON response before the error handler.
8. **Cron/background job isolation**: Cron jobs wrap individual operations in try/catch and log failures with `console.error` rather than propagating to the HTTP error pipeline.

## Key Files

- `backend/utils/AppError.js` — Custom error class
- `backend/utils/asyncHandler.js` — Async error propagation wrapper
- `backend/server.js` — Global error middleware, 404 handler, rate limiters
- `backend/middlewares/auth.middleware.js` — Auth error handling
- `backend/middlewares/rbac.middleware.js` — RBAC error handling
- `backend/middlewares/validate.middleware.js` — Validation error handling
- `backend/controllers/auth.controller.js` — Example controller using AppError throughout
- `client/src/store/axiosSetup.js` — Client-side 401 retry and redirect logic
- `client/src/services/api.js` — Axios base configuration