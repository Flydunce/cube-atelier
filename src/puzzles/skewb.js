import * as THREE from 'three';
import { Puzzle } from '../core/Puzzle.js';
import { boxFaces, clipConvex } from '../core/halfspace.js';
import {
  CUBE_COLORS,
  makeChunkVertexMaterial,
  polyFacesToGeometry,
  stickerSolved,
  stickersFromFaces,
} from '../core/utils.js';

const FACE_KEYS = ['R', 'L', 'U', 'D', 'F', 'B'];
const FACE_AXES = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, -1, 0),
  new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(0, 0, -1),
];
const FACE_COLORS = [CUBE_COLORS.R, CUBE_COLORS.L, CUBE_COLORS.U, CUBE_COLORS.D, CUBE_COLORS.F, CUBE_COLORS.B];

export const SKEWB_CORNERS = [
  { label: 'UFR', v: [1, 1, 1], tint: '#f6c453' },
  { label: 'UFL', v: [-1, 1, 1], tint: '#f08a5d' },
  { label: 'UBL', v: [-1, 1, -1], tint: '#b388eb' },
  { label: 'UBR', v: [1, 1, -1], tint: '#6fa8ff' },
  { label: 'DFR', v: [1, -1, 1], tint: '#4ecdc4' },
  { label: 'DFL', v: [-1, -1, 1], tint: '#7bd389' },
  { label: 'DBL', v: [-1, -1, -1], tint: '#ff9bb3' },
  { label: 'DBR', v: [1, -1, -1], tint: '#ffd166' },
];

function centroidOf(faces) {
  const c = new THREE.Vector3();
  let n = 0;
  for (const f of faces) for (const p of f.pts) { c.add(p); n++; }
  return c.multiplyScalar(1 / Math.max(1, n));
}

function orientFaceAway(pts, interior) {
  const c = new THREE.Vector3();
  for (const p of pts) c.add(p);
  c.multiplyScalar(1 / pts.length);
  const n = new THREE.Vector3()
    .subVectors(pts[1], pts[0])
    .cross(new THREE.Vector3().subVectors(pts[2], pts[0]));
  if (n.dot(new THREE.Vector3().subVectors(c, interior)) < 0) pts.reverse();
  return pts;
}

/**
 * Skewb: 8 corner tetrahedra (each with 3 triangular stickers) and
 * 6 centre pyramids whose outer faces are the central diamonds.
 * A move rotates one half-space (four corners + three centres) by 120°.
 */
export class SkewbPuzzle extends Puzzle {
  constructor() {
    super();
    this.id = 'skewb';
    this.dragMode = 'diagonal';
    this.mat = makeChunkVertexMaterial({ roughness: 0.34, metalness: 0.08, envMapIntensity: 0.9 });
    this.darkMat = new THREE.MeshStandardMaterial({ color: 0x0b1020, roughness: 0.55, metalness: 0.25 });
    this._build();
    this.view = { theta: 0.62, phi: 1.03, radius: 6.2, target: new THREE.Vector3(0, 0, 0) };
    this.gestureHint = '拖拽靠近任意角块的位置，沿转动方向拧动该角层 · 空白处旋转视角';
  }

  _addChunk(faces, type, opts = {}) {
    const { geometry, centroid } = polyFacesToGeometry(faces, { shrink: 0.992 });
    geometry.translate(-centroid.x, -centroid.y, -centroid.z);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, this.mat);
    const group = new THREE.Group();
    group.add(mesh);
    const stickers = stickersFromFaces(faces).map((s) => ({ local: s.local, color: s.color }));
    if (opts.edges !== false) {
      const line = new THREE.LineSegments(
        new THREE.EdgesGeometry(geometry, 24),
        new THREE.LineBasicMaterial({ color: 0x080d18, transparent: true, opacity: 0.42 })
      );
      group.add(line);
    }
    return this.addPiece(group, { pos: centroid, stickers, type, data: opts.data || {} });
  }

  _build() {
    // Corner tetrahedra: cube corner clipped by v·p >= 2.
    for (let ci = 0; ci < SKEWB_CORNERS.length; ci++) {
      const v = new THREE.Vector3(...SKEWB_CORNERS[ci].v);
      let faces = boxFaces(-1, 1, -1, 1, -1, 1, null);
      const colorMap = ['R', 'L', 'U', 'D', 'F', 'B'];
      faces = faces.map((f, idx) => ({ ...f, color: CUBE_COLORS[colorMap[idx]] }));
      // Outside clipping faces are the dark cut surfaces.
      faces = clipConvex(faces, v, -2 + 1e-5, null, 'cut');
      this._addChunk(faces, 'corner', { data: { corner: SKEWB_CORNERS[ci].label } });
    }

    // Centre pyramids with diamond outer faces.
    for (let fi = 0; fi < 6; fi++) {
      const a = FACE_AXES[fi];
      const axisIdx = Math.abs(a.x) > 0.5 ? 0 : Math.abs(a.y) > 0.5 ? 1 : 2;
      const bAxis = axisIdx === 0 ? 1 : 0;
      const cAxis = axisIdx === 2 ? 1 : 2;
      const mk = (bi, ci) => {
        const p = new THREE.Vector3();
        p.setComponent(axisIdx, a.getComponent(axisIdx));
        p.setComponent(bAxis, bi);
        p.setComponent(cAxis, ci);
        return p;
      };
      const d = [mk(1, 0), mk(0, 1), mk(-1, 0), mk(0, -1)];
      const apex = new THREE.Vector3(0, 0, 0);
      const interior = new THREE.Vector3();
      for (const p of d) interior.add(p);
      interior.add(apex);
      interior.multiplyScalar(1 / 5);
      const faces = [];
      faces.push({ pts: orientFaceAway(d.map((p) => p.clone()), interior), color: FACE_COLORS[fi] });
      for (let k = 0; k < 4; k++) {
        const tri = [d[k].clone(), d[(k + 1) % 4].clone(), apex.clone()];
        faces.push({ pts: orientFaceAway(tri, interior), color: null });
      }
      this._addChunk(faces, 'center', { data: { face: fi }, edges: false });
    }

    // Dark core to fill the internal voids between the visible pieces.
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.93, 0), this.darkMat);
    core.name = 'core';
    this.group.add(core);
  }

  cornerIndex(label) {
    return SKEWB_CORNERS.findIndex((c) => c.label === label);
  }

  getMove(id) {
    const m = /^([UD][FBLR]{2})('?)$/.exec(id);
    if (!m) return null;
    const idx = this.cornerIndex(m[1]);
    if (idx < 0) return null;
    const v = new THREE.Vector3(...SKEWB_CORNERS[idx].v);
    const axis = v.clone().normalize();
    return {
      id,
      label: id,
      axis,
      angle: (m[2] ? 1 : -1) * ((2 * Math.PI) / 3),
      select: (p) => p.pos.dot(v) > 1e-4,
    };
  }

  /** All corner layers that contain `piece`, for tangent-driven drag choice. */
  dragCandidates(piece) {
    const out = [];
    for (const c of SKEWB_CORNERS) {
      const v = new THREE.Vector3(...c.v);
      if (piece.pos.dot(v) > 1e-4) out.push({ axis: v.clone().normalize(), label: c.label });
    }
    return out;
  }

  moveFromAxisSign(label, positive) {
    return positive ? `${label}'` : label;
  }

  getControls() {
    const actions = SKEWB_CORNERS.map((c) => ({
      base: c.label,
      label: c.label,
      sub: '角层',
      tint: c.tint,
      cw: c.label,
      ccw: `${c.label}'`,
    }));
    return {
      groups: [
        {
          title: '角层转动',
          note: '绕体对角线转动 120°；同时带动 4 个角块与 3 个中心块',
          layout: 'pair-grid',
          cols: 4,
          actions,
        },
      ],
    };
  }

  getScrambleMoves() {
    for (let attempt = 0; attempt < 6; attempt++) {
      const seq = [];
      let last = '';
      for (let i = 0; i < 13; i++) {
        let label;
        do label = SKEWB_CORNERS[Math.floor(Math.random() * SKEWB_CORNERS.length)].label;
        while (label === last);
        last = label;
        seq.push(`${label}${Math.random() < 0.5 ? "'" : ''}`);
      }
      this.reset();
      for (const id of seq) this.applyImmediate(this.getMove(id));
      const solved = this.isSolved();
      this.reset();
      if (!solved) return seq;
    }
    return ['UFR', 'UFL', 'UBL'];
  }

  isSolved() {
    return stickerSolved(this.pieces, FACE_AXES, FACE_COLORS, 0.82);
  }
}
