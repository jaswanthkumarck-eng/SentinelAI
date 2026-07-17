# SentinelAI — Phase 2 Documentation
## Auth, RBAC & Tenant Middleware

This document outlines the design, implementation, and verification details of **Phase 2** for the SentinelAI platform. It establishes the secure JWT-based identity, role-based access control (RBAC), multi-tenant isolation, and automated database auditing loops.

---

## 1. Directory Structure

The following directories, routes, and middlewares have been successfully instantiated:

```
/
├── server.ts                       # Unified full-stack Express + Vite server entry point
├── server/
│   └── src/
│       ├── db/
│       │   └── client.ts           # Thread-safe backend Prisma client connection pool
│       ├── middleware/
│       │   ├── authenticate.ts     # JWT request authentication & validation middleware
│       │   ├── rbac.ts             # Role-based access control (RBAC) handler
│       │   ├── tenantScope.ts      # Automated plantId tenant-isolation builder
│       │   └── auditLog.ts         # Mutating request database auto-auditer
│       └── routes/
│           ├── auth.ts             # REST API for login, token refresh, logout, and self profile
│           └── users.ts            # REST API for user creation, list, update, and deactivation
├── src/
│   ├── lib/
│   │   └── authContext.tsx         # Client-side react hook managing session storage & state
│   └── pages/
│       └── Login/
│           └── Login.tsx           # Glassmorphism command-center console style login layout
└── package.json                    # Full-stack run (tsx), build (esbuild), and start scripts
```

---

## 2. Dependencies & Authentication Setup

To power secure encryption and signing:
- **`jsonwebtoken` & `@types/jsonwebtoken`**: Signed state-free JSON Web Tokens.
- **`bcryptjs` & `@types/bcryptjs`**: Strong security password hashing (with native node fallback support for seed placeholders).

### 2.1. JWT Strategy
- **Access Token**: JWT signed using `JWT_SECRET`, containing `id`, `email`, `role`, `plantId`, and `fullName` with a 24-hour expiration window.
- **Refresh Token**: JWT signed using `JWT_REFRESH_SECRET`, containing `id` and `version`.
- **Token Revocation**: Validates the `refreshTokenVersion` column in the Database against the token version payload. Incrementing this field (on Logout, Password Reset, or Deactivation) invalidates all existing active sessions immediately.

---

## 3. Server Middlewares & Scoping

1. **`authenticate`**:
   Extracts `Authorization: Bearer <token>` headers, verifies the signature, and mounts the validated payload onto `req.user`.

2. **`authorize`**:
   Accepts an array of permitted roles (e.g., `['ADMIN', 'EHS_MANAGER']`). Returns a forbidden `403` status if `req.user.role` does not match.

3. **`tenantScope`**:
   Injects an automated multi-tenant scope builder `req.tenantWhere(queryFilters)` which appends the user's secure `plantId` to any Prisma query, completely preventing data cross-leakage.

4. **`auditLogger`**:
   Automatically intercepts successful (2xx status codes) modifying methods (`POST`, `PUT`, `PATCH`, `DELETE`). It extracts the mutated entities and writes an append-only transaction entry to the `AuditLog` database table.

---

## 4. API Endpoint Mappings (`/v1`)

### 4.1. Auth Router (`/v1/auth`)
- `POST /login` — Public. Returns an access token, refresh token, and user session profile.
- `POST /refresh` — Public. Refreshes the active access token and returns a new rotating refresh token.
- `POST /logout` — Authenticated. Revokes current user refresh tokens by incrementing their version.
- `GET /me` — Authenticated. Returns details of the currently logged-in user.

### 4.2. Users Router (`/v1/users`)
- `GET /` — Gated (ADMIN, EHS_MANAGER). Lists facility-scoped users.
- `POST /` — Gated (ADMIN). Registers a new user.
- `GET /:userId` — Gated (ADMIN, or Self). Returns a user's details.
- `PATCH /:userId` — Gated (ADMIN). Updates user details.
- `POST /:userId/deactivate` — Gated (ADMIN). Soft-deactivates the user.
- `POST /:userId/reset-password` — Gated (ADMIN, or Self). Resets the password and revokes all active sessions.

---

## 5. Verification

- **Linter Status**: Checked and verified with zero compilation warnings:
  ```bash
  npm run lint
  # Result: Linting completed successfully with 0 errors.
  ```
- **Typecheck & Production Build**: Successfully compiled by bundling backend files to `dist/server.cjs` and building React static assets to `dist/`:
  ```bash
  npm run build
  # Result: Build succeeded.
  ```
