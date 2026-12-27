import * as THREE from 'three';
import { snapHalf } from './utils.js';

/**
 * Shared behaviour for every twisty puzzle in the game.
 *
 * Logical state lives in `this.pieces`: each entry has a position, an
 * orientation and (for coordinate-grid puzzles) a lattice coordinate.
 * Meshes are kept in sync through `syncMeshes()`. A move is described by
 *   { axis, angle, select(piece), label, numericGrid?, ... }
 * and is animated by attaching selected meshes to a temporary pivot.
 */
export class Puzzle {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'puzzle';
    this.pieces = [];
    this.view = { theta: 0.62, phi: 1.05, radius: 6.4, target: new THREE.Vector3(0, 0, 0) };
    this.gestureHint = '';
    this.id = 'puzzle';
  }

  addPiece(obj, opts = {}) {
    const pos = opts.pos.clone();
    const quat = opts.quat ? opts.quat.clone() : new THREE.Quaternion();
    const piece = {
      obj,
      pos,
      quat,
      homePos: (opts.homePos || pos).clone(),
      homeQuat: (opts.homeQuat || quat).clone(),
      coords: opts.coords ? opts.coords.clone() : null,
      homeCoords: opts.coords ? opts.coords.clone() : null,
      stickers: opts.stickers || [],
      type: opts.type || 'piece',
      faces: opts.faces || null,
      ignoreForSolved: !!opts.ignoreForSolved,
      data: opts.data || {},
    };
    obj.position.copy(pos);
    obj.quaternion.copy(quat);
    obj.traverse((o) => {
      if (o.isMesh) o.userData.piece = piece;
    });
    this.group.add(obj);
    this.pieces.push(piece);
    return piece;
  }

  syncMeshes() {
    for (const p of this.pieces) {
      p.obj.position.copy(p.pos);
      p.obj.quaternion.copy(p.quat);
    }
  }

  /* -------------------------- animation --------------------------- */

  beginAnimation(desc) {
    const selected = this.pieces.filter((p) => desc.select(p));
    if (!selected.length) return null;
    const pivot = new THREE.Group();
    pivot.name = 'turnPivot';
    // Pivot sits at the origin of the puzzle group so rotations are about
    // the requested world-space axis.
    this.group.add(pivot);
    for (const p of selected) pivot.attach(p.obj);
    return { desc, pivot, selected };
  }

  updateAnimation(anim, progress) {
    const { desc, pivot } = anim;
    pivot.quaternion.setFromAxisAngle(desc.axis, desc.angle * progress);
  }

  _commit(selected, desc) {
    const q = new THREE.Quaternion().setFromAxisAngle(desc.axis, desc.angle);
    for (const p of selected) {
      p.pos.applyQuaternion(q);
      p.quat.premultiply(q).normalize();
      if (p.coords && desc.numericGrid) {
        p.coords.applyQuaternion(q);
        p.coords.set(snapHalf(p.coords.x), snapHalf(p.coords.y), snapHalf(p.coords.z));
      }
    }
    this.afterCommit(desc, selected, q);
  }

  finishAnimation(anim) {
    const { desc, pivot, selected } = anim;
    for (const p of selected) {
      this.group.add(p.obj);
      p.obj.position.copy(p.pos);
      p.obj.quaternion.copy(p.quat);
    }
    this.group.remove(pivot);
    this._commit(selected, desc);
    this.syncMeshes();
  }

  cancelAnimation(anim) {
    const { pivot, selected } = anim;
    for (const p of selected) {
      if (p.obj.parent === pivot) this.group.add(p.obj);
    }
    this.group.remove(pivot);
    this.syncMeshes();
  }

  /** Apply a descriptor without animation (used by scramble simulation & tests). */
  applyImmediate(desc) {
    const selected = this.pieces.filter((p) => desc.select(p));
    if (!selected.length) return false;
    this._commit(selected, desc);
    return true;
  }

  afterCommit(_desc, _selected, _q) {}

  resetState() {}

  reset() {
    for (const p of this.pieces) {
      p.pos.copy(p.homePos);
      p.quat.copy(p.homeQuat);
      if (p.coords && p.homeCoords) p.coords.copy(p.homeCoords);
    }
    this.resetState();
    this.syncMeshes();
  }

  dispose() {
    const geos = new Set();
    const mats = new Set();
    this.group.traverse((o) => {
      if (o.isMesh) {
        if (o.geometry) geos.add(o.geometry);
        const m = o.material;
        if (Array.isArray(m)) m.forEach((x) => mats.add(x));
        else if (m) mats.add(m);
      }
    });
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  }
}
