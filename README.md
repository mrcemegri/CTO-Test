# AI Telephone Backend Scaffold

Backend foundation for the AI Telephone SaaS, built with Node.js, TypeScript, Express, and Prisma on PostgreSQL. The scaffold includes linting, testing, Docker support, multi-tenant data models, authentication, and stubbed product endpoints so the platform can evolve quickly.

## Tech stack

- **Node.js + Express 5** for the HTTP API
- **TypeScript** with ESLint + Jest for type safety and quality
- **Prisma ORM** targeting **PostgreSQL**
- **JWT authentication** with bcrypt-based password hashing
- **Docker Compose** for a reproducible API + database environment

## Getting started

### 1. Install prerequisites

- Node.js 20+
- npm 10+
- Docker + Docker Compose (optional but recommended for local DB)

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file from the template and update values as needed:

```bash
cp .env.example .env
```

Required values:

- `DATABASE_URL` – PostgreSQL connection string (Docker compose defaults to `postgresql://postgres:postgres@db:5432/ai_telephone?schema=public`)
- `JWT_SECRET` – random string for signing tokens
- `BCRYPT_SALT_ROUNDS` – optional, defaults to 10
- `TWILIO_*` / `OPENAI_API_KEY` – optional placeholders, wired into the config helpers

### 4. Apply database migrations

Run Prisma migrations to create the multi-tenant schema:

```bash
npm run prisma:migrate
```

> The included migration creates Tenant, User, Subscription, Call, and TokenLedger tables plus supporting enums.

### 5. Run the API locally

```bash
npm run dev
```

The API starts on [http://localhost:3000](http://localhost:3000) by default. Use `npm run build && npm start` for a production build.

### 6. Optional: run with Docker Compose

```bash
docker-compose up --build
```

This starts both the API and PostgreSQL containers. The API source directory is mounted for live reload via `ts-node-dev`.

## Project scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Start the API in watch mode (ts-node-dev). |
| `npm run build` | Compile TypeScript into `dist/`. |
| `npm start` | Run the compiled server. |
| `npm run lint` | Execute ESLint on the TypeScript sources. |
| `npm test` | Run the Jest test suite. |
| `npm run prisma:migrate` | Apply the latest Prisma migrations in dev. |
| `npm run prisma:generate` | Regenerate the Prisma client. |

## API surface

The scaffold ships with working authentication and protected routes plus stubs for future product areas.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Health probe used by Docker/ops. |
| `POST` | `/auth/register` | Create a tenant + owner user, returns JWT. |
| `POST` | `/auth/login` | Login existing tenant user (tenant slug + credentials). |
| `GET` | `/auth/me` | Protected route that echoes the authenticated user + tenant. |
| `GET` | `/calls` | Tenant-scoped call list (stubbed data pipeline). |
| `POST` | `/calls` | Stub endpoint to request a new outbound call. |
| `GET` | `/analytics/summary` | Aggregated metrics for the tenant. |
| `GET`/`PUT` | `/settings` | Read or update tenant-level settings (name/slug). |

Authentication uses Bearer tokens (`Authorization: Bearer <token>`). The middleware validates JWTs, loads the user/tenant from Prisma, and injects them into the request context for tenant-aware operations.

## Twilio + OpenAI wiring

The project exposes helpers under `src/integrations` that surface Twilio and OpenAI credentials (and mark whether they are fully configured). Business logic can import these helpers to avoid duplicating env parsing logic. Actual telephony + LLM flows are intentionally stubbed until later milestones.

## Testing & quality

- Jest validates the JWT helper as a basic sanity check and exercises the environment bootstrap.
- ESLint is configured with the TypeScript plugin + Prettier compatibility to enforce a consistent style.

## Repository layout

```
├── docker-compose.yml        # API + Postgres for local dev
├── prisma
│   ├── schema.prisma         # Prisma data model
│   └── migrations            # Checked-in SQL migration
├── src
│   ├── app.ts                # Express app wiring
│   ├── server.ts             # HTTP server bootstrap
│   ├── config                # Environment helpers
│   ├── integrations          # Twilio/OpenAI config surfaces
│   ├── lib                   # Prisma client, JWT helpers
│   ├── middleware            # Auth + error handlers
│   ├── routes                # Express routers
│   ├── services              # Domain/business logic
│   └── tests                 # Jest tests
└── README.md
```

You now have a production-ready starting point for the AI telephone SaaS backend. Extend the Prisma schema, services, and routes as new capabilities are prioritized.
