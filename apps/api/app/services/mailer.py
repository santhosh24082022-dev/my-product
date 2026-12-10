"""Outgoing email. Used for the sign-in / sign-up one-time codes."""
import logging
import smtplib
import ssl
from email.message import EmailMessage

from fastapi import HTTPException

from app.core.config import settings

log = logging.getLogger("uvicorn.error")


def _deliver(msg: EmailMessage) -> None:
    ctx = ssl.create_default_context()
    if settings.smtp_port == 465:
        server = smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=10, context=ctx)
    else:
        server = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10)
    with server:
        if settings.smtp_port != 465 and settings.smtp_starttls:
            server.starttls(context=ctx)
        if settings.smtp_user:
            server.login(settings.smtp_user, settings.smtp_password)
        server.send_message(msg)


def send_otp_email(to: str, code: str, purpose: str) -> None:
    """Email the code. Raises 503 if it can't be sent, so the caller never tells the user a code is on its way."""
    minutes = settings.otp_expiry_minutes
    what = {"register": "finish creating your account", "reset": "reset your password"}.get(purpose, "sign in")
    ignore = "If you didn't ask to reset your password" if purpose == "reset" else "If you didn't try to sign in"
    if not settings.smtp_host:
        if settings.environment == "production":
            raise HTTPException(503, "Email isn't configured on the server (SMTP_HOST).")
        log.warning("SMTP not configured; %s code for %s: %s", purpose, to, code)  # development only
        return

    msg = EmailMessage()
    msg["Subject"] = f"{code} is your {settings.app_name} {'password reset' if purpose == 'reset' else 'verification'} code"
    msg["From"] = settings.smtp_from or settings.smtp_user
    msg["To"] = to
    msg.set_content(
        f"Your {settings.app_name} verification code is {code}.\n\n"
        f"Enter it to {what}. It expires in {minutes} minutes.\n"
        f"{ignore}, you can ignore this email and your account stays safe."
    )
    msg.add_alternative(
        f"""<div style="font-family:system-ui,sans-serif;max-width:420px;margin:auto;padding:24px">
<h2 style="margin:0 0 8px">{settings.app_name}</h2>
<p style="color:#444">Enter this code to {what}:</p>
<p style="font-size:32px;letter-spacing:8px;font-weight:700;margin:16px 0">{code}</p>
<p style="color:#666;font-size:13px">It expires in {minutes} minutes. {ignore}, you can ignore this email.</p>
</div>""",
        subtype="html",
    )
    try:
        _deliver(msg)
    except (smtplib.SMTPException, OSError):
        log.exception("Could not send the sign-in code email")
        raise HTTPException(503, "We couldn't send the verification email. Please try again in a moment.")
