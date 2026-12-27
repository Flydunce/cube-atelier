import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clamp, easeInOutCubic } from './core/utils.js';

const DRAG_START_PX = 5;

export class Stage {
  constructor(container) {
    this.container = container;
    this.engine = null;
    this.anim = null;
    this.pointers = new Map();
    this.mode = null; // 'orbit' | 'twist' | 'pinch' | null
    this.dragCtx = null;
    this.orbitMoved = false;
    this.lastPinchDist = 0;

    // Camera orbit state.
    this.cur = { theta: 0.64, phi: 1.03, radius: 6.4, target: new THREE.Vector3() };
    this.goal = { theta: 0.64, phi: 1.03, radius: 6.4, target: new THREE.Vector3() };
    this.minRadius = 4.2;
    this.maxRadius = 10.5;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setClearColor(0x000000, 0);
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'cube-canvas';
    this.container.appendChild(this.canvas);

    // Soft studio reflections from RoomEnvironment.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    pmrem.dispose();

    this._setupLights();

    // Interaction state.
    this.raycaster = new THREE.Raycaster();
    this.floor = null;
    this.pointerDownPos = { x: 0, y: 0 };
    this.lastPointer = { x: 0, y: 0 };

    // DOM overlays owned by the stage.
    this.dragBadge = document.createElement('div');
    this.dragBadge.className = 'drag-badge';
    this.dragBadge.setAttribute('aria-hidden', 'true');
    this.container.appendChild(this.dragBadge);

    // Callbacks supplied by the game controller.
    this.onRequestMove = () => {};
    this.onNotice = () => {};
    this.interactionEnabled = () => true;

    this._bindPointer();
    this._resize();
    this.resizeObserver = new ResizeObserver(() => this._resize());
    this.resizeObserver.observe(this.container);

    this.clock = { last: performance.now() };
    this._loop = this._loop.bind(this);
    this.raf = requestAnimationFrame(this._loop);
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xdce9ff, 0x1a1730, 1.15);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff3df, 2.4);
    key.position.set(4.5, 7, 6);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0x86b8ff, 1.25);
    fill.position.set(-6, 1.5, 3.5);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffb07a, 0.9);
    rim.position.set(1.5, -4, -6.5);
    this.scene.add(rim);

    const under = new THREE.DirectionalLight(0xa78bfa, 0.5);
    under.position.set(-2, -6, 2);
    this.scene.add(under);
  }

  /* --------------------------- puzzle lifecycle --------------------------- */

  setPuzzle(engine) {
    if (this.anim) this.cancelActiveAnimation();
    if (this.engine) {
      this.scene.remove(this.engine.group);
      this.engine.dispose();
    }
    this.engine = engine;
    this.scene.add(engine.group);
    const v = engine.view;
    this.goal.theta = v.theta;
    this.goal.phi = v.phi;
    this.goal.target.copy(v.target || new THREE.Vector3());
    // Frame the puzzle from its real bounds instead of a per-puzzle magic radius.
    // Per-piece boxes hug curved/tapered solids (pyramid, dodecahedron) much
    // tighter than one big axis-aligned box around the whole puzzle.
    engine.group.updateMatrixWorld(true);
    const corners = [];
    try {
      for (const piece of engine.pieces) {
        const b = new THREE.Box3().setFromObject(piece.obj);
        for (const x of [b.min.x, b.max.x]) {
          for (const y of [b.min.y, b.max.y]) {
            for (const z of [b.min.z, b.max.z]) corners.push(new THREE.Vector3(x, y, z));
          }
        }
      }
    } catch (_) {
      corners.length = 0;
    }
    if (!corners.length) {
      const box = new THREE.Box3().setFromObject(engine.group);
      for (const x of [box.min.x, box.max.x]) {
        for (const y of [box.min.y, box.max.y]) {
          for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, y, z));
        }
      }
    }
    this._fitCorners = corners;
    this.fitRadius = 0;
    this._refreshFitRadius(true);
    // Snap the first time, glide afterwards.
    if (!this._hasView) {
      this.cur.theta = this.goal.theta;
      this.cur.phi = this.goal.phi;
      this.cur.radius = this.goal.radius;
      this.cur.target.copy(this.goal.target);
      this._hasView = true;
    }
    this._updateCamera();
  }

  /** Distance at which every corner of the puzzle's bounds sits inside the safe frame. */
  _refreshFitRadius(resetZoom = false) {
    if (!this.engine || !this._fitCorners) return;
    const v = this.engine.view;
    const target = this.goal.target;
    const sp = Math.sin(v.phi);
    const dir = new THREE.Vector3(sp * Math.sin(v.theta), Math.cos(v.phi), sp * Math.cos(v.theta));
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
    const up = new THREE.Vector3().crossVectors(dir, right);
    const aspect = this.camera.aspect || 1;
    const tanV = Math.tan((this.camera.fov * Math.PI) / 360);
    const tanH = tanV * aspect;
    // The header sits at the top and the hint bar at the bottom, so leave margin.
    const FILL_Y = 0.7;
    const FILL_X = 0.78;
    let need = 0;
    const rel = new THREE.Vector3();
    for (const c of this._fitCorners) {
      rel.subVectors(c, target);
      const w = rel.dot(dir);
      need = Math.max(
        need,
        w + Math.abs(rel.dot(up)) / (tanV * FILL_Y),
        w + Math.abs(rel.dot(right)) / (tanH * FILL_X),
      );
    }
    const prevFit = this.fitRadius || need;
    const zoom = this.goal.radius / prevFit;
    this.fitRadius = need;
    this.minRadius = need * 0.56;
    this.maxRadius = need * 1.55;
    this.goal.radius = resetZoom ? need : clamp(need * zoom, this.minRadius, this.maxRadius);
  }

  resetView() {
    if (!this.engine) return;
    const v = this.engine.view;
    // Choose the nearest equivalent azimuth so the camera takes a short path.
    const twoPi = Math.PI * 2;
    let theta = v.theta;
    while (theta - this.goal.theta > Math.PI) theta -= twoPi;
    while (theta - this.goal.theta < -Math.PI) theta += twoPi;
    this.goal.theta = theta;
    this.goal.phi = v.phi;
    this.goal.radius = this.fitRadius || v.radius;
    this.goal.target.copy(v.target || new THREE.Vector3());
  }

  _resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this._refreshFitRadius(false);
  }

  /* ------------------------------ animation ------------------------------ */

  get isAnimating() {
    return !!this.anim;
  }

  animate(desc, duration, onDone) {
    if (!this.engine) return;
    const anim = this.engine.beginAnimation(desc);
    if (!anim) {
      onDone(false);
      return;
    }
    if (!duration || duration <= 0) {
      this.engine.finishAnimation(anim);
      onDone(true);
      return;
    }
    this.anim = {
      anim,
      desc,
      start: performance.now(),
      duration,
      onDone,
      progress: 0,
    };
  }

  finishActiveAnimation() {
    if (!this.anim) return;
    const a = this.anim;
    this.anim = null;
    this.engine.finishAnimation(a.anim);
    if (a.onDone) a.onDone(true);
  }

  cancelActiveAnimation() {
    if (!this.anim) return;
    const a = this.anim;
    this.anim = null;
    this.engine.cancelAnimation(a.anim);
    if (a.onDone) a.onDone(false);
  }

  /* ------------------------------- camera -------------------------------- */

  _updateCamera() {
    const r = this.cur.radius;
    const sp = Math.sin(this.cur.phi);
    const x = r * sp * Math.sin(this.cur.theta);
    const y = r * Math.cos(this.cur.phi);
    const z = r * sp * Math.cos(this.cur.theta);
    this.camera.position.set(this.cur.target.x + x, this.cur.target.y + y, this.cur.target.z + z);
    this.camera.lookAt(this.cur.target);
  }

  _loop(now) {
    this.raf = requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, (now - this.clock.last) / 1000);
    this.clock.last = now;

    // Damped orbit.
    const k = 1 - Math.exp(-dt * 12);
    this.cur.theta += (this.goal.theta - this.cur.theta) * k;
    this.cur.phi += (this.goal.phi - this.cur.phi) * k;
    this.cur.radius += (this.goal.radius - this.cur.radius) * k;
    this.cur.target.lerp(this.goal.target, k);
    this._updateCamera();

    // Active turn animation.
    if (this.anim) {
      const a = this.anim;
      const raw = clamp((now - a.start) / a.duration, 0, 1);
      a.progress = raw;
      this.engine.updateAnimation(a.anim, easeInOutCubic(raw));
      if (raw >= 1) {
        this.anim = null;
        this.engine.finishAnimation(a.anim);
        if (a.onDone) a.onDone(true);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  /* ------------------------------ projection ------------------------------ */

  project(v) {
    const p = v.clone().project(this.camera);
    return {
      x: (p.x * 0.5 + 0.5) * this.width,
      y: (-p.y * 0.5 + 0.5) * this.height,
    };
  }

  /** Screen-space pixel direction for moving `point` by a positive rotation around `axis`. */
  screenTangent(axis, point) {
    const eps = 0.36;
    const t = new THREE.Vector3().crossVectors(axis, point);
    const p0 = this.project(point);
    const p1 = this.project(point.clone().addScaledVector(t, eps));
    return { x: p1.x - p0.x, y: p1.y - p0.y };
  }

  /* ------------------------------- raycast -------------------------------- */

  raycast(clientX, clientY) {
    if (!this.engine) return null;
    const rect = this.canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera);
    const hits = this.raycaster.intersectObject(this.engine.group, true);
    let meshHit = null;
    for (const h of hits) {
      if (!h.object.isMesh) continue;
      // Skip meshes inside an invisible group.
      let vis = true;
      let o = h.object;
      while (o) {
        if (o.visible === false) { vis = false; break; }
        o = o.parent;
      }
      if (!vis) continue;
      meshHit = h;
      break;
    }
    if (!meshHit) return null;

    // Walk up to find a logical piece or the slash zone.
    let piece = null;
    let slashZone = false;
    let o = meshHit.object;
    while (o && o !== this.engine.group) {
      if (o.userData.piece) piece = o.userData.piece;
      if (o.userData.slashZone) slashZone = true;
      o = o.parent;
    }
    const normal = new THREE.Vector3();
    if (meshHit.face) {
      normal.copy(meshHit.face.normal).applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(meshHit.object.matrixWorld));
    } else {
      normal.copy(meshHit.point).normalize();
    }
    normal.normalize();
    // Every puzzle is star-shaped around the origin; make sure normals point outward.
    if (normal.dot(meshHit.point) < 0) normal.negate();
    return {
      piece,
      slashZone,
      point: meshHit.point.clone(),
      normal,
      object: meshHit.object,
    };
  }

  /* --------------------------- pointer interaction ------------------------ */

  _bindPointer() {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    c.addEventListener('pointermove', (e) => this._onPointerMove(e));
    c.addEventListener('pointerup', (e) => this._onPointerUp(e));
    c.addEventListener('pointercancel', (e) => this._onPointerUp(e));
    c.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
  }

  _ndc(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 2 - 1,
      y: -((clientY - rect.top) / rect.height) * 2 + 1,
    };
  }

  _onWheel(e) {
    e.preventDefault();
    if (!this.engine) return;
    const factor = Math.exp(clamp(e.deltaY, -160, 160) * 0.0012);
    this.goal.radius = clamp(this.goal.radius * factor, this.minRadius, this.maxRadius);
  }

  _onPointerDown(e) {
    if (!this.engine) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { this.canvas.setPointerCapture(e.pointerId); } catch (_) { /* noop */ }

    if (this.pointers.size === 2) {
      // Enter pinch zoom; abandon any pending twist.
      this._hideBadge();
      this.dragCtx = null;
      this.mode = 'pinch';
      const pts = [...this.pointers.values()];
      this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      this.lastPinchMid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      return;
    }
    if (this.pointers.size > 2) return;

    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.lastPointer = { x: e.clientX, y: e.clientY };
    this.orbitMoved = false;

    const orbitButton = e.button === 2 || e.button === 1 || e.altKey;
    const canTwist = !orbitButton && this.interactionEnabled() && !this.anim;
    let hit = null;
    if (canTwist) hit = this.raycast(e.clientX, e.clientY);

    if (hit && (hit.piece || hit.slashZone)) {
      this.mode = 'twist';
      this.dragCtx = this._makeDragContext(hit, e);
      this.canvas.classList.add('is-twisting');
      return;
    }

    this.mode = 'orbit';
    this.canvas.classList.add('is-orbiting');
  }

  _onPointerMove(e) {
    if (!this.pointers.has(e.pointerId)) return;
    const prev = this.pointers.get(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (this.mode === 'pinch' && this.pointers.size >= 2) {
      const pts = [...this.pointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      if (this.lastPinchDist > 0) {
        const ratio = dist / this.lastPinchDist;
        this.goal.radius = clamp(this.goal.radius / ratio, this.minRadius, this.maxRadius);
      }
      if (this.lastPinchMid) {
        this.goal.theta -= (mid.x - this.lastPinchMid.x) * 0.006;
        this.goal.phi = clamp(this.goal.phi - (mid.y - this.lastPinchMid.y) * 0.006, 0.1, Math.PI - 0.1);
      }
      this.lastPinchDist = dist;
      this.lastPinchMid = mid;
      return;
    }

    if (this.mode === 'orbit') {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      if (Math.abs(e.clientX - this.pointerDownPos.x) + Math.abs(e.clientY - this.pointerDownPos.y) > 3) {
        this.orbitMoved = true;
      }
      this.goal.theta -= dx * 0.0072;
      this.goal.phi = clamp(this.goal.phi - dy * 0.0072, 0.1, Math.PI - 0.1);
      return;
    }

    if (this.mode === 'twist' && this.dragCtx) {
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      const cand = this._updateDragCandidate(this.dragCtx, dx, dy);
      if (cand) {
        const rect = this.container.getBoundingClientRect();
        this.dragBadge.textContent = cand.label;
        this.dragBadge.style.left = `${clamp(e.clientX - rect.left + 18, 12, rect.width - 120)}px`;
        this.dragBadge.style.top = `${clamp(e.clientY - rect.top - 14, 12, rect.height - 48)}px`;
        this.dragBadge.classList.add('is-visible');
      } else {
        this._hideBadge();
      }
    }
  }

  _onPointerUp(e) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    try { this.canvas.releasePointerCapture(e.pointerId); } catch (_) { /* noop */ }

    if (this.mode === 'pinch') {
      if (this.pointers.size === 0) {
        this.mode = null;
        this.canvas.classList.remove('is-orbiting');
      } else if (this.pointers.size === 1) {
        // Continue as orbit with the remaining finger.
        const p = [...this.pointers.values()][0];
        this.mode = 'orbit';
        this.pointerDownPos = { x: p.x, y: p.y };
        this.lastPointer = { x: p.x, y: p.y };
      }
      return;
    }

    if (this.mode === 'twist' && this.dragCtx) {
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      const cand = this._updateDragCandidate(this.dragCtx, dx, dy);
      const ctx = this.dragCtx;
      this.dragCtx = null;
      this.mode = null;
      this.canvas.classList.remove('is-twisting');
      this._hideBadge();
      if (cand) {
        this.onRequestMove(cand.move, 'drag');
      } else if (ctx.type === 'slash' && Math.hypot(dx, dy) < 12) {
        // A plain click on the middle slab is a slash attempt.
        this.onRequestMove('/', 'drag');
      }
      return;
    }

    this.mode = null;
    this.canvas.classList.remove('is-orbiting');
  }

  _hideBadge() {
    this.dragBadge.classList.remove('is-visible');
  }

  /* --------------------------- drag gesture logic ------------------------- */

  _makeDragContext(hit, e) {
    const engine = this.engine;
    if (hit.slashZone && engine.dragMode === 'sq1') {
      return { type: 'slash' };
    }
    const mode = engine.dragMode;
    if (mode === 'layers') {
      return {
        type: 'layers',
        hit,
        normalAxis: this._dominantAxis(hit.normal),
      };
    }
    if (mode === 'vertex') {
      const idx = engine.nearestVertex(hit.point);
      return {
        type: 'vertex',
        hit,
        idx,
        small: hit.piece && hit.piece.type === 'tip',
        axis: engine.vertexAxis(idx),
      };
    }
    if (mode === 'diagonal') {
      return { type: 'diagonal', hit, candidates: engine.dragCandidates(hit.piece) };
    }
    if (mode === 'face') {
      const faceIdx = engine.faceIndexFromNormal(hit.normal);
      return { type: 'face', hit, faceIdx, axis: engine.faceNormals[faceIdx] };
    }
    if (mode === 'sq1') {
      const layer = engine.layerOfPiece(hit.piece);
      const axis = new THREE.Vector3(0, 1, 0);
      return { type: 'sq1', hit, layer, axis, tangent: this.screenTangent(axis, hit.point) };
    }
    return { type: 'none' };
  }

  _dominantAxis(n) {
    const ax = Math.abs(n.x);
    const ay = Math.abs(n.y);
    const az = Math.abs(n.z);
    if (ax >= ay && ax >= az) return 0;
    if (ay >= az) return 1;
    return 2;
  }

  _updateDragCandidate(ctx, dx, dy) {
    if (!ctx) return null;
    const engine = this.engine;
    const dragLen = Math.hypot(dx, dy);
    if (Math.hypot(dx, dy) < DRAG_START_PX) return null;

    if (ctx.type === 'slash') return { move: '/', label: '斜切翻转  /' };

    if (ctx.type === 'layers') {
      const others = [0, 1, 2].filter((i) => i !== ctx.normalAxis);
      // Choose the signed axis whose positive rotation best matches the drag.
      const best = { axisIdx: 0, s: 1, align: 0 };
      for (const axisIdx of others) {
        for (const s of [1, -1]) {
          const axis = new THREE.Vector3(0, 0, 0);
          axis.setComponent(axisIdx, s);
          const td = this.screenTangent(axis, ctx.hit.point);
          const align = dx * td.x + dy * td.y;
          if (align > best.align) {
            best.axisIdx = axisIdx;
            best.s = s;
            best.align = align;
          }
        }
      }
      const coord = ctx.hit.piece.coords.getComponent(best.axisIdx);
      const desc = engine.sliceMove(best.axisIdx, coord, best.s);
      return { move: desc, label: desc.label };
    }

    if (ctx.type === 'vertex') {
      const td = this.screenTangent(ctx.axis, ctx.hit.point);
      const al = dx * td.x + dy * td.y;
      if (Math.abs(al) < dragLen * 2.0) return null; // gesture too radial
      const positive = al > 0;
      const key = ctx.small ? 'urlb' : 'URLB';
      const moveId = `${key[ctx.idx]}${positive ? "'" : ''}`;
      return { move: moveId, label: moveId };
    }

    if (ctx.type === 'diagonal') {
      let best = null;
      for (const c of ctx.candidates) {
        const td = this.screenTangent(c.axis, ctx.hit.point);
        const len = Math.hypot(td.x, td.y) || 1;
        const al = (dx * td.x + dy * td.y) / len;
        if (!best || Math.abs(al) > Math.abs(best.al)) best = { c, al };
      }
      if (!best) return null;
      const tdl = this.screenTangent(best.c.axis, ctx.hit.point);
      const lens = Math.hypot(tdl.x, tdl.y) || 1;
      if (Math.abs(best.al) / dragLen < 0.25) return null;
      const positive = best.al > 0;
      const moveId = engine.moveFromAxisSign(best.c.label, positive);
      return { move: moveId, label: moveId };
    }

    if (ctx.type === 'face') {
      const td = this.screenTangent(ctx.axis, ctx.hit.point);
      const al = dx * td.x + dy * td.y;
      if (Math.abs(al) < dragLen * 1.8) return null;
      const positive = al > 0;
      const moveId = engine.moveFromFaceDir(ctx.faceIdx, positive);
      return { move: moveId, label: moveId };
    }

    if (ctx.type === 'sq1') {
      const al = dx * ctx.tangent.x + dy * ctx.tangent.y;
      const len = Math.hypot(ctx.tangent.x, ctx.tangent.y) || 1;
      // One 30° step per ~24px of tangential drag, regardless of zoom level.
      const steps = Math.round(al / (len * 24));
      if (steps === 0) return null;
      const moveId = engine.dragMoveId(ctx.layer, steps);
      if (!moveId) return null;
      const d = engine.getMove(moveId);
      return d ? { move: moveId, label: d.label } : null;
    }

    return null;
  }
}
