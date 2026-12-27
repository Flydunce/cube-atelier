/**
 * Headless logic tests for every puzzle engine (run with `npm test`).
 * No browser / WebGL needed – geometry is built with three.js in Node.
 */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PUZZLES, PUZZLE_MAP } from '../src/puzzles/index.js';
import { Square1Puzzle } from '../src/puzzles/square1.js';
import { PyraminxPuzzle } from '../src/puzzles/pyraminx.js';
import { SkewbPuzzle } from '../src/puzzles/skewb.js';
import { MegaminxPuzzle } from '../src/puzzles/megaminx.js';
import { MastermorphixPuzzle } from '../src/puzzles/mastermorphix.js';
import { createNxN, createMirror } from '../src/puzzles/nxn.js';

const results = [];
let failed = 0;

function test(name, fn) {
  const started = performance.now();
  try {
    fn();
    const ms = performance.now() - started;
    results.push({ name, ok: true, ms });
    console.log(`  \x1b[32m✓\x1b[0m ${name} \x1b[90m(${ms.toFixed(0)}ms)\x1b[0m`);
  } catch (err) {
    failed += 1;
    results.push({ name, ok: false, err });
    console.log(`  \x1b[31m✗ ${name}\x1b[0m\n    ${String(err && err.message ? err.message : err).split('\n').join('\n    ')}`);
  }
}

function group(title) {
  console.log(`\n\x1b[1m${title}\x1b[0m`);
}

/** Inverse of a move id in any of the puzzle notations. */
function invertMove(id) {
  if (id === '/') return '/';
  const sq = /^([UD]):(-?\d+)$/.exec(id);
  if (sq) return `${sq[1]}:${-parseInt(sq[2], 10)}`;
  return id.endsWith("'") ? id.slice(0, -1) : `${id}'`;
}

function applySequence(engine, seq) {
  for (const id of seq) {
    const desc = engine.getMove(id);
    assert.ok(desc, `getMove(${JSON.stringify(id)}) returned no descriptor`);
    assert.ok(!desc.error, `unexpected illegal move ${id}: ${desc.error || ''}`);
    const ok = engine.applyImmediate(desc);
    assert.ok(ok, `move ${id} selected no pieces`);
  }
  engine.syncMeshes?.();
}

/* ------------------------------------------------------------------ */
group('图鉴与选择器');
/* ------------------------------------------------------------------ */

test('目录包含 12 款魔方，正阶 / 异形各 6 款', () => {
  assert.equal(PUZZLES.length, 12);
  const ids = PUZZLES.map((p) => p.id);
  assert.equal(new Set(ids).size, 12, 'ids must be unique');
  const regular = PUZZLES.filter((p) => p.family === 'regular');
  const irregular = PUZZLES.filter((p) => p.family === 'irregular');
  assert.deepEqual(regular.map((p) => p.id), ['2x2', '3x3', '4x4', '5x5', '6x6', '7x7']);
  for (const id of ['pyraminx', 'skewb', 'megaminx', 'square1', 'mirror', 'mastermorphix']) {
    assert.ok(irregular.some((p) => p.id === id), `missing ${id}`);
  }
  for (const p of PUZZLES) {
    assert.ok(PUZZLE_MAP.get(p.id) === p);
    for (const key of ['name', 'en', 'tier', 'badge', 'desc', 'accent']) {
      assert.ok(typeof p[key] === 'string' && p[key].length > 0, `${p.id}.${key}`);
    }
  }
});

/* ------------------------------------------------------------------ */
group('十二款魔方引擎通用校验');
/* ------------------------------------------------------------------ */

for (const meta of PUZZLES) {
  const engine = meta.make();
  const isSquare1 = meta.id === 'square1';

  test(`${meta.name}（${meta.id}）：结构、打乱与逆序复原`, () => {
    assert.ok(engine.group && engine.group.isObject3D);
    assert.ok(engine.pieces.length >= 8, `expected ≥8 pieces, got ${engine.pieces.length}`);
    assert.equal(engine.isSolved(), true, 'fresh puzzle must be solved');

    // Every piece must be attached to the scene graph and carry a valid position.
    for (const piece of engine.pieces) {
      assert.ok(piece.obj && piece.obj.isObject3D);
      assert.ok(piece.pos instanceof THREE.Vector3);
      assert.ok(piece.quat instanceof THREE.Quaternion);
      assert.ok(Number.isFinite(piece.pos.x + piece.pos.y + piece.pos.z));
    }
    if (!isSquare1) {
      const stickers = engine.pieces.reduce((n, p) => n + (p.stickers ? p.stickers.length : 0), 0);
      assert.ok(stickers >= 24, `expected stickers, got ${stickers}`);
      for (const piece of engine.pieces) {
        for (const s of piece.stickers || []) {
          assert.ok(Math.abs(s.local.length() - 1) < 1e-3, 'sticker normals must be unit length');
          assert.ok(typeof s.color === 'string' && s.color.startsWith('#'));
        }
      }
    }

    // Controls metadata drives the turn deck UI.
    const controls = engine.getControls({ wide: true });
    assert.ok(Array.isArray(controls.groups) && controls.groups.length >= 1);
    for (const g of controls.groups) {
      assert.ok(g.layout === 'sq' || (Array.isArray(g.actions) && g.actions.length >= 4));
    }

    // Unknown moves are rejected cleanly.
    assert.equal(engine.getMove('nonsense'), null);
    assert.equal(engine.getMove("R2'"), null);

    // Scramble → unsolved; inverse → solved; reset → solved.
    engine.reset();
    const seq = engine.getScrambleMoves();
    assert.ok(Array.isArray(seq) && seq.length >= 8, `scramble too short: ${seq && seq.length}`);
    engine.reset();
    assert.equal(engine.isSolved(), true, 'reset() must restore the solved state');
    applySequence(engine, seq);
    assert.equal(engine.isSolved(), false, 'scrambled puzzle should not be solved');
    applySequence(engine, seq.slice().reverse().map(invertMove));
    assert.equal(engine.isSolved(), true, 'inverse scramble must restore the puzzle');
    engine.reset();
    assert.equal(engine.isSolved(), true, 'reset() after scramble must restore the puzzle');
  });
}

/* ------------------------------------------------------------------ */
group('正阶魔方与镜面魔方');
/* ------------------------------------------------------------------ */

test('正阶块数：2x2=8 / 3x3=26 / 4x4=56 / 5x5=98 / 6x6=152 / 7x7=218', () => {
  const expected = { 2: 8, 3: 26, 4: 56, 5: 98, 6: 152, 7: 218 };
  for (const [n, count] of Object.entries(expected)) {
    const p = createNxN(Number(n));
    assert.equal(p.pieces.length, count, `${n}x${n}`);
  }
});

test('双层转动仅四阶及以上可用', () => {
  assert.equal(createNxN(2).getMove('Rw'), null);
  assert.equal(createNxN(3).getMove('Rw'), null);
  for (const n of [4, 5, 6, 7]) {
    const p = createNxN(n);
    const desc = p.getMove("Rw'");
    assert.ok(desc && desc.axis && desc.angle > 0, "prime wide move should be +90°");
    const selected = p.pieces.filter((x) => desc.select(x));
    // Wide turn = the two outermost lattice layers along the axis, minus
    // hidden interior positions that do not exist as pieces.
    const max = p.maxCoord;
    let expected = 0;
    for (let ix = 0; ix < n; ix++) {
      for (let iy = 0; iy < n; iy++) {
        for (let iz = 0; iz < n; iz++) {
          const c = [ix - max, iy - max, iz - max];
          if (c.every((v) => Math.abs(v) < max)) continue; // interior cubie
          if (c[0] >= max - 1 - 1e-6) expected++;
        }
      }
    }
    assert.equal(selected.length, expected, `${n}x${n} wide layer size`);
    assert.ok(selected.length > n * n, `${n}x${n} wide layer must exceed a single layer`);
    assert.ok(
      selected.every((x) => x.coords.x >= max - 1 - 1e-6),
      `${n}x${n} wide layer must only pick the two outer layers`
    );
    const single = p.pieces.filter((x) => p.getMove('R').select(x));
    assert.equal(single.length, n * n, `${n}x${n} single layer size`);
  }
});

test('三阶基础转动：R 转动 9 块，R 四次复原，R R\' 复原', () => {
  const p = createNxN(3);
  const r = p.getMove('R');
  assert.equal(p.pieces.filter((x) => r.select(x)).length, 9);
  for (let i = 0; i < 4; i++) assert.ok(p.applyImmediate(r));
  assert.equal(p.isSolved(), true);
  p.reset();
  applySequence(p, ['R', "R'"]);
  assert.equal(p.isSolved(), true);
  applySequence(p, ['R', 'U', "U'", "R'"]);
  assert.equal(p.isSolved(), true);
});

test('四阶中间层（拖拽生成）可选中小块并带有标签', () => {
  const p = createNxN(4);
  const desc = p.sliceMove(0, 0.5, 1);
  assert.ok(desc && desc.select && desc.label);
  const selected = p.pieces.filter((x) => desc.select(x));
  assert.ok(selected.length > 0, 'middle slice must select pieces');
});

test('镜面魔方：26 块、金色镜面贴纸、打乱后按位置与朝向判定', () => {
  const p = createMirror();
  assert.equal(p.pieces.length, 26);
  assert.equal(p.isMirror, true);
  assert.equal(p.isSolved(), true);
  const colors = new Set(p.pieces.flatMap((x) => (x.stickers || []).map((s) => s.color)));
  assert.ok(colors.size >= 1);
  applySequence(p, ['R', 'U', "F'"]);
  assert.equal(p.isSolved(), false);
  applySequence(p, ["F", "U'", "R'"]);
  assert.equal(p.isSolved(), true);
});

/* ------------------------------------------------------------------ */
group('金字塔 / 斜转 / 五魔方 / SQ1 / 粽子');
/* ------------------------------------------------------------------ */

test('金字塔：14 块（4 角尖 + 4 轴心 + 6 棱）', () => {
  const p = new PyraminxPuzzle();
  assert.equal(p.pieces.length, 14);
  assert.equal(p.pieces.filter((x) => x.type === 'tip').length, 4);
  assert.equal(p.pieces.filter((x) => x.type === 'center').length, 4);
  assert.equal(p.pieces.filter((x) => x.type === 'edge').length, 6);
  assert.equal(p.pieces.filter((x) => p.getMove('U').select(x)).length, 5);
  assert.equal(p.pieces.filter((x) => p.getMove('u').select(x)).length, 1);
  assert.equal(p.getMove('D'), null);
  assert.equal(p.nearestVertex(new THREE.Vector3(0, 1.4, 0)), 0);
});

test('斜转：8 角 + 6 中心，单步带动 7 块，120° 三次复原', () => {
  const p = new SkewbPuzzle();
  assert.equal(p.pieces.length, 14);
  assert.equal(p.pieces.filter((x) => x.type === 'corner').length, 8);
  assert.equal(p.pieces.filter((x) => x.type === 'center').length, 6);
  const desc = p.getMove('UFR');
  assert.equal(p.pieces.filter((x) => desc.select(x)).length, 7);
  assert.ok(Math.abs(Math.abs(desc.angle) - (2 * Math.PI) / 3) < 1e-9);
  for (let i = 0; i < 3; i++) assert.ok(p.applyImmediate(desc));
  assert.equal(p.isSolved(), true);
  const corner = p.pieces.find((x) => x.type === 'corner');
  assert.ok(p.dragCandidates(corner).length >= 1);
});

test('五魔方：12 面 / 62 块，单步带动 11 块，连续 5 次同面转动复原', () => {
  const p = new MegaminxPuzzle();
  assert.equal(p.pieces.length, 62);
  assert.equal(p.pieces.filter((x) => x.type === 'center').length, 12);
  assert.equal(p.pieces.filter((x) => x.type === 'edge').length, 30);
  assert.equal(p.pieces.filter((x) => x.type === 'corner').length, 20);
  assert.equal(p.faces.length, 12);
  assert.equal(new Set(p.faceColors).size, 12);
  const u = p.getMove('U');
  assert.equal(p.pieces.filter((x) => u.select(x)).length, 11);
  for (let i = 0; i < 5; i++) assert.ok(p.applyImmediate(u));
  assert.equal(p.isSolved(), true);
  // Scramble + reset must also restore the per-piece face sets.
  applySequence(p, ['U', 'F', 'FR', 'D']);
  assert.equal(p.isSolved(), false);
  p.reset();
  assert.equal(p.isSolved(), true);
  applySequence(p, ['F', 'U', "U'", "F'"]);
  assert.equal(p.isSolved(), true);
});

test('SQ1：16 块、初始可斜切、斜切两次复原、被挡住时返回 illegal', () => {
  const p = new Square1Puzzle();
  assert.equal(p.pieces.length, 16);
  assert.equal(p.canSlash(), true);
  const slash = p.getMove('/');
  assert.ok(slash && slash.isSlash && !slash.error);
  assert.equal(p.pieces.filter((x) => slash.select(x)).length, 8, 'slash flips the right half (4 wedges × 2 layers)');
  assert.ok(p.applyImmediate(slash));
  assert.ok(p.applyImmediate(p.getMove('/')));
  assert.equal(p.isSolved(), true);

  // 30° step, then inverse step.
  applySequence(p, ['U:1', 'U:-1', 'D:3', 'D:-3']);
  assert.equal(p.isSolved(), true);

  // A 30° twist across the cutting line blocks the slash.
  applySequence(p, ['U:-1']);
  assert.equal(p.canSlash(), false);
  const bad = p.getMove('/');
  assert.ok(bad && bad.illegal && typeof bad.error === 'string');

  // 4 quarter turns of either layer return to the solved pose.
  p.reset();
  applySequence(p, ['U:3', 'U:3', 'U:6']); // 90° + 90° + 180° = 360°
  assert.equal(p.isSolved(), true);
  assert.equal(Square1Puzzle.normalizeSteps(7), -5);
  assert.equal(Square1Puzzle.normalizeSteps(13), 1);
});

test('粽子魔方：26 块、四色贴纸，U 层带动 9 块', () => {
  const p = new MastermorphixPuzzle();
  assert.equal(p.pieces.length, 26);
  const u = p.getMove('U');
  assert.equal(p.pieces.filter((x) => u.select(x)).length, 9);
  const colors = new Set(p.pieces.flatMap((x) => (x.stickers || []).map((s) => s.color)));
  assert.equal(colors.size, 4);
  assert.equal(p.isSolved(), true);
  applySequence(p, ['U', 'R', 'F']);
  assert.equal(p.isSolved(), false);
  applySequence(p, ["F'", "R'", "U'"]);
  assert.equal(p.isSolved(), true);

  // Dragging uses hidden 3×3 coordinates.
  const corner = p.pieces.find((x) => x.coords && x.coords.x === 1 && x.coords.y === 1 && x.coords.z === 1);
  assert.ok(corner);
  const mid = p.pieces.find((x) => x.coords && x.coords.x === 0 && x.coords.y === 1 && x.coords.z === 1);
  const slice = p.sliceMove(0, mid.coords.x, 1);
  assert.ok(slice && slice.select(mid) && !slice.select(corner));
});

/* ------------------------------------------------------------------ */
group('动画描述符与队列协议');
/* ------------------------------------------------------------------ */

for (const meta of PUZZLES.filter((p) => ['3x3', 'pyraminx', 'skewb', 'megaminx', 'square1', 'mastermorphix'].includes(p.id))) {
  test(`${meta.id}：打乱序列每一步都能生成可动画的描述符`, () => {
    const engine = meta.make();
    for (let round = 0; round < 3; round++) {
      engine.reset();
      const seq = engine.getScrambleMoves();
      engine.reset();
      for (const id of seq) {
        const desc = engine.getMove(id);
        assert.ok(desc && !desc.error, `${id} invalid`);
        assert.ok(desc.axis instanceof THREE.Vector3 && Math.abs(desc.axis.length() - 1) < 1e-6);
        assert.ok(Number.isFinite(desc.angle) && desc.angle !== 0);
        const anim = engine.beginAnimation(desc);
        assert.ok(anim && anim.selected.length >= 1, `no pieces for ${id}`);
        engine.updateAnimation(anim, 0.5);
        engine.finishAnimation(anim);
      }
      assert.equal(engine.isSolved(), false, 'scrambled state should differ from solved');
    }
  });
}

/* ------------------------------------------------------------------ */
console.log('');
if (failed) {
  console.log(`\x1b[31m${failed} 项测试失败\x1b[0m（共 ${results.length} 项）`);
  process.exit(1);
} else {
  console.log(`\x1b[32m全部通过\x1b[0m · 共 ${results.length} 项测试`);
}
