import re
import sys
from pathlib import Path

from sqlalchemy import Engine, inspect, text
from sqlalchemy.exc import SQLAlchemyError

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import unpooled_engine as default_engine  # noqa: E402
from app.models.organizer_application import OrganizerApplication  # noqa: E402

_CREDENTIALS_RE = re.compile(r"://[^/@\s]+@")


def _sanitize_error(message: str) -> str:
    return _CREDENTIALS_RE.sub("://***:***@", message).strip()


def migrate_roles_and_ownership(
    target_engine: Engine | None = None,
) -> dict[str, int | bool]:
    """
    Safely migrate existing tables for 3-role RBAC and event ownership:
    - Verify exactly one ADMIN account exists.
    - Add ck_users_role_valid CHECK constraint if missing.
    - Add events.created_by FK, backfill to initial ADMIN, set NOT NULL, and index.
    - Create organizer_applications table if missing.
    """
    db_engine = target_engine or default_engine

    with db_engine.begin() as conn:
        insp = inspect(conn)
        tables = set(insp.get_table_names())
        if "users" not in tables or "events" not in tables:
            raise RuntimeError(
                "Migration aborted: expected existing 'users' and 'events' tables."
            )

        admin_ids = (
            conn.execute(text("SELECT id FROM users WHERE role = 'ADMIN' ORDER BY id ASC"))
            .scalars()
            .all()
        )
        if len(admin_ids) == 0:
            raise RuntimeError(
                "Migration aborted: zero ADMIN accounts found. Create exactly one platform ADMIN first."
            )
        if len(admin_ids) > 1:
            raise RuntimeError(
                f"Migration aborted: expected exactly 1 ADMIN account, found {len(admin_ids)}."
            )
        initial_admin_id = int(admin_ids[0])

        invalid_role_count = int(
            conn.execute(
                text(
                    "SELECT COUNT(*) FROM users WHERE role NOT IN ('USER', 'ORGANIZER', 'ADMIN')"
                )
            ).scalar_one()
        )
        if invalid_role_count > 0:
            raise RuntimeError(
                f"Migration aborted: found {invalid_role_count} user(s) with invalid role values."
            )

        if conn.dialect.name == "postgresql":
            has_role_constraint = (
                conn.execute(
                    text(
                        "SELECT 1 FROM pg_constraint WHERE conname = 'ck_users_role_valid'"
                    )
                ).first()
                is not None
            )
            if not has_role_constraint:
                conn.execute(
                    text(
                        "ALTER TABLE users ADD CONSTRAINT ck_users_role_valid "
                        "CHECK (role IN ('USER', 'ORGANIZER', 'ADMIN'))"
                    )
                )

        event_columns = {col["name"]: col for col in insp.get_columns("events")}
        if "created_by" not in event_columns:
            conn.execute(
                text(
                    "ALTER TABLE events "
                    "ADD COLUMN created_by INTEGER REFERENCES users(id) ON DELETE RESTRICT"
                )
            )

        backfilled_events = int(
            conn.execute(
                text("UPDATE events SET created_by = :admin_id WHERE created_by IS NULL"),
                {"admin_id": initial_admin_id},
            ).rowcount
            or 0
        )

        # Re-inspect after potential ALTER TABLE ADD COLUMN
        event_columns = {
            col["name"]: col for col in inspect(conn).get_columns("events")
        }
        if conn.dialect.name == "postgresql" and event_columns["created_by"]["nullable"]:
            conn.execute(
                text("ALTER TABLE events ALTER COLUMN created_by SET NOT NULL")
            )

        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_events_created_by ON events (created_by)"
            )
        )

        OrganizerApplication.__table__.create(bind=conn, checkfirst=True)

        total_users = int(conn.execute(text("SELECT COUNT(*) FROM users")).scalar_one())
        total_events = int(conn.execute(text("SELECT COUNT(*) FROM events")).scalar_one())
        total_bookings = (
            int(conn.execute(text("SELECT COUNT(*) FROM bookings")).scalar_one())
            if "bookings" in tables
            else 0
        )

        return {
            "initial_admin_id": initial_admin_id,
            "backfilled_events": backfilled_events,
            "total_users": total_users,
            "total_events": total_events,
            "total_bookings": total_bookings,
            "organizer_applications_ready": True,
        }


def main() -> int:
    try:
        summary = migrate_roles_and_ownership()
    except (RuntimeError, SQLAlchemyError) as exc:
        detail = _sanitize_error(str(exc))
        print(f"Migration failed: {detail}", file=sys.stderr)
        return 1

    print(
        "Migration succeeded: "
        f"admin_id={summary['initial_admin_id']}, "
        f"backfilled_events={summary['backfilled_events']}, "
        f"users={summary['total_users']}, "
        f"events={summary['total_events']}, "
        f"bookings={summary['total_bookings']}, "
        f"organizer_applications_ready={summary['organizer_applications_ready']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
