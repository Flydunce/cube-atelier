import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Puzzle } from '../core/Puzzle.js';
import {
  CUBE_COLORS,
  DEG,
  makeBodyMaterial,
  makeStickerMaterial,
  polygonShape,
  strictSolved,
} from '../core/utils.js';

const S = 1.5; // half width of the square
const T = 0.5; // thickness of top / bottom layers
const TM = 0.22; // half thickness of middle slab
const TOP_Y = TM + T / 2;

const TOP_COLOR = '#f5f1e6';
const BOTTOM_COLOR = '#ffd23f';
const SIDE_COLORS = {
  right: CUBE_COLORS.R,
  front: CUBE_COLORS.F,
  left: CUBE_COLORS.L,
  back: CUBE_COLORS.B,
};

// Solved layout: 4 corners (60°) + 4 edges (30°) alternating.
const LAYOUT = [
  { kind: 'corner', start: 0, width: 60 },
  { kind: 'edge', start: 60, width: 30 },
  { kind: 'corner', start: 90, width: 60 },
  { kind: 'edge', start: 150, width: 30 },
  { kind: 'corner', start: 180, width: 60 },
  { kind: 'edge', start: 240, width: 30 },
  { kind: 'corner', start: 270, width: 60 },
  { kind: 'edge', start: 330, width: 30 },
];

function sideColorOfAngle(deg) {
  let a = ((deg % 360) + 360) % 360;
  if (a >= 315 || a < 45) return SIDE_COLORS.right;
  if (a < 135) return SIDE_COLORS.front;
  if (a < 225) return SIDE_COLORS.left;
  return SIDE_COLORS.back;
}

/** Angular sector of the solved square. Angles in radians, measured +X → +Z. */
function sectorOutline(a0, a1, inset = 1) {
  const span = a1 - a0;
  const steps = Math.max(4, Math.round(span / (5 * DEG)));
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const phi = a0 + (span * i) / steps;
    const c = Math.cos(phi);
    const s = Math.sin(phi);
    const r = (S / Math.max(Math.abs(c), Math.abs(s))) * inset;
    pts.push([r * c, r * s]);
  }
  return pts;
}

const WEDGE_SEAM = 0.006;

function makeWedgeBody(a0, a1) {
  const outline = sectorOutline(a0 + WEDGE_SEAM, a1 - WEDGE_SEAM, 0.985);
  const shape = polygonShape([[0, 0], ...outline]);
  const depth = T * 0.99;
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
  // Shape XY plane -> XZ plane; extrude ends up centred on Y.
  geo.rotateX(Math.PI / 2);
  geo.translate(0, depth / 2, 0);
  geo.computeVertexNormals();
  return { geometry: geo, outline, depth };
}

function makeTopStickerGeometry(a0, a1) {
  const seam = 0.012;
  const pts2d = [[0, 0], ...sectorOutline(a0 + seam, a1 - seam, 0.93)];
  // Shape built with y = -z so that rotateX(-90°) lands it on +Y facing up.
  const shape = polygonShape(pts2d.map(([x, y]) => [x, -y]));
  const geo = new THREE.ShapeGeometry(shape, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, (T * 0.99) / 2 + 0.006, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Thin coloured sticker panels on the outer vertical walls of a wedge.
 * `colorFor(localDeg)` maps a wall's local angle to its face colour.
 */
function makeSidePanels(outline, colorFor, depth) {
  const byColor = new Map();
  const yTop = depth * 0.41;
  const yBot = -depth * 0.41;
  const off = 0.007;
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  for (let i = 0; i < outline.length - 1; i++) {
    const [x1, z1] = outline[i];
    const [x2, z2] = outline[i + 1];
    if (Math.hypot(x2 - x1, z2 - z1) < 1e-6) continue;
    const mx = (x1 + x2) / 2;
    const mz = (z1 + z2) / 2;
    let nx = 0;
    let nz = 0;
    if (Math.abs(mx) >= Math.abs(mz)) nx = Math.sign(mx);
    else nz = Math.sign(mz);
    const A = v(x1 + nx * off, yBot, z1 + nz * off);
    const B = v(x2 + nx * off, yBot, z2 + nz * off);
    const C = v(x2 + nx * off, yTop, z2 + nz * off);
    const D = v(x1 + nx * off, yTop, z1 + nz * off);
    const nrm = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A));
    const tri = nrm.x * nx + nrm.z * nz >= 0 ? [A, B, C, A, C, D] : [A, C, B, A, D, C];
    const deg = (Math.atan2(mz, mx) * 180) / Math.PI;
    const color = colorFor(deg);
    if (!byColor.has(color)) byColor.set(color, []);
    const arr = byColor.get(color);
    for (const p of tri) arr.push(p.x, p.y, p.z);
  }
  const out = [];
  for (const [color, arr] of byColor) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    geo.computeVertexNormals();
    out.push({ color, geometry: geo });
  }
  return out;
}

/**
 * Square-1: top and bottom rotate in 30° steps, while "/" flips the whole
 * right half 180° about the left-right axis. A slash is only possible when
 * no wedge crosses the x = 0 cutting plane on either layer.
 */
export class Square1Puzzle extends Puzzle {
  constructor() {
    super();
    this.id = 'square1';
    this.dragMode = 'sq1';
    this.bodyMat = makeBodyMaterial(0x0f1526, { roughness: 0.44, metalness: 0.24 });
    this.topMat = makeStickerMaterial(TOP_COLOR, { roughness: 0.32 });
    this.bottomMat = makeStickerMaterial(BOTTOM_COLOR, { roughness: 0.32 });
    this.sideMats = {};
    for (const [k, hex] of Object.entries(SIDE_COLORS)) {
      this.sideMats[hex] = makeStickerMaterial(hex, { roughness: 0.4, clearcoat: 0.35 });
    }
    this._buildWedges();
    this._buildMiddle();
    this.view = { theta: 0.65, phi: 0.98, radius: 6.55, target: new THREE.Vector3(0, 0, 0) };
    this.gestureHint = '拖动上层 / 下层小块转动（每格 30°）· 点击或拖动中层，或按 / 键斜切翻转';
  }

  _buildWedges() {
    const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
    for (const layer of ['U', 'D']) {
      for (const slot of LAYOUT) {
        const mid = slot.start + slot.width / 2;
        const sideHex = sideColorOfAngle(mid);
        const worldA0 = slot.start * DEG;
        const worldA1 = (slot.start + slot.width) * DEG;
        // Bottom pieces are flipped by 180° around X, which mirrors z.
        const localA0 = layer === 'U' ? worldA0 : -worldA1;
        const localA1 = layer === 'U' ? worldA1 : -worldA0;

        const group = new THREE.Group();
        group.name = `wedge-${layer}-${slot.kind}`;

        // Dark body with seams, a glossy top/bottom sticker and coloured
        // side stickers on every outer wall (each wall takes the colour of
        // the face it sits on, so corner wedges switch colour at the corner).
        const { geometry: bodyGeo, outline, depth } = makeWedgeBody(localA0, localA1);
        group.add(new THREE.Mesh(bodyGeo, this.bodyMat));
        group.add(
          new THREE.Mesh(
            makeTopStickerGeometry(localA0, localA1),
            layer === 'U' ? this.topMat : this.bottomMat
          )
        );
        const panels = makeSidePanels(
          outline,
          (deg) => sideColorOfAngle(layer === 'U' ? deg : -deg),
          depth
        );
        for (const panel of panels) {
          group.add(new THREE.Mesh(panel.geometry, this.sideMats[panel.color]));
        }

        const homePos = new THREE.Vector3(0, layer === 'U' ? TOP_Y : -TOP_Y, 0);
        const homeQuat = layer === 'U' ? new THREE.Quaternion() : flip.clone();
        // Full-size outline is used by slash detection (x = 0 cutting plane).
        const outlineFull = sectorOutline(localA0 + WEDGE_SEAM, localA1 - WEDGE_SEAM, 1).map(
          ([x, z]) => new THREE.Vector3(x, 0, z)
        );

        this.addPiece(group, {
          pos: homePos,
          quat: homeQuat,
          type: slot.kind,
          data: {
            layer,
            kind: slot.kind,
            start: slot.start,
            width: slot.width,
            outline: outlineFull,
            sideHex,
          },
        });
      }
    }
  }

  _buildMiddle() {
    this.middleLeft = new THREE.Group();
    this.middleRight = new THREE.Group();
    const slabMat = makeBodyMaterial(0x1a2440, { roughness: 0.34, metalness: 0.45 });
    const edgeMat = makeBodyMaterial(0x0d1424, { roughness: 0.4, metalness: 0.3 });
    const halfW = S - 0.05;
    const depth = S * 2 - 0.085;
    const h = TM * 2 - 0.015;
    for (const [grp, sign, accent] of [
      [this.middleLeft, -1, '#3cc8c0'],
      [this.middleRight, 1, '#ff6b6b'],
    ]) {
      const body = new THREE.Mesh(new RoundedBoxGeometry(halfW, h, depth, 2, 0.045), slabMat);
      body.position.set((sign * halfW) / 2, 0, 0);
      body.userData.slashZone = true;
      grp.add(body);

      const accentMat = makeStickerMaterial(accent, { roughness: 0.35, metalness: 0.1 });
      const barF = new THREE.Mesh(new RoundedBoxGeometry(halfW * 0.58, 0.055, 0.035, 2, 0.015), accentMat);
      barF.position.set((sign * halfW) / 2, 0, depth / 2 + 0.004);
      barF.userData.slashZone = true;
      grp.add(barF);
      const barB = barF.clone();
      barB.position.z = -depth / 2 - 0.004;
      grp.add(barB);
      const barS = new THREE.Mesh(new RoundedBoxGeometry(0.035, 0.055, depth * 0.5, 2, 0.015), accentMat);
      barS.position.set(sign * (halfW + 0.002), 0, 0);
      barS.userData.slashZone = true;
      grp.add(barS);

      // Dark seam shadow in the centre.
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.035, h + 0.012, depth + 0.015), edgeMat);
      seam.position.set(-sign * 0.0, 0, 0);
      grp.add(seam);
    }
    this.middleLeft.traverse((o) => {
      if (o.isMesh) o.userData.slashZone = true;
    });
    this.middleRight.traverse((o) => {
      if (o.isMesh) o.userData.slashZone = true;
    });
    this.group.add(this.middleLeft, this.middleRight);
  }

  beginAnimation(desc) {
    if (desc.isSlash) this.middleRight.visible = false;
    return super.beginAnimation(desc);
  }

  finishAnimation(anim) {
    if (anim.desc.isSlash) this.middleRight.visible = true;
    return super.finishAnimation(anim);
  }

  cancelAnimation(anim) {
    if (anim.desc.isSlash) this.middleRight.visible = true;
    return super.cancelAnimation(anim);
  }

  /* --------------------------- slash helpers --------------------------- */

  _outlineRange(p) {
    let minX = Infinity;
    let maxX = -Infinity;
    const v = new THREE.Vector3();
    for (const pt of p.data.outline) {
      v.copy(pt).applyQuaternion(p.quat);
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
    }
    return { minX, maxX };
  }

  slashInfo() {
    const tol = 1e-3;
    const selected = [];
    let blocked = null;
    for (const p of this.pieces) {
      const { minX, maxX } = this._outlineRange(p);
      if (minX < -tol && maxX > tol) {
        blocked = p;
        break;
      }
      if (minX >= -tol) selected.push(p);
    }
    return { blocked, selected };
  }

  canSlash() {
    return !this.slashInfo().blocked;
  }

  /* ------------------------------- moves ------------------------------- */

  stepLabel(layer, k) {
    let kk = ((k % 12) + 12) % 12;
    if (kk === 0) return `${layer}`;
    if (kk === 6) return `${layer} 180°`;
    if (kk > 6) kk -= 12;
    const dir = kk > 0 ? '↻' : '↺';
    return `${layer} ${dir}${Math.abs(kk) * 30}°`;
  }

  getMove(id) {
    if (id === '/') {
      const info = this.slashInfo();
      if (info.blocked) {
        return {
          error: '斜切线被小块卡住了：先转动 U 或 D 层，让缝隙对齐切割线',
          illegal: true,
        };
      }
      const set = new Set(info.selected);
      return {
        id: '/',
        label: '/',
        axis: new THREE.Vector3(1, 0, 0),
        angle: Math.PI,
        isSlash: true,
        select: (p) => set.has(p),
      };
    }
    const m = /^([UD]):(-?\d+)$/.exec(id);
    if (!m) return null;
    const layer = m[1];
    const k = parseInt(m[2], 10);
    if (!k || k % 12 === 0) return null;
    const kk = k % 12;
    // Around +Y: U clockwise is negative, D clockwise is positive.
    const angle = (layer === 'U' ? -1 : 1) * kk * 30 * DEG;
    const range = kk % 12;
    return {
      id,
      label: this.stepLabel(layer, k),
      axis: new THREE.Vector3(0, 1, 0),
      angle,
      layer,
      select: (p) => (layer === 'U' ? p.pos.y > 0 : p.pos.y < 0),
      stepK: k,
    };
  }

  /** Normalise a raw 30° step count to the shortest signed representative. */
  static normalizeSteps(k) {
    let kk = ((k % 12) + 12) % 12;
    if (kk > 6) kk -= 12;
    return kk;
  }

  layerOfPiece(piece) {
    return piece.pos.y > 0 ? 'U' : 'D';
  }

  /** kSteps = signed rotation about +Y in 30° units (positive = CCW from above). */
  dragMoveId(layer, kSteps) {
    let k = layer === 'U' ? -kSteps : kSteps;
    k = Square1Puzzle.normalizeSteps(k);
    return k === 0 ? null : `${layer}:${k}`;
  }

  getControls() {
    const mkActions = (layer) => [
      { id: `${layer}:-1`, glyph: '↺', sub: '逆 30°', title: `${layer} 逆时针 30°` },
      { id: `${layer}:1`, glyph: '↻', sub: '顺 30°', title: `${layer} 顺时针 30°` },
      { id: `${layer}:-3`, glyph: '↺', sub: '逆 90°', title: `${layer} 逆时针 90°` },
      { id: `${layer}:3`, glyph: '↻', sub: '顺 90°', title: `${layer} 顺时针 90°` },
    ];
    return {
      groups: [
        {
          layout: 'sq',
          title: '上下层转动',
          note: '每格 30°；按顺时针 / 逆时针方向拨动上下层',
          layers: [
            { key: 'U', title: '上层 U', tint: TOP_COLOR, actions: mkActions('U') },
            { key: 'D', title: '下层 D', tint: BOTTOM_COLOR, actions: mkActions('D') },
          ],
          slash: {
            id: '/',
            label: '/',
            sub: '斜切翻转 180°',
            hint: '右侧半块整体翻转；缝隙未对齐时会被卡住',
            tint: '#3cc8c0',
          },
        },
      ],
    };
  }

  getScrambleMoves() {
    for (let attempt = 0; attempt < 4; attempt++) {
      this.reset();
      const seq = [];
      const ks = [-3, -2, -1, 1, 2, 3];
      for (let i = 0; i < 30; i++) {
        const layer = Math.random() < 0.5 ? 'U' : 'D';
        const k = ks[Math.floor(Math.random() * ks.length)];
        const id = `${layer}:${k}`;
        this.applyImmediate(this.getMove(id));
        seq.push(id);
        if (Math.random() < 0.82) {
          const sd = this.getMove('/');
          if (!sd.illegal) {
            this.applyImmediate(sd);
            seq.push('/');
          }
        }
      }
      // Make sure the final state is not accidentally solved.
      if (this.isSolved()) {
        const id = 'U:1';
        this.applyImmediate(this.getMove(id));
        seq.push(id);
      }
      this.reset();
      return seq;
    }
    return ['U:1', 'D:-1', '/'];
  }

  isSolved() {
    return strictSolved(this.pieces, 2e-3, 2e-3);
  }
}
