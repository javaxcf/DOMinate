#!/usr/bin/env python3
"""DOMinate CI Gate — all sensors in one command. Returns 0 (green) or 1 (red).

Usage:
    python scripts/ci_gate.py
"""

import re
import subprocess
import sys
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent

PASS = "\033[32m✓\033[0m"
FAIL = "\033[31m✗\033[0m"


def run_pytest() -> bool:
    r = subprocess.run(
        [sys.executable, "-m", "pytest", "tests/", "-q", "--tb=short"],
        capture_output=True,
        text=True,
        cwd=str(PROJECT),
    )
    ok = r.returncode == 0
    summary = r.stdout.strip().split("\n")[-1] if r.stdout.strip() else "no output"
    print(f"  {PASS if ok else FAIL} pytest — {summary}")
    if not ok:
        # Show last 800 chars of output for context
        print(r.stdout[-800:])
        if r.stderr:
            print(r.stderr[-400:])
    return ok


def check(name: str, fn) -> bool:
    try:
        result = fn()
    except Exception as e:
        print(f"  {FAIL} {name} — exception: {e}")
        return False
    ok = result == [] or result is True
    print(f"  {PASS if ok else FAIL} {name}")
    if not ok and isinstance(result, list):
        for item in result[:5]:
            print(f"       {item}")
        if len(result) > 5:
            print(f"       ... and {len(result) - 5} more")
    return ok


# -----------------------------------------------------------------------
# Sensor functions
# -----------------------------------------------------------------------

def check_no_shell_true():
    violations = []
    for d in ["server", "hooklet_engine", "delivery"]:
        base = PROJECT / d
        if not base.exists():
            continue
        for f in base.rglob("*.py"):
            if re.search(r"shell\s*=\s*True", f.read_text(encoding="utf-8")):
                violations.append(str(f.relative_to(PROJECT)))
    return violations or True


def check_no_eval_in_modules():
    violations = []
    for f in (PROJECT / "modules").rglob("*.js"):
        if "eval(" in f.read_text(encoding="utf-8"):
            violations.append(str(f.relative_to(PROJECT)))
    return violations or True


def check_modules_iife():
    violations = []
    for f in (PROJECT / "modules").rglob("*.js"):
        content = f.read_text(encoding="utf-8")
        for line in content.split("\n"):
            stripped = line.strip()
            if stripped and not stripped.startswith("//"):
                if not (stripped.startswith("(async function(")
                        or stripped.startswith("(function(")):
                    violations.append(
                        f"{f.relative_to(PROJECT)}: {stripped[:50]}"
                    )
                break
    return violations or True


def check_crypto_aesgcm():
    crypto = PROJECT / "server" / "core" / "crypto.py"
    content = crypto.read_text(encoding="utf-8")
    issues = []
    if "AESGCM" not in content:
        issues.append("crypto.py missing AESGCM")
    if "AES.new" in content:
        issues.append("crypto.py uses PyCryptodome (insecure mode risk)")
    return issues or True


def check_bootstrap_size():
    bs = PROJECT / "hook" / "dist" / "bootstrap.min.js"
    if not bs.exists():
        return True  # skip if not built
    size = bs.stat().st_size
    if size > 600:
        return [f"bootstrap.min.js is {size} bytes (limit: 600)"]
    return True


def check_no_hardcoded_fetch_in_hook():
    violations = []
    for f in (PROJECT / "hook" / "src").rglob("*.js"):
        content = f.read_text(encoding="utf-8")
        if re.search(r'fetch\s*\(\s*["\']https?://', content):
            violations.append(str(f.relative_to(PROJECT)))
    return violations or True


def check_delivery_standalone():
    violations = []
    for f in (PROJECT / "delivery" / "builders").rglob("*.py"):
        if f.name == "__init__.py":
            continue
        content = f.read_text(encoding="utf-8")
        if "from server" in content:
            violations.append(f"{f.relative_to(PROJECT)}: imports server/")
        if "from hook" in content:
            violations.append(f"{f.relative_to(PROJECT)}: imports hook/")
    return violations or True


def check_persistent_modules_sync():
    builder = PROJECT / "hooklet_engine" / "builder.py"
    content = builder.read_text(encoding="utf-8")
    match = re.search(r"_PERSISTENT_MODULES\s*=\s*\{(.*?)\}", content, re.DOTALL)
    if not match:
        return ["_PERSISTENT_MODULES not found in builder.py"]
    declared = set(re.findall(r'"([^"]+)"', match.group(1)))

    actual = set()
    for f in (PROJECT / "modules").rglob("*.js"):
        js = f.read_text(encoding="utf-8")
        if "persistent: true" in js or "persistent:true" in js:
            rel = f.relative_to(PROJECT / "modules").as_posix().replace(".js", "")
            actual.add(rel)

    missing = actual - declared
    if missing:
        return [f"Module returns persistent:true but not in set: {m}" for m in missing]
    return True


def check_auth_middleware():
    main = (PROJECT / "server" / "main.py").read_text(encoding="utf-8")
    issues = []
    if "AuthMiddleware" not in main:
        issues.append("AuthMiddleware not in main.py")
    if "_PUBLIC_PATHS" not in main:
        issues.append("_PUBLIC_PATHS not in main.py")
    return issues or True


# -----------------------------------------------------------------------
# Main
# -----------------------------------------------------------------------

def main():
    results = []

    print(f"\n\033[1mDOMinate CI Gate\033[0m\n")

    print("Testes:")
    results.append(run_pytest())

    print("\nInvariantes — Segurança:")
    results.append(check("Sem shell=True", check_no_shell_true))
    results.append(check("Sem eval() em módulos JS", check_no_eval_in_modules))
    results.append(check("Crypto AES-GCM only", check_crypto_aesgcm))
    results.append(check("AuthMiddleware presente", check_auth_middleware))

    print("\nInvariantes — Contratos:")
    results.append(check("Módulos seguem IIFE", check_modules_iife))
    results.append(check("_PERSISTENT_MODULES sync", check_persistent_modules_sync))
    results.append(check("Delivery builders standalone", check_delivery_standalone))

    print("\nInvariantes — Hook:")
    results.append(check("Bootstrap < 600 bytes", check_bootstrap_size))
    results.append(check("Sem fetch hardcoded no hook", check_no_hardcoded_fetch_in_hook))

    total = len(results)
    passed = sum(results)
    failed = total - passed

    print(f"\n{'='*40}")
    if all(results):
        print(f"\033[32m  ALL {total} CHECKS PASSED\033[0m")
    else:
        print(f"\033[31m  {failed}/{total} CHECKS FAILED\033[0m")
    print()

    sys.exit(0 if all(results) else 1)


if __name__ == "__main__":
    main()
