#!/usr/bin/env python3
"""
Sculta Neon v0.8 — Local Companion & MCP (Model Context Protocol) Bridge Server
Target Engine: Sculta v0.4.6 (https://github.com/wrong-nebula/sculta)
Author: Rory Prayana (RORYROCKINLAND)
Zero third-party Python dependencies required (Python 3.10+ standard library).
Supports HTTP REST (/api/health, /api/execute, /mcp) and --mcp-stdio mode.
"""

import json
import platform
import shutil
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "127.0.0.1"
PORT = 8765
WORKSPACE_DIR = Path(__file__).resolve().parent / "workspace_exports"
WORKSPACE_DIR.mkdir(parents=True, exist_ok=True)


def detect_binary_version(cmd_name: str, version_arg: str = "--version"):
    exe_path = shutil.which(cmd_name)
    if not exe_path:
        return {"installed": False, "version": None, "path": None}
    try:
        proc = subprocess.run(
            [exe_path, version_arg],
            capture_output=True,
            text=True,
            timeout=5,
        )
        out = (proc.stdout or proc.stderr or "").strip().splitlines()
        ver = out[0] if out else "Installed"
        return {"installed": True, "version": ver, "path": exe_path}
    except Exception:
        return {"installed": True, "version": "Detected", "path": exe_path}


def get_environment_diagnostics():
    return {
        "status": "ok",
        "studio": "Sculta Neon v0.8",
        "author": "Rory Prayana (RORYROCKINLAND)",
        "platform": f"{platform.system()} {platform.release()}",
        "python_version": platform.python_version(),
        "workspace": str(WORKSPACE_DIR),
        "dependencies": {
            "node": detect_binary_version("node"),
            "python": {
                "installed": True,
                "version": f"Python {platform.python_version()}",
                "path": sys.executable,
            },
            "rust": detect_binary_version("rustc"),
            "sculta": detect_binary_version("sculta"),
        },
    }


def execute_sculta_script(project_name: str, script_code: str):
    safe_name = (
        "".join(c if c.isalnum() or c in ("_", "-") else "_" for c in project_name)
        or "ScultaModel"
    )
    script_path = WORKSPACE_DIR / f"{safe_name}_sculta_v046.py"
    script_path.write_text(script_code, encoding="utf-8")

    sculta_exe = shutil.which("sculta")
    if sculta_exe:
        try:
            proc = subprocess.run(
                [sculta_exe, "run", str(script_path)],
                cwd=str(WORKSPACE_DIR),
                capture_output=True,
                text=True,
                timeout=30,
            )
            return {
                "ok": proc.returncode == 0,
                "mode": "native_cli",
                "script_path": str(script_path),
                "message": f"Executed with Sculta CLI (exit {proc.returncode}). Output saved in {WORKSPACE_DIR}",
                "stdout": proc.stdout,
                "stderr": proc.stderr,
            }
        except Exception as exc:
            return {
                "ok": False,
                "mode": "native_cli_error",
                "script_path": str(script_path),
                "message": f"Sculta CLI error: {exc}",
            }

    return {
        "ok": True,
        "mode": "saved_fallback",
        "script_path": str(script_path),
        "message": (
            f"Saved clean Sculta v0.4.6 script to {script_path.name}. "
            "Install Sculta v0.4.6 CLI (https://sculta3d.com/installation-guide/) "
            "to run native builds, or export .GLB/.OBJ directly in browser."
        ),
    }


def handle_mcp_jsonrpc(payload: dict):
    req_id = payload.get("id")
    method = payload.get("method", "")
    params = payload.get("params") or {}

    if method == "initialize":
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "protocolVersion": "2024-11-05",
                "serverInfo": {
                    "name": "sculta-neon-v08-studio-mcp",
                    "version": "0.8.0",
                },
                "capabilities": {"tools": {}},
            },
        }

    if method == "tools/list":
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "result": {
                "tools": [
                    {
                        "name": "sculta_check_env",
                        "description": "Check installed Node.js, Python 3.10+, Rust/Cargo, and Sculta v0.4.6 CLI status.",
                        "inputSchema": {"type": "object", "properties": {}},
                    },
                    {
                        "name": "sculta_build_script",
                        "description": "Save and execute a Sculta v0.4.6 script inside workspace_exports.",
                        "inputSchema": {
                            "type": "object",
                            "properties": {
                                "projectName": {"type": "string"},
                                "script": {"type": "string"},
                            },
                            "required": ["projectName", "script"],
                        },
                    },
                ]
            },
        }

    if method == "tools/call":
        tool_name = params.get("name")
        args = params.get("arguments") or {}
        if tool_name == "sculta_check_env":
            diag = get_environment_diagnostics()
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": json.dumps(diag, indent=2)}]
                },
            }
        if tool_name == "sculta_build_script":
            res = execute_sculta_script(
                args.get("projectName", "MCP_ScultaModel"),
                args.get("script", ""),
            )
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "content": [{"type": "text", "text": json.dumps(res, indent=2)}]
                },
            }

    return {
        "jsonrpc": "2.0",
        "id": req_id,
        "error": {"code": -32601, "message": f"Method not found: {method}"},
    }


class BridgeHandler(BaseHTTPRequestHandler):
    def _send_json(self, data: dict, status: int = 200):
        body = json.dumps(data, indent=2).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self._send_json({"ok": True})

    def do_GET(self):
        if self.path.startswith("/api/health"):
            self._send_json(get_environment_diagnostics())
        else:
            self._send_json(
                {
                    "service": "Sculta Neon v0.8 Local & MCP Bridge",
                    "author": "Rory Prayana",
                }
            )

    def do_POST(self):
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            self._send_json({"ok": False, "message": "Invalid JSON payload"}, status=400)
            return

        if self.path.startswith("/api/execute"):
            result = execute_sculta_script(
                payload.get("projectName", "ScultaDoor3D"),
                payload.get("script", ""),
            )
            self._send_json(result)
        elif self.path.startswith("/mcp"):
            rpc_resp = handle_mcp_jsonrpc(payload)
            self._send_json(rpc_resp)
        else:
            self._send_json({"ok": False, "message": "Unknown endpoint"}, status=404)

    def log_message(self, fmt, *args):
        sys.stdout.write(f"[ScultaBridge] {self.address_string()} - {fmt % args}\n")


def run_stdio_mcp():
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
            resp = handle_mcp_jsonrpc(req)
            sys.stdout.write(json.dumps(resp) + "\n")
            sys.stdout.flush()
        except Exception as exc:
            err = {
                "jsonrpc": "2.0",
                "id": None,
                "error": {"code": -32700, "message": str(exc)},
            }
            sys.stdout.write(json.dumps(err) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    if "--mcp-stdio" in sys.argv:
        run_stdio_mcp()
    else:
        server = ThreadingHTTPServer((HOST, PORT), BridgeHandler)
        print("============================================================")
        print(" Sculta Neon v0.8 Local & MCP Bridge — Created by Rory Prayana")
        print(f" Listening on http://{HOST}:{PORT}")
        print(f" Health:   http://{HOST}:{PORT}/api/health")
        print(f" MCP HTTP: http://{HOST}:{PORT}/mcp")
        print("============================================================")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down Sculta Bridge.")
            server.server_close()
