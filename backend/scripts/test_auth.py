"""Helper akun demo — tidak lagi memakai Clerk."""

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    if len(sys.argv) < 2 or sys.argv[1] != "setup":
        print("Pakai: python scripts/test_auth.py setup")
        print("Membuat/update 3 akun demo di MongoDB (lihat README).")
        raise SystemExit(1 if len(sys.argv) < 2 else 0)
    subprocess.check_call([sys.executable, str(ROOT / "scripts" / "demo_users.py")])


if __name__ == "__main__":
    main()