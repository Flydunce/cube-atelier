import * as THREE from 'three';

export const DEG = Math.PI / 180;
export const EPS = 1e-6;

/* ------------------------------------------------------------------ */
/*  Palette                                                           */
/* ------------------------------------------------------------------ */

export const CUBE_COLORS = {
  U: '#f5f2e9',
  D: '#ffd23f',
  F: '#2bb673',
  B: '#3f7df4',
  R: '#ee4b4b',
  L: '#ff8a3d',
};

export const FACE_AXES = [
  { key: 'R', axis: new THREE.Vector3(1, 0, 0), color: CUBE_COLORS.R },
  { key: 'L', axis: new THREE.Vector3(-1, 0, 0), color: CUBE_COLORS.L },
  { key: 'U', axis: new THREE.Vector3(0, 1, 0), color: CUBE_COLORS.U },
  { key: 'D', axis: new THREE.Vector3(0, -1, 0), color: CUBE_COLORS.D },
  { key: 'F', axis: new THREE.Vector3(0, 0, 1), color: CUBE_COLORS.F },
  { key: 'B', axis: new THREE.Vector3(0, 0, -1), color: CUBE_COLORS.B },
];

export const PLASTIC_DARK = 0x0e1424;
export const PLASTIC_EDGE = 0x1b2338;

/* ------------------------------------------------------------------ */
/*  Small math helpers                                                */
/* ------------------------------------------------------------------ */

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

export function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/** Deterministic tiny PRNG so visual details are stable between reloads. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Round a coordinate that lives on the half-integer lattice. */
export function snapHalf(v) {
  return Math.round(v * 2) / 2;
}

/* ------------------------------------------------------------------ */
/*  Geometry helpers                                                  */
/* ------------------------------------------------------------------ */

export function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export function roundedRectGeometry(w, h, r) {
  const geo = new THREE.ShapeGeometry(roundedRectShape(w, h, r), 5);
  geo.computeVertexNormals();
  return geo;
}

export function polygonShape(points) {
  const s = new THREE.Shape();
  if (!points.length) return s;
  s.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) s.lineTo(points[i][0], points[i][1]);
  s.closePath();
  return s;
}

/** Soft radial-gradient texture used for the stage contact shadow. */
export function makeSoftShadowTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.62)');
  g.addColorStop(0.45, 'rgba(0,0,0,0.3)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ------------------------------------------------------------------ */
/*  Materials                                                         */
/* ------------------------------------------------------------------ */

export function makeStickerMaterial(hex, opts = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness: opts.roughness ?? 0.3,
    metalness: opts.metalness ?? 0.04,
    clearcoat: opts.clearcoat ?? 0.62,
    clearcoatRoughness: opts.clearcoatRoughness ?? 0.24,
    envMapIntensity: opts.envMapIntensity ?? 0.95,
    side: opts.side ?? THREE.FrontSide,
  });
}

export function makeChunkVertexMaterial(opts = {}) {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: opts.roughness ?? 0.42,
    metalness: opts.metalness ?? 0.08,
    envMapIntensity: opts.envMapIntensity ?? 0.8,
    side: opts.side ?? THREE.FrontSide,
  });
}

export function makeBodyMaterial(color = PLASTIC_DARK, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.5,
    metalness: opts.metalness ?? 0.18,
    envMapIntensity: opts.envMapIntensity ?? 0.7,
  });
}

export function makeMirrorMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f3c66b'),
    metalness: 1.0,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.55,
  });
}

/* ------------------------------------------------------------------ */
/*  Vertex-coloured convex chunks                                     */
/* ------------------------------------------------------------------ */

export function faceNormal(points) {
  const a = points[0];
  const b = points[1];
  const c = points[2];
  const n = new THREE.Vector3()
    .subVectors(b, a)
    .cross(new THREE.Vector3().subVectors(c, a));
  if (n.lengthSq() < 1e-16) {
    // Degenerate fan start – search for another non-collinear triplet.
    for (let i = 2; i < points.length; i++) {
      n.subVectors(points[i], a).cross(new THREE.Vector3().subVectors(points[(i + 1) % points.length], a));
      if (n.lengthSq() > 1e-16) break;
    }
  }
  return n.normalize();
}

export function faceCentroid(points) {
  const c = new THREE.Vector3();
  for (const p of points) c.add(p);
  return c.multiplyScalar(1 / points.length);
}

/**
 * Convert polygon faces ({pts:[Vector3], color}) into a flat-shaded,
 * vertex-coloured BufferGeometry. `shrink` pulls every vertex toward the
 * centroid slightly to leave a crisp seam between physical pieces.
 */
export function polyFacesToGeometry(faces, { shrink = 0.985, coloredOnly = false } = {}) {
  const allPts = [];
  for (const f of faces) for (const p of f.pts) allPts.push(p);
  const center = new THREE.Vector3();
  for (const p of allPts) center.add(p);
  center.multiplyScalar(1 / Math.max(1, allPts.length));

  const pos = [];
  const col = [];
  const tmp = new THREE.Vector3();
  const c = new THREE.Color();
  const dark = new THREE.Color(PLASTIC_DARK);

  for (const f of faces) {
    if (coloredOnly && !f.color) continue;
    c.set(f.color || dark);
    const pts = f.pts;
    if (pts.length < 3) continue;
    for (let i = 1; i < pts.length - 1; i++) {
      for (const p of [pts[0], pts[i], pts[i + 1]]) {
        // Shrink toward the chunk centre but keep vertices in the parent frame;
        // callers re-centre the buffer geometry on `centroid` themselves.
        tmp.copy(p).sub(center).multiplyScalar(shrink).add(center);
        pos.push(tmp.x, tmp.y, tmp.z);
        col.push(c.r, c.g, c.b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  // Seams become visible when vertices are duplicates only by triangle; fine.
  return { geometry: geo, centroid: center };
}

/**
 * Compute a sticker description (local normal + colour) from chunk faces.
 * Face colours are stored as CSS hex strings.
 */
export function stickersFromFaces(faces) {
  const out = [];
  for (const f of faces) {
    if (!f.color) continue;
    const n = faceNormal(f.pts);
    const c = faceCentroid(f.pts);
    // Only faces that lie on the outer skin count as stickers. Clipping
    // guarantees this for generated chunks, so keep every coloured face.
    out.push({ local: n.clone(), color: f.color, center: c });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/*  Solved checks                                                     */
/* ------------------------------------------------------------------ */

/**
 * A sticker-based solved check. Works for any puzzle whose pieces carry
 * `stickers: [{local: Vector3(normal), color: hex}]`. A puzzle is solved
 * when every sticker sits on the face whose solved colour matches it.
 */
export function stickerSolved(pieces, faceNormals, faceColors, minDot = 0.82) {
  const n = new THREE.Vector3();
  for (const piece of pieces) {
    if (!piece.stickers || !piece.stickers.length) continue;
    for (const s of piece.stickers) {
      n.copy(s.local).applyQuaternion(piece.quat);
      let best = -2;
      let bestI = -1;
      for (let i = 0; i < faceNormals.length; i++) {
        const d = n.dot(faceNormals[i]);
        if (d > best) {
          best = d;
          bestI = i;
        }
      }
      if (best < minDot) return false;
      if (faceColors[bestI] !== s.color) return false;
    }
  }
  return true;
}

/** Strict identity check: every piece must be in its home slot & orientation. */
export function strictSolved(pieces, posEps = 2e-3, rotEps = 2e-3) {
  for (const p of pieces) {
    if (p.ignoreForSolved) continue;
    if (p.pos.distanceTo(p.homePos) > posEps) return false;
    if (p.quat.angleTo(p.homeQuat) > rotEps) return false;
  }
  return true;
}
