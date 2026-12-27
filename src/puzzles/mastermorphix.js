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

const FACE_DEFS = {
  U: { axisIdx: 1, sign: 1, normal: new THREE.Vector3(0, 1, 0), name: '上' },
  D: { axisIdx: 1, sign: -1, normal: new THREE.Vector3(0, -1, 0), name: '下' },
  R: { axisIdx: 0, sign: 1, normal: new THREE.Vector3(1, 0, 0), name: '右' },
  L: { axisIdx: 0, sign: -1, normal: new THREE.Vector3(-1, 0, 0), name: '左' },
  F: { axisIdx: 2, sign: 1, normal: new THREE.Vector3(0, 0, 1), name: '前' },
  B: { axisIdx: 2, sign: -1, normal: new THREE.Vector3(0, 0, -1), name: '后' },
};
const FACE_ORDER = ['U', 'D', 'R', 'L', 'F', 'B'];

// Zongzi palette: leaf green, glutinous rice, salted yolk, red date.
export const ZONGZI_COLORS = ['#2f9e6b', '#f2e6c9', '#f2ae3f', '#d4554a'];

/**
 * Mastermorphix (粽子魔方): a 3×3×3 hidden inside a tetrahedron.
 * Each of the 26 visible cubies is the intersection of its 3×3×3 cell
 * box with the tetrahedron, so quarter turns genuinely shape-shift the
 * solid, just like the physical puzzle.
 */
export class MastermorphixPuzzle extends Puzzle {
  constructor() {
    super();
    this.id = 'mastermorphix';
    this.dragMode = 'layers';
    this.s = 1.34;
    this.cut = 1 / 3;
    this.mat = makeChunkVertexMaterial({ roughness: 0.4, metalness: 0.06, envMapIntensity: 0.8 });
    this.faceNormals = [];
    this._build();
    this.view = { theta: 0.62, phi: 1.06, radius: 6.75, target: new THREE.Vector3(0, 0, -0.05) };
    this.gestureHint = '六轴三阶内核：拖动小块转动所在层，外形会随转动变成不同形状';
  }

  _build() {
    const s = this.s;
    const cut = this.cut;
    const B = s + 0.08;
    const verts = [
      new THREE.Vector3(s, s, s),
      new THREE.Vector3(s, -s, -s),
      new THREE.Vector3(-s, s, -s),
      new THREE.Vector3(-s, -s, s),
    ];
    this.faceNormals = verts.map((v) => v.clone().normalize().multiplyScalar(-1));

    const boundsFor = (idx) => {
      if (idx === -1) return [-B, -cut];
      if (idx === 1) return [cut, B];
      return [-cut, cut];
    };

    for (let ix = -1; ix <= 1; ix++) {
      for (let iy = -1; iy <= 1; iy++) {
        for (let iz = -1; iz <= 1; iz++) {
          if (ix === 0 && iy === 0 && iz === 0) continue;
          const [x0, x1] = boundsFor(ix);
          const [y0, y1] = boundsFor(iy);
          const [z0, z1] = boundsFor(iz);
          let faces = boxFaces(x0, x1, y0, y1, z0, z1, null);
          for (let i = 0; i < 4; i++) {
            // Inside the tetrahedron: v_i · p + s^2 >= 0.
            faces = clipConvex(faces, verts[i], s * s, ZONGZI_COLORS[i], i);
          }
          if (!faces.length) continue;

          // No shrink here: shrinking toward the vertex mean tilts the outer
          // faces of neighbouring cubies against each other and z-fights.
          const { geometry, centroid } = polyFacesToGeometry(faces, { shrink: 1 });
          geometry.translate(-centroid.x, -centroid.y, -centroid.z);
          geometry.computeVertexNormals();
          const mesh = new THREE.Mesh(geometry, this.mat);
          const stickers = stickersFromFaces(faces).map((st) => ({
            local: st.local,
            color: st.color,
          }));

          // Add subtle dark edge wireframes so cut seams stay readable.
          const edges = new THREE.EdgesGeometry(geometry, 28);
          const line = new THREE.LineSegments(
            edges,
            new THREE.LineBasicMaterial({ color: 0x0a0e18, transparent: true, opacity: 0.42 })
          );

          const obj = new THREE.Group();
          obj.add(mesh);
          obj.add(line);

          this.addPiece(obj, {
            pos: centroid,
            coords: new THREE.Vector3(ix, iy, iz),
            stickers,
            type: stickers.length >= 3 ? 'tip' : stickers.length === 2 ? 'edge' : 'center',
          });
        }
      }
    }
  }

  getMove(id) {
    const m = /^([UDLRFB])('?)$/.exec(id);
    if (!m) return null;
    const [, key, prime] = m;
    const def = FACE_DEFS[key];
    return {
      id,
      label: id,
      axis: def.normal.clone(),
      angle: (prime ? 1 : -1) * Math.PI * 0.5,
      numericGrid: true,
      select: (p) => p.coords.getComponent(def.axisIdx) * def.sign >= 1 - 1e-6,
    };
  }

  sliceMove(axisIdx, coord, axisSign) {
    const max = 1;
    const faceSign = coord > 0 ? 1 : -1;
    const cw = axisSign * faceSign < 0;
    const posKey = ['R', 'U', 'F'][axisIdx];
    const negKey = ['L', 'D', 'B'][axisIdx];
    const base = faceSign > 0 ? posKey : negKey;
    const label = Math.abs(coord) >= max - 1e-6 ? (cw ? base : `${base}'`) : `中层 ${cw ? '↻' : '↺'}`;
    const axis = new THREE.Vector3(0, 0, 0);
    axis.setComponent(axisIdx, axisSign);
    return {
      id: 'drag',
      label,
      axis,
      angle: Math.PI * 0.5,
      numericGrid: true,
      select: (p) => Math.abs(p.coords.getComponent(axisIdx) - coord) < 1e-6,
    };
  }

  getControls() {
    const actions = FACE_ORDER.map((key) => {
      const def = FACE_DEFS[key];
      return {
        base: key,
        label: key,
        sub: `${def.name}层`,
        title: `沿隐藏三阶内核的${def.name}层转动`,
        tint: '#93a4c7',
        cw: key,
        ccw: `${key}'`,
      };
    });
    return {
      groups: [
        {
          title: '内核转动层',
          note: '六轴三阶内核；每转一次，粽子外形都会变化',
          layout: 'pair-grid',
          cols: 3,
          actions,
        },
      ],
    };
  }

  getScrambleMoves() {
    for (let attempt = 0; attempt < 6; attempt++) {
      const seq = [];
      let lastAxis = -1;
      for (let i = 0; i < 20; i++) {
        let key;
        do {
          key = FACE_ORDER[Math.floor(Math.random() * 6)];
        } while (FACE_DEFS[key].axisIdx === lastAxis);
        lastAxis = FACE_DEFS[key].axisIdx;
        seq.push(`${key}${Math.random() < 0.5 ? "'" : ''}`);
      }
      this.reset();
      for (const id of seq) this.applyImmediate(this.getMove(id));
      const solved = this.isSolved();
      this.reset();
      if (!solved) return seq;
    }
    return ['R', 'U', 'F'];
  }

  isSolved() {
    return stickerSolved(this.pieces, this.faceNormals, ZONGZI_COLORS, 0.84);
  }
}
