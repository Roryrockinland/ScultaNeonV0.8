@echo off
title Sculta Neon v0.8 — 2D-to-3D Vector Studio (Rory Prayana)
echo ============================================================
echo  Sculta Neon v0.8 — 2D-to-3D Vector ^& Door Studio
echo  Created by Rory Prayana (RORYROCKINLAND)
echo ============================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js not found. Download at: https://nodejs.org/
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [1/3] Installing frontend dependencies...
    call npm install
)

where python >nul 2>nul
if errorlevel 1 (
    echo [WARN] Python 3.10+ not found. Starting browser-only mode...
) else (
    echo [2/3] Starting Local Python/MCP Bridge on http://127.0.0.1:8765 ...
    start "Sculta Neon MCP Bridge" cmd /k "python sculta_bridge.py"
)

echo [3/3] Starting Sculta Neon Studio on http://localhost:5173 ...
start "" "http://localhost:5173"
call npm run dev
