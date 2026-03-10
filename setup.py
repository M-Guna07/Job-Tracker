"""
setup.py  —  Run this ONCE before starting the app.
It creates all required folders and verifies your files are in the right place.
Usage:  python setup.py
"""
import os, sys

BASE = os.path.dirname(os.path.abspath(__file__))

REQUIRED_DIRS = [
    os.path.join(BASE, "templates"),
    os.path.join(BASE, "static"),
    os.path.join(BASE, "static", "css"),
    os.path.join(BASE, "static", "js"),
]

REQUIRED_FILES = {
    os.path.join(BASE, "app.py"):                       "app.py",
    os.path.join(BASE, "templates", "index.html"):      "templates/index.html",
    os.path.join(BASE, "static", "css", "style.css"):   "static/css/style.css",
    os.path.join(BASE, "static", "js",  "app.js"):      "static/js/app.js",
}

print("\n=== JobTracker Setup ===\n")

# Create missing folders
for d in REQUIRED_DIRS:
    if not os.path.exists(d):
        os.makedirs(d)
        print(f"  Created folder:  {os.path.relpath(d, BASE)}")
    else:
        print(f"  Folder OK:       {os.path.relpath(d, BASE)}")

print()

# Check files
missing = []
for path, name in REQUIRED_FILES.items():
    if os.path.exists(path):
        print(f"  File OK:   {name}")
    else:
        print(f"  MISSING:   {name}  <-- place this file here!")
        missing.append(name)

print()

if missing:
    print("⚠  Some files are missing. Place them in the correct locations above.")
    print("   Then run:  python app.py\n")
    sys.exit(1)
else:
    print("✅  All files are in the right place!")
    print("👉  Run:  python app.py")
    print("🌐  Then open:  http://localhost:5000\n")
