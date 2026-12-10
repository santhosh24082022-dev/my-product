"""user ids become UUIDs

Replaces the sequential integer `users.id` (and every `user_id` that points at it) with a random UUID, keeping all
existing rows linked: each user gets a new UUID, and every child row is re-pointed through the old integer id before
that column is dropped.

Postgres only (uses gen_random_uuid(), built in since PostgreSQL 13). The old numbers are not kept, so this cannot be
reversed; take a backup first. Sessions issued before this migration carry the old numeric id and stop working, so
everyone signs in again.

Revision ID: a3c1d9e7b254
Revises: 1decad790ec3
"""
from alembic import op

revision = "a3c1d9e7b254"
down_revision = "1decad790ec3"
branch_labels = None
depends_on = None

# table, NOT NULL?, ON DELETE clause, extra DDL to restore what dropping `user_id` took with it
CHILDREN = [
    ("addresses", True, "ON DELETE CASCADE", ["CREATE INDEX ix_addresses_user_id ON addresses (user_id)"]),
    ("carts", True, "ON DELETE CASCADE", ["ALTER TABLE carts ADD CONSTRAINT carts_user_id_key UNIQUE (user_id)"]),
    ("orders", True, "", ["CREATE INDEX ix_orders_user_id ON orders (user_id)"]),
    (
        "reviews",
        True,
        "ON DELETE CASCADE",
        ["ALTER TABLE reviews ADD CONSTRAINT reviews_product_id_user_id_key UNIQUE (product_id, user_id)"],
    ),
    (
        "wishlist_items",
        True,
        "ON DELETE CASCADE",
        [
            "ALTER TABLE wishlist_items ADD CONSTRAINT wishlist_items_user_id_product_id_key UNIQUE (user_id, product_id)",
            "CREATE INDEX ix_wishlist_items_user_id ON wishlist_items (user_id)",
        ],
    ),
    ("refresh_tokens", True, "ON DELETE CASCADE", ["CREATE INDEX ix_refresh_tokens_user_id ON refresh_tokens (user_id)"]),
    ("otp_challenges", False, "ON DELETE CASCADE", ["CREATE INDEX ix_otp_challenges_user_id ON otp_challenges (user_id)"]),
]


def upgrade() -> None:
    op.execute("ALTER TABLE users ADD COLUMN uuid_id uuid NOT NULL DEFAULT gen_random_uuid()")
    op.execute("ALTER TABLE users ALTER COLUMN uuid_id DROP DEFAULT")  # the app supplies ids from here on

    for table, _, _, _ in CHILDREN:
        op.execute(f"ALTER TABLE {table} ADD COLUMN user_uuid uuid")
        op.execute(f"UPDATE {table} t SET user_uuid = u.uuid_id FROM users u WHERE t.user_id = u.id")
        op.execute(f"ALTER TABLE {table} DROP CONSTRAINT {table}_user_id_fkey")
        op.execute(f"ALTER TABLE {table} DROP COLUMN user_id")  # also drops its indexes and unique constraints
        op.execute(f"ALTER TABLE {table} RENAME COLUMN user_uuid TO user_id")

    op.execute("ALTER TABLE users DROP CONSTRAINT users_pkey")
    op.execute("ALTER TABLE users DROP COLUMN id")
    op.execute("ALTER TABLE users RENAME COLUMN uuid_id TO id")
    op.execute("ALTER TABLE users ADD CONSTRAINT users_pkey PRIMARY KEY (id)")

    for table, not_null, on_delete, restore in CHILDREN:
        if not_null:
            op.execute(f"ALTER TABLE {table} ALTER COLUMN user_id SET NOT NULL")
        for ddl in restore:
            op.execute(ddl)
        op.execute(
            f"ALTER TABLE {table} ADD CONSTRAINT {table}_user_id_fkey FOREIGN KEY (user_id) REFERENCES users (id) {on_delete}".strip()
        )

    # "<user uuid>:<client key>" (36 + 1 + up to 60) no longer fits in 64 characters.
    op.execute("ALTER TABLE orders ALTER COLUMN idempotency_key TYPE varchar(100)")


def downgrade() -> None:
    raise NotImplementedError("User ids were replaced by UUIDs and the old sequential numbers are gone; restore from a backup instead.")
