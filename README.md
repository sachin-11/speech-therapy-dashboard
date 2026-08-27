# Speech Therapy Dashboard

A dashboard for speech therapists to manage patients, therapy sessions, exercises, and progress analytics.

## Structure

```
speech-therapy-dashboard/
├── backend/    # NestJS API (Prisma + PostgreSQL, Redis)
└── frontend/   # React app (planned)
```

## Backend

**Stack:** NestJS 11, Prisma ORM 7 (driver adapters, `@prisma/adapter-pg`), PostgreSQL, Redis, Passport + JWT.

### Local setup

1. Start Postgres + Redis:
   ```bash
   cd backend
   docker compose up -d
   ```
2. Copy env file and adjust secrets:
   ```bash
   cp .env.example .env
   ```
3. Install dependencies and generate the Prisma client:
   ```bash
   npm install
   npx prisma generate
   npx prisma db push
   ```
4. Run the API:
   ```bash
   npm run start:dev
   ```
   API is served under `http://localhost:3000/api`.

### Data model (`backend/prisma/schema.prisma`)

`User` (with `Role`: `ADMIN` / `THERAPIST` / `PATIENT`), `Patient`, `SpeechSession`, `Exercise`, `SessionExercise`, `Notification`.

### Auth module (`backend/src/auth`)

- `POST /api/auth/signup` — creates a user, hashes password with bcrypt.
- `POST /api/auth/login` — verifies credentials.
- `POST /api/auth/refresh` — rotates access + refresh tokens (refresh token verified against a bcrypt hash stored on the user, so it can be revoked).
- `POST /api/auth/logout` — clears the stored refresh token hash.
- Access tokens expire in 15m, refresh tokens in 7d (separate secrets — `JWT_SECRET` / `JWT_REFRESH_SECRET`).
- `@Roles(Role.ADMIN, ...)` + `RolesGuard` restrict routes by role; apply after `JwtAuthGuard` so `req.user` is populated first.
- `@GetUser()` param decorator reads the authenticated user (or one field, e.g. `@GetUser('sub')`) off the request.

### Other modules

`patients`, `sessions`, `exercises`, `notifications`, `analytics`, `admin` are scaffolded (module/controller/service) but not yet implemented.

## Frontend

Not started yet.

## Status

- [x] Backend scaffold (NestJS)
- [x] Prisma schema + local Postgres/Redis via Docker
- [x] Auth module (signup/login/refresh/logout, JWT strategies, RolesGuard)
- [ ] Patients / Sessions / Exercises / Notifications / Analytics / Admin business logic
- [ ] Frontend (React + Zustand + React Hook Form/Zod + protected routes)
