"""
Deserialization vulnerability detector — analyzes HTTP responses,
cookies, and headers for signs of insecure deserialization.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field

import httpx

logger = logging.getLogger("dominate.hooklet.deser.detector")


@dataclass
class DeserFinding:
    vuln_type: str
    framework: str
    location: str
    evidence: str
    confidence: float
    description: str
    cve: str | None = None
    gadgets: list[str] = field(default_factory=list)


# ── Detection signatures ────────────────────────────────────────────────

_BODY_PATTERNS: list[dict] = [
    {
        "pattern": r"rO0AB[A-Za-z0-9+/=]",
        "framework": "java-serialization",
        "vuln_type": "java_deserialization",
        "description": "Base64-encoded Java serialized object (magic bytes 0xACED)",
        "confidence": 0.9,
        "cve": "CVE-2015-7501",
    },
    {
        "pattern": r"aced\s*0005",
        "framework": "java-serialization",
        "vuln_type": "java_deserialization",
        "description": "Hex-encoded Java serialized object stream",
        "confidence": 0.95,
        "cve": "CVE-2015-7501",
    },
    {
        "pattern": r'[OaCr]:\d+:"[^"]*":\d+:\{',
        "framework": "php-unserialize",
        "vuln_type": "php_object_injection",
        "description": "PHP serialized object detected (O:N:\"Class\":...)",
        "confidence": 0.85,
        "cve": None,
    },
    {
        "pattern": r"(\\x80[\\x02-\\x05]|\x80[\x02-\x05])",
        "framework": "python-pickle",
        "vuln_type": "python_pickle",
        "description": "Python pickle protocol header detected",
        "confidence": 0.8,
        "cve": None,
    },
    {
        "pattern": r"gASV[A-Za-z0-9+/=]",
        "framework": "python-pickle",
        "vuln_type": "python_pickle",
        "description": "Base64-encoded Python pickle (protocol 4+ magic)",
        "confidence": 0.85,
        "cve": None,
    },
    {
        "pattern": r"_\$\$ND_FUNC\$\$_",
        "framework": "node-serialize",
        "vuln_type": "node_deserialization",
        "description": "node-serialize function marker — deserializes to executable code",
        "confidence": 0.95,
        "cve": "CVE-2017-5941",
    },
    {
        "pattern": r'"__js"\s*:',
        "framework": "funcster",
        "vuln_type": "node_deserialization",
        "description": "funcster serialization marker — functions reconstructed via new Function()",
        "confidence": 0.8,
        "cve": None,
    },
    {
        "pattern": r"_CRYO_REF_\d+",
        "framework": "cryo",
        "vuln_type": "node_deserialization",
        "description": "cryo serialization reference marker",
        "confidence": 0.85,
        "cve": None,
    },
    {
        "pattern": r"!!js/(function|object)",
        "framework": "js-yaml",
        "vuln_type": "yaml_deserialization",
        "description": "js-yaml JavaScript type tag — executes code during parsing",
        "confidence": 0.9,
        "cve": "CVE-2013-4660",
    },
    {
        "pattern": r"!!python/(object|module|apply|name)",
        "framework": "pyyaml",
        "vuln_type": "yaml_deserialization",
        "description": "PyYAML Python type tag — arbitrary code execution on load",
        "confidence": 0.9,
        "cve": "CVE-2020-1747",
    },
    {
        "pattern": r'"py/(object|reduce|type)"',
        "framework": "jsonpickle",
        "vuln_type": "python_deserialization",
        "description": "jsonpickle type marker — arbitrary class instantiation",
        "confidence": 0.85,
        "cve": None,
    },
    {
        "pattern": r'"\$type"\s*:\s*"System\.',
        "framework": "json.net",
        "vuln_type": "dotnet_deserialization",
        "description": "Json.NET $type with System namespace — TypeNameHandling enables type instantiation",
        "confidence": 0.85,
        "cve": None,
    },
    {
        "pattern": r"(__VIEWSTATE|__EVENTVALIDATION)=[A-Za-z0-9+/=]{50,}",
        "framework": "asp.net-viewstate",
        "vuln_type": "dotnet_viewstate",
        "description": "Large ASP.NET ViewState blob — may contain serialized objects",
        "confidence": 0.5,
        "cve": "CVE-2020-0688",
    },
]

_ERROR_PATTERNS: list[dict] = [
    {
        "pattern": r"java\.io\.(ObjectInputStream|InvalidClassException|StreamCorruptedException)",
        "framework": "java-serialization",
        "description": "Java deserialization error leak — ObjectInputStream in stack trace",
        "confidence": 0.7,
    },
    {
        "pattern": r"unserialize\(\).*?(error|warning|failed)",
        "framework": "php-unserialize",
        "description": "PHP unserialize() error in response — confirms deserialization endpoint",
        "confidence": 0.75,
    },
    {
        "pattern": r"pickle\.(loads?|Unpickler|UnpicklingError)",
        "framework": "python-pickle",
        "description": "Python pickle error leak in response",
        "confidence": 0.7,
    },
    {
        "pattern": r"(yaml\.safe_load|yaml\.load|YAMLException)",
        "framework": "yaml",
        "description": "YAML parsing error — indicates YAML input processing",
        "confidence": 0.5,
    },
    {
        "pattern": r"(node-serialize|funcster|cryo)\b",
        "framework": "node-serialize",
        "description": "Node serialization library name in error output",
        "confidence": 0.6,
    },
    {
        "pattern": r"(BinaryFormatter|ObjectStateFormatter|LosFormatter)",
        "framework": "asp.net",
        "description": ".NET binary formatter reference in error",
        "confidence": 0.7,
    },
    {
        "pattern": r"(TypeNameHandling|JsonSerializationException).*\$type",
        "framework": "json.net",
        "description": "Json.NET TypeNameHandling error — type resolution exposed",
        "confidence": 0.75,
    },
]

_HEADER_SIGNATURES: list[dict] = [
    {
        "header": "x-powered-by",
        "pattern": r"Express",
        "framework": "express",
        "note": "Express.js — check for body-parser accepting serialized input",
        "confidence": 0.3,
    },
    {
        "header": "x-powered-by",
        "pattern": r"PHP",
        "framework": "php",
        "note": "PHP backend — may use unserialize() on user input",
        "confidence": 0.3,
    },
    {
        "header": "server",
        "pattern": r"(Apache-Coyote|Tomcat|JBoss|WildFly|GlassFish|WebLogic|WebSphere)",
        "framework": "java",
        "note": "Java application server — classic deserialization attack surface",
        "confidence": 0.4,
    },
    {
        "header": "x-aspnet-version",
        "pattern": r"\d",
        "framework": "asp.net",
        "note": "ASP.NET version header — check ViewState and API endpoints",
        "confidence": 0.4,
    },
]

_COOKIE_PATTERNS: list[dict] = [
    {
        "pattern": r"rO0AB",
        "framework": "java-serialization",
        "description": "Java serialized object in cookie value",
        "confidence": 0.9,
        "cve": "CVE-2015-7501",
    },
    {
        "pattern": r'[OaCr]:\d+:"',
        "framework": "php-unserialize",
        "description": "PHP serialized object in cookie",
        "confidence": 0.85,
    },
    {
        "pattern": r"gASV",
        "framework": "python-pickle",
        "description": "Python pickle in cookie",
        "confidence": 0.85,
    },
    {
        "pattern": r"\.eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.",
        "framework": "jwt",
        "description": "JWT token — check for none/HS256 confusion attacks",
        "confidence": 0.3,
    },
]


async def analyze_response(
    response: httpx.Response,
    url: str | None = None,
) -> list[DeserFinding]:
    """Analyze an httpx response for deserialization vulnerabilities.

    Args:
        response: The httpx Response object to analyze.
        url: Override URL for reporting (defaults to response.url).

    Returns:
        List of DeserFinding objects, sorted by confidence descending.
    """
    url = url or str(response.url)
    findings: list[DeserFinding] = []

    body = response.text
    findings.extend(_scan_body(body, url))
    findings.extend(_scan_errors(body, url))
    findings.extend(_scan_headers(response.headers, url))
    findings.extend(_scan_cookies(response.headers, url))

    findings.sort(key=lambda f: f.confidence, reverse=True)
    _deduplicate(findings)

    if findings:
        logger.info("Found %d potential deser vulns at %s", len(findings), url)

    return findings


async def scan_url(
    url: str,
    method: str = "GET",
    headers: dict[str, str] | None = None,
    body: str | None = None,
    timeout: float = 15.0,
    follow_redirects: bool = True,
) -> list[DeserFinding]:
    """Fetch a URL and analyze the response for deserialization vulnerabilities.

    Args:
        url: Target URL to scan.
        method: HTTP method.
        headers: Additional request headers.
        body: Request body (for POST etc).
        timeout: Request timeout in seconds.
        follow_redirects: Whether to follow HTTP redirects.

    Returns:
        List of DeserFinding objects.
    """
    async with httpx.AsyncClient(
        timeout=timeout,
        follow_redirects=follow_redirects,
        verify=False,
    ) as client:
        try:
            response = await client.request(
                method,
                url,
                headers=headers,
                content=body,
            )
        except httpx.HTTPError as e:
            logger.error("Failed to fetch %s: %s", url, e)
            return []

    return await analyze_response(response, url)


async def scan_multiple(
    urls: list[str],
    timeout: float = 15.0,
) -> dict[str, list[DeserFinding]]:
    """Scan multiple URLs for deserialization vulnerabilities.

    Args:
        urls: List of target URLs.
        timeout: Per-request timeout.

    Returns:
        Dict mapping URL to its findings.
    """
    results: dict[str, list[DeserFinding]] = {}

    async with httpx.AsyncClient(
        timeout=timeout,
        follow_redirects=True,
        verify=False,
    ) as client:
        for url in urls:
            try:
                response = await client.get(url)
                findings = await analyze_response(response, url)
                results[url] = findings
            except httpx.HTTPError as e:
                logger.error("Failed to fetch %s: %s", url, e)
                results[url] = []

    return results


def _scan_body(body: str, url: str) -> list[DeserFinding]:
    findings = []
    for sig in _BODY_PATTERNS:
        matches = re.findall(sig["pattern"], body)
        if matches:
            evidence = matches[0] if isinstance(matches[0], str) else matches[0][0]
            if len(evidence) > 120:
                evidence = evidence[:120] + "..."
            findings.append(DeserFinding(
                vuln_type=sig["vuln_type"],
                framework=sig["framework"],
                location=f"response body @ {url}",
                evidence=evidence,
                confidence=sig["confidence"],
                description=sig["description"],
                cve=sig.get("cve"),
            ))
    return findings


def _scan_errors(body: str, url: str) -> list[DeserFinding]:
    findings = []
    for sig in _ERROR_PATTERNS:
        matches = re.findall(sig["pattern"], body, re.IGNORECASE)
        if matches:
            evidence = matches[0] if isinstance(matches[0], str) else matches[0][0]
            findings.append(DeserFinding(
                vuln_type="error_disclosure",
                framework=sig["framework"],
                location=f"error in response body @ {url}",
                evidence=evidence,
                confidence=sig["confidence"],
                description=sig["description"],
            ))
    return findings


def _scan_headers(headers: httpx.Headers, url: str) -> list[DeserFinding]:
    findings = []
    for sig in _HEADER_SIGNATURES:
        value = headers.get(sig["header"], "")
        if value and re.search(sig["pattern"], value, re.IGNORECASE):
            findings.append(DeserFinding(
                vuln_type="framework_detected",
                framework=sig["framework"],
                location=f"{sig['header']} header @ {url}",
                evidence=f"{sig['header']}: {value}",
                confidence=sig["confidence"],
                description=sig["note"],
            ))
    return findings


def _scan_cookies(headers: httpx.Headers, url: str) -> list[DeserFinding]:
    findings = []
    cookie_headers = headers.get_list("set-cookie")

    for cookie_str in cookie_headers:
        for sig in _COOKIE_PATTERNS:
            if re.search(sig["pattern"], cookie_str):
                name = cookie_str.split("=", 1)[0].strip()
                evidence = cookie_str[:120] + "..." if len(cookie_str) > 120 else cookie_str
                findings.append(DeserFinding(
                    vuln_type="cookie_deserialization",
                    framework=sig["framework"],
                    location=f"Set-Cookie ({name}) @ {url}",
                    evidence=evidence,
                    confidence=sig["confidence"],
                    description=sig["description"],
                    cve=sig.get("cve"),
                ))
    return findings


def _deduplicate(findings: list[DeserFinding]) -> None:
    seen: set[tuple[str, str, str]] = set()
    to_remove = []
    for i, f in enumerate(findings):
        key = (f.vuln_type, f.framework, f.location)
        if key in seen:
            to_remove.append(i)
        else:
            seen.add(key)
    for i in reversed(to_remove):
        findings.pop(i)
