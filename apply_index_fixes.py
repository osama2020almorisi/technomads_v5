#!/usr/bin/env python3
# Run from the repository root: python apply_index_fixes.py
from pathlib import Path

path = Path("index.html")
if not path.exists():
    raise SystemExit("ERROR: index.html not found. Run this script from the repository root.")

html = path.read_text(encoding="utf-8")
changes = [
    (
        '<link rel="alternate" hreflang="en" href="https://te-2026.netlify.app/">',
        ''
    ),
    (
        '<meta property="og:image:type" content="image/svg+xml">',
        '<meta property="og:image:type" content="image/png">'
    ),
    (
        '<meta name="twitter:image" content="https://te-2026.netlify.app/assets/images/og/og-1.svg">',
        '<meta name="twitter:image" content="https://te-2026.netlify.app/assets/images/og/og-1.png">'
    ),
    (
        '"image": "https://te-2026.netlify.app/assets/images/og/og-1.svg"',
        '"image": "https://te-2026.netlify.app/assets/images/og/og-1.png"'
    )
]

updated = html
applied = []
for old, new in changes:
    if old in updated:
        updated = updated.replace(old, new)
        applied.append(old[:90])
    else:
        print("NOTICE: marker not found (may already be fixed):", old[:90])

if updated == html:
    print("No changes needed; index.html already appears updated.")
else:
    backup = path.with_name("index.html.before-pwa-seo-fix.bak")
    if not backup.exists():
        backup.write_text(html, encoding="utf-8")
    path.write_text(updated, encoding="utf-8")
    print("Updated index.html. Backup created:", backup.name)
    print("Applied changes:", len(applied))
