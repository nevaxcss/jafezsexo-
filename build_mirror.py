#!/usr/bin/env python3
"""Download static assets for maiochegou /tenis mirror."""

from __future__ import annotations

import re
import ssl
import urllib.request
from pathlib import Path

ORIGIN = "https://maiochegou.vercel.app"
OUT = Path(__file__).resolve().parent
UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
)


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    ctx = ssl.create_default_context()
    with urllib.request.urlopen(req, context=ctx, timeout=120) as resp:
        return resp.read()


def save(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and path.stat().st_size == len(data):
        return
    path.write_bytes(data)
    print(f"  OK {path.relative_to(OUT)} ({len(data)} bytes)")


def collect_paths(js: str) -> set[str]:
    paths: set[str] = set()
    for match in re.findall(r'"(/(?:tenis|img|images|assets)[^"]+)"', js):
        if any(
            match.endswith(ext)
            for ext in (".webp", ".jpg", ".jpeg", ".png", ".svg", ".js", ".css")
        ):
            paths.add(match)
    for match in re.findall(r"assets/[A-Za-z0-9_.-]+\.js", js):
        paths.add("/" + match)
    return paths


def patch_shell(html: str) -> str:
    html = html.replace(
        'fetch(\'/api/checkout-config\')',
        "fetch('/api/checkout-config')",
    )
    return html


def main() -> None:
    print("Downloading shell...")
    shell = fetch(f"{ORIGIN}/tenis").decode("utf-8")
    shell = patch_shell(shell)
    save(OUT / "index.html", shell.encode("utf-8"))

    print("Downloading main bundles...")
    js_name = re.search(r'src="(/assets/index-[^"]+\.js)"', shell)
    css_name = re.search(r'href="(/assets/index-[^"]+\.css)"', shell)
    if not js_name or not css_name:
        raise SystemExit("Could not find main asset names in shell")

    js_path = js_name.group(1)
    css_path = css_name.group(1)
    js_data = fetch(ORIGIN + js_path)
    css_data = fetch(ORIGIN + css_path)
    save(OUT / js_path.lstrip("/"), js_data)
    save(OUT / css_path.lstrip("/"), css_data)

    js_text = js_data.decode("utf-8", errors="replace")
    paths = collect_paths(js_text)
    paths.add("/images/pix-logo.webp")
    paths.add("/tenis/img/olympikus-logo.jpg")

    print(f"Downloading {len(paths)} static files...")
    for i, path in enumerate(sorted(paths), 1):
        try:
            save(OUT / path.lstrip("/"), fetch(ORIGIN + path))
        except Exception as exc:
            print(f"  SKIP {path}: {exc}")
        if i % 25 == 0:
            print(f"  ... {i}/{len(paths)}")

    print("Done.")


if __name__ == "__main__":
    main()
