import * as THREE from 'three';
import { Puzzle } from '../core/Puzzle.js';
import { clipConvex, tetraFaces } from '../core/halfspace.js';
import {
  makeChunkVertexMaterial,
  polyFacesToGeometry,
  stickerSolved,
  stickersFromFaces,
} from '../core/utils.js';

const VERTEX_KEYS = ['U', 'R', 'L', 'B'];
// Face i is opposite vertex i: [bottom, left, right, front].
const FACE_COLORS = ['#4478f2', '#ffd23f', '#ee5a52', '#2bb673'];
const VERTEX_TINTS = ['#f3c64f', '#ee5a52', '#2bb673', '#4478f2'];
const LOWER = ['u', 'r', 'l', 'b'];

/**
 * Pyraminx: a regular tetrahedron split into 4 tips, 4 centres and
 * 6 edges by planes parallel to the faces. Big corner turns rotate all
 * pieces whose centres lie in the half-space of one vertex.
 */
export class PyraminxPuzzle extends Puzzle {
  constructor() {
    super();
    this.id = 'pyraminx';
    this.dragMode = 'vertex';
    this.R = 1.56;
    this.rb = (this.R * Math.sqrt(8)) / 3;
    this.c = (this.R * this.R) / 3;
    this.mat = makeChunkVertexMaterial({ roughness: 0.36, metalness: 0.06, envMapIntensity: 0.85 });

    const rb = this.rb;
    const yb = -this.R / 3;
    this.verts = [
      new THREE.Vector3(0, this.R, 0),
      new THREE.Vector3(rb * Math.cos(Math.PI / 6), yb, rb * Math.sin(Math.PI / 6)),
      new THREE.Vector3(rb * Math.cos((5 * Math.PI) / 6), yb, rb * Math.sin((5 * Math.PI) / 6)),
      new THREE.Vector3(0, yb, -rb),
    ];
    this.faceNormals = this.verts.map((v) => v.clone().normalize().multiplyScalar(-1));
    this._build();
    this.view = { theta: 0.66, phi: 0.98, radius: 6.25, target: new THREE.Vector3(0, 0, 0) };
    this.gestureHint = '拖拽某个角附近的大块转动整层，拖拽角尖只转小角尖 · 空白处旋转视角';
  }

  _planeGe(i, k, ge) {
    // ge = +1 : lambda_i >= k ; ge = -1 : lambda_i <= k
    if (ge > 0) return { n: this.verts[i].clone(), c: this.c * (1 - 4 * k) };
    return { n: this.verts[i].clone().multiplyScalar(-1), c: this.c * (4 * k - 1) };
  }

  _planeLe(i, j) {
    // lambda_i <= lambda_j  =>  (v_j - v_i) · p >= 0
    return { n: this.verts[j].clone().sub(this.verts[i]), c: 0 };
  }

  _clipAll(faces, planes) {
    let out = faces;
    for (const pl of planes) out = clipConvex(out, pl.n, pl.c, null);
    return out;
  }

  _build() {
    const base = tetraFaces(this.verts, FACE_COLORS);
    const addChunk = (faces, type, index) => {
      if (faces.length < 4) return;
      const { geometry, centroid } = polyFacesToGeometry(faces, { shrink: 0.995 });
      geometry.translate(-centroid.x, -centroid.y, -centroid.z);
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, this.mat);
      const edges = new THREE.EdgesGeometry(geometry, 25);
      const line = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: 0x09101c, transparent: true, opacity: 0.4 })
      );
      const obj = new THREE.Group();
      obj.add(mesh);
      obj.add(line);
      const stickers = stickersFromFaces(faces).map((s) => ({ local: s.local, color: s.color }));
      this.addPiece(obj, { pos: centroid, stickers, type, data: { index } });
    };

    // Tips and centres.
    for (let i = 0; i < 4; i++) {
      addChunk(this._clipAll(base, [this._planeGe(i, 0.865, 1)]), 'tip', i);
      addChunk(
        this._clipAll(base, [this._planeGe(i, 0.56, 1), this._planeGe(i, 0.865, -1)]),
        'center',
        i
      );
    }
    // Edge pieces: cells where the two largest barycentric coordinates are i and j.
    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        const rest = [0, 1, 2, 3].filter((x) => x !== i && x !== j);
        const planes = [
          this._planeGe(i, 0.56, -1),
          this._planeGe(j, 0.56, -1),
          this._planeLe(rest[0], i),
          this._planeLe(rest[1], i),
          this._planeLe(rest[0], j),
          this._planeLe(rest[1], j),
        ];
        addChunk(this._clipAll(base, planes), 'edge', [i, j]);
      }
    }
  }

  vertexAxis(idx) {
    return this.verts[idx].clone().normalize();
  }

  getMove(id) {
    const m = /^([URLBurlb])('?)$/.exec(id);
    if (!m) return null;
    const [, ch, prime] = m;
    const small = ch === ch.toLowerCase();
    const idx = VERTEX_KEYS.indexOf(ch.toUpperCase());
    if (idx < 0) return null;
    const axis = this.vertexAxis(idx);
    const angle = (prime ? 1 : -1) * (2 * Math.PI) / 3;
    const R2 = this.R * this.R;
    if (small) {
      return {
        id,
        label: id,
        axis,
        angle,
        select: (p) => p.type === 'tip' && p.pos.dot(this.verts[idx]) > 0.5 * R2,
      };
    }
    return {
      id,
      label: id,
      axis,
      angle,
      select: (p) => p.pos.dot(this.verts[idx]) > 0.12 * R2,
    };
  }

  /** Which vertex is nearest to a point (used for drag gestures). */
  nearestVertex(point) {
    let best = 0;
    let bestD = -Infinity;
    for (let i = 0; i < 4; i++) {
      const d = point.dot(this.verts[i]);
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  getControls() {
    const big = VERTEX_KEYS.map((k, i) => ({
      base: k,
      label: k,
      sub: `顶点 ${k}`,
      tint: VERTEX_TINTS[i],
      cw: k,
      ccw: `${k}'`,
    }));
    const small = LOWER.map((k, i) => ({
      base: k,
      label: k,
      sub: `角尖 ${k.toUpperCase()}`,
      tint: VERTEX_TINTS[i],
      cw: k,
      ccw: `${k}'`,
    }));
    return {
      groups: [
        {
          title: '大角层',
          note: '同时转动角尖、轴心块与相邻 3 个棱块（±120°）',
          layout: 'pair-grid',
          cols: 4,
          actions: big,
        },
        {
          title: '小角尖',
          note: '只转动最外侧的小角尖（±120°）',
          layout: 'pair-grid',
          cols: 4,
          actions: small,
        },
      ],
    };
  }

  getScrambleMoves() {
    for (let attempt = 0; attempt < 6; attempt++) {
      const seq = [];
      let last = -1;
      for (let i = 0; i < 11; i++) {
        let idx;
        do idx = Math.floor(Math.random() * 4);
        while (idx === last);
        last = idx;
        seq.push(`${VERTEX_KEYS[idx]}${Math.random() < 0.5 ? "'" : ''}`);
      }
      for (let i = 0; i < 4; i++) {
        if (Math.random() < 0.65) seq.push(`${LOWER[i]}${Math.random() < 0.5 ? "'" : ''}`);
      }
      this.reset();
      for (const id of seq) this.applyImmediate(this.getMove(id));
      const solved = this.isSolved();
      this.reset();
      if (!solved) return seq;
    }
    return ['U', 'R', 'L'];
  }

  isSolved() {
    return stickerSolved(this.pieces, this.faceNormals, FACE_COLORS, 0.8);
  }
}
