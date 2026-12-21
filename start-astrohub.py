"""Build the local AstroHub client and start the loopback science gateway."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import webbrowser
from threading import Timer

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "apps" / "web"
if __name__ == "__main__":
    if "--build" in sys.argv or not (WEB / "dist" / "index.html").exists():
        npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
        if not npm:
            sys.exit("Node.js 22 LTS and npm are required for the initial build.")
        subprocess.run([npm, "ci"], cwd=WEB, check=True)
        subprocess.run([npm, "run", "build"], cwd=WEB, check=True)
    try:
        import uvicorn
    except ImportError:
        sys.exit("Install Python dependencies: python -m pip install -r science/requirements.txt")
    sys.path.insert(0, str(ROOT / "science"))
    if "--no-browser" not in sys.argv:
        Timer(1.5, lambda: webbrowser.open("http://127.0.0.1:8090")).start()
    uvicorn.run("app.main:app", host="127.0.0.1", port=8090)
