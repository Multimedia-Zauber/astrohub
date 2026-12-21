# AstroHub Development

This document describes the first 0.1 Alpha development stack.

## Requirements

- PHP 8.2+ with PDO SQLite
- Composer
- Python 3.11+
- Node.js 22 LTS and npm

## 1. Science service

```bash
cd science
python -m venv .venv
```

Activate the virtual environment, then:

```bash
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8090 --reload
```

Check `http://127.0.0.1:8090/health`.

## 2. Core API

```bash
cd core
composer install
composer serve
```

Check `http://127.0.0.1:8080/api/v1/health`.

The first request creates the local SQLite database under `runtime/astrohub.sqlite`.

## 3. Web UI

```bash
cd apps/web
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`.

The working browser alpha uses the local Science provider gateway through the Vite proxy. Core API remains separately runnable; database integration is not yet connected to the browser alpha.

## Foundation ports

| Service | Address |
| --- | --- |
| Web/PWA | `127.0.0.1:5173` |
| Core API | `127.0.0.1:8080` |
| Science | `127.0.0.1:8090` |

These defaults are for local development only.

## Architecture rule

Target architecture: Core owns durable multi-device persistence. In the field alpha, browser storage supports disconnected operation and Astronomy Engine calculates ephemerides offline. The science gateway receives provider queries and independently caches upstream responses.

Run provider tests: `python -m unittest discover -s tests -p "test_*.py"` (install `httpx` as a test dependency). Run `npm ci && npm run build` in apps/web to type-check and bundle.
