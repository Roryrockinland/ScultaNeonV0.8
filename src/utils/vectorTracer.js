/**
 * Vector Cleanup & 2D-to-Polygon Contour Extractor
 * Supports SVG path sampling and PNG/JPG silhouette contour tracing with Ramer-Douglas-Peucker simplification.
 * Author: Rory Prayana (RORYROCKINLAND)
 */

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

export function simplifyPolygon(points, epsilon = 0.015) {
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

export function cleanVectorLoop(points, cleanupStrength = 0.5) {
  if (!points || points.length < 3) return [];
  // Remove duplicate consecutive points
  const deduped = [];
  for (let i = 0; i < points.length; i++) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.hypot(points[i].x - prev.x, points[i].y - prev.y) > 0.002) {
      deduped.push(points[i]);
    }
  }
  if (deduped.length < 3) return [];
  const epsilon = 0.004 + cleanupStrength * 0.045;
  const simplified = simplifyPolygon(deduped, epsilon);
  return simplified.length >= 3 ? simplified : deduped;
}

/**
 * Extracts normalized [-0.5..0.5] closed polygon loops from an uploaded image (PNG/JPG/SVG)
 */
export async function traceImageToPolygons(file, options = {}) {
  const { threshold = 135, invert = false, cleanupStrength = 0.5 } = options;

  if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
    const svgText = await file.text();
    const svgPolys = parseSvgPolygons(svgText, cleanupStrength);
    if (svgPolys.length > 0) return svgPolys;
  }

  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = dataUrl;
  });

  const gridSize = 96;
  const canvas = document.createElement('canvas');
  canvas.width = gridSize;
  canvas.height = gridSize;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, gridSize, gridSize);

  const scale = Math.min((gridSize - 8) / img.width, (gridSize - 8) / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  const ox = (gridSize - w) / 2;
  const oy = (gridSize - h) / 2;
  ctx.drawImage(img, ox, oy, w, h);

  const imgData = ctx.getImageData(0, 0, gridSize, gridSize).data;
  const mask = new Uint8Array(gridSize * gridSize);

  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      const idx = (y * gridSize + x) * 4;
      const lum = 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
      const active = invert ? lum > threshold : lum < threshold;
      mask[y * gridSize + x] = active ? 1 : 0;
    }
  }

  // Connected component bounding boxes & outer hull tracing for clean architectural extrusions
  const visited = new Uint8Array(gridSize * gridSize);
  const components = [];

  for (let y = 1; y < gridSize - 1; y++) {
    for (let x = 1; x < gridSize - 1; x++) {
      const startIdx = y * gridSize + x;
      if (mask[startIdx] && !visited[startIdx]) {
        const queue = [[x, y]];
        visited[startIdx] = 1;
        const pixels = [];
        let minX = x, maxX = x, minY = y, maxY = y;

        while (queue.length > 0) {
          const [cx, cy] = queue.shift();
          pixels.push([cx, cy]);
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          for (const [dx, dy] of dirs) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx >= 0 && nx < gridSize && ny >= 0 && ny < gridSize) {
              const nIdx = ny * gridSize + nx;
              if (mask[nIdx] && !visited[nIdx]) {
                visited[nIdx] = 1;
                queue.push([nx, ny]);
              }
            }
          }
        }

        if (pixels.length >= 12) {
          components.push({ pixels, minX, maxX, minY, maxY });
        }
      }
    }
  }

  // Sort components largest first, cap at 12 clean parts for lightweight rendering
  components.sort((a, b) => b.pixels.length - a.pixels.length);
  const topComponents = components.slice(0, 12);

  return topComponents.map((comp, idx) => {
    const boundary = traceMooreBoundary(mask, gridSize, comp.pixels);
    const normalized = boundary.map(([px, py]) => ({
      x: (px / gridSize - 0.5) * 2.0,
      y: (0.5 - py / gridSize) * 2.4
    }));
    const cleaned = cleanVectorLoop(normalized, cleanupStrength);
    const defaultColors = ['#7c3aed', '#a855f7', '#e2e8f0', '#38bdf8', '#f59e0b', '#10b981'];
    return {
      id: `traced_part_${idx + 1}`,
      name: idx === 0 ? 'Primary Frame / Body' : `Extruded Detail #${idx + 1}`,
      points: cleaned,
      depth: idx === 0 ? 0.14 : 0.18,
      zOffset: idx === 0 ? 0 : 0.02,
      color: defaultColors[idx % defaultColors.length]
    };
  });
}

function traceMooreBoundary(mask, size, pixels) {
  const set = new Set(pixels.map(([x, y]) => `${x},${y}`));
  // Find topmost-leftmost pixel
  let start = pixels[0];
  for (const p of pixels) {
    if (p[1] < start[1] || (p[1] === start[1] && p[0] < start[0])) {
      start = p;
    }
  }

  const dirs = [
    [0, -1], [1, -1], [1, 0], [1, 1],
    [0, 1], [-1, 1], [-1, 0], [-1, -1]
  ];

  const contour = [start];
  let curr = start;
  let backDir = 6; // west
  const maxSteps = size * size * 2;

  for (let step = 0; step < maxSteps; step++) {
    let found = false;
    for (let i = 1; i <= 8; i++) {
      const dIdx = (backDir + i) % 8;
      const nx = curr[0] + dirs[dIdx][0];
      const ny = curr[1] + dirs[dIdx][1];
      if (set.has(`${nx},${ny}`)) {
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
    const paths = Array.from(doc.querySelectorAll('path, rect, polygon'));
    if (paths.length === 0) return [];

    const results = [];
    paths.slice(0, 10).forEach((el, idx) => {
      const tag = el.tagName.toLowerCase();
      let pts = [];
      if (tag === 'rect') {
        const x = parseFloat(el.getAttribute('x') || 0);
        const y = parseFloat(el.getAttribute('y') || 0);
        const w = parseFloat(el.getAttribute('width') || 100);
        const h = parseFloat(el.getAttribute('height') || 200);
        pts = [
          { x, y },
          { x: x + w, y },
          { x: x + w, y: y + h },
          { x, y: y + h }
        ];
      } else if (tag === 'polygon') {
        const raw = (el.getAttribute('points') || '').trim().split(/[\s,]+/).map(Number);
        for (let i = 0; i + 1 < raw.length; i += 2) {
          pts.push({ x: raw[i], y: raw[i + 1] });
        }
      }
      if (pts.length >= 3) {
        const xs = pts.map((p) => p.x);
        const ys = pts.map((p) => p.y);
        const minX = Math.min(...xs), maxX = Math.max(...xs);
        const minY = Math.min(...ys), maxY = Math.max(...ys);
        const span = Math.max(maxX - minX, maxY - minY, 1);
        const norm = pts.map((p) => ({
          x: ((p.x - (minX + maxX) / 2) / span) * 1.8,
          y: (((minY + maxY) / 2 - p.y) / span) * 2.2
        }));
        results.push({
          id: `svg_part_${idx + 1}`,
          name: `SVG Vector Layer #${idx + 1}`,
          points: cleanVectorLoop(norm, cleanupStrength),
          depth: 0.14,
          zOffset: idx * 0.01,
          color: idx === 0 ? '#7c3aed' : '#c084fc'
        });
      }
    });
    return results;
  } catch {
    return [];
  }
}
