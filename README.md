# Sculta Neon v0.8 — 2D-to-3D Vector & Door Studio (Sculta v0.4.6 Generator)
<img width="1600" height="900" alt="gemini2" src="https://github.com/user-attachments/assets/3ad99ec0-56c0-4daa-acd6-a4b8039065d0" />
<img width="1600" height="900" alt="gemini1" src="https://github.com/user-attachments/assets/2e0233c0-eaa9-4888-b19c-3c9e7c76939f" />
<img width="1600" height="900" alt="gemini3" src="https://github.com/user-attachments/assets/03583a35-8c10-49d2-8d61-56118119b54d" />


**Sculta Neon v0.8** is a lightweight, 100% offline-capable **2D-to-3D Architectural Vector & Parametric Studio** engineered as a clean, beginner-friendly bridge and portal for the [**Sculta v0.4.6**](https://github.com/wrong-nebula/sculta) ecosystem.

Convert 2D silhouettes (`PNG`, `JPG`, `SVG`) or parametric architectural presets (Modern Tropis Doors, Grand Double Doors, Ventilation Rosters) into interactive 3D models, customize every part in real time, export directly to `.GLB` / `.OBJ`, and generate clean, manifold-aligned **Sculta v0.4.6** Python scripts ready for local CLI or MCP execution.

## Key Features & Functions

### 1. 2D Vector-to-3D Extrusion Engine v2
* **Light De-Blurring Pass:** Automatically stretches contrast, applies a 3x3 unsharp mask, and runs morphological closing to strip soft gray halos and light blur from uploaded images.
* **Mathematical Circle & Oval Perfection:** Analyzes contour circularity and radial variance so circular shapes remain perfect circles and ovals remain smooth ellipses.
* **True Interior Hole Cutouts:** Automatically detects enclosed openings (such as door glass panels or roster cutouts) and converts them into real `THREE.Shape.holes`.
* **Full SVG Support:** Reads `<path>`, `<rect>`, `<polygon>`, `<circle>`, and `<ellipse>` elements cleanly.
* **Built-in 1-Click Test Silhouettes:** Instantly test 3D hole cutouts and circle/oval snapping offline without uploading external files.

### 2. Interactive Three.js 3D Studio Viewport
* **Click-to-Select Raycasting:** Click any 3D sub-component directly in the viewport to inspect and customize it.
* **Per-Object Personalization:** Adjust manual colors, quick swatches, and individual `Width (X)`, `Height (Y)`, and `Depth (Z)` scale multipliers for any selected object.
* **Auto-Grounding (`Y = 0.000m`):** Traced assemblies automatically snap flush to the floor plane for clean BIM/CAD integration.
* **Viewport Controls:** Toggle Wireframe, Floor Grid, Orbit/Zoom, and Reset Camera with live triangle and part counters.

### 3. PBR Material Studio
* Includes architectural presets (**Indonesian Teak Wood**, **Matte Natural Wood**, **Obsidian Metal**, **Brushed Gold**, **Clear Arch Glass**, **Architectural Concrete**).
* Real-time tuning for **Roughness**, **Metalness**, and **Opacity/Transparency**, plus **Save as Custom Material** and **Apply to All Parts**.

### 4. Multi-Target Auto Save, Full Load & Undo/Redo History
* **Multi-Target Auto Save (`Save`):** One click saves your full project to browser **IndexedDB** and automatically downloads both `<projectName>.json` and `<projectName>.sculta`.
* **Bulletproof Full Load (`Load`):** Loads `.sculta`, `.json`, or saved IndexedDB entries with strict schema validation—restoring geometry, interior holes, custom PBR materials, and your entire Undo/Redo history without errors.
* **Undo / Redo & Interactive Timeline:** Supports `Ctrl+Z` / `Ctrl+Y` (up to 50 steps) with a clickable **History** tab to jump to any previous state.

### 5. Offline Command Bar & Clean Sculta v0.4.6 Generator
* **Deterministic Offline Command Bar:** Type commands like `double width 1.6 height 2.5 teak` or `roster concrete` with zero cloud/AI dependencies.
* **Manifold-Aligned Script Output:** Generates clean **Sculta v0.4.6** Python scripts (`.py`) avoiding broken `shell()` or colliding `union()` errors.
* **Direct Browser Exports:** Export `.GLB`, `.OBJ`, and `.py` completely offline.

### 6. Local Companion & MCP (Model Context Protocol) Bridge
* **Automatic Local Dependency Detection:** On startup, the studio checks `sculta_bridge.py` (`/api/health`) and displays individual floating MsgBox alerts with direct download links for any missing local tool. Alerts disappear automatically once installed.
* **MCP Ready:** Supports both HTTP JSON-RPC (`/mcp`) and `--mcp-stdio` mode via `sculta_bridge.py`.

## Important Warnings & Prerequisites

> **Browser Standalone vs. Native Local Execution**
> * **100% Browser Offline Mode** (3D preview, 2D vector tracing, PBR materials, IndexedDB save/load, and `.GLB` / `.OBJ` / `.py` downloads) works immediately with only **Node.js** to run the dev server.
> * **Native Sculta CLI & MCP Execution** (`Run MCP` button and `sculta_bridge.py`) requires installing the supporting tools listed below on your machine.
> * **2D Image Quality Notice:** For the sharpest 2D-to-3D extrusions, use clean, high-contrast black-on-white orthographic silhouettes without heavy perspective distortion or drop shadows.

### Required & Supporting Software

| Tool | Purpose | Official Download Link | Verify Command |
| :--- | :--- | :--- | :--- |
| **Node.js (v18+ / v20 LTS)** | Runs the Vite dev server, React UI, and Three.js bundler. | https://nodejs.org/ | `node --version` |
| **Python 3.10+** | Runs `sculta_bridge.py` (zero third-party pip packages required). | https://www.python.org/downloads/ | `python --version` |
| **Rust & Cargo Toolchain** | Required if compiling the native Sculta v0.4.6 engine from source. | https://rustup.rs/ | `rustc --version` |
| **Sculta v0.4.6 CLI** | Executes generated `.py` scripts natively via `sculta run`. | https://sculta3d.com/installation-guide/ | `sculta --version` |

## Manual Installation & Setup Guide

### 1. Clone or Extract the Repository
```bash
git clone https://github.com/Roryrockinland/Sculta-Neon-2D-to-3D-Vector-Studio.git
cd Sculta-Neon-2D-to-3D-Vector-Studio
```

### 2. Install Frontend Dependencies
```bash
npm install
```

### 3. Run on Localhost

#### Option A — Quick Start Scripts
* **Windows:** Double-click `start_windows.bat` (or run `start_windows.bat` in Command Prompt / PowerShell).
* **macOS / Linux:**
```bash
chmod +x start_unix.sh
./start_unix.sh
```

#### Option B — Manual Two-Terminal Setup
1. **Terminal 1 — Start the Local Python & MCP Bridge:**
```bash
python sculta_bridge.py
```
Bridge runs at `http://127.0.0.1:8765` (`/api/health`, `/api/execute`, `/mcp`).

2. **Terminal 2 — Start the Web Studio:**
```bash
npm run dev
```
Open **`http://localhost:5173`** in your browser.

### 4. Connecting to an MCP Client (Model Context Protocol)
Add the following entry to your MCP client configuration (see `mcp_config.example.json`):
```json
{
  "mcpServers": {
    "sculta-v046-studio": {
      "command": "python",
      "args": [
        "sculta_bridge.py",
        "--mcp-stdio"
      ]
    }
  }
}
```

## Credits & Appreciation

This project was created to honor and appreciate **`wrong-nebula`**, the creator of **Sculta** (https://github.com/wrong-nebula/sculta).

* **Core Geometry Target:** [wrong-nebula/sculta](https://github.com/wrong-nebula/sculta)
* **3D Engine & UI Stack:** Three.js, React 18, Vite, Lucide Icons, Tailwind CSS
* **AI Research & Engineering Support:** Powered by **Gemini Hydro & Neon**

## Creator & Contact

Created & Engineered by **Rory Prayana (`RORYROCKINLAND`)**

* **Instagram:** [@roryrockinland](https://instagram.com/roryrockinland)
* **Email:** [roryjnr181@gmail.com](mailto:roryjnr181@gmail.com)
* **TikTok:** [@roryrockinland](https://tiktok.com/@roryrockinland)
* **WhatsApp:** [+6285868441868](https://wa.me/6285868441868)
