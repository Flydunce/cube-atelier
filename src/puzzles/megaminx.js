import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { Puzzle } from '../core/Puzzle.js';
import {
  makeBodyMaterial,
  makeStickerMaterial,
  stickerSolved,
  mulberry32,
} from '../core/utils.js';

const PHI = (1 + Math.sqrt(5)) / 2;
const INV = 1 / PHI;

const MEGA_COLORS = [
  '#f5f2e9', '#ffd23f', '#ee4b4b', '#ff8a3d', '#2bb673', '#3f7df4',
  '#9b6bff', '#ff6fa5', '#2ec4d6', '#b6d94c', '#c58f5a', '#8c9bb3',
];
const UPPER_LABELS = ['F', 'FR', 'BR', 'BL', 'FL'];
const LOWER_LABELS = ['Fd', 'FRd', 'BRd', 'BLd', 'FLd'];

function cross(v) {
  return new THREE.Vector3(-v.y, v.z, v.x); // never used; kept out of math below
}

function buildDodecaData(radius = 1.52) {
  // Raw dodecahedron vertices and icosahedron face normals.
  const rawVerts = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) rawVerts.push([sx, sy, sz]);
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) rawVerts.push([0, sy * INV, sz * PHI]);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) rawVerts.push([sx * INV, sy * PHI, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rawVerts.push([sx * PHI, 0, sz * INV]);

  const rawNorms = [];
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) rawNorms.push([0, sy * PHI, sz]);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) rawNorms.push([sx * PHI, sy, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rawNorms.push([sx, 0, sz * PHI]);

  // Rotate so one face normal points straight up (+Y).
  const topRaw = new THREE.Vector3(0, PHI, 1).normalize();
  const e1 = new THREE.Vector3(1, 0, 0);
  e1.addScaledVector(topRaw, -e1.dot(topRaw)).normalize();
  const e2 = new THREE.Vector3().crossVectors(topRaw, e1).normalize();
  const k = radius / Math.sqrt(3);
  const rot = (arr, scale) => {
    const p = new THREE.Vector3(arr[0], arr[1], arr[2]);
    return new THREE.Vector3(p.dot(e1), p.dot(topRaw), p.dot(e2)).multiplyScalar(scale);
  };

  const rawPlane = (PHI * PHI) / Math.sqrt(PHI * PHI + 1);
  const RIN = rawPlane * k;

  const verts = rawVerts.map((a, id) => ({ id, p: rot(a, k) }));
  let normals = rawNorms.map((a) => rot(a, 1).normalize());

  // Sort: top, bottom, upper ring (desc y), lower ring.
  normals.sort((a, b) => b.y - a.y);
  const top = normals[0];
  const bottom = normals[normals.length - 1];
  const rest = normals.slice(1, -1);
  const upper = rest.filter((n) => n.y > 0).sort((a, b) => Math.atan2(a.x, a.z) - Math.atan2(b.x, b.z));
  const lower = rest.filter((n) => n.y < 0).sort((a, b) => Math.atan2(a.x, a.z) - Math.atan2(b.x, b.z));

  const faces = [];
  faces.push({ label: 'U', normal: top.clone() });
  upper.forEach((n, i) => faces.push({ label: UPPER_LABELS[i], normal: n.clone() }));
  lower.forEach((n, i) => faces.push({ label: LOWER_LABELS[i], normal: n.clone() }));
  faces.push({ label: 'D', normal: bottom.clone() });

  faces.forEach((f, i) => {
    f.index = i;
    f.color = MEGA_COLORS[i % MEGA_COLORS.length];
    f.center = f.normal.clone().multiplyScalar(RIN);
    // Collect the 5 vertices of this face.
    const on = verts.filter((v) => Math.abs(v.p.dot(f.normal) - RIN) < 2e-3);
    const ref = Math.abs(f.normal.x) < 0.8 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const u = new THREE.Vector3().crossVectors(ref, f.normal).normalize();
    const v = new THREE.Vector3().crossVectors(f.normal, u).normalize();
    on.sort((a, b) => {
      const da = a.p.clone().sub(f.center);
      const db = b.p.clone().sub(f.center);
      return Math.atan2(da.dot(v), da.dot(u)) - Math.atan2(db.dot(v), db.dot(u));
    });
    f.vertIds = on.map((o) => o.id);
    f.vertPts = on.map((o) => o.p.clone());
  });

  return { faces, verts, RIN, radius };
}

/**
 * Megaminx: 12 pentagonal faces, 20 corners, 30 edges and 12 fixed
 * centres. Each visible piece is a compact convex body built from its
 * coloured sticker patches on the dodecahedron skin.
 */
export class MegaminxPuzzle extends Puzzle {
  constructor() {
    super();
    this.id = 'megaminx';
    this.dragMode = 'face';
    this.bodyMat = makeBodyMaterial(0x111827, { roughness: 0.5, metalness: 0.25 });
    this.stickerMats = MEGA_COLORS.map((c) =>
      makeStickerMaterial(c, { side: THREE.DoubleSide, roughness: 0.34, clearcoat: 0.5 })
    );
    this._build();
    this._buildPermutations();
    this.view = { theta: 0.48, phi: 1.0, radius: 6.9, target: new THREE.Vector3(0, 0, 0) };
    this.gestureHint = '拖动某个面上的小块，即可转动该面 · 空白处旋转视角，滚轮缩放';
  }

  _build() {
    const data = buildDodecaData(1.52);
    const { faces, RIN } = data;
    this.faces = faces;
    this.faceByLabel = new Map(faces.map((f) => [f.label, f]));
    this.faceNormals = faces.map((f) => f.normal.clone());
    this.faceColors = faces.map((f) => f.color);

    const s = 0.42;
    const t = 0.25;
    const centerGroups = [];
    const edgeGroups = new Map();
    const cornerGroups = new Map();

    for (const f of faces) {
      const V = f.vertPts;
      const C = f.center;
      const U = V.map((p) => C.clone().lerp(p, s));
      const A = V.map((p, i) => p.clone().lerp(V[(i + 1) % 5], t));
      const B = V.map((p, i) => p.clone().lerp(V[(i + 1) % 5], 1 - t));

      // Centre patch.
      centerGroups.push({
        face: f.index,
        patches: [{ face: f.index, poly: U.map((p) => p.clone()) }],
        type: 'center',
      });

      for (let k = 0; k < 5; k++) {
        // Corner patch at V[k].
        const cornerPoly = [V[k].clone(), A[k].clone(), U[k].clone(), B[(k + 4) % 5].clone()];
        const vId = f.vertIds[k];
        if (!cornerGroups.has(vId)) cornerGroups.set(vId, { patches: [], type: 'corner' });
        cornerGroups.get(vId).patches.push({ face: f.index, poly: cornerPoly });

        // Edge patch on edge V[k]–V[k+1].
        const edgePoly = [A[k].clone(), B[k].clone(), U[(k + 1) % 5].clone(), U[k].clone()];
        const a = f.vertIds[k];
        const b = f.vertIds[(k + 1) % 5];
        const key = a < b ? `${a}-${b}` : `${b}-${a}`;
        if (!edgeGroups.has(key)) edgeGroups.set(key, { patches: [], type: 'edge' });
        edgeGroups.get(key).patches.push({ face: f.index, poly: edgePoly });
      }
    }

    const groups = [...centerGroups, ...edgeGroups.values(), ...cornerGroups.values()];
    for (const g of groups) this._addPieceFromPatches(g, RIN);
  }

  _addPieceFromPatches(group, RIN) {
    const { faces } = this;
    const outer = [];
    const innerPts = [];
    const depth = 0.42;
    for (const rec of group.patches) {
      const f = faces[rec.face];
      for (const pt of rec.poly) {
        outer.push(pt.clone());
        innerPts.push(pt.clone().addScaledVector(f.normal, -depth));
      }
    }
    const C = new THREE.Vector3();
    for (const p of outer) C.add(p);
    C.multiplyScalar(1 / outer.length);

    // Solid chunk: the sticker patches plus a copy of each patch pushed
    // inward along its face normal. Neighbouring chunks overlap inside the
    // solid (hidden), but their outer skins tile the dodecahedron exactly,
    // so a scrambled puzzle never shows holes between stickers.
    const localPts = [...outer, ...innerPts].map((p) => p.clone().sub(C));
    // De-duplicate near-identical points for ConvexGeometry robustness.
    const uniq = [];
    for (const p of localPts) {
      if (!uniq.some((q) => q.distanceToSquared(p) < 1e-9)) uniq.push(p);
    }
    let bodyGeo;
    try {
      bodyGeo = new ConvexGeometry(uniq);
    } catch (e) {
      bodyGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
    }
    const obj = new THREE.Group();
    obj.add(new THREE.Mesh(bodyGeo, this.bodyMat));

    const stickers = [];
    const faceSet = new Set();
    for (const rec of group.patches) {
      const f = faces[rec.face];
      faceSet.add(rec.face);
      // Shrink the sticker toward its centroid for visible seams.
      const pc = new THREE.Vector3();
      for (const pt of rec.poly) pc.add(pt);
      pc.multiplyScalar(1 / rec.poly.length);
      const pts = rec.poly.map((pt) =>
        pc.clone().lerp(pt, 0.955).sub(C).addScaledVector(f.normal, 0.012)
      );
      const pos = [];
      for (let i = 1; i < pts.length - 1; i++) {
        for (const p of [pts[0], pts[i], pts[i + 1]]) pos.push(p.x, p.y, p.z);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, this.stickerMats[rec.face]);
      obj.add(mesh);
      stickers.push({ local: f.normal.clone(), color: f.color });
    }

    const piece = this.addPiece(obj, {
      pos: C,
      stickers,
      faces: faceSet,
      type: group.type,
    });
    piece.homeFaces = [...faceSet];
    return piece;
  }

  /** Restore the per-piece face sets (used by scramble validation and reset). */
  resetState() {
    for (const p of this.pieces) {
      if (p.homeFaces) p.faces = new Set(p.homeFaces);
    }
  }

  _buildPermutations() {
    this.permCw = [];
    this.permCcw = [];
    for (let fi = 0; fi < this.faces.length; fi++) {
      const axis = this.faces[fi].normal;
      const build = (angle) => {
        const q = new THREE.Quaternion().setFromAxisAngle(axis, angle);
        const map = new Array(this.faces.length);
        for (let g = 0; g < this.faces.length; g++) {
          const rotated = this.faces[g].normal.clone().applyQuaternion(q);
          let best = 0;
          let bestD = -2;
          for (let h = 0; h < this.faces.length; h++) {
            const d = rotated.dot(this.faces[h].normal);
            if (d > bestD) {
              bestD = d;
              best = h;
            }
          }
          map[g] = best;
        }
        return map;
      };
      this.permCw.push(build((-72 * Math.PI) / 180));
      this.permCcw.push(build((72 * Math.PI) / 180));
    }
  }

  getMove(id) {
    if (!id) return null;
    const prime = id.endsWith("'");
    const base = prime ? id.slice(0, -1) : id;
    const f = this.faceByLabel.get(base);
    if (!f) return null;
    return {
      id,
      label: id,
      axis: f.normal.clone(),
      angle: (prime ? 1 : -1) * (72 * Math.PI) / 180,
      faceIdx: f.index,
      prime,
      select: (p) => p.faces.has(f.index),
    };
  }

  afterCommit(desc, selected) {
    if (desc.faceIdx === undefined) return;
    const perm = desc.prime ? this.permCcw[desc.faceIdx] : this.permCw[desc.faceIdx];
    for (const p of selected) {
      const next = new Set();
      for (const g of p.faces) next.add(perm[g]);
      p.faces = next;
    }
  }

  /** Resolve a world-space sticker normal to the nearest face index. */
  faceIndexFromNormal(normal) {
    let best = 0;
    let bestD = -2;
    for (let i = 0; i < this.faceNormals.length; i++) {
      const d = normal.dot(this.faceNormals[i]);
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  moveFromFaceDir(faceIdx, positive) {
    const f = this.faces[faceIdx];
    return `${f.label}${positive ? "'" : ''}`;
  }

  getControls() {
    const actions = this.faces.map((f) => ({
      base: f.label,
      label: f.label,
      sub: '',
      title: `${f.label} 面`,
      tint: f.color,
      cw: f.label,
      ccw: `${f.label}'`,
    }));
    return {
      groups: [
        {
          title: '十二面转动',
          note: '每个面顺时针 / 逆时针转动 72°',
          layout: 'pair-grid',
          cols: 3,
          compact: true,
          actions,
        },
      ],
    };
  }

  getScrambleMoves() {
    for (let attempt = 0; attempt < 6; attempt++) {
      const seq = [];
      let last = -1;
      for (let i = 0; i < 30; i++) {
        let idx;
        do idx = Math.floor(Math.random() * this.faces.length);
        while (idx === last);
        last = idx;
        seq.push(`${this.faces[idx].label}${Math.random() < 0.5 ? "'" : ''}`);
      }
      this.reset();
      for (const id of seq) this.applyImmediate(this.getMove(id));
      const solved = this.isSolved();
      this.reset();
      if (!solved) return seq;
    }
    return ['F', 'FR', 'R'];
  }

  isSolved() {
    return stickerSolved(this.pieces, this.faceNormals, this.faceColors, 0.82);
  }
}
