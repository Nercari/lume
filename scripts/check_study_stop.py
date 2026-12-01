"""Smoke check for the study stop contract (#69): runs extension/smoke-stop.mjs, which needs only Node."""
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
sys.exit(subprocess.run(["node", str(root / "extension" / "smoke-stop.mjs")], cwd=root).returncode)
