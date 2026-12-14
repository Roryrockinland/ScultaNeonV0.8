/**
 * Sculta v0.4.6 Clean Procedural Script Generator
 * Engineered to avoid shell(), malformed list comprehensions, and invalid union() collisions
 * by using explicit manifold-aligned solids and verified coordinate transforms.
 * Author: Rory Prayana (RORYROCKINLAND)
 */

export function getPresetParts(presetKey, params) {
  const { width, height, depth, primaryColor, accentColor, frameColor } = params;
  const hw = width / 2;
  const frameThick = Math.min(0.11, width * 0.11);
  const frameDepth = depth * 1.35;

  if (presetKey === 'modern_tropis_door') {
    const innerW = width - frameThick * 2;
    const innerH = height - frameThick;
    return [
      {
        id: 'jamb_left',
        name: 'Kusen Kiri (Left Jamb)',
        type: 'box',
        size: [frameThick, height, frameDepth],
        pos: [-hw + frameThick / 2, height / 2, 0],
        color: frameColor
      },
      {
        id: 'jamb_right',
        name: 'Kusen Kanan (Right Jamb)',
        type: 'box',
        size: [frameThick, height, frameDepth],
        pos: [hw - frameThick / 2, height / 2, 0],
        color: frameColor
      },
      {
        id: 'jamb_top',
        name: 'Kusen Atas (Header)',
        type: 'box',
        size: [width, frameThick, frameDepth],
        pos: [0, height - frameThick / 2, 0],
        color: frameColor
      },
      {
        id: 'door_leaf',
        name: 'Daun Pintu Utama (Door Leaf)',
        type: 'box',
        size: [innerW - 0.012, innerH - 0.01, depth],
        pos: [0, (innerH - 0.01) / 2, 0],
        color: primaryColor
      },
      {
        id: 'vertical_inlay',
        name: 'List Vertikal Modern Tropis',
        type: 'box',
        size: [0.06, innerH - 0.16, depth + 0.018],
        pos: [-innerW * 0.22, innerH / 2, 0],
        color: accentColor
      },
      {
        id: 'door_handle_front',
        name: 'Gagang Pintu (Pull Handle)',
        type: 'box',
        size: [0.032, 0.36, 0.055],
        pos: [innerW * 0.34, height * 0.46, depth / 2 + 0.028],
        color: '#e2e8f0'
      },
      {
        id: 'door_handle_back',
        name: 'Gagang Pintu Belakang',
        type: 'box',
        size: [0.032, 0.36, 0.055],
        pos: [innerW * 0.34, height * 0.46, -(depth / 2 + 0.028)],
        color: '#e2e8f0'
      }
    ];
  }

  if (presetKey === 'double_panel_door') {
    const innerW = width - frameThick * 2;
    const innerH = height - frameThick;
    const leafW = innerW / 2 - 0.012;
    return [
      {
        id: 'jamb_left',
        name: 'Kusen Kiri',
        type: 'box',
        size: [frameThick, height, frameDepth],
        pos: [-hw + frameThick / 2, height / 2, 0],
        color: frameColor
      },
      {
        id: 'jamb_right',
        name: 'Kusen Kanan',
        type: 'box',
        size: [frameThick, height, frameDepth],
        pos: [hw - frameThick / 2, height / 2, 0],
        color: frameColor
      },
      {
        id: 'jamb_top',
        name: 'Kusen Atas',
        type: 'box',
        size: [width, frameThick, frameDepth],
        pos: [0, height - frameThick / 2, 0],
        color: frameColor
      },
      {
        id: 'leaf_left',
        name: 'Daun Pintu Kiri',
        type: 'box',
        size: [leafW, innerH - 0.01, depth],
        pos: [-leafW / 2 - 0.004, (innerH - 0.01) / 2, 0],
        color: primaryColor
      },
      {
        id: 'leaf_right',
        name: 'Daun Pintu Kanan',
        type: 'box',
        size: [leafW, innerH - 0.01, depth],
        pos: [leafW / 2 + 0.004, (innerH - 0.01) / 2, 0],
        color: primaryColor
      },
      {
        id: 'handle_left',
        name: 'Handle Kiri',
        type: 'box',
        size: [0.028, 0.32, 0.05],
        pos: [-0.06, height * 0.46, depth / 2 + 0.025],
        color: accentColor
      },
      {
        id: 'handle_right',
        name: 'Handle Kanan',
        type: 'box',
        size: [0.028, 0.32, 0.05],
        pos: [0.06, height * 0.46, depth / 2 + 0.025],
        color: accentColor
      }
    ];
  }

  // Architectural Roster / Ventilation Wall Block
  return [
    {
      id: 'roster_outer_bottom',
      name: 'Bingkai Bawah Roster',
      type: 'box',
      size: [width, 0.08, depth],
      pos: [0, 0.04, 0],
      color: frameColor
    },
    {
      id: 'roster_outer_top',
      name: 'Bingkai Atas Roster',
      type: 'box',
      size: [width, 0.08, depth],
      pos: [0, height - 0.04, 0],
      color: frameColor
    },
    {
      id: 'roster_outer_left',
      name: 'Bingkai Kiri Roster',
      type: 'box',
      size: [0.08, height, depth],
      pos: [-hw + 0.04, height / 2, 0],
      color: frameColor
    },
    {
      id: 'roster_outer_right',
      name: 'Bingkai Kanan Roster',
      type: 'box',
      size: [0.08, height, depth],
      pos: [hw - 0.04, height / 2, 0],
      color: frameColor
    },
    {
      id: 'roster_core_fin_1',
      name: 'Kisi Diagonal Kiri',
      type: 'box',
      size: [width * 0.42, height * 0.62, depth * 0.85],
      pos: [-width * 0.22, height / 2, 0],
      color: primaryColor
    },
    {
      id: 'roster_core_fin_2',
      name: 'Kisi Diagonal Kanan',
      type: 'box',
      size: [width * 0.42, height * 0.62, depth * 0.85],
      pos: [width * 0.22, height / 2, 0],
      color: accentColor
    }
  ];
}

export function generateScultaV046Script({
  projectName = 'RoryDoor3D',
  parts = [],
  tracedPolygons = [],
  scale = { x: 1, y: 1, z: 1 },
  extrudeHeight = 0.14
}) {
  const lines = [
    `# ============================================================================`,
    `# Sculta v0.4.6 Procedural 3D CAD/BIM Script`,
    `# Project: ${projectName}`,
    `# Generated by: Sculta v0.4.6 2D-to-3D Vector Studio (Rory Prayana)`,
    `# Note: Uses explicit manifold-aligned solids (no shell() or broken union() calls)`,
    `# ============================================================================`,
    ``,
    `import sculta as sc`,
    ``,
    `scene = sc.Scene(name="${projectName}", units="meters")`,
    `assembly = sc.Group(name="${projectName}_Assembly")`,
    ``
  ];

  if (tracedPolygons && tracedPolygons.length > 0) {
    lines.push(`# --- 2D Vector-Traced Extruded Polygons ---`);
    tracedPolygons.forEach((poly, idx) => {
      if (!poly.points || poly.points.length < 3) return;
      const varName = `vector_part_${idx + 1}`;
      const depthVal = ((poly.depth || extrudeHeight) * scale.z).toFixed(4);
      const ptsFormatted = poly.points
        .map((p) => `(${(p.x * scale.x).toFixed(4)}, ${(p.y * scale.y).toFixed(4)})`)
        .join(', ');

      lines.push(`# ${poly.name}`);
      lines.push(`${varName}_pts = [${ptsFormatted}]`);
      lines.push(
        `${varName} = sc.extrude_polygon(points=${varName}_pts, height=${depthVal}, center_z=True)`
      );
      lines.push(`${varName}.set_color("${poly.color || '#7c3aed'}")`);
      lines.push(`${varName}.translate(0.0, ${(1.1 * scale.y).toFixed(4)}, ${(poly.zOffset || 0).toFixed(4)})`);
      lines.push(`assembly.add(${varName})`);
      lines.push(``);
    });
  } else {
    lines.push(`# --- Parametric Architectural Components ---`);
    parts.forEach((part, idx) => {
      const varName = `part_${idx + 1}_${part.id.replace(/[^a-zA-Z0-9_]/g, '_')}`;
      const sx = (part.size[0] * scale.x).toFixed(4);
      const sy = (part.size[1] * scale.y).toFixed(4);
      const sz = (part.size[2] * scale.z).toFixed(4);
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
