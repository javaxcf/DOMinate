"""Architectural invariant tests for DOMinate C2.

These tests verify structural properties of the codebase using static analysis
(regex/file inspection). They run in <1s, need no external infra, and catch
drift that accumulates silently over time.
"""

from __future__ import annotations

import re
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent


# -----------------------------------------------------------------------
# Dependency direction
# -----------------------------------------------------------------------

class TestDependencyDirection:
    """Verify that dependency arrows point the right way."""

    def test_server_core_never_imports_modules_dir(self):
        """server/core/ reads module JS from disk via Path, never via Python import."""
        for f in (PROJECT / "server" / "core").rglob("*.py"):
            content = f.read_text(encoding="utf-8")
            assert "from modules" not in content and "import modules" not in content, \
                f"{f.relative_to(PROJECT)} imports modules/ directly"

    def test_delivery_builders_are_standalone(self):
        """delivery/builders/ must not import from server/ or hook/."""
        for f in (PROJECT / "delivery" / "builders").rglob("*.py"):
            if f.name == "__init__.py":
                continue
            content = f.read_text(encoding="utf-8")
            assert "from server" not in content, \
                f"{f.relative_to(PROJECT)} imports server/"
            assert "from hook" not in content, \
                f"{f.relative_to(PROJECT)} imports hook/"


# -----------------------------------------------------------------------
# JS module contract
# -----------------------------------------------------------------------

class TestJSModuleContract:
    """Verify that JS modules follow the DOMinate module contract."""

    def _get_code_start(self, content: str) -> str:
        """Strip leading comment lines and return the first code line."""
        for line in content.split("\n"):
            stripped = line.strip()
            if stripped and not stripped.startswith("//"):
                return stripped
        return ""

    def test_modules_follow_iife_pattern(self):
        """Every module JS file must be an async/sync IIFE."""
        violations = []
        for f in (PROJECT / "modules").rglob("*.js"):
            content = f.read_text(encoding="utf-8")
            first_code = self._get_code_start(content)
            if not (first_code.startswith("(async function(")
                    or first_code.startswith("(function(")):
                violations.append(f"{f.relative_to(PROJECT)}: starts with {first_code[:60]!r}")
        assert not violations, "Modules not following IIFE pattern:\n" + "\n".join(violations)

    def test_no_eval_in_modules(self):
        """Modules must not use eval() — only ModuleRunner can execute dynamic code."""
        violations = []
        for f in (PROJECT / "modules").rglob("*.js"):
            content = f.read_text(encoding="utf-8")
            if "eval(" in content:
                violations.append(str(f.relative_to(PROJECT)))
        assert not violations, f"eval() found in modules: {violations}"


# -----------------------------------------------------------------------
# Security structural
# -----------------------------------------------------------------------

class TestSecurityStructural:
    """Verify security-critical structural properties."""

    def test_no_shell_true_in_python(self):
        """No Python file in the project uses shell=True."""
        violations = []
        for d in ["server", "hooklet_engine", "delivery"]:
            base = PROJECT / d
            if not base.exists():
                continue
            for f in base.rglob("*.py"):
                if re.search(r"shell\s*=\s*True", f.read_text(encoding="utf-8")):
                    violations.append(str(f.relative_to(PROJECT)))
        assert not violations, f"shell=True found in: {violations}"

    def test_crypto_uses_aesgcm_only(self):
        """The crypto module must use AES-GCM, never AES-CBC or ECB."""
        crypto = PROJECT / "server" / "core" / "crypto.py"
        content = crypto.read_text(encoding="utf-8")
        assert "AESGCM" in content, "crypto.py does not use AESGCM"
        assert "AES.new" not in content, "crypto.py uses PyCryptodome AES (insecure mode risk)"
        assert "MODE_ECB" not in content, "crypto.py references ECB mode"
        assert "MODE_CBC" not in content, "crypto.py references CBC mode"

    def test_auth_middleware_exists(self):
        """main.py must have AuthMiddleware and _PUBLIC_PATHS defined."""
        main = (PROJECT / "server" / "main.py").read_text(encoding="utf-8")
        assert "AuthMiddleware" in main, "AuthMiddleware not found in main.py"
        assert "_PUBLIC_PATHS" in main, "_PUBLIC_PATHS not found in main.py"

    def test_no_hardcoded_secrets_in_config(self):
        """config.py must not have hardcoded API tokens or passwords (only random generation)."""
        config = (PROJECT / "server" / "config.py").read_text(encoding="utf-8")
        assert "secrets.token_hex" in config, "SECRET_KEY should use secrets.token_hex"
        lines = config.split("\n")
        for i, line in enumerate(lines, 1):
            if re.search(r'(SECRET_KEY|API_TOKEN)\s*[:=]\s*["\'][a-f0-9]{16,}["\']', line):
                raise AssertionError(f"config.py:{i} has a hardcoded secret")


# -----------------------------------------------------------------------
# Hook engine
# -----------------------------------------------------------------------

class TestHookEngine:
    """Verify hook build artifacts and source constraints."""

    def test_bootstrap_under_600_bytes(self):
        """bootstrap.min.js must stay small (target <500, hard limit 600)."""
        bs = PROJECT / "hook" / "dist" / "bootstrap.min.js"
        if not bs.exists():
            return  # skip if not built yet
        size = bs.stat().st_size
        assert size <= 600, f"bootstrap.min.js is {size} bytes (limit: 600)"

    def test_hook_src_no_hardcoded_urls(self):
        """Hook source must not contain hardcoded fetch URLs."""
        violations = []
        for f in (PROJECT / "hook" / "src").rglob("*.js"):
            content = f.read_text(encoding="utf-8")
            matches = re.findall(r'fetch\s*\(\s*["\']https?://', content)
            if matches:
                violations.append(f"{f.relative_to(PROJECT)}: {matches}")
        assert not violations, f"Hardcoded fetch URLs in hook source: {violations}"

    def test_compiler_bundle_order_has_dependencies_first(self):
        """compiler.js HOOK_SOURCES must load channel.js before websocket.js."""
        compiler = PROJECT / "hook" / "build" / "compiler.js"
        content = compiler.read_text(encoding="utf-8")
        match = re.search(r"HOOK_SOURCES\s*=\s*\[(.*?)\]", content, re.DOTALL)
        assert match, "HOOK_SOURCES not found in compiler.js"
        sources_block = match.group(1)
        sources = re.findall(r"'([^']+)'", sources_block)
        channel_idx = next((i for i, s in enumerate(sources) if "channel.js" in s), -1)
        ws_idx = next((i for i, s in enumerate(sources) if "websocket.js" in s), -1)
        assert channel_idx < ws_idx, \
            f"channel.js (idx={channel_idx}) must come before websocket.js (idx={ws_idx})"


# -----------------------------------------------------------------------
# Hooklet engine
# -----------------------------------------------------------------------

class TestHookletEngine:
    """Verify hooklet builder consistency."""

    def test_persistent_modules_set_matches_reality(self):
        """_PERSISTENT_MODULES in builder.py should match modules that actually return persistent:true."""
        builder = PROJECT / "hooklet_engine" / "builder.py"
        content = builder.read_text(encoding="utf-8")
        match = re.search(r"_PERSISTENT_MODULES\s*=\s*\{(.*?)\}", content, re.DOTALL)
        assert match, "_PERSISTENT_MODULES not found in builder.py"
        declared = set(re.findall(r'"([^"]+)"', match.group(1)))

        actually_persistent = set()
        for f in (PROJECT / "modules").rglob("*.js"):
            js = f.read_text(encoding="utf-8")
            if "persistent: true" in js or "persistent:true" in js:
                rel = f.relative_to(PROJECT / "modules").as_posix().replace(".js", "")
                actually_persistent.add(rel)

        missing_from_set = actually_persistent - declared
        assert not missing_from_set, \
            f"Modules return persistent:true but not in _PERSISTENT_MODULES: {missing_from_set}"


# -----------------------------------------------------------------------
# Panel / API consistency
# -----------------------------------------------------------------------

class TestAPIConsistency:
    """Verify API routes are properly registered."""

    def test_all_routers_included_in_main(self):
        """Every router defined in server/api/ must be included in main.py."""
        main = (PROJECT / "server" / "main.py").read_text(encoding="utf-8")
        api_dir = PROJECT / "server" / "api"
        for f in api_dir.glob("*.py"):
            if f.name == "__init__.py":
                continue
            module_name = f.stem
            # Check that the router from this module is imported and included
            assert module_name in main, \
                f"server/api/{f.name} defines a router but is not referenced in main.py"
