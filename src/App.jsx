import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import {
  AlertTriangle,
  Box,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FolderOpen,
  Grid3x3,
  History,
  Info,
  Layers,
  Mail,
  Palette,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  Terminal,
  Trash2,
  Undo2,
  Upload,
  Wand2,
  X
} from 'lucide-react';

// ============================================================================
// 1. DEPENDENCY SPECS, BUILT-IN PBR MATERIALS & CONSTANTS (100% ENGLISH)
// ============================================================================

const DEPENDENCY_SPECS = [
  {
    key: 'node',
    label: 'Node.js (v18+ / v20 LTS)',
    url: 'https://nodejs.org/',
    reason: 'Required to run the local Vite dev server, bundle Three.js, and serve the studio on localhost.'
  },
  {
    key: 'python',
    label: 'Python 3.10+',
    url: 'https://www.python.org/downloads/',
    reason: 'Required to run sculta_bridge.py for local REST endpoints (/api/health, /api/execute) and MCP stdio/HTTP.'
  },
  {
    key: 'rust',
    label: 'Rust & Cargo Toolchain',
    url: 'https://rustup.rs/',
    reason: 'Required when compiling or updating the native Sculta v0.4.6 geometry engine from source.'
  },
  {
    key: 'sculta',
    label: 'Sculta v0.4.6 CLI',
    url: 'https://sculta3d.com/installation-guide/',
    reason: 'Required for native CLI script execution via MCP (browser .GLB/.OBJ export works 100% offline).'
  }
];

const QUICK_SWATCHES = ['#78350f', '#18181b', '#cbd5e1', '#d97706', '#38bdf8', '#9a3412', '#06b6d4', '#10b981'];

const BUILTIN_MATERIALS = [
  {
    id: 'indonesian_teak',
    name: 'Indonesian Teak Wood',
    color: '#78350f',
    roughness: 0.65,
    metalness: 0.05,
    opacity: 1.0,
    transparent: false
  },
  {
    id: 'matte_wood',
    name: 'Matte Natural Wood',
    color: '#92400e',
    roughness: 0.78,
    metalness: 0.02,
    opacity: 1.0,
    transparent: false
  },
  {
    id: 'matte_obsidian',
    name: 'Obsidian Metal',
    color: '#18181b',
    roughness: 0.42,
    metalness: 0.65,
    opacity: 1.0,
    transparent: false
  },
  {
    id: 'luxury_gold',
    name: 'Brushed Gold',
    color: '#d97706',
    roughness: 0.28,
    metalness: 0.88,
    opacity: 1.0,
    transparent: false
  },
  {
    id: 'frosted_glass',
    name: 'Clear Arch Glass',
    color: '#38bdf8',
    roughness: 0.12,
    metalness: 0.08,
    opacity: 0.36,
    transparent: true
  },
  {
    id: 'terracotta_concrete',
    name: 'Architectural Concrete',
    color: '#9a3412',
    roughness: 0.86,
    metalness: 0.04,
    opacity: 1.0,
    transparent: false
  }
];

const MAX_HISTORY = 50;
const DB_NAME = 'sculta_neon_v08_db';
const STORE_NAME = 'projects';
const LS_FALLBACK_KEY = 'sculta_neon_v08_fallback';

// ============================================================================
// 2. INDEXEDDB + LOCALSTORAGE FALLBACK PERSISTENCE
// ============================================================================

function openStudioDb() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveProjectLocal(project) {
  const payload = { ...project, updatedAt: Date.now() };
  try {
    const db = await openStudioDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    try {
      const existing = JSON.parse(localStorage.getItem(LS_FALLBACK_KEY) || '[]');
      const filtered = existing.filter((p) => p.id !== payload.id);
      filtered.unshift(payload);
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(filtered.slice(0, 20)));
      return true;
    } catch {
      return false;
    }
  }
}

async function listProjectsLocal() {
  try {
    const db = await openStudioDb();
    const items = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    return items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    try {
      return JSON.parse(localStorage.getItem(LS_FALLBACK_KEY) || '[]');
    } catch {
      return [];
    }
  }
}

async function deleteProjectLocal(id) {
  try {
    const db = await openStudioDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch {
    try {
      const existing = JSON.parse(localStorage.getItem(LS_FALLBACK_KEY) || '[]');
      localStorage.setItem(
        LS_FALLBACK_KEY,
        JSON.stringify(existing.filter((p) => p.id !== id))
      );
      return true;
    } catch {
      return false;
    }
  }
}

// ============================================================================
// 3. VECTOR TRACER v2 (DE-BLUR, CIRCLE/OVAL PERFECTION, TRUE HOLES & SVG PATH)
// ============================================================================

function perpendicularDistance(pt, lineStart, lineEnd) {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;
  const mag = Math.hypot(dx, dy);
  if (mag === 0) return Math.hypot(pt.x - lineStart.x, pt.y - lineStart.y);
  const u = ((pt.x - lineStart.x) * dx + (pt.y - lineStart.y) * dy) / (mag * mag);
  const ix = lineStart.x + u * dx;
  const iy = lineStart.y + u * dy;
  return Math.hypot(pt.x - ix, pt.y - iy);
}

function simplifyPolygon(points, epsilon = 0.012) {
  if (!points || points.length <= 3) return points || [];
  let maxDist = 0;
  let index = 0;
  const end = points.length - 1;

  for (let i = 1; i < end; i++) {
    const d = perpendicularDistance(points[i], points[0], points[end]);
    if (d > maxDist) {
      index = i;
      maxDist = d;
    }
  }

  if (maxDist > epsilon) {
    const left = simplifyPolygon(points.slice(0, index + 1), epsilon);
    const right = simplifyPolygon(points.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [points[0], points[end]];
}

function cleanVectorLoop(points, cleanupStrength = 0.35) {
  if (!points || points.length < 3) return [];
  const deduped = [];
  for (let i = 0; i < points.length; i++) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.hypot(points[i].x - prev.x, points[i].y - prev.y) > 0.002) {
      deduped.push(points[i]);
    }
  }
  if (deduped.length < 3) return [];
  const epsilon = 0.003 + cleanupStrength * 0.035;
  const simplified = simplifyPolygon(deduped, epsilon);
  return simplified.length >= 3 ? simplified : deduped;
}

function polygonArea(pts) {
  let area = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    area += (pts[j].x + pts[i].x) * (pts[j].y - pts[i].y);
  }
  return Math.abs(area / 2);
}

function polygonPerimeter(pts) {
  let p = 0;
  for (let i = 0; i < pts.length; i++) {
    const next = pts[(i + 1) % pts.length];
    p += Math.hypot(next.x - pts[i].x, next.y - pts[i].y);
  }
  return p;
}

function perfectShapeLoop(points, cleanupStrength = 0.35) {
  if (!points || points.length < 6) {
    return { points: cleanVectorLoop(points, cleanupStrength), shapeType: 'Crisp Polygon' };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const w = maxX - minX;
  const h = maxY - minY;
  if (w < 0.01 || h < 0.01) {
    return { points: cleanVectorLoop(points, cleanupStrength), shapeType: 'Crisp Polygon' };
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = w / 2;
  const ry = h / 2;

  const area = polygonArea(points);
  const perim = polygonPerimeter(points);
  const circularity = perim > 0 ? (4 * Math.PI * area) / (perim * perim) : 0;

  let radialErrSum = 0;
  for (const p of points) {
    const nx = (p.x - cx) / rx;
    const ny = (p.y - cy) / ry;
    const r = Math.hypot(nx, ny);
    radialErrSum += Math.abs(r - 1.0);
  }
  const meanRadialErr = radialErrSum / points.length;

  if (circularity > 0.78 && meanRadialErr < 0.095) {
    const aspect = Math.min(w, h) / Math.max(w, h);
    const isCircle = aspect > 0.9;
    const finalRx = isCircle ? (rx + ry) / 2 : rx;
    const finalRy = isCircle ? (rx + ry) / 2 : ry;
    const segs = 48;
    const smoothPts = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      smoothPts.push({
        x: cx + Math.cos(a) * finalRx,
        y: cy + Math.sin(a) * finalRy
      });
    }
    return {
      points: smoothPts,
      shapeType: isCircle ? 'Perfect Circle' : 'Perfect Oval'
    };
  }

  return {
    points: cleanVectorLoop(points, cleanupStrength),
    shapeType: 'Crisp Polygon'
  };
}

function buildDeblurredMask(imgData, size, threshold, invert) {
  const lum = new Float32Array(size * size);
  let minL = 255;
  let maxL = 0;

  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    const v = 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
    lum[i] = v;
    if (v < minL) minL = v;
    if (v > maxL) maxL = v;
  }

  const range = Math.max(maxL - minL, 1);
  for (let i = 0; i < size * size; i++) {
    lum[i] = ((lum[i] - minL) / range) * 255;
  }

  const sharp = new Float32Array(size * size);
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const c = y * size + x;
      const avg =
        (lum[c - size - 1] +
          lum[c - size] +
          lum[c - size + 1] +
          lum[c - 1] +
          lum[c] +
          lum[c + 1] +
          lum[c + size - 1] +
          lum[c + size] +
          lum[c + size + 1]) /
        9;
      sharp[c] = Math.min(255, Math.max(0, lum[c] + 1.45 * (lum[c] - avg)));
    }
  }

  const rawMask = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) {
    const v = sharp[i] || lum[i];
    rawMask[i] = (invert ? v > threshold : v < threshold) ? 1 : 0;
  }

  const dilated = new Uint8Array(size * size);
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const c = y * size + x;
      dilated[c] =
        rawMask[c] || rawMask[c - 1] || rawMask[c + 1] || rawMask[c - size] || rawMask[c + size]
          ? 1
          : 0;
    }
  }

  const closed = new Uint8Array(size * size);
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const c = y * size + x;
      closed[c] =
        dilated[c] && dilated[c - 1] && dilated[c + 1] && dilated[c - size] && dilated[c + size]
          ? 1
          : 0;
    }
  }

  return closed;
}

function pointInPolygon(pt, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function extractConnectedComponents(mask, size, targetVal, minPixels) {
  const visited = new Uint8Array(size * size);
  const components = [];
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const startIdx = y * size + x;
      if (mask[startIdx] === targetVal && !visited[startIdx]) {
        const queue = [[x, y]];
        let head = 0;
        visited[startIdx] = 1;
        const pixels = [];
        let touchesBorder = false;

        while (head < queue.length) {
          const [cx, cy] = queue[head++];
          pixels.push([cx, cy]);
          if (cx === 0 || cy === 0 || cx === size - 1 || cy === size - 1) {
            touchesBorder = true;
          }
          for (const [dx, dy] of dirs) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx >= 0 && nx < size && ny >= 0 && ny < size) {
              const nIdx = ny * size + nx;
              if (mask[nIdx] === targetVal && !visited[nIdx]) {
                visited[nIdx] = 1;
                queue.push([nx, ny]);
              }
            }
          }
        }

        if (pixels.length >= minPixels) {
          components.push({ pixels, touchesBorder });
        }
      }
    }
  }
  return components;
}

function traceMooreBoundary(pixelSet, size, pixels) {
  let start = pixels[0];
  for (const p of pixels) {
    if (p[1] < start[1] || (p[1] === start[1] && p[0] < start[0])) {
      start = p;
    }
  }

  const dirs = [
    [0, -1],
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1]
  ];

  const contour = [start];
  let curr = start;
  let backDir = 6;
  const maxSteps = size * size * 2;

  for (let step = 0; step < maxSteps; step++) {
    let found = false;
    for (let i = 1; i <= 8; i++) {
      const dIdx = (backDir + i) % 8;
      const nx = curr[0] + dirs[dIdx][0];
      const ny = curr[1] + dirs[dIdx][1];
      if (nx >= 0 && nx < size && ny >= 0 && ny < size && pixelSet.has(ny * size + nx)) {
        curr = [nx, ny];
        backDir = (dIdx + 4) % 8;
        if (curr[0] === start[0] && curr[1] === start[1] && contour.length > 3) {
          return contour;
        }
        contour.push(curr);
        found = true;
        break;
      }
    }
    if (!found) break;
  }
  return contour;
}

function parseSvgPolygons(svgText, cleanupStrength) {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, 'image/svg+xml');
    const elements = Array.from(doc.querySelectorAll('path, rect, polygon, circle, ellipse'));
    if (elements.length === 0) return [];

    const tempSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    tempSvg.style.position = 'fixed';
    tempSvg.style.left = '-9999px';
    tempSvg.style.width = '0';
    tempSvg.style.height = '0';
    document.body.appendChild(tempSvg);

    const rawLoops = [];
    try {
      elements.slice(0, 24).forEach((el) => {
        const tag = el.tagName.toLowerCase();
        let pts = [];
        let forcedShapeType = null;

        if (tag === 'rect') {
          const x = parseFloat(el.getAttribute('x') || 0);
          const y = parseFloat(el.getAttribute('y') || 0);
          const w = parseFloat(el.getAttribute('width') || 100);
          const h = parseFloat(el.getAttribute('height') || 100);
          pts = [
            { x, y },
            { x: x + w, y },
            { x: x + w, y: y + h },
            { x, y: y + h }
          ];
        } else if (tag === 'polygon') {
          const nums = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number);
          for (let i = 0; i + 1 < nums.length; i += 2) {
            pts.push({ x: nums[i], y: nums[i + 1] });
          }
        } else if (tag === 'circle') {
          const cx = parseFloat(el.getAttribute('cx') || 0);
          const cy = parseFloat(el.getAttribute('cy') || 0);
          const r = parseFloat(el.getAttribute('r') || 20);
          const segs = 48;
          for (let i = 0; i < segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
          }
          forcedShapeType = 'Perfect Circle';
        } else if (tag === 'ellipse') {
          const cx = parseFloat(el.getAttribute('cx') || 0);
          const cy = parseFloat(el.getAttribute('cy') || 0);
          const rx = parseFloat(el.getAttribute('rx') || 30);
          const ry = parseFloat(el.getAttribute('ry') || 20);
          const segs = 48;
          for (let i = 0; i < segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
          }
          forcedShapeType =
            Math.abs(rx - ry) / Math.max(rx, ry, 1) < 0.1 ? 'Perfect Circle' : 'Perfect Oval';
        } else if (tag === 'path') {
          const d = el.getAttribute('d');
          if (d) {
            const pathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            pathEl.setAttribute('d', d);
            tempSvg.appendChild(pathEl);
            const totalLen = pathEl.getTotalLength();
            if (totalLen > 1) {
              const samples = Math.min(120, Math.max(24, Math.floor(totalLen / 4)));
              for (let i = 0; i < samples; i++) {
                const p = pathEl.getPointAtLength((i / samples) * totalLen);
                pts.push({ x: p.x, y: p.y });
              }
            }
          }
        }
        if (pts.length >= 3) rawLoops.push({ pts, forcedShapeType });
      });
    } finally {
      document.body.removeChild(tempSvg);
    }

    if (rawLoops.length === 0) return [];

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    rawLoops.forEach(({ pts }) =>
      pts.forEach((p) => {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      })
    );
    const span = Math.max(maxX - minX, maxY - minY, 1);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    const normalized = rawLoops
      .map(({ pts, forcedShapeType }) => {
        const norm = pts.map((p) => ({
          x: ((p.x - cx) / span) * 1.8,
          y: ((cy - p.y) / span) * 2.2
        }));
        const perfected = forcedShapeType
          ? { points: norm, shapeType: forcedShapeType }
          : perfectShapeLoop(norm, cleanupStrength);
        return {
          points: perfected.points,
          shapeType: perfected.shapeType,
          area: polygonArea(perfected.points)
        };
      })
      .filter((l) => l.points.length >= 3 && l.area > 0.002);

    normalized.sort((a, b) => b.area - a.area);

    const solids = [];
    const palette = ['#06b6d4', '#10b981', '#78350f', '#9a3412'];

    normalized.forEach((item) => {
      const parent = solids.find((s) => pointInPolygon(item.points[0], s.points));
      if (parent) {
        parent.holes.push(item.points);
      } else {
        const idx = solids.length;
        solids.push({
          id: `svg_part_${idx + 1}`,
          name: idx === 0 ? 'Primary SVG Frame' : `SVG Solid #${idx + 1}`,
          shapeType: item.shapeType,
          points: item.points,
          holes: [],
          depth: 0.14,
          zOffset: idx * 0.008,
          partScale: { x: 1, y: 1, z: 1 },
          color: palette[idx % palette.length],
          roughness: 0.45,
          metalness: 0.2,
          opacity: 1.0,
          transparent: false,
          materialPreset: 'custom'
        });
      }
    });

    return solids;
  } catch {
    return [];
  }
}

async function traceImageToPolygons(source, options = {}) {
  const { threshold = 140, invert = false, cleanupStrength = 0.35, resolution = 160 } = options;

  if (typeof source === 'string' && source.trim().startsWith('<svg')) {
    const svgPolys = parseSvgPolygons(source, cleanupStrength);
    if (svgPolys.length > 0) return svgPolys;
  } else if (
    source instanceof File &&
    (source.type === 'image/svg+xml' || source.name.toLowerCase().endsWith('.svg'))
  ) {
    const svgText = await source.text();
    const svgPolys = parseSvgPolygons(svgText, cleanupStrength);
    if (svgPolys.length > 0) return svgPolys;
  }

  let dataUrl = '';
  if (typeof source === 'string') {
    dataUrl = source;
  } else {
    dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(source);
    });
  }

  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = dataUrl;
  });

  const gridSize = resolution;
  const canvas = document.createElement('canvas');
  canvas.width = gridSize;
  canvas.height = gridSize;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, gridSize, gridSize);

  const pad = Math.floor(gridSize * 0.06);
  const scale = Math.min((gridSize - pad * 2) / img.width, (gridSize - pad * 2) / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, (gridSize - w) / 2, (gridSize - h) / 2, w, h);

  const imgData = ctx.getImageData(0, 0, gridSize, gridSize).data;
  const mask = buildDeblurredMask(imgData, gridSize, threshold, invert);

  const minSolidPx = Math.max(16, Math.floor(gridSize * gridSize * 0.0008));
  const fgComps = extractConnectedComponents(mask, gridSize, 1, minSolidPx);
  fgComps.sort((a, b) => b.pixels.length - a.pixels.length);

  const minHolePx = Math.max(10, Math.floor(gridSize * gridSize * 0.0005));
  const bgComps = extractConnectedComponents(mask, gridSize, 0, minHolePx).filter(
    (c) => !c.touchesBorder
  );

  const holePolygons = bgComps
    .map((comp) => {
      const pSet = new Set(comp.pixels.map(([x, y]) => y * gridSize + x));
      const boundary = traceMooreBoundary(pSet, gridSize, comp.pixels);
      const norm = boundary.map(([px, py]) => ({
        x: (px / gridSize - 0.5) * 2.0,
        y: (0.5 - py / gridSize) * 2.2
      }));
      return perfectShapeLoop(norm, cleanupStrength).points;
    })
    .filter((pts) => pts.length >= 3);

  const palette = ['#06b6d4', '#10b981', '#78350f', '#9a3412'];

  return fgComps.slice(0, 10).map((comp, idx) => {
    const pSet = new Set(comp.pixels.map(([x, y]) => y * gridSize + x));
    const boundary = traceMooreBoundary(pSet, gridSize, comp.pixels);
    const norm = boundary.map(([px, py]) => ({
      x: (px / gridSize - 0.5) * 2.0,
      y: (0.5 - py / gridSize) * 2.2
    }));
    const perfected = perfectShapeLoop(norm, cleanupStrength);
    const attachedHoles = holePolygons.filter(
      (hPts) => perfected.points.length >= 3 && pointInPolygon(hPts[0], perfected.points)
    );

    return {
      id: `traced_part_${idx + 1}`,
      name: idx === 0 ? 'Primary Traced Body' : `Traced Detail #${idx + 1}`,
      shapeType: perfected.shapeType,
      points: perfected.points,
      holes: attachedHoles,
      depth: idx === 0 ? 0.14 : 0.18,
      zOffset: idx === 0 ? 0 : 0.015,
      partScale: { x: 1, y: 1, z: 1 },
      color: palette[idx % palette.length],
      roughness: 0.45,
      metalness: 0.2,
      opacity: 1.0,
      transparent: false,
      materialPreset: 'custom'
    };
  });
}

function buildTestSilhouetteSvg(type) {
  if (type === 'glass_door') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 320">
      <rect x="20" y="10" width="160" height="300" fill="#000"/>
      <rect x="44" y="34" width="112" height="105" fill="#fff"/>
      <rect x="44" y="160" width="48" height="118" fill="#fff"/>
      <rect x="108" y="160" width="48" height="118" fill="#fff"/>
    </svg>`;
  }
  if (type === 'circle_oval_window') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 300">
      <ellipse cx="120" cy="150" rx="92" ry="128" fill="#000"/>
      <circle cx="120" cy="96" r="44" fill="#fff"/>
      <ellipse cx="120" cy="204" rx="52" ry="38" fill="#fff"/>
    </svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
    <rect x="12" y="12" width="216" height="216" fill="#000"/>
    <polygon points="120,34 206,120 120,206 34,120" fill="#fff"/>
    <rect x="92" y="92" width="56" height="56" fill="#000"/>
    <circle cx="52" cy="52" r="16" fill="#fff"/>
    <circle cx="188" cy="52" r="16" fill="#fff"/>
    <circle cx="52" cy="188" r="16" fill="#fff"/>
    <circle cx="188" cy="188" r="16" fill="#fff"/>
  </svg>`;
}

// ============================================================================
// 4. PARAMETRIC PRESETS & SCULTA v0.4.6 CLEAN SCRIPT GENERATOR
// ============================================================================

function getPresetParts(presetKey, dims, existingParts = []) {
  const { width, height, depth } = dims;
  const hw = width / 2;
  const frameThick = Math.min(0.11, width * 0.11);
  const frameDepth = depth * 1.4;

  const existingMap = new Map((existingParts || []).map((p) => [p.id, p]));
  const withMaterial = (basePart) => {
    const prev = existingMap.get(basePart.id);
    if (!prev) return { ...basePart, partScale: { x: 1, y: 1, z: 1 } };
    return {
      ...basePart,
      partScale: prev.partScale ? { ...prev.partScale } : { x: 1, y: 1, z: 1 },
      color: prev.color ?? basePart.color,
      roughness: prev.roughness ?? basePart.roughness,
      metalness: prev.metalness ?? basePart.metalness,
      opacity: prev.opacity ?? basePart.opacity,
      transparent: prev.transparent ?? basePart.transparent,
      materialPreset: prev.materialPreset ?? basePart.materialPreset
    };
  };

  if (presetKey === 'double_panel_door') {
    const innerW = width - frameThick * 2;
    const innerH = height - frameThick;
    const leafW = innerW / 2 - 0.01;
    return [
      withMaterial({
        id: 'jamb_left',
        name: 'Left Door Jamb',
        size: [frameThick, height, frameDepth],
        pos: [-hw + frameThick / 2, height / 2, 0],
        color: '#18181b',
        roughness: 0.42,
        metalness: 0.65,
        opacity: 1,
        transparent: false,
        materialPreset: 'matte_obsidian'
      }),
      withMaterial({
        id: 'jamb_right',
        name: 'Right Door Jamb',
        size: [frameThick, height, frameDepth],
        pos: [hw - frameThick / 2, height / 2, 0],
        color: '#18181b',
        roughness: 0.42,
        metalness: 0.65,
        opacity: 1,
        transparent: false,
        materialPreset: 'matte_obsidian'
      }),
      withMaterial({
        id: 'jamb_top',
        name: 'Top Header Frame',
        size: [width, frameThick, frameDepth],
        pos: [0, height - frameThick / 2, 0],
        color: '#18181b',
        roughness: 0.42,
        metalness: 0.65,
        opacity: 1,
        transparent: false,
        materialPreset: 'matte_obsidian'
      }),
      withMaterial({
        id: 'leaf_left',
        name: 'Left Door Leaf',
        size: [leafW, innerH - 0.01, depth],
        pos: [-leafW / 2 - 0.004, (innerH - 0.01) / 2, 0],
        color: '#78350f',
        roughness: 0.65,
        metalness: 0.05,
        opacity: 1,
        transparent: false,
        materialPreset: 'indonesian_teak'
      }),
      withMaterial({
        id: 'leaf_right',
        name: 'Right Door Leaf',
        size: [leafW, innerH - 0.01, depth],
        pos: [leafW / 2 + 0.004, (innerH - 0.01) / 2, 0],
        color: '#78350f',
        roughness: 0.65,
        metalness: 0.05,
        opacity: 1,
        transparent: false,
        materialPreset: 'indonesian_teak'
      }),
      withMaterial({
        id: 'handle_left',
        name: 'Left Pull Handle',
        size: [0.028, 0.42, 0.05],
        pos: [-0.065, height * 0.46, depth / 2 + 0.025],
        color: '#d97706',
        roughness: 0.28,
        metalness: 0.88,
        opacity: 1,
        transparent: false,
        materialPreset: 'luxury_gold'
      }),
      withMaterial({
        id: 'handle_right',
        name: 'Right Pull Handle',
        size: [0.028, 0.42, 0.05],
        pos: [0.065, height * 0.46, depth / 2 + 0.025],
        color: '#d97706',
        roughness: 0.28,
        metalness: 0.88,
        opacity: 1,
        transparent: false,
        materialPreset: 'luxury_gold'
      })
    ];
  }

  if (presetKey === 'arch_roster') {
    const rim = Math.min(0.08, width * 0.1);
    return [
      withMaterial({
        id: 'roster_bottom',
        name: 'Bottom Roster Frame',
        size: [width, rim, depth],
        pos: [0, rim / 2, 0],
        color: '#9a3412',
        roughness: 0.86,
        metalness: 0.04,
        opacity: 1,
        transparent: false,
        materialPreset: 'terracotta_concrete'
      }),
      withMaterial({
        id: 'roster_top',
        name: 'Top Roster Frame',
        size: [width, rim, depth],
        pos: [0, height - rim / 2, 0],
        color: '#9a3412',
        roughness: 0.86,
        metalness: 0.04,
        opacity: 1,
        transparent: false,
        materialPreset: 'terracotta_concrete'
      }),
      withMaterial({
        id: 'roster_left',
        name: 'Left Roster Frame',
        size: [rim, height, depth],
        pos: [-hw + rim / 2, height / 2, 0],
        color: '#9a3412',
        roughness: 0.86,
        metalness: 0.04,
        opacity: 1,
        transparent: false,
        materialPreset: 'terracotta_concrete'
      }),
      withMaterial({
        id: 'roster_right',
        name: 'Right Roster Frame',
        size: [rim, height, depth],
        pos: [hw - rim / 2, height / 2, 0],
        color: '#9a3412',
        roughness: 0.86,
        metalness: 0.04,
        opacity: 1,
        transparent: false,
        materialPreset: 'terracotta_concrete'
      }),
      withMaterial({
        id: 'roster_fin_left',
        name: 'Left Ventilation Fin',
        size: [width * 0.26, height * 0.64, depth * 0.84],
        pos: [-width * 0.18, height / 2, 0],
        color: '#cbd5e1',
        roughness: 0.65,
        metalness: 0.12,
        opacity: 1,
        transparent: false,
        materialPreset: 'custom'
      }),
      withMaterial({
        id: 'roster_fin_right',
        name: 'Right Ventilation Fin',
        size: [width * 0.26, height * 0.64, depth * 0.84],
        pos: [width * 0.18, height / 2, 0],
        color: '#cbd5e1',
        roughness: 0.65,
        metalness: 0.12,
        opacity: 1,
        transparent: false,
        materialPreset: 'custom'
      })
    ];
  }

  const innerW = width - frameThick * 2;
  const innerH = height - frameThick;
  return [
    withMaterial({
      id: 'jamb_left',
      name: 'Left Door Jamb',
      size: [frameThick, height, frameDepth],
      pos: [-hw + frameThick / 2, height / 2, 0],
      color: '#18181b',
      roughness: 0.42,
      metalness: 0.65,
      opacity: 1,
      transparent: false,
      materialPreset: 'matte_obsidian'
    }),
    withMaterial({
      id: 'jamb_right',
      name: 'Right Door Jamb',
      size: [frameThick, height, frameDepth],
      pos: [hw - frameThick / 2, height / 2, 0],
      color: '#18181b',
      roughness: 0.42,
      metalness: 0.65,
      opacity: 1,
      transparent: false,
      materialPreset: 'matte_obsidian'
    }),
    withMaterial({
      id: 'jamb_top',
      name: 'Top Header Frame',
      size: [width, frameThick, frameDepth],
      pos: [0, height - frameThick / 2, 0],
      color: '#18181b',
      roughness: 0.42,
      metalness: 0.65,
      opacity: 1,
      transparent: false,
      materialPreset: 'matte_obsidian'
    }),
    withMaterial({
      id: 'door_leaf',
      name: 'Primary Door Leaf',
      size: [innerW - 0.012, innerH - 0.01, depth],
      pos: [0, (innerH - 0.01) / 2, 0],
      color: '#78350f',
      roughness: 0.65,
      metalness: 0.05,
      opacity: 1,
      transparent: false,
      materialPreset: 'indonesian_teak'
    }),
    withMaterial({
      id: 'vertical_glass_inlay',
      name: 'Architectural Glass Inlay',
      size: [0.09, innerH - 0.22, depth + 0.012],
      pos: [-innerW * 0.22, innerH / 2, 0],
      color: '#38bdf8',
      roughness: 0.12,
      metalness: 0.08,
      opacity: 0.36,
      transparent: true,
      materialPreset: 'frosted_glass'
    }),
    withMaterial({
      id: 'door_handle_front',
      name: 'Front Pull Handle',
      size: [0.032, 0.42, 0.055],
      pos: [innerW * 0.34, height * 0.46, depth / 2 + 0.028],
      color: '#d97706',
      roughness: 0.28,
      metalness: 0.88,
      opacity: 1,
      transparent: false,
      materialPreset: 'luxury_gold'
    }),
    withMaterial({
      id: 'door_handle_back',
      name: 'Rear Pull Handle',
      size: [0.032, 0.42, 0.055],
      pos: [innerW * 0.34, height * 0.46, -(depth / 2 + 0.028)],
      color: '#d97706',
      roughness: 0.28,
      metalness: 0.88,
      opacity: 1,
      transparent: false,
      materialPreset: 'luxury_gold'
    })
  ];
}

function generateScultaV046Script({
  projectName = 'ModernTropis_Door_v046',
  mode = 'preset',
  parts = [],
  tracedPolygons = [],
  scale = { x: 1, y: 1, z: 1 },
  extrudeHeight = 0.14
}) {
  const lines = [
    `# ============================================================================`,
    `# Sculta v0.4.6 Procedural 3D CAD/BIM Script`,
    `# Generated by: Sculta Neon v0.8 (100% Offline Studio)`,
    `# Project: ${projectName}`,
    `# Author: Rory Prayana (RORYROCKINLAND)`,
    `# Note: Manifold-aligned solids grounded at Y = 0.000m (no shell() or broken union())`,
    `# ============================================================================`,
    ``,
    `import sculta as sc`,
    ``,
    `scene = sc.Scene(name="${projectName}", units="meters")`,
    `assembly = sc.Group(name="${projectName}_Assembly")`,
    ``
  ];

  if (mode === 'traced' && tracedPolygons.length > 0) {
    lines.push(`# --- 2D Vector-Traced Extruded Polygons (with True Hole Cutouts) ---`);
    tracedPolygons.forEach((poly, idx) => {
      if (!poly.points || poly.points.length < 3) return;
      const ps = poly.partScale || { x: 1, y: 1, z: 1 };
      const varName = `traced_solid_${idx + 1}`;
      const depthVal = ((poly.depth || extrudeHeight) * scale.z * ps.z).toFixed(4);
      const ptsStr = poly.points
        .map((p) => `(${(p.x * scale.x * ps.x).toFixed(4)}, ${(p.y * scale.y * ps.y).toFixed(4)})`)
        .join(', ');

      lines.push(
        `# ${poly.name} [${poly.shapeType || 'Crisp Polygon'}] (${poly.holes?.length || 0} interior hole(s))`
      );
      lines.push(`${varName}_outer = [${ptsStr}]`);
      if (poly.holes && poly.holes.length > 0) {
        const holesStr = poly.holes
          .map(
            (h) =>
              `[${h
                .map(
                  (p) =>
                    `(${(p.x * scale.x * ps.x).toFixed(4)}, ${(p.y * scale.y * ps.y).toFixed(4)})`
                )
                .join(', ')}]`
          )
          .join(', ');
        lines.push(`${varName}_holes = [${holesStr}]`);
        lines.push(
          `${varName} = sc.extrude_polygon(points=${varName}_outer, holes=${varName}_holes, height=${depthVal}, center_z=True)`
        );
      } else {
        lines.push(
          `${varName} = sc.extrude_polygon(points=${varName}_outer, height=${depthVal}, center_z=True)`
        );
      }
      lines.push(`${varName}.set_color("${poly.color || '#06b6d4'}")`);
      lines.push(`assembly.add(${varName})`);
      lines.push(``);
    });
  } else {
    lines.push(`# --- Parametric Architectural Components ---`);
    parts.forEach((part, idx) => {
      const ps = part.partScale || { x: 1, y: 1, z: 1 };
      const varName = `part_${idx + 1}_${part.id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
      const sx = (part.size[0] * scale.x * ps.x).toFixed(4);
      const sy = (part.size[1] * scale.y * ps.y).toFixed(4);
      const sz = (part.size[2] * scale.z * ps.z).toFixed(4);
      const px = (part.pos[0] * scale.x).toFixed(4);
      const py = (part.pos[1] * scale.y).toFixed(4);
      const pz = (part.pos[2] * scale.z).toFixed(4);

      lines.push(`# ${part.name}`);
      lines.push(`${varName} = sc.box(width=${sx}, height=${sy}, depth=${sz})`);
      lines.push(`${varName}.translate(${px}, ${py}, ${pz})`);
      lines.push(`${varName}.set_color("${part.color}")`);
      lines.push(`assembly.add(${varName})`);
      lines.push(``);
    });
  }

  lines.push(`scene.add(assembly)`);
  lines.push(`scene.export_glb("${projectName}.glb")`);
  lines.push(`scene.export_obj("${projectName}.obj")`);
  lines.push(`print("Sculta v0.4.6 build complete: ${projectName}")`);
  return lines.join('\n');
}

// ============================================================================
// 5. BULLETPROOF SCHEMA SANITIZER FOR FULL LOAD (.sculta / .json / IndexedDB)
// ============================================================================

function clampNumber(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizePoints(arr) {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((p) => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)))
    .map((p) => ({ x: Number(p.x), y: Number(p.y) }));
}

function sanitizeSnapshot(data) {
  if (!data || typeof data !== 'object') return null;
  const mode = data.mode === 'traced' ? 'traced' : 'preset';
  const presetKey = ['modern_tropis_door', 'double_panel_door', 'arch_roster'].includes(
    data.presetKey
  )
    ? data.presetKey
    : 'modern_tropis_door';

  const dimensions = {
    width: clampNumber(data.dimensions?.width, 0.3, 5, 0.96),
    height: clampNumber(data.dimensions?.height, 0.3, 5, 2.2),
    depth: clampNumber(data.dimensions?.depth, 0.02, 0.8, 0.06)
  };
  const scale = {
    x: clampNumber(data.scale?.x, 0.3, 3, 1),
    y: clampNumber(data.scale?.y, 0.3, 3, 1),
    z: clampNumber(data.scale?.z, 0.3, 3, 1)
  };
  const extrudeHeight = clampNumber(data.extrudeHeight, 0.02, 1.0, 0.14);

  const sanitizePart = (p, idx) => ({
    id: typeof p?.id === 'string' ? p.id : `part_${idx + 1}`,
    name: typeof p?.name === 'string' ? p.name : `Component #${idx + 1}`,
    size:
      Array.isArray(p?.size) && p.size.length === 3
        ? p.size.map((v) => clampNumber(v, 0.005, 10, 0.1))
        : [0.5, 1.0, 0.05],
    pos:
      Array.isArray(p?.pos) && p.pos.length === 3
        ? p.pos.map((v) => clampNumber(v, -10, 10, 0))
        : [0, 0.5, 0],
    partScale: {
      x: clampNumber(p?.partScale?.x, 0.2, 3.0, 1.0),
      y: clampNumber(p?.partScale?.y, 0.2, 3.0, 1.0),
      z: clampNumber(p?.partScale?.z, 0.2, 3.0, 1.0)
    },
    color: typeof p?.color === 'string' ? p.color : '#78350f',
    roughness: clampNumber(p?.roughness, 0, 1, 0.45),
    metalness: clampNumber(p?.metalness, 0, 1, 0.2),
    opacity: clampNumber(p?.opacity, 0.1, 1, 1.0),
    transparent: Boolean(p?.transparent) || clampNumber(p?.opacity, 0.1, 1, 1.0) < 0.99,
    materialPreset: typeof p?.materialPreset === 'string' ? p.materialPreset : 'custom'
  });

  const parts =
    Array.isArray(data.parts) && data.parts.length > 0
      ? data.parts.map(sanitizePart)
      : getPresetParts(presetKey, dimensions);

  const tracedPolygons = Array.isArray(data.tracedPolygons)
    ? data.tracedPolygons
        .map((poly, idx) => ({
          id: typeof poly?.id === 'string' ? poly.id : `traced_part_${idx + 1}`,
          name: typeof poly?.name === 'string' ? poly.name : `Traced Solid #${idx + 1}`,
          shapeType: typeof poly?.shapeType === 'string' ? poly.shapeType : 'Crisp Polygon',
          points: sanitizePoints(poly?.points),
          holes: Array.isArray(poly?.holes)
            ? poly.holes.map(sanitizePoints).filter((h) => h.length >= 3)
            : [],
          depth: clampNumber(poly?.depth, 0.02, 1.0, extrudeHeight),
          zOffset: clampNumber(poly?.zOffset, -2, 2, 0),
          partScale: {
            x: clampNumber(poly?.partScale?.x, 0.2, 3.0, 1.0),
            y: clampNumber(poly?.partScale?.y, 0.2, 3.0, 1.0),
            z: clampNumber(poly?.partScale?.z, 0.2, 3.0, 1.0)
          },
          color: typeof poly?.color === 'string' ? poly.color : '#06b6d4',
          roughness: clampNumber(poly?.roughness, 0, 1, 0.45),
          metalness: clampNumber(poly?.metalness, 0, 1, 0.2),
          opacity: clampNumber(poly?.opacity, 0.1, 1, 1.0),
          transparent:
            Boolean(poly?.transparent) || clampNumber(poly?.opacity, 0.1, 1, 1.0) < 0.99,
          materialPreset: typeof poly?.materialPreset === 'string' ? poly.materialPreset : 'custom'
        }))
        .filter((poly) => poly.points.length >= 3)
    : [];

  const customMaterials = Array.isArray(data.customMaterials)
    ? data.customMaterials
        .filter((m) => m && typeof m.name === 'string')
        .map((m, idx) => ({
          id: typeof m.id === 'string' ? m.id : `custom_mat_${idx + 1}`,
          name: m.name,
          color: typeof m.color === 'string' ? m.color : '#06b6d4',
          roughness: clampNumber(m.roughness, 0, 1, 0.45),
          metalness: clampNumber(m.metalness, 0, 1, 0.2),
          opacity: clampNumber(m.opacity, 0.1, 1, 1.0),
          transparent: Boolean(m.transparent) || clampNumber(m.opacity, 0.1, 1, 1.0) < 0.99
        }))
    : [];

  return {
    mode: mode === 'traced' && tracedPolygons.length === 0 ? 'preset' : mode,
    presetKey,
    dimensions,
    scale,
    extrudeHeight,
    parts,
    tracedPolygons,
    customMaterials
  };
}

function sanitizeLoadedProject(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid project file: expected JSON object.');
  }
  const projectName =
    typeof raw.projectName === 'string' && raw.projectName.trim()
      ? raw.projectName.trim().replace(/\s+/g, '_')
      : 'Loaded_Sculta_Project';

  const currentSnap = sanitizeSnapshot(raw.state || raw);
  if (!currentSnap) throw new Error('Unable to extract geometry snapshot.');

  const traceSettings = {
    threshold: clampNumber(raw.traceSettings?.threshold, 30, 230, 140),
    cleanupStrength: clampNumber(raw.traceSettings?.cleanupStrength, 0.05, 1, 0.35),
    invertTrace: Boolean(raw.traceSettings?.invertTrace)
  };

  let history = [];
  if (Array.isArray(raw.history) && raw.history.length > 0) {
    history = raw.history
      .map((entry, idx) => {
        const snap = sanitizeSnapshot(entry?.snapshot);
        if (!snap) return null;
        return {
          id: entry.id || `hist_${idx}`,
          label: typeof entry.label === 'string' ? entry.label : `Step #${idx + 1}`,
          timestamp: entry.timestamp || Date.now(),
          snapshot: snap
        };
      })
      .filter(Boolean)
      .slice(-MAX_HISTORY);
  }

  if (history.length === 0) {
    history = [
      {
        id: `hist_loaded_${Date.now()}`,
        label: `Loaded: ${projectName}`,
        timestamp: Date.now(),
        snapshot: currentSnap
      }
    ];
  }

  const historyIndex = clampNumber(
    raw.historyIndex,
    0,
    history.length - 1,
    history.length - 1
  );

  return {
    projectName,
    traceSettings,
    currentSnap: history[historyIndex]?.snapshot || currentSnap,
    history,
    historyIndex
  };
}

// ============================================================================
// 6. MAIN REACT STUDIO APPLICATION (SCULTA NEON v0.8)
// ============================================================================

export default function App() {
  const mountRef = useRef(null);
  const assemblyGroupRef = useRef(null);
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);
  const gridRef = useRef(null);
  const uploadInputRef = useRef(null);
  const loadFileInputRef = useRef(null);

  const initialDims = { width: 0.96, height: 2.2, depth: 0.06 };
  const initialParts = useMemo(() => getPresetParts('modern_tropis_door', initialDims), []);

  const [projectName, setProjectName] = useState('ModernTropis_Door_v046');
  const [mode, setMode] = useState('preset');
  const [presetKey, setPresetKey] = useState('modern_tropis_door');
  const [dimensions, setDimensions] = useState(initialDims);
  const [scale, setScale] = useState({ x: 1, y: 1, z: 1 });
  const [extrudeHeight, setExtrudeHeight] = useState(0.14);
  const [parts, setParts] = useState(initialParts);
  const [tracedPolygons, setTracedPolygons] = useState([]);
  const [customMaterials, setCustomMaterials] = useState([]);

  const [traceSettings, setTraceSettings] = useState({
    threshold: 140,
    cleanupStrength: 0.35,
    invertTrace: false
  });
  const [uploadedFile, setUploadedFile] = useState(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const [selectedPartId, setSelectedPartId] = useState('door_leaf');
  const [rightTab, setRightTab] = useState('inspector');
  const [wireframe, setWireframe] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [triangleCount, setTriangleCount] = useState(0);
  const [newMatName, setNewMatName] = useState('');
  const [copiedScript, setCopiedScript] = useState(false);

  const [history, setHistory] = useState(() => [
    {
      id: 'init_0',
      label: 'Initial Modern Tropis Door',
      timestamp: Date.now(),
      snapshot: {
        mode: 'preset',
        presetKey: 'modern_tropis_door',
        dimensions: initialDims,
        scale: { x: 1, y: 1, z: 1 },
        extrudeHeight: 0.14,
        parts: initialParts,
        tracedPolygons: [],
        customMaterials: []
      }
    }
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);

  const stateRef = useRef({});
  stateRef.current = {
    mode,
    presetKey,
    dimensions,
    scale,
    extrudeHeight,
    parts,
    tracedPolygons,
    customMaterials
  };

  const [cmdInput, setCmdInput] = useState('');
  const [savedProjects, setSavedProjects] = useState([]);
  const [statusLog, setStatusLog] = useState(
    'Sculta Neon v0.8 ready • 100% Offline • Sculta v0.4.6 Generator active.'
  );

  const [envStatus, setEnvStatus] = useState({
    checked: false,
    bridgeOnline: false,
    node: { installed: false, version: null },
    python: { installed: false, version: null },
    rust: { installed: false, version: null },
    sculta: { installed: false, version: null }
  });
  const [dismissedDepPopups, setDismissedDepPopups] = useState({});
  const [showEnvModal, setShowEnvModal] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showWelcomeModal, setShowWelcomeModal] = useState(true);
  const [isScanningEnv, setIsScanningEnv] = useState(false);

  const allLocalReady =
    envStatus.bridgeOnline &&
    envStatus.node.installed &&
    envStatus.python.installed &&
    envStatus.rust.installed &&
    envStatus.sculta.installed;

  const activeMissingPopups = useMemo(
    () =>
      envStatus.checked
        ? DEPENDENCY_SPECS.filter(
            (dep) => !envStatus[dep.key]?.installed && !dismissedDepPopups[dep.key]
          )
        : [],
    [envStatus, dismissedDepPopups]
  );

  const checkLocalEnvironment = useCallback(async (openModalOnClick = false) => {
    setIsScanningEnv(true);
    let data = null;
    for (const url of ['http://127.0.0.1:8765/api/health', '/api/health']) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 1400);
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timer);
        if (res.ok) {
          data = await res.json();
          break;
        }
      } catch {
        // Fallback to next local URL
      }
    }

    if (data && data.dependencies) {
      const next = {
        checked: true,
        bridgeOnline: true,
        node: data.dependencies.node || { installed: false, version: null },
        python: data.dependencies.python || {
          installed: true,
          version: data.python_version || '3.10+'
        },
        rust: data.dependencies.rust || { installed: false, version: null },
        sculta: data.dependencies.sculta || { installed: false, version: null }
      };
      setEnvStatus(next);
      const ready =
        next.node.installed &&
        next.python.installed &&
        next.rust.installed &&
        next.sculta.installed;
      if (ready) {
        setShowEnvModal(false);
      } else if (openModalOnClick) {
        setShowEnvModal(true);
      }
      setStatusLog(
        ready
          ? `All Local Modules Ready (${data.platform || 'Localhost'}). Native MCP & CLI unlocked.`
          : 'Local bridge connected. Missing optional tools are highlighted with install links.'
      );
    } else {
      setEnvStatus({
        checked: true,
        bridgeOnline: false,
        node: { installed: false, version: null },
        python: { installed: false, version: null },
        rust: { installed: false, version: null },
        sculta: { installed: false, version: null }
      });
      if (openModalOnClick) setShowEnvModal(true);
      setStatusLog('Local bridge offline. Browser 3D Engine & .GLB/.OBJ export remain 100% active.');
    }
    setIsScanningEnv(false);
  }, []);

  useEffect(() => {
    checkLocalEnvironment(false);
    listProjectsLocal().then(setSavedProjects);
  }, [checkLocalEnvironment]);

  const applySnapshot = useCallback((snap) => {
    if (!snap) return;
    setMode(snap.mode);
    setPresetKey(snap.presetKey);
    setDimensions(snap.dimensions);
    setScale(snap.scale);
    setExtrudeHeight(snap.extrudeHeight);
    setParts(snap.parts);
    setTracedPolygons(snap.tracedPolygons);
    setCustomMaterials(snap.customMaterials || []);
  }, []);

  const commitHistory = useCallback(
    (label, overrideSnap = null) => {
      const snap = JSON.parse(JSON.stringify(overrideSnap || stateRef.current));
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        const next = [
          ...sliced,
          { id: `h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, label, timestamp: Date.now(), snapshot: snap }
        ].slice(-MAX_HISTORY);
        setHistoryIndex(next.length - 1);
        return next;
      });
    },
    [historyIndex]
  );

  const handleUndo = useCallback(() => {
    if (historyIndex <= 0) return;
    const nextIdx = historyIndex - 1;
    setHistoryIndex(nextIdx);
    applySnapshot(history[nextIdx].snapshot);
    setStatusLog(`Undo: ${history[nextIdx].label}`);
  }, [history, historyIndex, applySnapshot]);

  const handleRedo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const nextIdx = historyIndex + 1;
    setHistoryIndex(nextIdx);
    applySnapshot(history[nextIdx].snapshot);
    setStatusLog(`Redo: ${history[nextIdx].label}`);
  }, [history, historyIndex, applySnapshot]);

  const handleJumpHistory = (idx) => {
    if (idx < 0 || idx >= history.length) return;
    setHistoryIndex(idx);
    applySnapshot(history[idx].snapshot);
    setStatusLog(`Jumped to history step #${idx + 1}: ${history[idx].label}`);
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0b0f19');

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.05, 100);
    camera.position.set(1.9, 1.6, 2.75);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.target.set(0, 1.05, 0);
    controls.update();
    controlsRef.current = controls;

    scene.add(new THREE.HemisphereLight('#e2e8f0', '#1e293b', 0.95));
    const keyLight = new THREE.DirectionalLight('#ffffff', 1.45);
    keyLight.position.set(3.4, 5.2, 4.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#22d3ee', 0.65);
    rimLight.position.set(-3.2, 2.4, -3.5);
    scene.add(rimLight);

    const grid = new THREE.GridHelper(6, 24, '#0891b2', '#1e293b');
    scene.add(grid);
    gridRef.current = grid;

    const assembly = new THREE.Group();
    assembly.name = 'ScultaNeonAssembly';
    scene.add(assembly);
    assemblyGroupRef.current = assembly;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(assembly.children, true);
      if (hits.length > 0 && hits[0].object?.userData?.partId) {
        setSelectedPartId(hits[0].object.userData.partId);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    let animId;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    if (gridRef.current) {
      gridRef.current.visible = showGrid;
    }
  }, [showGrid]);

  useEffect(() => {
    const assembly = assemblyGroupRef.current;
    if (!assembly) return;

    while (assembly.children.length > 0) {
      const child = assembly.children[0];
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
      assembly.remove(child);
    }

    assembly.scale.set(scale.x, scale.y, scale.z);
    assembly.position.set(0, 0, 0);

    let triCount = 0;

    if (mode === 'traced' && tracedPolygons.length > 0) {
      tracedPolygons.forEach((poly) => {
        if (!poly.points || poly.points.length < 3) return;
        const shape = new THREE.Shape();
        shape.moveTo(poly.points[0].x, poly.points[0].y);
        for (let i = 1; i < poly.points.length; i++) {
          shape.lineTo(poly.points[i].x, poly.points[i].y);
        }
        shape.closePath();

        if (Array.isArray(poly.holes)) {
          poly.holes.forEach((holePts) => {
            if (!holePts || holePts.length < 3) return;
            const holePath = new THREE.Path();
            holePath.moveTo(holePts[0].x, holePts[0].y);
            for (let i = 1; i < holePts.length; i++) {
              holePath.lineTo(holePts[i].x, holePts[i].y);
            }
            holePath.closePath();
            shape.holes.push(holePath);
          });
        }

        const depthVal = poly.depth || extrudeHeight;
        const geom = new THREE.ExtrudeGeometry(shape, {
          depth: depthVal,
          bevelEnabled: true,
          bevelThickness: 0.006,
          bevelSize: 0.005,
          bevelSegments: 2
        });
        geom.translate(0, 0, -depthVal / 2 + (poly.zOffset || 0));

        const isSelected = poly.id === selectedPartId;
        const opacity = poly.opacity ?? 1.0;
        const transparent = Boolean(poly.transparent) || opacity < 0.99;

        const mat = new THREE.MeshStandardMaterial({
          color: poly.color || '#06b6d4',
          roughness: poly.roughness ?? 0.45,
          metalness: poly.metalness ?? 0.2,
          transparent,
          opacity,
          wireframe,
          emissive: isSelected ? new THREE.Color('#0891b2') : new THREE.Color('#000000'),
          emissiveIntensity: isSelected ? 0.35 : 0
        });

        const mesh = new THREE.Mesh(geom, mat);
        const ps = poly.partScale || { x: 1, y: 1, z: 1 };
        mesh.scale.set(ps.x, ps.y, ps.z);
        mesh.name = poly.name;
        mesh.userData = { partId: poly.id };
        assembly.add(mesh);

        triCount += geom.index
          ? geom.index.count / 3
          : (geom.attributes.position?.count || 0) / 3;
      });

      assembly.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(assembly);
      if (Number.isFinite(box.min.y)) {
        assembly.position.y = -box.min.y;
      }
    } else {
      parts.forEach((part) => {
        const geom = new THREE.BoxGeometry(part.size[0], part.size[1], part.size[2]);
        const isSelected = part.id === selectedPartId;
        const opacity = part.opacity ?? 1.0;
        const transparent = Boolean(part.transparent) || opacity < 0.99;

        const mat = new THREE.MeshStandardMaterial({
          color: part.color,
          roughness: part.roughness ?? 0.45,
          metalness: part.metalness ?? 0.2,
          transparent,
          opacity,
          wireframe,
          emissive: isSelected ? new THREE.Color('#0891b2') : new THREE.Color('#000000'),
          emissiveIntensity: isSelected ? 0.35 : 0
        });

        const mesh = new THREE.Mesh(geom, mat);
        const ps = part.partScale || { x: 1, y: 1, z: 1 };
        mesh.scale.set(ps.x, ps.y, ps.z);
        mesh.position.set(part.pos[0], part.pos[1], part.pos[2]);
        mesh.name = part.name;
        mesh.userData = { partId: part.id };
        assembly.add(mesh);

        triCount += geom.index
          ? geom.index.count / 3
          : (geom.attributes.position?.count || 0) / 3;
      });
    }

    setTriangleCount(Math.round(triCount));
  }, [parts, tracedPolygons, mode, scale, extrudeHeight, selectedPartId, wireframe]);

  const scultaScript = useMemo(
    () =>
      generateScultaV046Script({
        projectName,
        mode,
        parts,
        tracedPolygons,
        scale,
        extrudeHeight
      }),
    [projectName, mode, parts, tracedPolygons, scale, extrudeHeight]
  );

  const activeItems = mode === 'traced' ? tracedPolygons : parts;
  const selectedItem = activeItems.find((item) => item.id === selectedPartId) || activeItems[0];
  const allMaterials = useMemo(() => [...BUILTIN_MATERIALS, ...customMaterials], [customMaterials]);

  const updateSelectedPartMaterial = (patch, historyLabel = null) => {
    if (!selectedItem) return;
    if (mode === 'traced') {
      const next = tracedPolygons.map((p) => (p.id === selectedItem.id ? { ...p, ...patch } : p));
      setTracedPolygons(next);
      if (historyLabel) {
        commitHistory(historyLabel, { ...stateRef.current, tracedPolygons: next });
      }
    } else {
      const next = parts.map((p) => (p.id === selectedItem.id ? { ...p, ...patch } : p));
      setParts(next);
      if (historyLabel) {
        commitHistory(historyLabel, { ...stateRef.current, parts: next });
      }
    }
  };

  const applyMaterialToAll = (mat) => {
    const patch = {
      color: mat.color,
      roughness: mat.roughness,
      metalness: mat.metalness,
      opacity: mat.opacity,
      transparent: mat.transparent,
      materialPreset: mat.id
    };
    if (mode === 'traced') {
      const next = tracedPolygons.map((p) => ({ ...p, ...patch }));
      setTracedPolygons(next);
      commitHistory(`Apply Material All: ${mat.name}`, {
        ...stateRef.current,
        tracedPolygons: next
      });
    } else {
      const next = parts.map((p) => ({ ...p, ...patch }));
      setParts(next);
      commitHistory(`Apply Material All: ${mat.name}`, { ...stateRef.current, parts: next });
    }
    setStatusLog(`Applied "${mat.name}" to all ${activeItems.length} component(s).`);
  };

  const handleSaveCustomMaterial = () => {
    if (!selectedItem) return;
    const label = newMatName.trim() || `Custom Mat #${customMaterials.length + 1}`;
    const newMat = {
      id: `custom_${Date.now()}`,
      name: label,
      color: selectedItem.color || '#06b6d4',
      roughness: selectedItem.roughness ?? 0.45,
      metalness: selectedItem.metalness ?? 0.2,
      opacity: selectedItem.opacity ?? 1.0,
      transparent: Boolean(selectedItem.transparent) || (selectedItem.opacity ?? 1.0) < 0.99
    };
    const nextMats = [...customMaterials, newMat];
    setCustomMaterials(nextMats);
    setNewMatName('');
    commitHistory(`New Material: ${label}`, { ...stateRef.current, customMaterials: nextMats });
    setStatusLog(`Saved custom PBR material "${label}".`);
  };

  const handleSelectPreset = (key) => {
    const defaultDims =
      key === 'double_panel_door'
        ? { width: 1.56, height: 2.2, depth: 0.06 }
        : key === 'arch_roster'
        ? { width: 0.8, height: 0.8, depth: 0.12 }
        : { width: 0.96, height: 2.2, depth: 0.06 };
    const nextParts = getPresetParts(key, defaultDims);
    setMode('preset');
    setPresetKey(key);
    setDimensions(defaultDims);
    setParts(nextParts);
    if (nextParts.length > 0) setSelectedPartId(nextParts[0].id);
    commitHistory(`Preset: ${key}`, {
      ...stateRef.current,
      mode: 'preset',
      presetKey: key,
      dimensions: defaultDims,
      parts: nextParts
    });
    setStatusLog(`Switched to parametric preset "${key}".`);
  };

  const handleDimensionChange = (field, rawVal) => {
    const val = Math.max(0.02, parseFloat(rawVal) || 0.1);
    const nextDims = { ...dimensions, [field]: val };
    const nextParts = getPresetParts(presetKey, nextDims, parts);
    setDimensions(nextDims);
    setParts(nextParts);
  };

  const runTrace = async (source, name, customSettings = traceSettings) => {
    const polys = await traceImageToPolygons(source, {
      threshold: customSettings.threshold,
      invert: customSettings.invertTrace,
      cleanupStrength: customSettings.cleanupStrength,
      resolution: 160
    });
    setTracedPolygons(polys);
    setMode('traced');
    if (polys.length > 0) setSelectedPartId(polys[0].id);

    commitHistory(`Trace 2D: ${name}`, {
      ...stateRef.current,
      mode: 'traced',
      tracedPolygons: polys
    });

    const holeCount = polys.reduce((acc, p) => acc + (p.holes?.length || 0), 0);
    setStatusLog(
      `Traced "${name}" (De-Blurred): ${polys.length} solid(s), ${holeCount} interior hole(s) grounded at Y=0.`
    );
  };

  const handleUploadFile = async (file) => {
    if (!file) return;
    setUploadedFile(file);
    setUploadedPreviewUrl(URL.createObjectURL(file));
    await runTrace(file, file.name);
  };

  const handleTestSilhouette = async (type, title) => {
    const svg = buildTestSilhouetteSvg(type);
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    setUploadedFile(new File([blob], `${title}.svg`, { type: 'image/svg+xml' }));
    setUploadedPreviewUrl(URL.createObjectURL(blob));
    setProjectName(title);
    await runTrace(svg, title);
  };

  const handleOfflineCommand = () => {
    const q = cmdInput.trim().toLowerCase();
    if (!q) return;

    let nextMode = mode;
    let nextPreset = presetKey;
    let nextDims = { ...dimensions };
    let nextParts = [...parts];
    let logParts = [];

    if (q.includes('double') || q.includes('grand')) {
      nextMode = 'preset';
      nextPreset = 'double_panel_door';
      nextDims.width = Math.max(nextDims.width, 1.56);
      nextParts = getPresetParts(nextPreset, nextDims);
      logParts.push('Double Grand Door');
    } else if (q.includes('roster') || q.includes('vent')) {
      nextMode = 'preset';
      nextPreset = 'arch_roster';
      nextDims = { width: 0.8, height: 0.8, depth: 0.12 };
      nextParts = getPresetParts(nextPreset, nextDims);
      logParts.push('Ventilation Roster');
    } else if (q.includes('single') || q.includes('tropis')) {
      nextMode = 'preset';
      nextPreset = 'modern_tropis_door';
      nextParts = getPresetParts(nextPreset, nextDims);
      logParts.push('Modern Tropis Door');
    }

    const hMatch = q.match(/(?:height|tall|h)\s*([0-9]+(?:\.[0-9]+)?)/);
    if (hMatch) {
      nextDims.height = clampNumber(parseFloat(hMatch[1]), 0.4, 4.5, nextDims.height);
      nextParts = getPresetParts(nextPreset, nextDims, nextParts);
      logParts.push(`Height ${nextDims.height}m`);
    }

    const wMatch = q.match(/(?:width|wide|w)\s*([0-9]+(?:\.[0-9]+)?)/);
    if (wMatch) {
      nextDims.width = clampNumber(parseFloat(wMatch[1]), 0.4, 4.5, nextDims.width);
      nextParts = getPresetParts(nextPreset, nextDims, nextParts);
      logParts.push(`Width ${nextDims.width}m`);
    }

    const matMatch = q.includes('gold')
      ? BUILTIN_MATERIALS.find((m) => m.id === 'luxury_gold')
      : q.includes('glass')
      ? BUILTIN_MATERIALS.find((m) => m.id === 'frosted_glass')
      : q.includes('obsidian') || q.includes('black') || q.includes('metal')
      ? BUILTIN_MATERIALS.find((m) => m.id === 'matte_obsidian')
      : q.includes('concrete') || q.includes('terracotta')
      ? BUILTIN_MATERIALS.find((m) => m.id === 'terracotta_concrete')
      : q.includes('teak') || q.includes('wood')
      ? BUILTIN_MATERIALS.find((m) => m.id === 'indonesian_teak')
      : null;

    if (matMatch) {
      nextParts = nextParts.map((p) => ({
        ...p,
        color: matMatch.color,
        roughness: matMatch.roughness,
        metalness: matMatch.metalness,
        opacity: matMatch.opacity,
        transparent: matMatch.transparent,
        materialPreset: matMatch.id
      }));
      logParts.push(`Material ${matMatch.name}`);
    }

    setMode(nextMode);
    setPresetKey(nextPreset);
    setDimensions(nextDims);
    setParts(nextParts);
    commitHistory(`Command: ${cmdInput.trim()}`, {
      ...stateRef.current,
      mode: nextMode,
      presetKey: nextPreset,
      dimensions: nextDims,
      parts: nextParts
    });
    setStatusLog(
      logParts.length > 0
        ? `Offline Command Applied: ${logParts.join(' • ')}`
        : `Command parsed: "${cmdInput.trim()}". Try "double width 1.6 height 2.5 teak".`
    );
    setCmdInput('');
  };

  const triggerDownload = (blob, filename) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleMultiSave = async () => {
    const safeName = projectName.trim().replace(/\s+/g, '_') || 'Sculta_Project';
    const bundle = {
      schema: 'sculta-neon-project/v1',
      version: '0.8.0',
      scultaTarget: '0.4.6',
      projectName: safeName,
      savedAt: new Date().toISOString(),
      traceSettings,
      state: stateRef.current,
      history,
      historyIndex,
      scultaScript
    };

    await saveProjectLocal({ id: safeName, ...bundle });
    setSavedProjects(await listProjectsLocal());

    const jsonText = JSON.stringify(bundle, null, 2);
    triggerDownload(new Blob([jsonText], { type: 'application/json' }), `${safeName}.json`);
    setTimeout(() => {
      triggerDownload(new Blob([jsonText], { type: 'application/json' }), `${safeName}.sculta`);
    }, 180);

    setStatusLog(
      `Multi-Saved "${safeName}" to IndexedDB + ${safeName}.json + ${safeName}.sculta (with materials & ${history.length} history step(s)).`
    );
  };

  const applyLoadedBundle = (rawBundle, sourceLabel) => {
    try {
      const clean = sanitizeLoadedProject(rawBundle);
      setProjectName(clean.projectName);
      setTraceSettings(clean.traceSettings);
      setHistory(clean.history);
      setHistoryIndex(clean.historyIndex);
      applySnapshot(clean.currentSnap);

      const firstItem =
        clean.currentSnap.mode === 'traced'
          ? clean.currentSnap.tracedPolygons[0]
          : clean.currentSnap.parts[0];
      if (firstItem) setSelectedPartId(firstItem.id);

      setStatusLog(
        `Full Load (${sourceLabel}): "${clean.projectName}" restored (${clean.currentSnap.customMaterials.length} custom material(s), ${clean.history.length} history step(s)).`
      );
    } catch (err) {
      setStatusLog(`Load failed: ${err.message}`);
    }
  };

  const handleLoadFromDisk = async (file) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      applyLoadedBundle(parsed, file.name);
    } catch (err) {
      setStatusLog(`Could not read "${file.name}": invalid JSON/.sculta format (${err.message}).`);
    }
  };

  const handleExportGLB = () => {
    const assembly = assemblyGroupRef.current;
    if (!assembly) return;
    const exporter = new GLTFExporter();
    exporter.parse(
      assembly,
      (gltf) => {
        triggerDownload(new Blob([gltf], { type: 'model/gltf-binary' }), `${projectName}.glb`);
        setStatusLog(`Exported ${projectName}.glb successfully.`);
      },
      (err) => setStatusLog(`GLB export error: ${err?.message || err}`),
      { binary: true }
    );
  };

  const handleExportOBJ = () => {
    const assembly = assemblyGroupRef.current;
    if (!assembly) return;
    const exporter = new OBJExporter();
    const objText = exporter.parse(assembly);
    triggerDownload(new Blob([objText], { type: 'text/plain;charset=utf-8' }), `${projectName}.obj`);
    setStatusLog(`Exported ${projectName}.obj successfully.`);
  };

  const handleExportScript = () => {
    triggerDownload(
      new Blob([scultaScript], { type: 'text/x-python;charset=utf-8' }),
      `${projectName}_sculta_v046.py`
    );
    setStatusLog(`Downloaded ${projectName}_sculta_v046.py.`);
  };

  const handleRunMcpBridge = async () => {
    if (!envStatus.bridgeOnline) {
      setShowEnvModal(true);
      setStatusLog('Local MCP/Python Bridge is offline. Check required dependencies to run native CLI.');
      return;
    }
    try {
      setStatusLog('Executing Sculta v0.4.6 script on local MCP/Python bridge...');
      const res = await fetch('http://127.0.0.1:8765/api/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectName, script: scultaScript })
      });
      const data = await res.json();
      setStatusLog(data.message || 'MCP execution complete.');
    } catch (err) {
      setStatusLog(`MCP bridge error: ${err.message}`);
    }
  };

  const resetCamera = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(1.9, 1.6, 2.75);
      controlsRef.current.target.set(0, 1.05, 0);
      controlsRef.current.update();
    }
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#0b0f19] text-slate-100 select-none">
      <input
        ref={loadFileInputRef}
        type="file"
        accept=".sculta,.json,application/json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleLoadFromDisk(f);
          e.target.value = '';
        }}
      />

      <header className="h-12 shrink-0 flex items-center justify-between gap-2 px-3 bg-[#111827] border-b border-[#1e293b] z-30">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-md bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center shrink-0">
            <Box className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="hidden xl:flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#0b0f19] border border-[#1e293b] text-[10px] font-bold tracking-wider text-cyan-400">
              SCULTA NEON v0.8 • Sculta v0.4.6
            </span>
          </div>
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value.replace(/\s+/g, '_'))}
            className="w-32 lg:w-44 px-2 py-1 text-xs bg-[#0b0f19] border border-[#1e293b] focus:border-cyan-500 rounded text-slate-100 focus:outline-none"
            title="Project Filename"
          />
        </div>

        <div className="flex items-center gap-1 bg-[#0b0f19] border border-[#1e293b] rounded-md p-0.5">
          <button
            onClick={handleUndo}
            disabled={historyIndex <= 0}
            className="flex items-center gap-1 px-2 py-1 text-xs rounded hover:bg-[#1e293b] disabled:opacity-35 disabled:hover:bg-transparent text-slate-200 transition"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Undo</span>
          </button>
          <span className="px-1.5 text-[10px] font-mono text-slate-400 border-x border-[#1e293b]">
            {historyIndex + 1}/{history.length}
          </span>
          <button
            onClick={handleRedo}
            disabled={historyIndex >= history.length - 1}
            className="flex items-center gap-1 px-2 py-1 text-xs rounded hover:bg-[#1e293b] disabled:opacity-35 disabled:hover:bg-transparent text-slate-200 transition"
            title="Redo (Ctrl+Y)"
          >
            <span className="hidden sm:inline">Redo</span>
            <Redo2 className="w-3.5 h-3.5 text-emerald-400" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => checkLocalEnvironment(true)}
            className={`flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium rounded border transition ${
              allLocalReady
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
            }`}
            title="Check Local Environment Dependencies"
          >
            {allLocalReady ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Cpu className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden md:inline">
              {allLocalReady ? 'All Local Modules Ready' : 'Check Env'}
            </span>
          </button>

          <button
            onClick={() => setShowAboutModal(true)}
            className="flex items-center gap-1 px-2 py-1 text-xs font-medium rounded bg-[#1e293b] hover:bg-slate-700 border border-slate-700 text-slate-200 transition"
            title="About Rory Prayana & Sculta Neon"
          >
            <Info className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">About</span>
          </button>

          <button
            onClick={handleMultiSave}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-500 text-slate-950 transition"
            title="Multi-Save: IndexedDB + .json + .sculta"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save</span>
          </button>

          <button
            onClick={() => loadFileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded bg-[#1e293b] hover:bg-slate-700 border border-slate-700 text-slate-100 transition"
            title="Full Load (.sculta or .json)"
          >
            <FolderOpen className="w-3.5 h-3.5 text-cyan-400" />
            <span>Load</span>
          </button>

          <button
            onClick={handleExportGLB}
            className="flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition"
            title="Export Binary GLB"
          >
            <Download className="w-3.5 h-3.5" /> .GLB
          </button>

          <button
            onClick={handleExportOBJ}
            className="hidden sm:flex items-center gap-1 px-2 py-1 text-xs font-medium rounded bg-[#1e293b] hover:bg-slate-700 border border-slate-700 text-slate-200 transition"
            title="Export Wavefront OBJ"
          >
            .OBJ
          </button>
        </div>
      </header>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden min-h-0">
        <aside className="lg:col-span-3 bg-[#111827] border-r border-[#1e293b] overflow-y-auto p-3 space-y-3">
          <section className="p-3 rounded-md bg-[#0b0f19] border border-[#1e293b] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400 flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" /> 2D Vector → 3D Extrude
              </span>
              <span className="text-[10px] text-slate-400">De-Blur + Holes</span>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleUploadFile(f);
              }}
              onClick={() => uploadInputRef.current?.click()}
              className={`cursor-pointer rounded-md border border-dashed p-3 text-center transition ${
                isDragging
                  ? 'border-cyan-400 bg-cyan-500/10'
                  : 'border-slate-700 bg-[#111827] hover:border-cyan-500'
              }`}
            >
              <input
                ref={uploadInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.svg,image/png,image/jpeg,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadFile(f);
                }}
              />
              {uploadedPreviewUrl ? (
                <div className="space-y-1">
                  <img
                    src={uploadedPreviewUrl}
                    alt="2D Preview"
                    className="max-h-20 mx-auto rounded bg-white p-1 object-contain"
                  />
                  <p className="text-[11px] text-slate-300 truncate">{uploadedFile?.name}</p>
                </div>
              ) : (
                <div className="py-1.5 space-y-0.5">
                  <p className="text-xs font-medium text-slate-200">Drop PNG, JPG, or SVG</p>
                  <p className="text-[10px] text-slate-400">
                    Auto de-blur • Perfect circles &amp; ovals
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              <button
                onClick={() => handleTestSilhouette('glass_door', 'Glass_Door_3Holes')}
                className="px-2.5 py-1.5 rounded text-left text-xs bg-[#111827] hover:bg-emerald-500/10 border border-[#1e293b] hover:border-emerald-500/50 text-emerald-300 flex items-center justify-between transition"
              >
                <span className="flex items-center gap-1.5">
                  <Wand2 className="w-3 h-3" /> Test: Glass Door (3 Holes)
                </span>
                <span className="text-[10px]">Trace →</span>
              </button>
              <button
                onClick={() => handleTestSilhouette('geometric_roster', 'Geometric_Roster')}
                className="px-2.5 py-1.5 rounded text-left text-xs bg-[#111827] hover:bg-emerald-500/10 border border-[#1e293b] hover:border-emerald-500/50 text-emerald-300 flex items-center justify-between transition"
              >
                <span className="flex items-center gap-1.5">
                  <Wand2 className="w-3 h-3" /> Test: Geometric Roster
                </span>
                <span className="text-[10px]">Trace →</span>
              </button>
              <button
                onClick={() => handleTestSilhouette('circle_oval_window', 'Circle_Oval_Arch_Window')}
                className="px-2.5 py-1.5 rounded text-left text-xs bg-[#111827] hover:bg-cyan-500/10 border border-[#1e293b] hover:border-cyan-500/50 text-cyan-300 flex items-center justify-between transition"
              >
                <span className="flex items-center gap-1.5">
                  <Wand2 className="w-3 h-3" /> Test: Circle &amp; Oval Window
                </span>
                <span className="text-[10px]">Trace →</span>
              </button>
            </div>

            <div className="pt-2 border-t border-[#1e293b] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-300">Simplification</span>
                <span className="text-[11px] font-mono text-cyan-400">
                  {Math.round(traceSettings.cleanupStrength * 100)}%
                </span>
              </div>
              <input
                type="range"
                min="0.05"
                max="1"
                step="0.05"
                value={traceSettings.cleanupStrength}
                onChange={(e) =>
                  setTraceSettings((s) => ({ ...s, cleanupStrength: parseFloat(e.target.value) }))
                }
                className="w-full accent-cyan-400"
              />

              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-300">Luminance Threshold</span>
                <span className="text-[11px] font-mono text-cyan-400">
                  {traceSettings.threshold}
                </span>
              </div>
              <input
                type="range"
                min="30"
                max="230"
                step="5"
                value={traceSettings.threshold}
                onChange={(e) =>
                  setTraceSettings((s) => ({ ...s, threshold: parseInt(e.target.value, 10) }))
                }
                className="w-full accent-cyan-400"
              />

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={traceSettings.invertTrace}
                    onChange={(e) =>
                      setTraceSettings((s) => ({ ...s, invertTrace: e.target.checked }))
                    }
                    className="accent-cyan-400"
                  />
                  Invert Silhouette
                </label>
                {uploadedFile && (
                  <button
                    onClick={() => runTrace(uploadedFile, uploadedFile.name, traceSettings)}
                    className="px-2 py-0.5 rounded bg-cyan-600 hover:bg-cyan-500 text-[10px] font-semibold text-slate-950 flex items-center gap-1"
                  >
                    <RefreshCw className="w-2.5 h-2.5" /> Re-Trace
                  </button>
                )}
              </div>
            </div>
          </section>

          <section className="p-3 rounded-md bg-[#0b0f19] border border-[#1e293b] space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-cyan-400" /> Architectural Presets
            </span>
            <div className="space-y-1.5">
              {[
                { id: 'modern_tropis_door', label: 'Modern Tropis Single Door' },
                { id: 'double_panel_door', label: 'Double Grand Entrance Door' },
                { id: 'arch_roster', label: '3D Ventilation Roster Block' }
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => handleSelectPreset(item.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded text-xs border transition ${
                    mode === 'preset' && presetKey === item.id
                      ? 'bg-cyan-500/15 border-cyan-500/60 text-white font-semibold'
                      : 'bg-[#111827] border-[#1e293b] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </section>

          <section className="p-3 rounded-md bg-[#0b0f19] border border-[#1e293b] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-emerald-400" /> Saved Projects (IndexedDB)
              </span>
              <span className="text-[10px] font-mono text-slate-500">{savedProjects.length}</span>
            </div>
            {savedProjects.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                Click Save in header to archive offline to IndexedDB + .json + .sculta.
              </p>
            ) : (
              <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                {savedProjects.map((proj) => (
                  <div
                    key={proj.id}
                    className="flex items-center justify-between px-2 py-1.5 rounded bg-[#111827] border border-[#1e293b] text-xs"
                  >
                    <button
                      onClick={() => applyLoadedBundle(proj, 'IndexedDB')}
                      className="text-left text-slate-200 hover:text-cyan-400 truncate flex-1"
                    >
                      {proj.projectName}
                    </button>
                    <button
                      onClick={async () => {
                        await deleteProjectLocal(proj.id);
                        setSavedProjects(await listProjectsLocal());
                        setStatusLog(`Deleted "${proj.projectName}" from IndexedDB.`);
                      }}
                      className="text-slate-500 hover:text-rose-400 ml-2"
                      title="Delete Saved Project"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>

        <main className="lg:col-span-5 relative flex flex-col bg-[#0b0f19] min-h-[340px]">
          <div className="absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            <div className="px-2.5 py-1 rounded bg-[#111827]/90 border border-[#1e293b] text-[11px] text-slate-300 pointer-events-auto">
              Click 3D mesh to select • Drag to Orbit • Scroll to Zoom
            </div>
            <div className="flex items-center gap-1.5 pointer-events-auto">
              <button
                onClick={() => setWireframe((w) => !w)}
                className={`px-2 py-1 rounded text-[11px] font-medium border transition ${
                  wireframe
                    ? 'bg-cyan-500 border-cyan-400 text-slate-950 font-semibold'
                    : 'bg-[#111827]/90 border-[#1e293b] text-slate-300 hover:text-white'
                }`}
              >
                Wireframe
              </button>
              <button
                onClick={() => setShowGrid((g) => !g)}
                className={`px-2 py-1 rounded text-[11px] font-medium border flex items-center gap-1 transition ${
                  showGrid
                    ? 'bg-[#1e293b] border-slate-600 text-cyan-300'
                    : 'bg-[#111827]/90 border-[#1e293b] text-slate-400'
                }`}
                title="Toggle Floor Grid"
              >
                <Grid3x3 className="w-3 h-3" /> Grid
              </button>
              <button
                onClick={resetCamera}
                className="px-2 py-1 rounded text-[11px] font-medium bg-[#111827]/90 border border-[#1e293b] text-slate-300 hover:text-white"
              >
                Reset Cam
              </button>
            </div>
          </div>

          {activeMissingPopups.length > 0 && (
            <div className="absolute bottom-24 right-3 z-20 w-72 max-w-[90%] space-y-2 pointer-events-auto">
              {activeMissingPopups.map((dep) => (
                <div
                  key={dep.key}
                  className="p-2.5 rounded-md bg-[#111827]/95 border border-amber-500/50 shadow-lg flex items-start justify-between gap-2"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="text-[11px] font-semibold text-white truncate">
                        Install {dep.label}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-snug">{dep.reason}</p>
                    <a
                      href={dep.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-cyan-400 hover:text-cyan-300 underline"
                    >
                      Download {dep.label} <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                  <button
                    onClick={() =>
                      setDismissedDepPopups((prev) => ({ ...prev, [dep.key]: true }))
                    }
                    className="text-slate-500 hover:text-white shrink-0"
                    title="Dismiss Alert"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div ref={mountRef} className="flex-1 w-full h-full min-h-[280px]" />

          <div className="p-2 bg-[#111827] border-t border-[#1e293b] space-y-1.5">
            <div className="flex items-center gap-1.5">
              <div className="flex-1 flex items-center gap-2 px-2.5 py-1.5 rounded bg-[#0b0f19] border border-[#1e293b] focus-within:border-cyan-500">
                <Terminal className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <input
                  type="text"
                  value={cmdInput}
                  onChange={(e) => setCmdInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleOfflineCommand()}
                  placeholder='Offline Command: "double width 1.6 height 2.5 teak" or "roster concrete"'
                  className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
                />
              </div>
              <button
                onClick={handleOfflineCommand}
                className="px-3 py-1.5 rounded bg-cyan-500 hover:bg-cyan-400 text-xs font-semibold text-slate-950 transition"
              >
                Run
              </button>
            </div>

            <div className="flex items-center justify-between text-[10.5px] text-slate-400 px-0.5">
              <span className="truncate">{statusLog}</span>
              <span className="font-mono text-cyan-400 shrink-0 ml-2">
                {activeItems.length} part(s) • {triangleCount} tris
              </span>
            </div>
          </div>
        </main>

        <aside className="lg:col-span-4 bg-[#111827] border-l border-[#1e293b] flex flex-col overflow-hidden">
          <div className="grid grid-cols-4 border-b border-[#1e293b] bg-[#0b0f19] shrink-0">
            {[
              { id: 'inspector', label: 'Inspector', icon: Sliders },
              { id: 'materials', label: 'Materials', icon: Palette },
              { id: 'history', label: 'History', icon: History },
              { id: 'code', label: 'v0.4.6', icon: Code2 }
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setRightTab(id)}
                className={`py-2.5 text-[11px] font-medium flex items-center justify-center gap-1 border-b-2 transition ${
                  rightTab === id
                    ? 'border-cyan-400 text-cyan-300 bg-[#111827]'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {rightTab === 'inspector' && (
              <>
                {selectedItem && (
                  <section className="p-3 rounded-md bg-[#0b0f19] border border-cyan-500/40 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400 block">
                          Selected Object Personalization
                        </span>
                        <span className="text-xs font-semibold text-white truncate block">
                          {selectedItem.name}
                        </span>
                      </div>
                      {selectedItem.shapeType && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[10px] font-mono shrink-0">
                          {selectedItem.shapeType}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#1e293b]">
                      <span className="text-[11px] text-slate-300">Manual Color</span>
                      <div className="flex items-center gap-1">
                        {QUICK_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            onClick={() =>
                              updateSelectedPartMaterial(
                                { color: hex, materialPreset: 'custom' },
                                `Color: ${selectedItem.name} (${hex})`
                              )
                            }
                            className="w-4 h-4 rounded-full border border-white/30"
                            style={{ backgroundColor: hex }}
                            title={hex}
                          />
                        ))}
                        <input
                          type="color"
                          value={selectedItem.color || '#06b6d4'}
                          onChange={(e) =>
                            updateSelectedPartMaterial({
                              color: e.target.value,
                              materialPreset: 'custom'
                            })
                          }
                          onBlur={() =>
                            commitHistory(`Color: ${selectedItem.name} (${selectedItem.color})`)
                          }
                          className="w-5 h-5 bg-transparent border-0 cursor-pointer ml-1"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-1.5 border-t border-[#1e293b]">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-slate-300">Selected Object Size</span>
                        <button
                          onClick={() =>
                            updateSelectedPartMaterial(
                              { partScale: { x: 1, y: 1, z: 1 } },
                              `Reset Size: ${selectedItem.name}`
                            )
                          }
                          className="text-[10px] text-cyan-400 hover:text-cyan-300 flex items-center gap-1"
                        >
                          <RotateCcw className="w-2.5 h-2.5" /> Reset Part Size
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { axis: 'x', label: 'Width (X)' },
                          { axis: 'y', label: 'Height (Y)' },
                          { axis: 'z', label: 'Depth (Z)' }
                        ].map(({ axis, label }) => {
                          const cur = selectedItem.partScale?.[axis] ?? 1;
                          return (
                            <div key={axis} className="space-y-1">
                              <div className="flex justify-between text-[10px] text-slate-400">
                                <span>{label}</span>
                                <span className="font-mono text-cyan-300">{cur.toFixed(2)}x</span>
                              </div>
                              <input
                                type="range"
                                min="0.2"
                                max="2.5"
                                step="0.05"
                                value={cur}
                                onChange={(e) => {
                                  const v = parseFloat(e.target.value);
                                  const nextPs = {
                                    x: selectedItem.partScale?.x ?? 1,
                                    y: selectedItem.partScale?.y ?? 1,
                                    z: selectedItem.partScale?.z ?? 1,
                                    [axis]: v
                                  };
                                  updateSelectedPartMaterial({ partScale: nextPs });
                                }}
                                onPointerUp={() =>
                                  commitHistory(
                                    `Part Scale ${axis.toUpperCase()}: ${selectedItem.name}`
                                  )
                                }
                                className="w-full accent-cyan-400"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </section>
                )}

                <section className="p-3 rounded-md bg-[#0b0f19] border border-[#1e293b] space-y-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Global Dimensions &amp; Extrusion
                  </span>

                  {mode === 'preset' ? (
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      {[
                        { key: 'width', label: 'Width (m)', step: '0.02' },
                        { key: 'height', label: 'Height (m)', step: '0.05' },
                        { key: 'depth', label: 'Thick (m)', step: '0.01' }
                      ].map((f) => (
                        <div key={f.key}>
                          <label className="text-[10px] text-slate-400 block mb-1">{f.label}</label>
                          <input
                            type="number"
                            step={f.step}
                            value={dimensions[f.key]}
                            onChange={(e) => handleDimensionChange(f.key, e.target.value)}
                            onBlur={() => commitHistory(`Resize ${f.key}: ${dimensions[f.key]}m`)}
                            className="w-full px-2 py-1 rounded bg-[#111827] border border-[#1e293b] text-slate-100 text-xs focus:outline-none focus:border-cyan-500"
                          />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-slate-300">
                        <span>Extrude Depth (Z)</span>
                        <span className="font-mono text-cyan-400">{extrudeHeight.toFixed(2)} m</span>
                      </div>
                      <input
                        type="range"
                        min="0.02"
                        max="0.8"
                        step="0.02"
                        value={extrudeHeight}
                        onChange={(e) => setExtrudeHeight(parseFloat(e.target.value))}
                        onPointerUp={() =>
                          commitHistory(`Extrude Depth: ${extrudeHeight.toFixed(2)}m`)
                        }
                        className="w-full accent-cyan-400"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-[#1e293b]">
                    {['x', 'y', 'z'].map((axis) => (
                      <div key={axis} className="space-y-1">
                        <div className="flex justify-between text-[10px] text-slate-400">
                          <span>Scale {axis.toUpperCase()}</span>
                          <span className="font-mono text-emerald-400">
                            {scale[axis].toFixed(2)}x
                          </span>
                        </div>
                        <input
                          type="range"
                          min="0.4"
                          max="2.2"
                          step="0.05"
                          value={scale[axis]}
                          onChange={(e) =>
                            setScale((s) => ({ ...s, [axis]: parseFloat(e.target.value) }))
                          }
                          onPointerUp={() =>
                            commitHistory(`Global Scale ${axis.toUpperCase()}: ${scale[axis]}x`)
                          }
                          className="w-full accent-emerald-400"
                        />
                      </div>
                    ))}
                  </div>
                </section>

                <section className="p-3 rounded-md bg-[#0b0f19] border border-[#1e293b] space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Scene Components ({activeItems.length})
                  </span>
                  <div className="space-y-1 max-h-44 overflow-y-auto pr-1">
                    {activeItems.map((item) => (
                      <button
                        key={item.id}
                        onClick={() => setSelectedPartId(item.id)}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs border transition ${
                          selectedItem?.id === item.id
                            ? 'bg-cyan-500/15 border-cyan-500/60 text-white font-medium'
                            : 'bg-[#111827] border-[#1e293b] text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        <span className="truncate">{item.name}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.shapeType && (
                            <span className="text-[9px] px-1 py-0.5 rounded bg-[#0b0f19] text-emerald-400 font-mono">
                              {item.shapeType === 'Perfect Circle'
                                ? 'Circle'
                                : item.shapeType === 'Perfect Oval'
                                ? 'Oval'
                                : 'Poly'}
                            </span>
                          )}
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/30"
                            style={{ backgroundColor: item.color, opacity: item.opacity ?? 1 }}
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              </>
            )}

            {rightTab === 'materials' && (
              <>
                <section className="p-3 rounded-md bg-[#0b0f19] border border-[#1e293b] space-y-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                    PBR Material Presets
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {allMaterials.map((mat) => (
                      <button
                        key={mat.id}
                        onClick={() =>
                          updateSelectedPartMaterial(
                            {
                              color: mat.color,
                              roughness: mat.roughness,
                              metalness: mat.metalness,
                              opacity: mat.opacity,
                              transparent: mat.transparent,
                              materialPreset: mat.id
                            },
                            `Material: ${selectedItem?.name} -> ${mat.name}`
                          )
                        }
                        className="flex items-center gap-2 px-2 py-1.5 rounded bg-[#111827] hover:border-cyan-500/60 border border-[#1e293b] text-left transition"
                      >
                        <span
                          className="w-4 h-4 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: mat.color, opacity: mat.opacity }}
                        />
                        <span className="text-[11px] text-slate-200 truncate">{mat.name}</span>
                      </button>
                    ))}
                  </div>
                </section>

                {selectedItem && (
                  <section className="p-3 rounded-md bg-[#0b0f19] border border-[#1e293b] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Tune: {selectedItem.name}
                      </span>
                      <button
                        onClick={() =>
                          applyMaterialToAll({
                            id: 'tuned',
                            name: selectedItem.name,
                            color: selectedItem.color,
                            roughness: selectedItem.roughness ?? 0.45,
                            metalness: selectedItem.metalness ?? 0.2,
                            opacity: selectedItem.opacity ?? 1.0,
                            transparent: Boolean(selectedItem.transparent)
                          })
                        }
                        className="text-[10px] text-cyan-400 hover:text-cyan-300 underline"
                      >
                        Apply to All Parts
                      </button>
                    </div>

                    {[
                      { key: 'roughness', label: 'Roughness', min: 0, max: 1, step: 0.02 },
                      { key: 'metalness', label: 'Metalness', min: 0, max: 1, step: 0.02 },
                      { key: 'opacity', label: 'Opacity', min: 0.15, max: 1, step: 0.02 }
                    ].map((s) => {
                      const val = selectedItem[s.key] ?? (s.key === 'opacity' ? 1 : 0.4);
                      return (
                        <div key={s.key} className="space-y-1">
                          <div className="flex justify-between text-[11px] text-slate-300">
                            <span>{s.label}</span>
                            <span className="font-mono text-cyan-400">{val.toFixed(2)}</span>
                          </div>
                          <input
                            type="range"
                            min={s.min}
                            max={s.max}
                            step={s.step}
                            value={val}
                            onChange={(e) => {
                              const v = parseFloat(e.target.value);
                              const patch =
                                s.key === 'opacity'
                                  ? { opacity: v, transparent: v < 0.99 }
                                  : { [s.key]: v };
                              updateSelectedPartMaterial(patch);
                            }}
                            onPointerUp={() => commitHistory(`Tune ${s.label}: ${selectedItem.name}`)}
                            className="w-full accent-cyan-400"
                          />
                        </div>
                      );
                    })}

                    <div className="pt-2 border-t border-[#1e293b] flex gap-1.5">
                      <input
                        type="text"
                        value={newMatName}
                        onChange={(e) => setNewMatName(e.target.value)}
                        placeholder="Save as Custom Material..."
                        className="flex-1 px-2 py-1 text-xs rounded bg-[#111827] border border-[#1e293b] text-slate-100 focus:outline-none focus:border-cyan-500"
                      />
                      <button
                        onClick={handleSaveCustomMaterial}
                        className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-slate-950 flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    </div>
                  </section>
                )}
              </>
            )}

            {rightTab === 'history' && (
              <section className="p-3 rounded-md bg-[#0b0f19] border border-[#1e293b] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                    Edit Timeline ({history.length} / {MAX_HISTORY})
                  </span>
                  <span className="text-[10px] text-slate-500">Click any step to jump</span>
                </div>
                <div className="space-y-1 max-h-[420px] overflow-y-auto pr-1">
                  {history.map((entry, idx) => (
                    <button
                      key={entry.id}
                      onClick={() => handleJumpHistory(idx)}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-xs border transition ${
                        idx === historyIndex
                          ? 'bg-cyan-500/15 border-cyan-500/60 text-white font-semibold'
                          : idx > historyIndex
                          ? 'bg-[#111827]/50 border-[#1e293b] text-slate-500'
                          : 'bg-[#111827] border-[#1e293b] text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <span className="truncate">
                        #{idx + 1} • {entry.label}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 shrink-0 ml-2">
                        {new Date(entry.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit'
                        })}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {rightTab === 'code' && (
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Sculta v0.4.6 Python Output
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(scultaScript);
                        setCopiedScript(true);
                        setTimeout(() => setCopiedScript(false), 1600);
                      }}
                      className="px-2 py-1 rounded bg-[#1e293b] hover:bg-slate-700 text-[11px] text-slate-200 flex items-center gap-1"
                    >
                      {copiedScript ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedScript ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      onClick={handleRunMcpBridge}
                      className="px-2 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-[11px] font-semibold text-slate-950 flex items-center gap-1"
                      title="Execute via Local Python/MCP Bridge"
                    >
                      <Play className="w-3 h-3" /> Run MCP
                    </button>
                    <button
                      onClick={handleExportScript}
                      className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[11px] font-semibold text-slate-950"
                    >
                      .py
                    </button>
                  </div>
                </div>
                <pre className="p-3 rounded-md bg-[#0b0f19] border border-[#1e293b] text-[10.5px] font-mono text-cyan-200 overflow-x-auto max-h-[460px] leading-relaxed select-text">
                  {scultaScript}
                </pre>
              </section>
            )}
          </div>
        </aside>
      </div>

      {showEnvModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-lg bg-[#111827] border border-[#1e293b] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 bg-[#0b0f19] border-b border-[#1e293b]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <h2 className="text-sm font-bold text-white">
                  Local Environment &amp; Dependency Check
                </h2>
              </div>
              <button
                onClick={() => setShowEnvModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 max-h-[70vh] overflow-y-auto">
              <p className="text-xs text-slate-300 leading-relaxed">
                {envStatus.bridgeOnline
                  ? 'Local Python/MCP Bridge is connected, but the following supporting modules are not yet detected on your system:'
                  : 'Local bridge (127.0.0.1:8765) is not running. Install the required dependencies below to unlock native Sculta v0.4.6 CLI & MCP execution, or continue in 100% Browser Offline Mode.'}
              </p>

              <div className="space-y-2">
                {DEPENDENCY_SPECS.map((dep) => {
                  const status = envStatus[dep.key];
                  const installed = Boolean(status?.installed);
                  return (
                    <div
                      key={dep.key}
                      className={`p-3 rounded-md border flex items-start justify-between gap-3 ${
                        installed
                          ? 'bg-emerald-950/20 border-emerald-500/40'
                          : 'bg-[#0b0f19] border-amber-500/40'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          {installed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                          )}
                          <span className="text-xs font-semibold text-white">{dep.label}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                              installed
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {installed ? status.version || 'Installed' : 'Not Detected'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 leading-snug">{dep.reason}</p>
                      </div>

                      {!installed && (
                        <a
                          href={dep.url}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0 px-2.5 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-slate-950 text-[11px] font-semibold flex items-center gap-1 transition"
                        >
                          Install <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="px-4 py-3 bg-[#0b0f19] border-t border-[#1e293b] flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={() => checkLocalEnvironment(true)}
                disabled={isScanningEnv}
                className="px-3 py-1.5 rounded bg-[#1e293b] hover:bg-slate-700 text-xs font-medium text-slate-100 flex items-center gap-1.5 transition"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-cyan-400 ${isScanningEnv ? 'animate-spin' : ''}`}
                />
                {isScanningEnv ? 'Scanning...' : 'Re-scan Environment'}
              </button>
              <button
                onClick={() => setShowEnvModal(false)}
                className="px-3.5 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-slate-950 transition"
              >
                Continue in Browser Offline Mode
              </button>
            </div>
          </div>
        </div>
      )}

      {showAboutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-lg bg-[#111827] border border-[#1e293b] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 bg-[#0b0f19] border-b border-[#1e293b]">
              <div className="flex items-center gap-2">
                <Box className="w-4 h-4 text-cyan-400" />
                <h2 className="text-sm font-bold text-white">About Sculta Neon v0.8</h2>
              </div>
              <button
                onClick={() => setShowAboutModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-cyan-400 uppercase tracking-wider">
                  Sculta Neon v0.8 — 2D-to-3D Vector &amp; Door Studio
                </p>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Lightweight, 100% offline-capable 2D-to-3D architectural vector &amp; parametric
                  studio with clean <strong>Sculta v0.4.6</strong> script generation.
                </p>
                <p className="text-xs text-slate-200 pt-1">
                  Created &amp; Engineered by <strong className="text-white">Rory Prayana</strong>
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2">
                <a
                  href="https://instagram.com/roryrockinland"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between px-3 py-2 rounded-md bg-[#0b0f19] border border-[#1e293b] hover:border-pink-500/60 text-xs transition"
                >
                  <span className="text-slate-200 font-medium flex items-center gap-2">
                    <span className="w-6 h-6 rounded bg-pink-500/15 border border-pink-500/30 flex items-center justify-center shrink-0">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-3.5 h-3.5 text-pink-400"
                        aria-hidden="true"
                      >
                        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                      </svg>
                    </span>
                    Instagram
                  </span>
                  <span className="text-pink-400 font-mono flex items-center gap-1">
                    @roryrockinland <ExternalLink className="w-3 h-3" />
                  </span>
                </a>

                <a
                  href="mailto:roryjnr181@gmail.com"
                  className="flex items-center justify-between px-3 py-2 rounded-md bg-[#0b0f19] border border-[#1e293b] hover:border-rose-500/60 text-xs transition"
                >
                  <span className="text-slate-200 font-medium flex items-center gap-2">
                    <span className="w-6 h-6 rounded bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                      <Mail className="w-3.5 h-3.5 text-rose-400" />
                    </span>
                    Email
                  </span>
                  <span className="text-rose-300 font-mono flex items-center gap-1">
                    roryjnr181@gmail.com <ExternalLink className="w-3 h-3" />
                  </span>
                </a>

                <a
                  href="https://tiktok.com/@roryrockinland"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between px-3 py-2 rounded-md bg-[#0b0f19] border border-[#1e293b] hover:border-cyan-500/60 text-xs transition"
                >
                  <span className="text-slate-200 font-medium flex items-center gap-2">
                    <span className="w-6 h-6 rounded bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0">
                      <svg
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        className="w-3.5 h-3.5 text-cyan-300"
                        aria-hidden="true"
                      >
                        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
                      </svg>
                    </span>
                    TikTok
                  </span>
                  <span className="text-cyan-400 font-mono flex items-center gap-1">
                    @roryrockinland <ExternalLink className="w-3 h-3" />
                  </span>
                </a>

                <a
                  href="https://wa.me/6285868441868"
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between px-3 py-2 rounded-md bg-[#0b0f19] border border-[#1e293b] hover:border-emerald-500/60 text-xs transition"
                >
                  <span className="text-slate-200 font-medium flex items-center gap-2">
                    <span className="w-6 h-6 rounded bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                      <svg
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        className="w-3.5 h-3.5 text-emerald-400"
                        aria-hidden="true"
                      >
                        <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.95L0 24l6.3-1.65a11.88 11.88 0 0 0 5.76 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.17-3.47-8.42zM12.07 21.8a9.88 9.88 0 0 1-5.04-1.38l-.36-.21-3.74.98 1-3.64-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.89 7c0 5.45-4.44 9.87-9.9 9.87zm5.43-7.42c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z" />
                      </svg>
                    </span>
                    WhatsApp
                  </span>
                  <span className="text-emerald-400 font-mono flex items-center gap-1">
                    +6285868441868 <ExternalLink className="w-3 h-3" />
                  </span>
                </a>
              </div>
            </div>

            <div className="px-4 py-2.5 bg-[#0b0f19] border-t border-[#1e293b] flex justify-end">
              <button
                onClick={() => setShowAboutModal(false)}
                className="px-3.5 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 text-xs font-semibold text-slate-950 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {showWelcomeModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
          <div className="relative w-full max-w-xl rounded-xl bg-[#111827]/95 border border-cyan-500/40 shadow-2xl overflow-hidden">
            <button
              onClick={() => setShowWelcomeModal(false)}
              className="absolute top-3 right-3 p-1.5 rounded-lg bg-[#0b0f19]/90 hover:bg-slate-800 border border-[#1e293b] text-slate-300 hover:text-white transition"
              title="Close Message"
              aria-label="Close Welcome Message"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="px-5 pt-5 pb-3 border-b border-[#1e293b] bg-[#0b0f19]/70">
              <div className="flex items-center gap-2 pr-8">
                <div className="w-7 h-7 rounded-md bg-cyan-500/15 border border-cyan-500/40 flex items-center justify-center shrink-0">
                  <Box className="w-4 h-4 text-cyan-400" />
                </div>
                <h2 className="text-sm sm:text-base font-bold text-white tracking-wide">
                  Welcome to Sculta Neon Studio
                </h2>
              </div>
            </div>

            <div className="p-5 space-y-3.5 text-xs sm:text-[13px] text-slate-200 leading-relaxed">
              <p>
                This website was created to honor and appreciate the creator of Sculta,{' '}
                <strong className="text-white">wrong-nebula</strong>, built around the official
                repository:{' '}
                <a
                  href="https://github.com/wrong-nebula/sculta"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 underline font-mono break-all"
                >
                  https://github.com/wrong-nebula/sculta
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </p>

              <p>
                As a token of gratitude, I built this script to help all Sculta users easily
                generate 3D models from clean, ready-to-use scripts and customize the results
                interactively. My hope is that this studio serves as an approachable bridge and
                portal—especially for beginners and everyday users exploring 3D creation.
              </p>

              <p>
                Thank you so much, <strong className="text-white">wrong-nebula</strong>. Warm
                greetings from me,{' '}
                <span className="text-red-500 font-bold tracking-wide">Rory Prayana</span>.
              </p>

              <p className="text-slate-300">
                This script was developed through deep research and a great deal of dedicated time
                to overcome many previous errors and make the workflow smooth and reliable.
              </p>

              <div className="pt-3 border-t border-[#1e293b] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <span>Powered by</span>
                  <span className="font-bold tracking-wide bg-gradient-to-r from-blue-400 via-indigo-400 to-purple-400 bg-clip-text text-transparent drop-shadow-[0_0_8px_rgba(99,102,241,0.85)]">
                    Gemini
                  </span>
                  <span className="font-extrabold tracking-wide text-sky-400 drop-shadow-[0_0_10px_rgba(56,189,248,0.95)]">
                    Hydro
                  </span>
                  <span className="text-slate-400 font-semibold">&amp;</span>
                  <span className="font-extrabold tracking-wide text-fuchsia-400 drop-shadow-[0_0_10px_rgba(232,121,249,0.95)]">
                    Neon
                  </span>
                </div>

                <button
                  onClick={() => setShowWelcomeModal(false)}
                  className="px-4 py-1.5 rounded-md bg-cyan-500 hover:bg-cyan-400 text-xs font-semibold text-slate-950 transition"
                >
                  Enter Studio
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
