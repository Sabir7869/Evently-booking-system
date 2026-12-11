import re
import sys
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import engine  # noqa: E402

_CREDENTIALS_RE = re.compile(r"://[^/@\s]+@")


def _sanitize_error(message: str) -> str:
    """Redact any embedded userinfo from error strings."""
    return _CREDENTIALS_RE.sub("://***:***@", message).strip()


def check_database_connection() -> int:
    """Execute SELECT 1 against the configured database without altering schema."""
    try:
        with engine.connect() as connection:
            result = connection.execute(text("SELECT 1")).scalar_one()
        print(f"Database connection successful (SELECT 1 returned {result}).")
        return 0
    except SQLAlchemyError as exc:
        detail_source = exc.orig if getattr(exc, "orig", None) is not None else exc
        detail = _sanitize_error(str(detail_source))
        print(
            f"Database connection failed ({type(exc).__name__}): {detail}",
            file=sys.stderr,
        )
        return 1
    except Exception as exc:
        detail = _sanitize_error(str(exc))
        print(
            f"Database connection failed ({type(exc).__name__}): {detail}",
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(check_database_connection())
