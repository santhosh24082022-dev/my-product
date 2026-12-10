"""every table's id becomes a UUID

Follows `a3c1d9e7b254` (which converted `users.id`): this converts the primary key of every remaining table that still
uses a sequential integer, and every foreign key that points at one, keeping all rows linked.

For each integer-keyed table a new UUID is generated per row, every referencing column is re-pointed through the old
integer, then the integer columns are dropped and the UUIDs take their names. Indexes, unique constraints and foreign
keys that the column swap removes are read from the catalog first and recreated afterwards, so the result matches the
models. `addresses`, `wishlist_items` and `coupons` had no `created_at` (they were ordered by id); it is added and
back-filled in the old id order so lists keep their order.

Postgres only (gen_random_uuid(), built in since PostgreSQL 13). The old numbers are not kept, so this cannot be
reversed; take a backup first.

Revision ID: c7e2f4a1b968
Revises: a3c1d9e7b254
"""
from alembic import op

revision = "c7e2f4a1b968"
down_revision = "a3c1d9e7b254"
branch_labels = None
depends_on = None

NEEDS_CREATED_AT = ("addresses", "wishlist_items", "coupons")


def _rows(sql: str):
    return op.get_bind().exec_driver_sql(sql).mappings().all()


def upgrade() -> None:
    # 1. Tables whose primary key is a single integer `id`.
    tables = [
        r["tbl"]
        for r in _rows(
            """
            SELECT c.relname AS tbl
            FROM pg_constraint k
            JOIN pg_class c ON c.oid = k.conrelid
            JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.conkey[1]
            WHERE k.contype = 'p' AND c.relnamespace = 'public'::regnamespace
              AND array_length(k.conkey, 1) = 1 AND a.attname = 'id'
              AND a.atttypid IN ('int2'::regtype, 'int4'::regtype, 'int8'::regtype)
            """
        )
    ]
    converted = set(tables)

    # 2. Foreign keys pointing at those tables.
    fks = [
        r
        for r in _rows(
            """
            SELECT k.conname AS name, c.relname AS tbl, a.attname AS col, r.relname AS ref,
                   pg_get_constraintdef(k.oid) AS def, NOT a.attnotnull AS nullable
            FROM pg_constraint k
            JOIN pg_class c ON c.oid = k.conrelid
            JOIN pg_class r ON r.oid = k.confrelid
            JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.conkey[1]
            WHERE k.contype = 'f' AND c.relnamespace = 'public'::regnamespace AND array_length(k.conkey, 1) = 1
            """
        )
        if r["ref"] in converted
    ]
    fk_cols = {(f["tbl"], f["col"]) for f in fks}
    touched = fk_cols | {(t, "id") for t in tables}

    # 3. Unique constraints and plain indexes that use a touched column: dropped with the column, recreated after.
    uniques = [
        r
        for r in _rows(
            """
            SELECT k.conname AS name, c.relname AS tbl, pg_get_constraintdef(k.oid) AS def,
                   (SELECT array_agg(a.attname::text) FROM pg_attribute a
                     WHERE a.attrelid = c.oid AND a.attnum = ANY (k.conkey)) AS cols
            FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid
            WHERE k.contype = 'u' AND c.relnamespace = 'public'::regnamespace
            """
        )
        if any((r["tbl"], col) in touched for col in r["cols"])
    ]
    indexes = [
        r
        for r in _rows(
            """
            SELECT t.relname AS tbl, pg_get_indexdef(i.indexrelid) AS def,
                   (SELECT array_agg(a.attname::text) FROM pg_attribute a
                     WHERE a.attrelid = t.oid AND a.attnum = ANY (i.indkey)) AS cols
            FROM pg_index i JOIN pg_class t ON t.oid = i.indrelid
            WHERE t.relnamespace = 'public'::regnamespace AND NOT i.indisprimary
              AND NOT EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conindid = i.indexrelid)
            """
        )
        if any((r["tbl"], col) in touched for col in r["cols"])
    ]

    # 4. Keep list order for tables that were ordered by id.
    for t in NEEDS_CREATED_AT:
        if t in converted:
            op.execute(f"ALTER TABLE {t} ADD COLUMN created_at timestamptz NOT NULL DEFAULT now()")
            op.execute(f"UPDATE {t} SET created_at = now() - ((SELECT max(id) FROM {t}) - id) * interval '1 millisecond'")

    # 5. New UUID keys, and the references re-pointed through the old integers.
    for t in tables:
        op.execute(f"ALTER TABLE {t} ADD COLUMN uuid_id uuid NOT NULL DEFAULT gen_random_uuid()")
    for f in fks:
        op.execute(f"ALTER TABLE {f['tbl']} ADD COLUMN {f['col']}_uuid uuid")
        op.execute(f"UPDATE {f['tbl']} s SET {f['col']}_uuid = r.uuid_id FROM {f['ref']} r WHERE s.{f['col']} = r.id")

    # 6. Swap the columns.
    for f in fks:
        op.execute(f"ALTER TABLE {f['tbl']} DROP CONSTRAINT {f['name']}")
    for f in fks:
        op.execute(f"ALTER TABLE {f['tbl']} DROP COLUMN {f['col']}")  # takes its indexes and unique constraints along
        op.execute(f"ALTER TABLE {f['tbl']} RENAME COLUMN {f['col']}_uuid TO {f['col']}")
        if not f["nullable"]:
            op.execute(f"ALTER TABLE {f['tbl']} ALTER COLUMN {f['col']} SET NOT NULL")
    for t in tables:
        op.execute(f"ALTER TABLE {t} DROP CONSTRAINT {t}_pkey")
        op.execute(f"ALTER TABLE {t} DROP COLUMN id")
        op.execute(f"ALTER TABLE {t} RENAME COLUMN uuid_id TO id")
        op.execute(f"ALTER TABLE {t} ALTER COLUMN id DROP DEFAULT")  # the app supplies ids
        op.execute(f"ALTER TABLE {t} ADD CONSTRAINT {t}_pkey PRIMARY KEY (id)")

    # 7. Put back what the swap removed.
    for u in uniques:
        op.execute(f"ALTER TABLE {u['tbl']} ADD CONSTRAINT {u['name']} {u['def']}")
    for i in indexes:
        op.execute(i["def"])
    for f in fks:
        op.execute(f"ALTER TABLE {f['tbl']} ADD CONSTRAINT {f['name']} {f['def']}")


def downgrade() -> None:
    raise NotImplementedError("Ids were replaced by UUIDs and the old sequential numbers are gone; restore from a backup instead.")
