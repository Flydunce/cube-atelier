import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Puzzle } from '../core/Puzzle.js';
import {
  CUBE_COLORS,
  DEG,
  FACE_AXES,
  makeBodyMaterial,
  makeMirrorMaterial,
  makeStickerMaterial,
  mulberry32,
  roundedRectGeometry,
  stickerSolved,
  strictSolved,
} from '../core/utils.js';

const FACE_DEFS = {
  U: { axisIdx: 1, sign: 1, normal: new THREE.Vector3(0, 1, 0), name: '上', color: CUBE_COLORS.U },
  D: { axisIdx: 1, sign: -1, normal: new THREE.Vector3(0, -1, 0), name: '下', color: CUBE_COLORS.D },
  R: { axisIdx: 0, sign: 1, normal: new THREE.Vector3(1, 0, 0), name: '右', color: CUBE_COLORS.R },
  L: { axisIdx: 0, sign: -1, normal: new THREE.Vector3(-1, 0, 0), name: '左', color: CUBE_COLORS.L },
  F: { axisIdx: 2, sign: 1, normal: new THREE.Vector3(0, 0, 1), name: '前', color: CUBE_COLORS.F },
  B: { axisIdx: 2, sign: -1, normal: new THREE.Vector3(0, 0, -1), name: '后', color: CUBE_COLORS.B },
};

const FACE_ORDER = ['U', 'D', 'R', 'L', 'F', 'B'];
const AXIS_POS = ['R', 'U', 'F'];
const AXIS_NEG = ['L', 'D', 'B'];

const TOTAL_SIZE = 3.2;

/** Orient a +Z-facing sticker mesh onto an axis-aligned face. */
function orientSticker(mesh, axisIdx, sign, offset) {
  const n = new THREE.Vector3();
  if (axisIdx === 0) {
    n.set(sign, 0, 0);
    mesh.rotation.y = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
  } else if (axisIdx === 1) {
    n.set(0, sign, 0);
    mesh.rotation.x = sign > 0 ? -Math.PI / 2 : Math.PI / 2;
  } else {
    n.set(0, 0, sign);
    mesh.rotation.y = sign > 0 ? 0 : Math.PI;
  }
  mesh.position.copy(n).multiplyScalar(offset);
  return n;
}

export class NxNPuzzle extends Puzzle {
  constructor({ n, variant = 'classic' }) {
    super();
    this.n = n;
    this.id = variant === 'mirror' ? 'mirror' : `${n}x${n}`;
    this.variant = variant;
    this.dragMode = 'layers';
    this.isMirror = variant === 'mirror';
    this.cell = TOTAL_SIZE / n;
    this.maxCoord = (n - 1) / 2;

    this.bodyMat = this.isMirror
      ? makeBodyMaterial(0x241a12, { roughness: 0.32, metalness: 0.82, envMapIntensity: 0.85 })
      : makeBodyMaterial(0x0d1322, { roughness: 0.46, metalness: 0.22 });
    this.mirrorMat = this.isMirror ? makeMirrorMaterial() : null;
    this.stickerMats = new Map();
    this.bodyGeo = new RoundedBoxGeometry(
      this.cell * 0.945,
      this.cell * 0.945,
      this.cell * 0.945,
      2,
      this.cell * 0.075
    );
    this.classicStickerGeo = this.isMirror
      ? null
      : roundedRectGeometry(this.cell * 0.84, this.cell * 0.84, this.cell * 0.125);

    this._build();
    this.view = this.isMirror
      ? { theta: 0.66, phi: 1.04, radius: 6.15, target: new THREE.Vector3(0, 0, 0) }
      : { theta: 0.64, phi: 1.03, radius: n >= 6 ? 6.7 : 6.25, target: new THREE.Vector3(0, 0, 0) };
    this.gestureHint = this.isMirror
      ? '拖动镜面小块拧动所在层 · 拖动空白处旋转视角'
      : '拖动小块拧动所在层（支持内层）· 拖动空白处旋转视角';
  }

  _stickerMat(hex) {
    if (!this.stickerMats.has(hex)) this.stickerMats.set(hex, makeStickerMaterial(hex));
    return this.stickerMats.get(hex);
  }

  _build() {
    const { n, cell, maxCoord, isMirror } = this;
    for (let ix = 0; ix < n; ix++) {
      for (let iy = 0; iy < n; iy++) {
        for (let iz = 0; iz < n; iz++) {
          const cx = ix - maxCoord;
          const cy = iy - maxCoord;
          const cz = iz - maxCoord;
          if (Math.abs(cx) < maxCoord && Math.abs(cy) < maxCoord && Math.abs(cz) < maxCoord) continue;

          const obj = new THREE.Group();
          const body = new THREE.Mesh(this.bodyGeo, this.bodyMat);
          obj.add(body);

          const stickers = [];
          const outer = [];
          if (ix === 0) outer.push([0, -1, CUBE_COLORS.L, 1]);
          if (ix === n - 1) outer.push([0, 1, CUBE_COLORS.R, 0]);
          if (iy === 0) outer.push([1, -1, CUBE_COLORS.D, 3]);
          if (iy === n - 1) outer.push([1, 1, CUBE_COLORS.U, 2]);
          if (iz === 0) outer.push([2, -1, CUBE_COLORS.B, 5]);
          if (iz === n - 1) outer.push([2, 1, CUBE_COLORS.F, 4]);

          for (const [axisIdx, sign, color, faceIdx] of outer) {
            let mesh;
            let offset = cell * 0.4755;
            if (isMirror) {
              const seed =
                ((ix + 1) * 73856093) ^
                ((iy + 3) * 19349663) ^
                ((iz + 7) * 83492791) ^
                ((faceIdx + 11) * 2654435761);
              const rnd = mulberry32(seed >>> 0);
              const inner = cell * 0.88;
              const w = inner * (0.74 + 0.22 * rnd());
              const h = inner * (0.74 + 0.22 * rnd());
              const rad = inner * (0.06 + 0.16 * rnd());
              const geo = roundedRectGeometry(w, h, rad);
              mesh = new THREE.Mesh(geo, this.mirrorMat);
              const ox = (rnd() - 0.5) * inner * 0.14;
              const oy = (rnd() - 0.5) * inner * 0.14;
              mesh.position.set(ox, oy, 0);
              offset = cell * 0.4755 + 0.002 + rnd() * 0.012;
              // Wrap so the offset can be applied on the face normal.
              const holder = new THREE.Group();
              holder.add(mesh);
              orientSticker(holder, axisIdx, sign, offset);
              const localNormal = new THREE.Vector3();
              if (axisIdx === 0) { holder.rotation.y = sign > 0 ? Math.PI / 2 : -Math.PI / 2; localNormal.set(sign, 0, 0); }
              else if (axisIdx === 1) { holder.rotation.x = sign > 0 ? -Math.PI / 2 : Math.PI / 2; localNormal.set(0, sign, 0); }
              else { holder.rotation.y = sign > 0 ? 0 : Math.PI; localNormal.set(0, 0, sign); }
              // Reposition holder using the offset on the local Z axis.
              holder.position.set(0, 0, 0);
              holder.translateZ(offset);
              obj.add(holder);
              stickers.push({ local: localNormal, color: '#f3c66b' });
              continue;
            } else {
              mesh = new THREE.Mesh(this.classicStickerGeo, this._stickerMat(color));
            }
            const localNormal = orientSticker(mesh, axisIdx, sign, offset);
            obj.add(mesh);
            stickers.push({ local: localNormal.clone(), color });
          }

          const pos = new THREE.Vector3(cx * cell, cy * cell, cz * cell);
          this.addPiece(obj, {
            pos,
            coords: new THREE.Vector3(cx, cy, cz),
            stickers,
            type: 'cubie',
          });
        }
      }
    }
  }

  /* ------------------------------ moves ------------------------------ */

  getMove(id) {
    const m = /^([UDLRFB])(w?)('?)$/.exec(id);
    if (!m) return null;
    const [, faceKey, w, prime] = m;
    const def = FACE_DEFS[faceKey];
    const width = w ? 2 : 1;
    if (w && this.n < 4) return null;
    const max = this.maxCoord;
    const threshold = max - (width - 1) - 1e-6;
    return {
      id,
      label: id,
      axis: def.normal.clone(),
      angle: (prime ? 1 : -1) * Math.PI * 0.5,
      numericGrid: true,
      width,
      faceKey,
      select: (p) => p.coords.getComponent(def.axisIdx) * def.sign >= threshold,
    };
  }

  /**
   * Build a descriptor for a layer at an arbitrary lattice coordinate.
   * `axisSign` is the signed rotation axis (+1/-1 along axisIdx) paired
   * with a +90 degree angle, as produced by the drag solver.
   */
  sliceMove(axisIdx, coord, axisSign, wide = false) {
    const max = this.maxCoord;
    const isOuter = Math.abs(Math.abs(coord) - max) < 1e-6;
    const faceSign = coord > 0 ? 1 : -1;
    // Rotation about the outward face normal (positive = CCW = prime).
    const aboutFace = axisSign * faceSign;
    const cw = aboutFace < 0;
    let label;
    if (isOuter) {
      const base = faceSign > 0 ? AXIS_POS[axisIdx] : AXIS_NEG[axisIdx];
      label = cw ? base : `${base}'`;
      if (wide && this.n >= 4) {
        // The UI layer wizard may turn two layers at once, but drag only
        // targets a single lattice layer; keep the plain label.
      }
    } else {
      const depth = Math.round(max - Math.abs(coord)) + 1;
      label = depth <= 1.5 ? `中层 ${cw ? '↻' : '↺'}` : `第${depth}层 ${cw ? '↻' : '↺'}`;
    }
    return {
      id: 'drag',
      label,
      axis: new THREE.Vector3(axisSign * (axisIdx === 0 ? 1 : 0), axisSign * (axisIdx === 1 ? 1 : 0), axisSign * (axisIdx === 2 ? 1 : 0)),
      angle: Math.PI * 0.5,
      numericGrid: true,
      select: (p) => Math.abs(p.coords.getComponent(axisIdx) - coord) < 1e-6,
    };
  }

  getControls({ wide = false } = {}) {
    const useWide = wide && this.n >= 4;
    const actions = FACE_ORDER.map((key) => {
      const def = FACE_DEFS[key];
      const base = useWide ? `${key}w` : key;
      return {
        base,
        label: base,
        sub: useWide ? `${def.name}面双层` : `${def.name}层`,
        title: useWide ? `转动${def.name}面两层` : `转动${def.name}层`,
        tint: this.isMirror ? '#f3c66b' : def.color,
        cw: base,
        ccw: `${base}'`,
      };
    });
    return {
      groups: [
        {
          title: '转动层',
          note: useWide ? '每次转动两层（宽转动）' : '每次转动最外层',
          layout: 'pair-grid',
          cols: 3,
          actions,
        },
      ],
    };
  }

  getScrambleMoves() {
    const counts = { 2: 10, 3: 22, 4: 30, 5: 36, 6: 42, 7: 48 };
    const len = counts[this.n] || 22;
    for (let attempt = 0; attempt < 5; attempt++) {
      const seq = [];
      const keys = Object.keys(FACE_DEFS);
      let lastAxis = -1;
      for (let i = 0; i < len; i++) {
        let key;
        do {
          key = keys[Math.floor(Math.random() * keys.length)];
        } while (FACE_DEFS[key].axisIdx === lastAxis);
        lastAxis = FACE_DEFS[key].axisIdx;
        const wide = !this.isMirror && this.n >= 4 && Math.random() < 0.24;
        const prime = Math.random() < 0.5;
        seq.push(`${key}${wide ? 'w' : ''}${prime ? "'" : ''}`);
      }
      // Validate with a throw-away simulation.
      this.reset();
      for (const id of seq) this.applyImmediate(this.getMove(id));
      const solved = this.isSolved();
      this.reset();
      if (!solved) return seq;
    }
    return ['U', 'R'];
  }

  isSolved() {
    if (this.isMirror) return strictSolved(this.pieces);
    return stickerSolved(
      this.pieces,
      FACE_AXES.map((f) => f.axis),
      FACE_AXES.map((f) => f.color)
    );
  }
}

export function createNxN(n) {
  return new NxNPuzzle({ n, variant: 'classic' });
}

export function createMirror() {
  return new NxNPuzzle({ n: 3, variant: 'mirror' });
}

export { FACE_DEFS, FACE_ORDER };
