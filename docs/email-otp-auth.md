# Sign-in and sign-up: email + password, then an emailed one-time code

Admins and customers use the same flow. No session exists until the emailed code is verified.

```
POST /auth/login     {email, password}        -> 200 ChallengeOut, emails a code, sets httpOnly `otp_challenge` cookie
POST /auth/register  {full_name, email, password} -> 202 ChallengeOut, emails a code (no account yet)
POST /auth/otp/verify {code}                  -> 200 UserOut, sets access + refresh cookies
POST /auth/otp/resend                         -> 200 ChallengeOut, emails a new code
```

`ChallengeOut` carries `expires_in`, `resend_in` and `resends_left` (seconds / count) so the UI only displays what the server decided.

## Rules (all enforced on the server, see `app/api/v1/auth.py`)

| Rule | Setting (env) | Default |
|---|---|---|
| Code length | `OTP_LENGTH` (also `OTP_LENGTH` in `packages/config`) | 6 |
| Code lifetime | `OTP_EXPIRY_MINUTES` | 5 |
| Resend cooldown | `OTP_RESEND_COOLDOWN_SECONDS` | 30 |
| Resends per attempt | `OTP_MAX_RESENDS` | 3 |
| Wrong codes per code | `OTP_MAX_ATTEMPTS` | 5 (then the code is burned) |
| Whole attempt | `CHALLENGE_MINUTES` | 15 |
| Wrong passwords / burned codes before lockout | `MAX_FAILED_ATTEMPTS` / `LOCKOUT_MINUTES` | 5 / 15 min |

- Codes are random (`secrets`), stored only as a keyed HMAC bound to the attempt, compared in constant time, and single use (claimed with an atomic `UPDATE ... WHERE used_at IS NULL`).
- Starting again voids any earlier unused code for that email. A resend replaces the previous code.
- Wrong password and unknown email return the same error, with the same bcrypt work.
- Sign-up stores the bcrypt hash and name on the challenge; the `users` row is created only after the code is verified.
- Passwords: 8-72 characters, at least one letter and one number (bcrypt, 72-byte limit).
- If the email can't be sent the request fails with 503 and nothing is stored.

## Sending email (SMTP)

Set in `apps/api/.env` (see `.env.example`). For Gmail turn on 2-Step Verification and create an **App Password**; use it as `SMTP_PASSWORD`.

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=you@gmail.com
SMTP_PASSWORD=your-16-char-app-password
SMTP_FROM=you@gmail.com
```

With `SMTP_HOST` empty and `ENVIRONMENT` not `production`, the code is written to the API log instead of emailed (development only). In production, missing SMTP makes sign-in fail with 503 rather than log codes.

## Creating an admin

```bash
cd apps/api && .venv/bin/python -m scripts.create_admin you@gmail.com "Your Name"   # prompts for the password
```

Run it again to reset that admin's password (it also clears any lockout). Existing phone-only customers have no password and can't sign in; they can register with their email.

## Forgot password

1. `POST /auth/password/forgot {email}` emails a code (purpose `reset`) and sets the usual `otp_challenge` cookie.
   The answer is identical for unknown or deactivated emails (same shape and cookie, no email sent, no code works), so
   the endpoint can't be used to find out who has an account.
2. `POST /auth/password/reset {code, new_password}` checks the code with the same rules as sign-in (expiry, 5 attempts,
   single use) and sets the new password. It also revokes every refresh token (all devices are signed out), clears any
   lockout, and does **not** sign the user in: they sign in normally afterwards (password, then a code).
3. Resend uses the shared `POST /auth/otp/resend` (same cooldown and cap).

A reset code can't be used at `/auth/otp/verify`, and a sign-in code can't be used to reset. Web: `/forgot-password`,
linked from the sign-in form (customers and admins alike).

## Web

`/login`, `/register` and `/admin/login` share `features/auth` (`use-email-otp.ts` is the code step). Admin pages and the dashboard stay behind the role check in `proxy.ts` and the API.
