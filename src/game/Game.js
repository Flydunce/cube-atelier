import { Stage } from '../Stage.js';
import { PUZZLES, PUZZLE_MAP, FAMILY_META } from '../puzzles/index.js';
import { UI_ICONS } from '../ui/icons.js';
import { puzzleIcon } from '../ui/icons.js';

const $ = (sel, root = document) => root.querySelector(sel);
const pad2 = (n) => String(n).padStart(2, '0');

const PHASE_TEXT = {
  idle: '就绪',
  scrambling: '打乱中',
  ready: '待开始',
  running: '进行中',
  paused: '已暂停',
  won: '已复原',
  timeup: '时间到',
};

const MODE_META = {
  countdown: { label: '计时挑战', eyebrow: 'COUNTDOWN · 计时挑战' },
  untimed: { label: '自由练习', eyebrow: 'FREE PLAY · 自由练习' },
};

const TIMER_TONES = { info: 'info', ok: 'ok', warn: 'warn', gold: 'gold' };
const CONFETTI_COLORS = ['#ffc857', '#ff7a5c', '#4bd6b0', '#62a9ff', '#b18cff', '#ff8fb0', '#fff2cc'];

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  return `${m}:${pad2(s % 60)}`;
}

/** Format milliseconds as mm:ss.d (or h:mm:ss.d). ceil=true rounds up for countdowns. */
function formatDuration(ms, { ceil = false } = {}) {
  const totalDs = Math.max(0, Math.floor(ms / 100));
  const ds = ceil && Math.ceil(ms / 100) > totalDs ? Math.ceil(ms / 100) : totalDs;
  const tenths = ds % 10;
  const totalSec = Math.floor(ds / 10);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60) % 60;
  const hour = Math.floor(totalSec / 3600);
  if (hour > 0) return `${hour}:${pad2(min)}:${pad2(sec)}.${tenths}`;
  return `${pad2(min)}:${pad2(sec)}.${tenths}`;
}

export class Game {
  constructor() {
    this.puzzleId = '3x3';
    this.family = 'regular';
    this.mode = 'countdown';
    this.durationSec = 180;
    this.phase = 'idle';
    this.steps = 0;
    this.elapsedMs = 0;
    this.runStart = null;
    this.queue = [];
    this.active = null;
    this.token = 0;
    this.wide = false;
    this.solvedWhilePaused = false;
    this.overlayKind = null;
    this.record = null;
    this._tickerTimer = 0;
    this._lastTimerKey = '';
    this.engine = null;

    this.els = {
      library: $('.library'),
      puzzleList: $('#puzzleList'),
      puzzleCount: $('#puzzleCount'),
      familyTabs: [...document.querySelectorAll('.family-tab')],
      modeBtns: [...document.querySelectorAll('.mode-btn')],
      statusPill: $('#statusPill'),
      statusText: $('#statusText'),
      stageFamily: $('#stageFamily'),
      stageName: $('#stageName'),
      stageEn: $('#stageEn'),
      stage: $('#stage'),
      gestureHint: $('#gestureHint'),
      moveTicker: $('#moveTicker'),
      overlay: $('#overlay'),
      chipFamily: $('#chipFamily'),
      chipTier: $('#chipTier'),
      chipDifficulty: $('#chipDifficulty'),
      chipBadge: $('#chipBadge'),
      stageDesc: $('#stageDesc'),
      btnResetView: $('#btnResetView'),
      timerCard: $('#timerCard'),
      timerEyebrow: $('#timerEyebrow'),
      timerTag: $('#timerTag'),
      timerDisplay: $('#timerDisplay'),
      timerLabel: $('#timerLabel'),
      timerSub: $('#timerSub'),
      timerBar: $('#timerBar'),
      countdownSettings: $('#countdownSettings'),
      presetRow: $('#presetRow'),
      presetBtns: [...document.querySelectorAll('#presetRow button')],
      customForm: $('#customTimeForm'),
      customSeconds: $('#customSeconds'),
      statMoves: $('#statMoves'),
      statState: $('#statState'),
      statBest: $('#statBest'),
      btnPrimary: $('#btnPrimary'),
      btnPrimaryIcon: $('#btnPrimaryIcon'),
      btnPrimaryText: $('#btnPrimaryText'),
      btnScramble: $('#btnScramble'),
      btnScrambleText: $('#btnScrambleText'),
      btnReset: $('#btnReset'),
      deck: $('.deck'),
      layerToggle: $('#layerToggle'),
      layerButtons: [...document.querySelectorAll('#layerToggle button')],
      controls: $('#controls'),
      keyHints: $('#keyHints'),
      toastStack: $('#toastStack'),
      confetti: $('#confetti'),
      helpModal: $('#helpModal'),
      btnHelp: $('#btnHelp'),
      btnCloseHelp: $('#btnCloseHelp'),
    };

    this.stage = new Stage(this.els.stage);
    this.stage.onRequestMove = (move, source) => this.requestMove(move, source);
    this.stage.onNotice = (text) => this.toast(text, 'warn');
    this.stage.interactionEnabled = () => ['idle', 'ready', 'running'].includes(this.phase);

    this._bindEvents();
    this._tick = this._tick.bind(this);
    this.selectPuzzle('3x3', { initial: true });
    this._syncModeChrome();
    requestAnimationFrame(this._tick);

    // Debug / automated-test handle (not required for gameplay).
    window.__cubeGame = this;
  }

  /* ====================================================================== */
  /*  Getters & persistence                                                 */
  /* ====================================================================== */

  get meta() {
    return PUZZLE_MAP.get(this.puzzleId);
  }

  get durationMs() {
    return this.durationSec * 1000;
  }

  _recordKey() {
    return `cube-atelier:v1:${this.puzzleId}:${this.mode}`;
  }

  _readRecord() {
    try {
      const raw = localStorage.getItem(this._recordKey());
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (typeof obj.bestTime === 'number' && obj.bestTime > 0) return obj;
    } catch (_) { /* storage unavailable */ }
    return null;
  }

  _writeRecord(rec) {
    try {
      localStorage.setItem(this._recordKey(), JSON.stringify(rec));
    } catch (_) { /* storage unavailable */ }
  }

  /* ====================================================================== */
  /*  Puzzle / mode selection                                               */
  /* ====================================================================== */

  selectPuzzle(id, { initial = false } = {}) {
    const meta = PUZZLE_MAP.get(id);
    if (!meta) return;
    if (!initial && id === this.puzzleId) {
      this.stage.resetView();
      return;
    }
    this._cancelWork();
    this._hideOverlay();
    this._hideTicker();
    this.puzzleId = id;
    this.family = meta.family;
    this.wide = false;

    this.engine = meta.make();
    this.stage.setPuzzle(this.engine);

    this.phase = 'idle';
    this.steps = 0;
    this.elapsedMs = 0;
    this.runStart = null;
    this.solvedWhilePaused = false;

    this._renderLibrary();
    this._renderStageMeta();
    this._renderControls();
    this._renderRecordsUI();
    this._updateAll();
    if (!initial) {
      this.toast(`已切换到 ${meta.name} · ${MODE_META[this.mode].label}`, 'info');
    }
  }

  setFamily(family) {
    if (!FAMILY_META[family] || family === this.family) return;
    this.family = family;
    this._renderLibrary();
  }

  setMode(mode, { initial = false } = {}) {
    if (!MODE_META[mode] || (!initial && mode === this.mode)) return;
    this._cancelWork();
    this._hideOverlay();
    this._hideTicker();
    this.mode = mode;
    this.engine.reset();
    this.phase = 'idle';
    this.steps = 0;
    this.elapsedMs = 0;
    this.runStart = null;
    this.solvedWhilePaused = false;
    this._syncModeChrome();
    this._renderRecordsUI();
    this._updateAll();
    if (!initial) {
      this.toast(
        mode === 'countdown'
          ? '已切换到计时挑战 · 先设定倒计时时长，打乱后开始计时'
          : '已切换到自由练习 · 不设时间限制，轻松还原',
        'info'
      );
    }
  }

  _syncModeChrome() {
    const isCountdown = this.mode === 'countdown';
    for (const btn of this.els.modeBtns) {
      const on = btn.dataset.mode === this.mode;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
    }
    this.els.timerCard.dataset.mode = this.mode;
    this.els.timerEyebrow.textContent = MODE_META[this.mode].eyebrow;
    this.els.countdownSettings.hidden = !isCountdown;
    // Custom input follows the active duration when the mode is shown.
    if (isCountdown) this.els.customSeconds.value = String(this.durationSec);
  }

  /* ====================================================================== */
  /*  Rendering: library, stage meta, deck                                  */
  /* ====================================================================== */

  _renderLibrary() {
    const list = PUZZLES.filter((p) => p.family === this.family);
    this.els.puzzleCount.textContent = `${list.length} / ${PUZZLES.length} 款`;
    for (const tab of this.els.familyTabs) {
      const on = tab.dataset.family === this.family;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', String(on));
    }
    this.els.puzzleList.innerHTML = list
      .map((p) => {
        const active = p.id === this.puzzleId;
        const dots = Array.from({ length: 5 }, (_, i) =>
          `<i class="diff-dot ${i < p.difficulty ? 'is-on' : ''}"></i>`
        ).join('');
        return `
          <button type="button" role="listitem" class="puzzle-item ${active ? 'is-active' : ''}"
            data-puzzle="${p.id}" style="--accent:${p.accent}" aria-pressed="${active}">
            <span class="puzzle-icon">${puzzleIcon(p)}</span>
            <span class="puzzle-info">
              <span class="puzzle-name">${p.name}</span>
              <span class="puzzle-en">${p.en}</span>
            </span>
            <span class="puzzle-right">
              <span class="puzzle-tier">${p.tier}</span>
              <span class="diff-dots" aria-label="难度 ${p.difficulty} / 5">${dots}</span>
            </span>
          </button>`;
      })
      .join('');
  }

  _renderStageMeta() {
    const meta = this.meta;
    const familyLabel = FAMILY_META[meta.family].label;
    this.els.stageFamily.textContent = `${familyLabel} · ${meta.tier}`;
    this.els.stageName.textContent = meta.name;
    this.els.stageEn.textContent = meta.en;
    this.els.chipFamily.textContent = familyLabel;
    this.els.chipTier.textContent = meta.tier;
    this.els.chipBadge.textContent = meta.badge;
    this.els.chipDifficulty.innerHTML =
      `难度 <span class="diff-dots" style="--accent:${meta.accent}">` +
      Array.from({ length: 5 }, (_, i) => `<i class="diff-dot ${i < meta.difficulty ? 'is-on' : ''}"></i>`).join('') +
      '</span>';
    this.els.stageDesc.textContent = meta.desc;
    this.els.gestureHint.textContent = this.engine.gestureHint || '拖动魔方转动 · 拖动空白处旋转视角';
    document.title = `${meta.name} · 方寸魔方工坊`;
  }

  _renderControls() {
    const showWide = !!(
      this.engine &&
      this.engine.n >= 4 &&
      !this.engine.isMirror &&
      /^[2-7]x[2-7]$/.test(this.puzzleId)
    );
    this.els.layerToggle.hidden = !showWide;
    this.els.layerButtons.forEach((b) => {
      b.classList.toggle('is-active', (b.dataset.wide === '1') === !!this.wide);
    });
    const model = this.engine.getControls({ wide: showWide && this.wide });
    let html = '';
    for (const group of model.groups) {
      if (group.layout === 'sq') html += this._renderSqGroup(group);
      else html += this._renderPairGroup(group);
    }
    this.els.controls.innerHTML = html;
    this._renderKeyHints();
    this._syncControlsLock();
  }

  _renderPairGroup(group) {
    const cards = group.actions
      .map((a) => {
        const title = a.title || a.label;
        return `
          <div class="move-card" style="--tint:${a.tint || '#ffc857'}">
            <div class="move-card-top">
              <span class="move-swatch"></span>
              <strong>${a.label}</strong>
              ${a.sub ? `<span>${a.sub}</span>` : ''}
            </div>
            <div class="move-btns">
              <button type="button" class="move-btn" data-move="${a.ccw}" title="${title} · 逆时针" aria-label="${a.label} 逆时针">↺</button>
              <button type="button" class="move-btn" data-move="${a.cw}" title="${title} · 顺时针" aria-label="${a.label} 顺时针">↻</button>
            </div>
          </div>`;
      })
      .join('');
    return `
      <section class="ctrl-group ${group.compact ? 'is-compact' : ''}">
        <div class="ctrl-group-head">
          <h4>${group.title}</h4>
          ${group.note ? `<p>${group.note}</p>` : ''}
        </div>
        <div class="pair-grid" style="--cols:${group.cols || 3}">${cards}</div>
      </section>`;
  }

  _renderSqGroup(group) {
    const layers = group.layers
      .map(
        (layer) => `
        <div class="sq-layer">
          <div class="sq-layer-title">
            <span class="move-swatch" style="--tint:${layer.tint}"></span>
            <strong>${layer.title}</strong>
          </div>
          <div class="sq-btns">
            ${layer.actions
              .map(
                (a) =>
                  `<button type="button" class="sq-btn" data-move="${a.id}" title="${a.title}" aria-label="${a.title}"><span class="glyph">${a.glyph}</span><em>${a.sub}</em></button>`
              )
              .join('')}
          </div>
        </div>`
      )
      .join('');
    const s = group.slash;
    return `
      <section class="ctrl-group sq-group">
        <div class="ctrl-group-head">
          <h4>${group.title}</h4>
          <p>${group.note}</p>
        </div>
        <div class="sq-layers">${layers}</div>
        <button type="button" class="slash-btn" data-move="${s.id}" title="${s.sub}">
          <span class="slash-key">/</span>
          <span class="slash-text"><strong>${s.sub}</strong><small>${s.hint}</small></span>
        </button>
      </section>`;
  }

  _renderKeyHints() {
    const hints = [];
    if (this.engine.dragMode === 'layers') {
      hints.push(
        `<span class="hint-group"><kbd>U</kbd><kbd>R</kbd><kbd>F</kbd><kbd>L</kbd><kbd>D</kbd><kbd>B</kbd> 顺时针</span>`,
        `<span class="hint-group"><kbd>Shift</kbd> + 字母 逆时针</span>`
      );
    } else if (this.engine.dragMode === 'vertex') {
      hints.push(
        `<span class="hint-group"><kbd>U</kbd><kbd>R</kbd><kbd>L</kbd><kbd>B</kbd> 大角层</span>`,
        `<span class="hint-group"><kbd>Shift</kbd> + 字母 逆向</span>`
      );
    } else if (this.engine.dragMode === 'sq1') {
      hints.push(`<span class="hint-group"><kbd>/</kbd> 斜切翻转</span>`);
    }
    hints.push(`<span class="hint-group"><kbd>Space</kbd> 开始 / 暂停 / 继续</span>`);
    hints.push(`<span class="hint-group">也可直接拖拽魔方或点击上方按钮</span>`);
    this.els.keyHints.innerHTML = hints.join('');
  }

  _flashMoveButton(moveId) {
    if (typeof moveId !== 'string') return;
    const buttons = this.els.controls.querySelectorAll('[data-move]');
    for (const btn of buttons) {
      if (btn.dataset.move === moveId) {
        btn.classList.add('is-flash');
        setTimeout(() => btn.classList.remove('is-flash'), 170);
        break;
      }
    }
  }

  /* ====================================================================== */
  /*  UI state sync                                                         */
  /* ====================================================================== */

  _updateAll() {
    this._updatePhaseUI();
    this._updateTimerUI();
    this._updateStatsUI();
  }

  _syncControlsLock() {
    const locked = !['idle', 'ready', 'running'].includes(this.phase);
    this.els.controls.classList.toggle('is-locked', locked);
    this.els.controls.querySelectorAll('button').forEach((b) => {
      b.disabled = locked;
    });
  }

  _updatePhaseUI() {
    const phase = this.phase;
    // Top status pill + stats state text.
    this.els.statusPill.dataset.state = phase;
    this.els.statusText.textContent = PHASE_TEXT[phase] || phase;
    this.els.statState.textContent = PHASE_TEXT[phase] || phase;
    this.els.statState.classList.toggle('is-record', false);

    // Scramble button.
    const scrambling = phase === 'scrambling';
    this.els.btnScramble.disabled = scrambling;
    this.els.btnScrambleText.textContent = scrambling ? '打乱中…' : '打乱';

    // Primary action button.
    const btn = this.els.btnPrimary;
    btn.classList.remove('is-pause', 'is-go');
    btn.disabled = false;
    if (phase === 'running') {
      btn.classList.add('is-pause');
      this.els.btnPrimaryIcon.innerHTML = UI_ICONS.pause;
      this.els.btnPrimaryText.textContent = '暂停';
    } else if (phase === 'paused') {
      btn.classList.add('is-go');
      this.els.btnPrimaryIcon.innerHTML = UI_ICONS.play;
      this.els.btnPrimaryText.textContent = '继续';
    } else if (phase === 'won' || phase === 'timeup') {
      btn.classList.add('is-go');
      this.els.btnPrimaryIcon.innerHTML = UI_ICONS.again;
      this.els.btnPrimaryText.textContent = '再来一局';
    } else if (phase === 'scrambling') {
      btn.disabled = true;
      this.els.btnPrimaryIcon.innerHTML = UI_ICONS.again;
      this.els.btnPrimaryText.textContent = '打乱中…';
    } else {
      this.els.btnPrimaryIcon.innerHTML = UI_ICONS.play;
      this.els.btnPrimaryText.textContent = '开始';
    }

    // Countdown settings lock.
    const settingsLocked = !['idle', 'ready'].includes(phase) || this.mode !== 'countdown';
    this.els.countdownSettings.classList.toggle('is-locked', settingsLocked);
    this.els.presetBtns.forEach((b) => {
      b.disabled = settingsLocked;
      b.classList.toggle('is-active', Number(b.dataset.seconds) === this.durationSec);
    });
    const customInput = this.els.customSeconds;
    customInput.disabled = settingsLocked;
    const submitBtn = this.els.customForm.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = settingsLocked;

    this._syncControlsLock();
  }

  _updateStatsUI() {
    this.els.statMoves.textContent = String(this.steps);
    if (this.record) {
      this.els.statBest.textContent = formatDuration(this.record.bestTime);
      this.els.statBest.classList.add('is-record');
    } else {
      this.els.statBest.textContent = '—';
      this.els.statBest.classList.remove('is-record');
    }
  }

  _renderRecordsUI() {
    this.record = this._readRecord();
    this._updateStatsUI();
  }

  get _displayElapsed() {
    if (this.phase === 'running' && this.runStart != null) {
      return this.elapsedMs + (performance.now() - this.runStart);
    }
    return this.elapsedMs;
  }

  _updateTimerUI() {
    const isCountdown = this.mode === 'countdown';
    const phase = this.phase;
    const elapsed = Math.min(this._displayElapsed, isCountdown ? this.durationMs : Infinity);
    let text;
    let label;
    let sub;
    let barPercent;
    let warning = false;

    if (isCountdown) {
      const remaining = Math.max(0, this.durationMs - elapsed);
      this.els.timerTag.textContent = `倒计时 ${formatClock(this.durationSec)}`;
      if (phase === 'won') {
        text = formatDuration(elapsed);
        label = '本局用时';
        sub = '在倒计时结束前完成复原';
        barPercent = Math.min(100, (elapsed / this.durationMs) * 100);
      } else {
        text = formatDuration(remaining, { ceil: true });
        barPercent = (remaining / this.durationMs) * 100;
        warning = ['running', 'paused'].includes(phase) && remaining <= 10000;
        if (phase === 'idle') {
          label = '剩余时间';
          sub = '打乱后开始，倒计时归零即结束本局';
        } else if (phase === 'scrambling') {
          label = '剩余时间';
          sub = '正在打乱魔方，稍候片刻';
        } else if (phase === 'ready') {
          label = '剩余时间';
          sub = '点击「开始」或直接拧动第一层启动倒计时';
        } else if (phase === 'running') {
          label = '剩余时间';
          sub = warning ? '时间不多了，加油！' : '倒计时进行中';
        } else if (phase === 'paused') {
          label = '剩余时间 · 已暂停';
          sub = '倒计时已冻结，点击继续恢复';
        } else if (phase === 'timeup') {
          label = '剩余时间';
          sub = '倒计时已归零，本局结束';
        } else {
          label = '剩余时间';
          sub = '';
        }
      }
    } else {
      this.els.timerTag.textContent = '自由练习 · 不限时';
      text = formatDuration(elapsed);
      barPercent = phase === 'idle' ? 0 : 100;
      if (phase === 'won') {
        label = '本局用时';
        sub = '自由练习 · 不设时间上限';
      } else if (phase === 'scrambling') {
        label = '已用时间';
        sub = '正在打乱魔方，稍候片刻';
      } else if (phase === 'ready') {
        label = '已用时间';
        sub = '点击「开始」或直接拧动第一层开始记录';
      } else if (phase === 'running') {
        label = '已用时间';
        sub = '自由练习 · 不设时间上限';
      } else if (phase === 'paused') {
        label = '已用时间 · 已暂停';
        sub = '计时已冻结，点击继续恢复';
      } else {
        label = '已用时间';
        sub = '不设时间限制，随时开始与暂停';
      }
    }

    this.els.timerDisplay.textContent = text;
    this.els.timerLabel.textContent = label;
    this.els.timerSub.textContent = sub;
    this.els.timerBar.style.width = `${Math.max(0, Math.min(100, barPercent)).toFixed(2)}%`;
    this.els.timerCard.classList.toggle('is-warning', warning);
  }

  _tick(now) {
    requestAnimationFrame(this._tick);
    if (this.phase !== 'running' || this.runStart == null) return;
    const total = this.elapsedMs + (now - this.runStart);
    if (this.mode === 'countdown' && total >= this.durationMs) {
      this._timeUp();
      return;
    }
    const ds = Math.floor(total / 100);
    const key = `${this.phase}|${this.mode}|${ds}`;
    if (key !== this._lastTimerKey) {
      this._lastTimerKey = key;
      this._updateTimerUI();
    }
  }

  /* ====================================================================== */
  /*  Timer / round state machine                                           */
  /* ====================================================================== */

  _startTimerInternal() {
    this.phase = 'running';
    this.runStart = performance.now();
    this.solvedWhilePaused = false;
    this._lastTimerKey = '';
  }

  _onPrimary() {
    switch (this.phase) {
      case 'idle':
      case 'ready':
        this._startTimerInternal();
        this._updateAll();
        break;
      case 'running':
        this._pauseTimer();
        break;
      case 'paused':
        this._resumeTimer();
        break;
      case 'won':
      case 'timeup':
        this.startScramble();
        break;
      default:
        break;
    }
  }

  _pauseTimer() {
    if (this.phase !== 'running') return;
    this.elapsedMs += performance.now() - this.runStart;
    this.runStart = null;
    this.phase = 'paused';
    this.queue = [];
    this.solvedWhilePaused = false;
    this._showPauseOverlay();
    this._updateAll();
  }

  _resumeTimer() {
    if (this.phase !== 'paused') return;
    this._hideOverlay();
    if (this.solvedWhilePaused && !this.active && this.engine.isSolved()) {
      this.phase = 'running';
      this.runStart = performance.now();
      this.solvedWhilePaused = false;
      this._win();
      return;
    }
    this.phase = 'running';
    this.runStart = performance.now();
    this.solvedWhilePaused = false;
    this._lastTimerKey = '';
    this._updateAll();
  }

  _win() {
    if (this.phase !== 'running' && this.phase !== 'paused') return;
    if (this.runStart != null) {
      this.elapsedMs += performance.now() - this.runStart;
      this.runStart = null;
    }
    const used = this.elapsedMs;
    this.phase = 'won';
    this.queue = [];
    this._hideTicker();

    const prev = this._readRecord();
    const isRecord = !prev || used < prev.bestTime - 1;
    if (isRecord) {
      this._writeRecord({ bestTime: Math.max(1, Math.round(used)), bestSteps: this.steps, at: Date.now() });
    }
    this.record = this._readRecord();
    this._updateAll();
    this._showWinOverlay(used, isRecord, prev);
    this._fireConfetti();
    if (navigator.vibrate) {
      try { navigator.vibrate([18, 40, 28]); } catch (_) { /* noop */ }
    }
  }

  _timeUp() {
    if (this.phase !== 'running') return;
    const hadActive = !!this.active;
    this.elapsedMs = this.durationMs;
    this.runStart = null;
    this.phase = 'timeup';
    this.queue = [];
    this.token += 1;
    if (this.stage.isAnimating) this.stage.cancelActiveAnimation();
    this.active = null;
    this.runStart = null;
    if (hadActive) this.steps = Math.max(0, this.steps - 1);
    this.solvedWhilePaused = false;
    this._hideTicker();
    this._updateAll();
    this._showTimeUpOverlay();
  }

  /* ====================================================================== */
  /*  Scramble / reset                                                      */
  /* ====================================================================== */

  _cancelWork() {
    this.token += 1;
    this.queue = [];
    this.active = null;
    if (this.stage.isAnimating) this.stage.cancelActiveAnimation();
  }

  startScramble() {
    if (this.phase === 'scrambling') return;
    this._hideOverlay();
    this._hideTicker();
    this._cancelWork();
    this.engine.reset();
    this.phase = 'scrambling';
    this.steps = 0;
    this.elapsedMs = 0;
    this.runStart = null;
    this.solvedWhilePaused = false;
    this._lastTimerKey = '';
    this._updateAll();

    const token = this.token;
    const seq = this.engine.getScrambleMoves(); // ends with the engine reset
    const total = seq.length;
    let i = 0;

    const step = () => {
      if (token !== this.token) return;
      if (i >= total) {
        this._finishScramble(token);
        return;
      }
      const id = seq[i++];
      const desc = this.engine.getMove(id);
      if (!desc || desc.error) {
        step();
        return;
      }
      const base = total > 40 ? 55 : total > 24 ? 64 : 76;
      const dur = id === '/' ? 150 : base;
      this.stage.animate(desc, dur, (ok) => {
        if (token !== this.token) return;
        if (!ok) return;
        step();
      });
    };
    step();
  }

  _finishScramble(token) {
    if (token !== this.token || this.phase !== 'scrambling') return;
    this.phase = 'ready';
    this.steps = 0;
    this.elapsedMs = 0;
    this.runStart = null;
    this.solvedWhilePaused = false;
    this._lastTimerKey = '';
    this._updateAll();
    this.toast(
      this.mode === 'countdown'
        ? '打乱完成 · 点击「开始」或直接拧动第一层，倒计时启动'
        : '打乱完成 · 点击「开始」或直接拧动第一层，开始记录用时',
      'ok'
    );
  }

  resetRound() {
    this._cancelWork();
    this.engine.reset();
    this.phase = 'idle';
    this.steps = 0;
    this.elapsedMs = 0;
    this.runStart = null;
    this.solvedWhilePaused = false;
    this._lastTimerKey = '';
    this._hideOverlay();
    this._hideTicker();
    this._updateAll();
    this.toast('已重置魔方与计时数据，可以重新打乱或直接开始', 'info');
  }

  applyDuration(seconds) {
    const sec = Math.round(Number(seconds));
    if (!Number.isFinite(sec) || sec < 10 || sec > 3600) {
      this.toast('请输入 10–3600 之间的自定义秒数（最长 60 分钟）', 'warn');
      return false;
    }
    if (this.mode !== 'countdown') return false;
    if (!['idle', 'ready'].includes(this.phase)) {
      this.toast('当前回合已开始，请先「重置」或结束本局后再修改倒计时时长', 'warn');
      return false;
    }
    const wasReady = this.phase === 'ready';
    this.durationSec = sec;
    this.elapsedMs = 0;
    this.runStart = null;
    this.steps = 0;
    this.solvedWhilePaused = false;
    this._lastTimerKey = '';
    this.phase = wasReady ? 'ready' : 'idle';
    this.els.customSeconds.value = String(sec);
    this._updateAll();
    this.toast(
      `倒计时时长已设为 ${formatClock(sec)}${wasReady ? '，本局计时与步数已归零，打乱状态保留' : ''}`,
      'ok'
    );
    return true;
  }

  /* ====================================================================== */
  /*  Moves                                                                 */
  /* ====================================================================== */

  _moveDuration(desc) {
    if (desc.isSlash) return 300;
    const mode = this.engine.dragMode;
    if (mode === 'vertex' || mode === 'diagonal') return 225;
    if (mode === 'face') return 250;
    if (mode === 'sq1') return 165;
    if (this.puzzleId === 'mastermorphix') return 205;
    return 185;
  }

  requestMove(move, source = 'button') {
    if (!this.engine) return;
    if (this.phase === 'scrambling') return;
    if (this.phase === 'paused') return;
    if (this.phase === 'won' || this.phase === 'timeup') {
      this.toast('本局已结束，点击「再来一局」或「打乱」开始新的挑战', 'info');
      return;
    }
    if (this.queue.length >= 14) {
      this.toast('连续输入太快啦，稍等动画完成', 'warn');
      return;
    }
    this.queue.push({ move, source, manual: true });
    if (typeof move === 'string' && source !== 'drag') this._flashMoveButton(move);
    this._pump();
  }

  _pump() {
    if (this.active) return;
    if (!['idle', 'ready', 'running'].includes(this.phase)) return;
    if (!this.queue.length) return;

    const item = this.queue.shift();
    const desc = typeof item.move === 'string' ? this.engine.getMove(item.move) : item.move;
    if (!desc || desc.error) {
      if (desc && desc.error) this._illegalMove(item.move, desc.error);
      this._pump();
      return;
    }

    if (this.phase === 'idle' || this.phase === 'ready') {
      this._startTimerInternal();
      this._updatePhaseUI();
    }
    this.steps += 1;
    this.els.statMoves.textContent = String(this.steps);
    this._showTicker(desc.label || String(item.move || '转动'));

    const token = this.token;
    this.active = { desc, item, token };
    const duration = this._moveDuration(desc);
    this.stage.animate(desc, duration, (completed) => this._onAnimDone(completed, token, item));
  }

  _onAnimDone(completed, token) {
    if (token !== this.token) return;
    this.active = null;
    if (!completed) return;
    if (this.queue.length) {
      this._pump();
      return;
    }
    if (this.phase === 'running') {
      if (this.engine.isSolved()) this._win();
    } else if (this.phase === 'paused') {
      if (this.engine.isSolved()) this.solvedWhilePaused = true;
    }
  }

  _illegalMove(move, error) {
    this.toast(error, 'warn');
    this._showTicker('✕ 斜切受阻', 'error', 1700);
    const slash = this.els.controls.querySelector('.slash-btn');
    if (slash) {
      slash.classList.remove('is-blocked');
      // Force restart of the shake animation.
      void slash.offsetWidth;
      slash.classList.add('is-blocked');
      setTimeout(() => slash.classList.remove('is-blocked'), 520);
    }
    if (navigator.vibrate) {
      try { navigator.vibrate(24); } catch (_) { /* noop */ }
    }
  }

  _showTicker(text, variant = '', timeout = 1150) {
    const el = this.els.moveTicker;
    el.textContent = text;
    el.classList.toggle('is-error', variant === 'error');
    el.classList.add('is-visible');
    clearTimeout(this._tickerTimer);
    this._tickerTimer = setTimeout(() => el.classList.remove('is-visible'), timeout);
  }

  _hideTicker() {
    clearTimeout(this._tickerTimer);
    this.els.moveTicker.classList.remove('is-visible', 'is-error');
    this.els.moveTicker.textContent = '';
  }

  /* ====================================================================== */
  /*  Overlays                                                              */
  /* ====================================================================== */

  _showOverlay(kind, html) {
    const el = this.els.overlay;
    el.hidden = false;
    el.className = `overlay overlay--${kind}`;
    el.innerHTML = html;
    this.overlayKind = kind;
  }

  _hideOverlay() {
    const el = this.els.overlay;
    if (!el) return;
    el.hidden = true;
    el.innerHTML = '';
    el.className = 'overlay';
    this.overlayKind = null;
  }

  _showPauseOverlay() {
    const desc =
      this.mode === 'countdown'
        ? `倒计时已冻结，剩余 ${formatDuration(Math.max(0, this.durationMs - this.elapsedMs), { ceil: true })}，本局步数已保留。`
        : `计时已冻结，当前已用 ${formatDuration(this.elapsedMs)}，本局步数已保留。`;
    this._showOverlay(
      'pause',
      `<div class="overlay-card is-veil">
        <div class="overlay-badge">${UI_ICONS.pauseBadge}</div>
        <span class="eyebrow">PAUSED · 已暂停</span>
        <h2>已暂停</h2>
        <p>${desc}</p>
        <div class="overlay-actions" style="margin-top:16px">
          <button type="button" class="btn primary is-go" data-overlay-action="resume">${UI_ICONS.play}<span>继续本局</span></button>
          <button type="button" class="btn ghost" data-overlay-action="reset">重置</button>
        </div>
      </div>`
    );
  }

  _showWinOverlay(used, isRecord, prevRecord) {
    const isCountdown = this.mode === 'countdown';
    const remaining = Math.max(0, this.durationMs - used);
    const best = this.record ? formatDuration(this.record.bestTime) : '—';
    const third = isCountdown
      ? `<div class="overlay-stat"><span>剩余时间</span><strong>${formatDuration(remaining, { ceil: true })}</strong></div>`
      : `<div class="overlay-stat"><span>最佳用时</span><strong>${best}</strong></div>`;
    const prevNote =
      !isRecord && prevRecord
        ? `<p style="margin-top:8px;font-size:11.5px;color:#7f8fab">最佳纪录 ${formatDuration(prevRecord.bestTime)}，继续加油</p>`
        : '';
    this._showOverlay(
      'win',
      `<div class="overlay-card">
        <div class="overlay-badge">${UI_ICONS.trophy}</div>
        <span class="eyebrow">SOLVED · 复原成功</span>
        <h2>漂亮！魔方复原成功</h2>
        <p>${
          isCountdown
            ? '在倒计时归零之前把混乱拧回了秩序，节奏刚刚好。'
            : '一气呵成！每一次转动都算数，享受这份秩序感。'
        }</p>
        ${isRecord ? '<div class="record-flag">✦ 新的最佳用时纪录</div>' : prevNote}
        <div class="overlay-stats">
          <div class="overlay-stat"><span>用时</span><strong>${formatDuration(used)}</strong></div>
          <div class="overlay-stat"><span>步数</span><strong>${this.steps}</strong></div>
          ${third}
        </div>
        <div class="overlay-actions">
          <button type="button" class="btn primary" data-overlay-action="again">${UI_ICONS.again}<span>再来一局</span></button>
          <button type="button" class="btn ghost" data-overlay-action="dismiss">查看拼图</button>
        </div>
      </div>`
    );
  }

  _showTimeUpOverlay() {
    this._showOverlay(
      'timeup',
      `<div class="overlay-card">
        <div class="overlay-badge">${UI_ICONS.hourglass}</div>
        <span class="eyebrow">TIME'S UP · 时间到</span>
        <h2>时间到，本局结束</h2>
        <p>倒计时已经归零，本次挑战到此为止。调整一下时长或换一种魔方，再来一局吧。</p>
        <div class="overlay-stats">
          <div class="overlay-stat"><span>已用时间</span><strong>${formatDuration(this.durationMs)}</strong></div>
          <div class="overlay-stat"><span>步数</span><strong>${this.steps}</strong></div>
          <div class="overlay-stat"><span>本局时长</span><strong>${formatClock(this.durationSec)}</strong></div>
        </div>
        <div class="overlay-actions">
          <button type="button" class="btn primary" data-overlay-action="again">${UI_ICONS.again}<span>再来一局</span></button>
          <button type="button" class="btn ghost" data-overlay-action="dismiss">查看拼图</button>
        </div>
      </div>`
    );
  }

  /* ====================================================================== */
  /*  Feedback: toasts & confetti                                           */
  /* ====================================================================== */

  toast(text, tone = 'info', duration = 2800) {
    const stack = this.els.toastStack;
    while (stack.children.length >= 3) stack.firstElementChild.remove();
    const el = document.createElement('div');
    el.className = `toast ${TIMER_TONES[tone] || 'info'}`;
    el.textContent = text;
    stack.appendChild(el);
    setTimeout(() => {
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 260);
    }, duration);
  }

  _fireConfetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = this.els.confetti;
    box.innerHTML = '';
    const colors = CONFETTI_COLORS;
    for (let i = 0; i < 96; i++) {
      const bit = document.createElement('i');
      bit.className = 'confetti-bit';
      const w = 6 + Math.random() * 6;
      bit.style.left = `${Math.random() * 100}%`;
      bit.style.width = `${w}px`;
      bit.style.height = `${w * (1.2 + Math.random() * 0.9)}px`;
      bit.style.background = colors[Math.floor(Math.random() * colors.length)];
      bit.style.borderRadius = Math.random() < 0.35 ? '50%' : '2px';
      bit.style.setProperty('--drift', `${(Math.random() - 0.5) * 300}px`);
      bit.style.setProperty('--spin', `${360 + Math.random() * 980}deg`);
      bit.style.setProperty('--dur', `${2.5 + Math.random() * 1.5}s`);
      bit.style.setProperty('--delay', `${Math.random() * 0.35}s`);
      box.appendChild(bit);
    }
    clearTimeout(this._confettiTimer);
    this._confettiTimer = setTimeout(() => { box.innerHTML = ''; }, 4700);
  }

  /* ====================================================================== */
  /*  Events                                                                */
  /* ====================================================================== */

  _bindEvents() {
    const e = this.els;
    e.modeBtns.forEach((b) => b.addEventListener('click', () => this.setMode(b.dataset.mode)));
    e.familyTabs.forEach((b) => b.addEventListener('click', () => this.setFamily(b.dataset.family)));

    e.puzzleList.addEventListener('click', (ev) => {
      const item = ev.target.closest('.puzzle-item');
      if (item) this.selectPuzzle(item.dataset.puzzle);
    });

    e.btnPrimary.addEventListener('click', () => this._onPrimary());
    e.btnScramble.addEventListener('click', () => this.startScramble());
    e.btnReset.addEventListener('click', () => this.resetRound());
    e.btnResetView.addEventListener('click', () => {
      this.stage.resetView();
      this.toast('视角已复位', 'info', 1500);
    });

    e.layerButtons.forEach((b) => {
      b.addEventListener('click', () => {
        const next = b.dataset.wide === '1';
        if (next === this.wide) return;
        this.wide = next;
        this._renderControls();
      });
    });

    e.controls.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-move]');
      if (!btn || btn.disabled) return;
      this.requestMove(btn.dataset.move, 'button');
    });

    e.overlay.addEventListener('click', (ev) => {
      const actionBtn = ev.target.closest('[data-overlay-action]');
      if (actionBtn) {
        const action = actionBtn.dataset.overlayAction;
        if (action === 'resume') this._resumeTimer();
        else if (action === 'reset') this.resetRound();
        else if (action === 'again') this.startScramble();
        else if (action === 'dismiss') this._hideOverlay();
        return;
      }
      if (ev.target === e.overlay && ['win', 'timeup'].includes(this.overlayKind)) {
        this._hideOverlay();
      }
    });

    e.presetBtns.forEach((b) => {
      b.addEventListener('click', () => this.applyDuration(Number(b.dataset.seconds)));
    });
    e.customForm.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const val = Number(e.customSeconds.value);
      if (this.applyDuration(val)) e.customSeconds.blur();
    });

    e.btnHelp.addEventListener('click', () => this._openHelp());
    e.btnCloseHelp.addEventListener('click', () => this._closeHelp());
    e.helpModal.addEventListener('click', (ev) => {
      if (ev.target === e.helpModal) this._closeHelp();
    });

    window.addEventListener('keydown', (ev) => this._onKeyDown(ev));
  }

  _openHelp() {
    this.els.helpModal.hidden = false;
    this.els.btnCloseHelp.focus({ preventScroll: true });
  }

  _closeHelp() {
    this.els.helpModal.hidden = true;
    this.els.btnHelp.focus({ preventScroll: true });
  }

  _onKeyDown(ev) {
    const helpOpen = !this.els.helpModal.hidden;
    if (ev.key === 'Escape') {
      if (helpOpen) {
        ev.preventDefault();
        this._closeHelp();
      }
      return;
    }
    if (helpOpen) return;

    const target = ev.target;
    const tag = target && target.tagName ? target.tagName : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (ev.code === 'Space' || ev.key === ' ') {
      ev.preventDefault();
      if (!ev.repeat) this._onPrimary();
      return;
    }
    if (ev.ctrlKey || ev.metaKey || ev.altKey || !this.engine) return;

    const mode = this.engine.dragMode;
    if (mode === 'sq1') {
      if (ev.code === 'Slash' || ev.key === '/') {
        ev.preventDefault();
        if (!ev.repeat) this.requestMove('/', 'key');
      }
      return;
    }
    if (mode === 'layers') {
      const m = /^Key([UDLRFB])$/.exec(ev.code);
      if (m) {
        ev.preventDefault();
        this.requestMove(`${m[1]}${ev.shiftKey ? "'" : ''}`, 'key');
      }
      return;
    }
    if (mode === 'vertex') {
      const m = /^Key([URLB])$/.exec(ev.code);
      if (m) {
        ev.preventDefault();
        this.requestMove(`${m[1]}${ev.shiftKey ? "'" : ''}`, 'key');
      }
    }
  }
}
