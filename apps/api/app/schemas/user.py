import uuid
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


def _strong(v: str) -> str:
    if not any(c.isalpha() for c in v) or not any(c.isdigit() for c in v):
        raise ValueError("Password must contain at least one letter and one number")
    return v


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=72)


class RegisterIn(BaseModel):
    full_name: str = Field(min_length=1, max_length=255)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72, description="8-72 characters, with a letter and a number")

    _check = field_validator("password")(_strong)


class AdminRegisterIn(RegisterIn):
    admin_code: str = Field(min_length=1, max_length=128, description="The server's ADMIN_SIGNUP_CODE")


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class OtpVerifyIn(BaseModel):
    code: str = Field(min_length=4, max_length=10, pattern=r"^\d+$")


class ResetPasswordIn(OtpVerifyIn):
    new_password: str = Field(min_length=8, max_length=72, description="8-72 characters, with a letter and a number")

    _check = field_validator("new_password")(_strong)


class ChallengeOut(BaseModel):
    """An emailed code is waiting. The browser keeps the matching httpOnly cookie."""

    email: EmailStr
    purpose: Literal["login", "register", "reset"]
    expires_in: int = Field(description="Seconds until the emailed code expires")
    resend_in: int = Field(description="Seconds before another code may be requested")
    resends_left: int


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    phone: Optional[str] = None
    email: Optional[EmailStr] = None
    full_name: Optional[str] = None
    role_name: Literal["admin", "user"]
    is_active: bool


class MessageOut(BaseModel):
    message: str
