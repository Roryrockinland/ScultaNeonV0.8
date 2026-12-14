#!/usr/bin/env bash
set -e

echo "============================================================"
echo " Sculta Neon v0.8 — 2D-to-3D Vector & Door Studio"
echo " Created by Rory Prayana (RORYROCKINLAND)"
echo "============================================================"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js not found. Download at: https://nodejs.org/"
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "[1/3] Installing frontend dependencies..."
  npm install
fi

BRIDGE_PID=""
if command -v python3 >/dev/null 2>&1; then
  echo "[2/3] Starting Local Python/MCP Bridge on http://127.0.0.1:8765 ..."
  python3 sculta_bridge.py &
  BRIDGE_PID=$!
else
  echo "[WARN] Python 3.10+ not found. Running in browser-only offline mode..."
fi

cleanup() {
  if [ -n "$BRIDGE_PID" ]; then
    kill "$BRIDGE_PID" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

echo "[3/3] Starting Sculta Neon Studio on http://localhost:5173 ..."
npm run dev
