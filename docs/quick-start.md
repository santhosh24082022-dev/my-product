# Quick start: run the app, register users and admins

## URLs (local)

| What | URL |
|---|---|
| Web app | http://localhost:3000 |
| **User register** | http://localhost:3000/register |
| User sign in | http://localhost:3000/login |
| Forgot password | http://localhost:3000/forgot-password |
| **Admin register** | http://localhost:3000/admin/register |
| Admin sign in | http://localhost:3000/admin/login |
| API | http://localhost:8000 |
| API docs (Swagger) | http://localhost:8000/docs |

Sign-up and sign-in always end with a 6-digit code sent by email. With `SMTP_HOST` empty in development, the code is
printed in the API terminal instead. See [email-otp-auth.md](./email-otp-auth.md).

## Run commands

Run each in its own terminal, from the project root.

```bash
# 1. Database (Postgres on :5432), if you use Docker
docker compose -f apps/api/docker-compose.yml up -d

# 2. Apply database migrations (first time, and after pulling new ones)
cd apps/api && .venv/bin/alembic upgrade head

# 3. API on :8000
npm run dev --workspace=api

# 4. Web on :3000
npm run dev --workspace=web
```

Optional:

```bash
# Load sample products and categories
cd apps/api && .venv/bin/python -m scripts.seed_catalog

# After changing API routes or schemas: refresh the OpenAPI file and the TypeScript client
npm run api:generate

# Tests and checks
cd apps/api && .venv/bin/python -m pytest -q
npx turbo run check-types lint
```

If a port is already in use, find the process and stop it:

```bash
lsof -nP -iTCP:8000 -sTCP:LISTEN     # or :3000
kill <PID>
```

## Admin role code (admin sign-up code)

The **Admin register** page asks for an admin code. It is the `ADMIN_SIGNUP_CODE` value in `apps/api/.env`. Without it,
admin sign-up is turned off (403). Choose a long random value and keep it secret.

Create or change it (generates a random one and saves it to `apps/api/.env`):

```bash
cd apps/api
CODE=$(openssl rand -base64 18 | tr -d '/+=')
grep -q '^ADMIN_SIGNUP_CODE=' .env \
  && sed -i.bak "s|^ADMIN_SIGNUP_CODE=.*|ADMIN_SIGNUP_CODE=$CODE|" .env && rm -f .env.bak \
  || echo "ADMIN_SIGNUP_CODE=$CODE" >> .env
echo "Admin code: $CODE"
```

Restart the API afterwards so it picks up the new value, then enter that code on `/admin/register`.

## Create an admin from the command line (no sign-up page)

```bash
cd apps/api && .venv/bin/python -m scripts.create_admin you@gmail.com "Your Name"   # prompts for the password
```

Run it again for the same email to reset that admin's password (it also clears any lockout).

## Roles

- `user`: customers, created from `/register`.
- `admin`: created from `/admin/register` (needs the admin code) or with `scripts.create_admin`.

## IDs

Every table uses random UUIDs as its primary key (and for every foreign key), never sequential numbers. Orders are
shown to people by the first 8 characters of their id (for example `#A1B2C3D4`); the admin order search accepts that
short form. Lists that used to rely on id order (newest first) sort by `created_at`.
