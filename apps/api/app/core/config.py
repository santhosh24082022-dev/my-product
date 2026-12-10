from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: str = "development"  # "production" requires SMTP (codes are never logged)
    database_url: str = "postgresql+psycopg://myproduct:myproduct@localhost:5432/myproduct"
    secret_key: str = "dev-secret-change-me"
    export_openapi: bool = False  # set by the dev script
    cors_origins: List[str] = ["http://localhost:3000"]

    # App sessions (our own JWTs, issued once the emailed code is verified)
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 30
    refresh_reuse_grace_seconds: int = 10  # tolerate two tabs refreshing at once
    access_cookie_name: str = "access_token"
    refresh_cookie_name: str = "refresh_token"
    cookie_secure: bool = False  # set True behind HTTPS in production

    # Sign-in is email + password, then a one-time code emailed to that address (generated and checked by us).
    otp_length: int = 6
    otp_expiry_minutes: int = 5  # how long an emailed code stays valid
    otp_resend_cooldown_seconds: int = 30
    otp_max_resends: int = 3  # per sign-in attempt
    otp_max_attempts: int = 5  # wrong codes allowed per emailed code
    challenge_minutes: int = 15  # total time allowed to finish one sign-in after the password step
    challenge_cookie_name: str = "otp_challenge"
    max_failed_attempts: int = 5  # wrong passwords / exhausted codes before the account is locked
    lockout_minutes: int = 15

    # Secret needed to create an admin account at /admin/register. Empty = that page is disabled.
    admin_signup_code: str = ""

    # Outgoing email (SMTP). Gmail: smtp.gmail.com, port 587, your address + an App Password.
    # Without smtp_host the code is written to the API log instead (development only).
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = ""  # defaults to smtp_user
    smtp_starttls: bool = True
    app_name: str = "Shopline"

    auth_rate_limit_per_minute: int = 20  # per IP, on the sign-in/registration/refresh endpoints

    # Checkout. Amounts are minor units (paise). Stripe is optional: without keys only cash on delivery is offered.
    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    web_url: str = "http://localhost:3000"  # where Stripe sends the customer back to (set to your site's origin)
    currency: str = "INR"
    shipping_flat: int = 4900
    free_shipping_above: int = 99900  # subtotal at/above which shipping is free (0 disables)
    max_cart_quantity: int = 10  # per product

    upload_dir: str = "uploads"  # relative to apps/api; served at /uploads
    max_upload_mb: int = 5


settings = Settings()
