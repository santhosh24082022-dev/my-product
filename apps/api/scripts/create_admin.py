"""Create (or promote) an admin by email and set their password. They sign in at /admin/login: email + password,
then a one-time code emailed to that address.

Usage: .venv/bin/python -m scripts.create_admin you@gmail.com "Full Name"      (asks for the password)
       ADMIN_PASSWORD=... .venv/bin/python -m scripts.create_admin you@gmail.com "Full Name"
"""
import getpass
import os
import sys

from sqlalchemy import func, select

from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import Role, User
from app.models.user import ROLE_ADMIN
from app.services.seed import seed_roles

if len(sys.argv) < 2 or "@" not in sys.argv[1]:
    sys.exit('Usage: python -m scripts.create_admin you@gmail.com "Full Name"')
email = sys.argv[1].lower()
name = sys.argv[2] if len(sys.argv) > 2 else "Admin"
password = os.environ.get("ADMIN_PASSWORD") or getpass.getpass("Password (8+ characters, a letter and a number): ")
if len(password) < 8 or len(password) > 72 or not any(c.isalpha() for c in password) or not any(c.isdigit() for c in password):
    sys.exit("Password must be 8-72 characters with at least one letter and one number.")

with SessionLocal() as db:
    seed_roles(db)
    role = db.scalar(select(Role).where(Role.name == ROLE_ADMIN))
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user:
        user.role_id, user.hashed_password, user.is_active = role.id, hash_password(password), True
        user.failed_attempts, user.locked_until = 0, None
    else:
        db.add(User(email=email, full_name=name, role_id=role.id, hashed_password=hash_password(password)))
    db.commit()
print(f"admin ready: {email} (sign in at /admin/login with email + password, then the emailed code)")
