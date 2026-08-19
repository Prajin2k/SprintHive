---
kind: configuration_system
name: Environment-Based Configuration via dotenv (Backend) and Vite Build Config (Client)
category: configuration_system
scope:
    - '**'
source_files:
    - backend/server.js
    - backend/.env
    - backend/.env.example
    - backend/config/db.js
    - client/vite.config.js
    - client/src/services/api.js
---

## Overview

The Sprint Hive monorepo uses a simple, environment-variable-driven configuration system. There is no centralized config loader or feature-flag framework; instead, runtime values are read directly from `process.env` at startup using the `dotenv` package on the backend, while the client relies on Vite's build-time configuration.

## Backend Configuration

- **Loading mechanism**: `backend/server.js` calls `require('dotenv').config()` at the top of the file, which loads variables from `.env` into `process.env`. A template `.env.example` documents every required variable with comments explaining each option.
- **Configuration files**:
  - `backend/.env` — active environment variables for local development.
  - `backend/.env.example` — canonical reference of all supported variables, including email providers (Mailtrap vs Gmail), Cloudinary storage, JWT secrets, and client URL.
- **Variables consumed**:
  - `PORT`, `NODE_ENV` — server port and environment mode.
  - `MONGO_URI` — passed to `mongoose.connect()` in `backend/config/db.js`; connection failure exits the process (`process.exit(1)`).
  - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` — used by auth utilities.
  - `CLIENT_URL` — used as the Socket.io CORS origin and Express CORS origin fallback.
  - `EMAIL_*` — Nodemailer SMTP settings consumed by `services/email.service.js`.
  - `CLOUDINARY_*` — optional cloud storage; when unset the upload service falls back to local `/uploads`.
- **Runtime behavior driven by env**:
  - `NODE_ENV === 'development'` enables Morgan dev logging and includes stack traces in error responses.
  - The health endpoint (`/api/health`) echoes `process.env.NODE_ENV`.
  - Socket.io CORS defaults to `http://localhost:5173` when `CLIENT_URL` is absent.

## Client Configuration

- **Build-time config**: `client/vite.config.js` defines path aliases (`@components`, `@pages`, `@services`, etc.), the dev server port (`5173`), and a proxy that forwards `/api` and `/uploads` requests to `http://localhost:5000`. This is the only place where client-side runtime behavior is configured.
- **API base URL**: `client/src/services/api.js` hardcodes `baseURL: '/api'`, relying on the Vite dev proxy rather than an environment variable. No `VITE_` prefixed variables are referenced anywhere in the client source.
- **No client `.env`**: The repository does not include a `.env` or `.env.example` under `client/`, confirming that the frontend does not consume environment variables at runtime.

## Architecture & Conventions

- **Single source of truth per module**: Each subsystem reads its own variables directly from `process.env` at the point of use (e.g., `db.js` reads `MONGO_URI`, `server.js` reads `CLIENT_URL`, `PORT`). There is no shared config object or typed schema.
- **Defaults + fallbacks**: Where appropriate, code provides sensible defaults (e.g., `CLIENT_URL || 'http://localhost:5173'`, `PORT || 5000`, Cloudinary optional). Missing required values like `MONGO_URI` cause startup failure.
- **Secrets are plain env vars**: JWT secrets and email credentials are stored as plaintext environment variables in `.env`; there is no secret manager, encrypted store, or separate secrets file convention beyond the standard `.env` pattern.
- **No feature flags**: Feature toggles are not implemented; behavior differences are gated solely by `NODE_ENV`.

## Constraints & Rules Observed

- All backend configuration must be supplied via environment variables loaded through `dotenv`; no other config format (YAML, JSON, TOML) is used.
- Required variables (notably `MONGO_URI`, `JWT_*_SECRET`, `CLIENT_URL`) must be present — missing DB URI causes `process.exit(1)` during startup.
- `NODE_ENV` controls both logging verbosity and whether stack traces are included in error responses.
- The client API always targets `/api` relative to the running page, depending on the Vite dev proxy to reach the backend on port 5000.