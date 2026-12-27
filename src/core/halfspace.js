import * as THREE from 'three';

/**
 * Convex polyhedron represented as an array of faces:
 *   { pts: Vector3[] (CCW seen from outside), color: string|null }
 * `label` is an optional semantic tag carried over from the source face.
 */

const CLIP_EPS = 1e-7;

export function boxFaces(x0, x1, y0, y1, z0, z1, color = null) {
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  return [
    { pts: [v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), v(x1, y0, z1)], color }, // +X
    { pts: [v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), v(x0, y0, z0)], color }, // -X
    { pts: [v(x0, y1, z0), v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0)], color }, // +Y
    { pts: [v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1)], color }, // -Y
    { pts: [v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1)], color }, // +Z
    { pts: [v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0)], color }, // -Z
  ];
}

/** Build a tetrahedron's outward facing polygons + labels. */
export function tetraFaces(vertices, colors) {
  const faces = [];
  for (let i = 0; i < 4; i++) {
    const others = [0, 1, 2, 3].filter((j) => j !== i);
    const pts = others.map((j) => vertices[j].clone());
    // Orient so the normal points away from the centroid.
    const c = new THREE.Vector3();
    for (const p of pts) c.add(p);
    c.multiplyScalar(1 / 3);
    const n = new THREE.Vector3()
      .subVectors(pts[1], pts[0])
      .cross(new THREE.Vector3().subVectors(pts[2], pts[0]));
    if (n.dot(c) < 0) pts.reverse();
    faces.push({ pts, color: colors[i], label: i });
  }
  return faces;
}

/** Clip a polygon to half-space f(p) >= -eps, returning the kept polygon. */
function clipPolygon(pts, evalFn) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const fa = evalFn(a);
    const fb = evalFn(b);
    const ina = fa >= -CLIP_EPS;
    const inb = fb >= -CLIP_EPS;
    if (ina) out.push(a.clone());
    if (ina !== inb) {
      const t = fa / (fa - fb);
      if (t > CLIP_EPS && t < 1 - CLIP_EPS) {
        out.push(new THREE.Vector3().lerpVectors(a, b, t));
      }
    }
  }
  // Remove consecutive duplicates.
  const clean = [];
  for (const p of out) {
    if (!clean.length || clean[clean.length - 1].distanceToSquared(p) > 1e-12) clean.push(p);
  }
  if (clean.length > 1 && clean[0].distanceToSquared(clean[clean.length - 1]) < 1e-12) clean.pop();
  return clean;
}

/**
 * Clip convex polyhedron by half-space normal·p + constant >= 0.
 * The newly created boundary face gets `newColor` and `newLabel`.
 */
export function clipConvex(faces, normal, constant, newColor = null, newLabel = undefined) {
  const evalFn = (p) => normal.dot(p) + constant;
  const out = [];
  const cutPts = [];

  for (const face of faces) {
    const kept = clipPolygon(face.pts, evalFn);
    if (kept.length >= 3) {
      out.push({ ...face, pts: kept });
    }
    // Collect every vertex of the kept polygon that lies on the cut plane.
    // (The plane frequently passes exactly through existing vertices, so
    //  strict edge-crossing tests alone would miss the cut boundary.)
    for (const p of kept) {
      if (Math.abs(evalFn(p)) < 1e-5) cutPts.push(p.clone());
    }
  }

  // Deduplicate cut points.
  const uniq = [];
  for (const p of cutPts) {
    if (!uniq.some((q) => q.distanceToSquared(p) < 1e-10)) uniq.push(p);
  }

  if (uniq.length >= 3) {
    // Outward normal of the new face is -normal.
    const axis = normal.clone().multiplyScalar(-1).normalize();
    const center = new THREE.Vector3();
    for (const p of uniq) center.add(p);
    center.multiplyScalar(1 / uniq.length);
    // Orthonormal basis (u, v, axis) with u × v = axis.
    const ref = Math.abs(axis.x) < 0.8 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const u = new THREE.Vector3().crossVectors(ref, axis).normalize();
    const v = new THREE.Vector3().crossVectors(axis, u).normalize();
    // (u, v, axis) is right-handed; ascending angles wind CCW when seen from
    // the +axis side, which is the outside of a face whose normal is -axis.
    uniq.sort((p, q) => {
      const dp = p.clone().sub(center);
      const dq = q.clone().sub(center);
      return Math.atan2(dp.dot(v), dp.dot(u)) - Math.atan2(dq.dot(v), dq.dot(u));
    });
    const face = { pts: uniq, color: newColor };
    if (newLabel !== undefined) face.label = newLabel;
    out.push(face);
  }

  return out;
}

/** Flip all faces of a polyhedron (rarely needed). */
export function flipFaces(faces) {
  return faces.map((f) => ({ ...f, pts: [...f.pts].reverse() }));
}

/** Axis-aligned bounds helper. */
export function boundsOfFaces(faces) {
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (const f of faces) {
    for (const p of f.pts) {
      min.min(p);
      max.max(p);
    }
  }
  return { min, max };
}
