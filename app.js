import { DuelScene } from './scene.js';
import { DuelInput } from './input.js';
import { CombatEngine, DIFFICULTY_LEVELS } from './combat.js';
import { SoundEngine } from './audio.js';
import { getUpgradeById } from './upgrades.js';
import { renderRunScroll, SEAL_CATALOG, getVictorySeals } from './scroll.js';
import { ReplayRecorder, ReplayPlayer } from './replay.js';
import { XRInputManager } from './xr-input.js';
import { XRUiManager } from './xr-ui.js';

const shellEl = document.getElementById('game-shell');
const sceneCanvas = document.getElementById('scene-canvas');
const fxCanvas = document.getElementById('fx-canvas');
const fxCtx = fxCanvas.getContext('2d');

const vignetteEl = document.getElementById('hit-vignette');
const bleedVignetteEl = document.getElementById('bleed-vignette');
const hudTop = document.getElementById('hud-top');
const hudPlayer = document.getElementById('hud-player');
const footworkZone = document.getElementById('footwork-zone');

const killCountEl = document.getElementById('kill-count');
const waveCountEl = document.getElementById('wave-count');
const bossVitalsEl = document.getElementById('boss-vitals');
const buildGlyphsEl = document.getElementById('build-glyphs');
const offerOverlay = document.getElementById('offer-overlay');
const offerHeadEl = document.getElementById('offer-head');
const offerCardsEl = document.getElementById('offer-cards');
const btnOfferPass = document.getElementById('btn-offer-pass');
const passBtnMain = document.getElementById('pass-btn-main');
const passBtnSub = document.getElementById('pass-btn-sub');
const staminaFillEl = document.getElementById('stamina-fill');
const staminaFatigueEl = document.getElementById('stamina-fatigue');
const staminaBleedEl = document.getElementById('stamina-bleed');
const installOverlay = document.getElementById('install-overlay');
const updateBanner = document.getElementById('update-banner');
const btnUpdateReload = document.getElementById('btn-update-reload');

const calloutLayer = document.getElementById('callout-layer');
const calloutJp = document.getElementById('callout-jp');
const quoteLayer = document.getElementById('quote-layer');
const quoteText = document.getElementById('quote-text');

const FIVE_RINGS_QUOTES = [
  'Perceive that which cannot be seen with the eye.',
  'In battle, if you make your opponent flinch, you have already won.',
  'There is timing in the whole life of the warrior.',
  'Do not let the enemy see your spirit.',
  'Do not think dishonestly. The Way is in training.',
  'From one thing, know ten thousand things.',
  'Step by step walk the thousand-mile road.',
  'Control your anger. If you hold anger toward others, they have control over you.',
  'You can only fight the way you practice.',
  'Do not have a favorite weapon. To become over-familiar with one weapon is as much a fault as not knowing it sufficiently.',
  'Think lightly of yourself and deeply of the world.',
  'When you cut, cut with your whole body, not merely the arm.',
  'There is no one Way to salvation; there is more than one path to the top of the mountain.',
  'In the Void is virtue, and no evil.',
  'Fixation is the way to death. Fluidity is the way to life.',
  'Today is victory over yourself of yesterday.',
  'Make your combat stance your everyday stance, and your everyday stance your combat stance.',
  'To win any battle, you must fight as if you are already dead.',
  'Do nothing which is of no use.',
  'When you have attained the Way of strategy, there will not be one thing you cannot see.'
];

let lastQuoteIdx = -1;
let quoteTimer = null;

function showFiveRingsQuote() {
  if (!quoteLayer || !quoteText) return;
  let idx = Math.floor(Math.random() * FIVE_RINGS_QUOTES.length);
  if (idx === lastQuoteIdx) idx = (idx + 1) % FIVE_RINGS_QUOTES.length;
  lastQuoteIdx = idx;

  clearTimeout(quoteTimer);
  quoteText.textContent = `“${FIVE_RINGS_QUOTES[idx]}”`;
  quoteLayer.classList.add('show');
  quoteTimer = setTimeout(() => quoteLayer.classList.remove('show'), 2900);
}

const menuOverlay = document.getElementById('menu-overlay');
const resultOverlay = document.getElementById('result-overlay');
const victoryOverlay = document.getElementById('victory-overlay');
const scrollOverlay = document.getElementById('scroll-overlay');
const scrollPreviewEl = document.getElementById('scroll-preview');
const replayOverlay = document.getElementById('replay-overlay');
const replayBadgeEl = document.getElementById('replay-badge');
const replayProgressEl = document.getElementById('replay-progress');
const btnReplayToggle = document.getElementById('btn-replay-toggle');
const btnReplayCam = document.getElementById('btn-replay-cam');
const btnReplayRecord = document.getElementById('btn-replay-record');
const btnReplayClip = document.getElementById('btn-replay-clip');
const btnReplayClose = document.getElementById('btn-replay-close');
const btnResultReplay = document.getElementById('btn-result-replay');
const btnVictoryReplay = document.getElementById('btn-victory-replay');
const resultWaveSub = document.getElementById('result-wave-sub');
const statKills = document.getElementById('stat-kills');
const statParries = document.getElementById('stat-parries');
const statTime = document.getElementById('stat-time');
const vicKills = document.getElementById('vic-kills');
const vicParries = document.getElementById('vic-parries');
const vicTime = document.getElementById('vic-time');
const recKillsEl = document.getElementById('rec-kills');
const recParriesEl = document.getElementById('rec-parries');
const recTimeEl = document.getElementById('rec-time');
const btnMute = document.getElementById('btn-mute');
const btnFullscreen = document.getElementById('btn-fullscreen');
const btnStart = document.getElementById('btn-start');
const btnPauseMenu = document.getElementById('btn-pause-menu');
const btnResultMenu = document.getElementById('btn-result-menu');
const btnVictoryMenu = document.getElementById('btn-victory-menu');
const modeToggleEl = document.querySelector('.mode-toggle');
const btnModeSolo = document.getElementById('btn-mode-solo');
const btnModeDuo = document.getElementById('btn-mode-duo');
const diffToggleEl = document.getElementById('diff-toggle');
const diffOptBtns = Array.from(document.querySelectorAll('.diff-opt'));
const btnArmorMod = document.getElementById('btn-armor-mod');
const armorModPillEl = document.getElementById('armor-mod-pill');
const btnSeals = document.getElementById('btn-seals');
const sealsMenuCountEl = document.getElementById('seals-menu-count');
const sealsOverlay = document.getElementById('seals-overlay');
const sealsSummaryEl = document.getElementById('seals-summary');
const sealsGridEl = document.getElementById('seals-grid');
const btnSealsClose = document.getElementById('btn-seals-close');
let duelPausedInMenu = false;

const RECORDS_KEY = 'tsuba_records_v1';
const SEALS_KEY = 'tsuba_seals_v1';
const DIFF_KEY = 'tsuba_diff_v1';
const ARMOR_KEY = 'tsuba_armor_v1';
let recordedSealsThisRun = new Set();

function loadSealHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SEALS_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
}

function saveSealHistory(hist) {
  try {
    localStorage.setItem(SEALS_KEY, JSON.stringify(hist));
  } catch (_) {}
}

function updateSealsMenuCounter() {
  const hist = loadSealHistory();
  let unlocked = 0;
  for (const s of SEAL_CATALOG) {
    if ((hist[s.id]?.count || 0) > 0) unlocked++;
  }
  if (sealsMenuCountEl) {
    sealsMenuCountEl.textContent = `${unlocked} / ${SEAL_CATALOG.length}`;
  }
}

function recordEarnedSeals() {
  const earned = getVictorySeals(combat);
  if (!earned.length) return;
  const hist = loadSealHistory();
  let changed = false;
  const now = Date.now();
  for (const s of earned) {
    if (recordedSealsThisRun.has(s.id)) continue;
    recordedSealsThisRun.add(s.id);
    const prev = hist[s.id];
    const nextRec = {
      count: (prev?.count || 0) + 1,
      firstAt: prev?.firstAt || now,
      lastAt: now
    };
    if (prev?.armoredCount) nextRec.armoredCount = prev.armoredCount;
    if (prev?.tiers) nextRec.tiers = { ...prev.tiers };
    if (s.armoredMod) {
      nextRec.armoredCount = (nextRec.armoredCount || 0) + 1;
    }
    if (s.id === 'shura' && s.armoredTier) {
      nextRec.tiers = { ...(nextRec.tiers || {}), [s.armoredTier]: ((nextRec.tiers?.[s.armoredTier]) || 0) + 1 };
    }
    hist[s.id] = nextRec;
    changed = true;

    // Master+Plate & Kensei+Plate also advance the Shura Armored Conqueror vault seal + its tier pips!
    if (s.armoredMod && s.id !== 'shura' && !recordedSealsThisRun.has('shura')) {
      recordedSealsThisRun.add('shura');
      const sp = hist.shura;
      const tierKey = s.armoredTier || s.id;
      hist.shura = {
        count: (sp?.count || 0) + 1,
        armoredCount: (sp?.armoredCount || 0) + 1,
        tiers: { ...(sp?.tiers || {}), [tierKey]: ((sp?.tiers?.[tierKey]) || 0) + 1 },
        firstAt: sp?.firstAt || now,
        lastAt: now
      };
    }
  }
  if (changed) {
    saveSealHistory(hist);
    updateSealsMenuCounter();
  }
}

function renderSealsVault() {
  if (!sealsGridEl) return;
  const hist = loadSealHistory();
  let unlocked = 0;
  let totalStamps = 0;
  sealsGridEl.innerHTML = '';

  for (const seal of SEAL_CATALOG) {
    const rec = hist[seal.id];
    const count = rec?.count || 0;
    const armoredCount = rec?.armoredCount || 0;
    const isUnlocked = count > 0;
    if (isUnlocked) {
      unlocked++;
      totalStamps += count;
    }

    const tile = document.createElement('div');
    tile.className = `seal-tile ${isUnlocked ? 'unlocked' : 'locked'}`;

    const chars = Array.from(seal.kanji || '');
    const kanjiHtml = chars.map((ch) => `<span>${ch}</span>`).join('');
    const badgeHtml = isUnlocked ? `<span class="seal-count-badge">×${count}</span>` : '';
    const hasArmorMod = isUnlocked && (armoredCount > 0 || seal.isPlateMastery);
    const armorBadgeHtml = (!seal.isPlateMastery && armoredCount > 0)
      ? `<span class="seal-armor-badge">鎧×${armoredCount}</span>`
      : '';
    const crestHtml = hasArmorMod ? '<span class="seal-armor-crest">鎧</span>' : '';
    const stampClasses = `seal-stamp shape-${seal.shape}${seal.inverted && isUnlocked ? ' inverted' : ''}${hasArmorMod ? ' armored-mod' : ''}`;

    let tierPipsHtml = '';
    if (seal.isPlateMastery) {
      const tiers = rec?.tiers || {};
      const pipDefs = [
        { k: 'normal', kanji: '浪', title: 'Ronin + Plate' },
        { k: 'master', kanji: '達', title: 'Master + Plate' },
        { k: 'kensei', kanji: '剣', title: 'Kensei + Plate' }
      ];
      tierPipsHtml = `<div class="seal-tier-pips">${pipDefs.map((d) =>
        `<span class="seal-tier-pip${(tiers[d.k] || 0) > 0 ? ' lit' : ''}" title="${d.title}">${d.kanji}</span>`
      ).join('')}</div>`;
    }

    tile.innerHTML = `
      ${armorBadgeHtml}
      ${badgeHtml}
      <div class="${stampClasses}" style="--seal-color:${seal.color}">${kanjiHtml}${crestHtml}</div>
      <div class="seal-name">${seal.label}</div>
      <div class="seal-hint">${seal.hint}</div>
      ${tierPipsHtml}
    `;
    sealsGridEl.appendChild(tile);
  }

  if (sealsSummaryEl) {
    sealsSummaryEl.textContent = `${unlocked} / ${SEAL_CATALOG.length} UNLOCKED · ${totalStamps} STAMPS`;
  }
  updateSealsMenuCounter();
}

function openSealsVault() {
  renderSealsVault();
  if (sealsOverlay) sealsOverlay.classList.remove('hidden');
}

function closeSealsVault() {
  if (sealsOverlay) sealsOverlay.classList.add('hidden');
}

function loadRecords() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECORDS_KEY) || '{}');
    return {
      kills: Array.isArray(parsed.kills) ? parsed.kills : [],
      parries: Array.isArray(parsed.parries) ? parsed.parries : [],
      time: Array.isArray(parsed.time) ? parsed.time : []
    };
  } catch (_) {
    return { kills: [], parries: [], time: [] };
  }
}

function saveAndRenderRecords(run) {
  const rec = loadRecords();
  const insertTop3 = (list, key) => {
    const next = [...list, run].sort((a, b) => b[key] - a[key]).slice(0, 3);
    return next;
  };
  rec.kills = insertTop3(rec.kills, 'kills');
  rec.parries = insertTop3(rec.parries, 'parries');
  rec.time = insertTop3(rec.time, 'time');
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(rec));
  } catch (_) {}

  const renderCol = (el, list, fmt) => {
    if (!el) return;
    el.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const li = document.createElement('li');
      const item = list[i];
      if (item) {
        if (item.id === run.id) li.classList.add('current');
        li.innerHTML = `<span>#${i + 1}</span><strong>${fmt(item)}</strong>`;
      } else {
        li.innerHTML = `<span>#${i + 1}</span><strong>—</strong>`;
      }
      el.appendChild(li);
    }
  };

  renderCol(recKillsEl, rec.kills, (r) => `${r.kills}`);
  renderCol(recParriesEl, rec.parries, (r) => `${r.parries}`);
  renderCol(recTimeEl, rec.time, (r) => `${r.time.toFixed(1)}s`);
}

let calloutTimer = null;
let clashFlashes = [];
let vignetteTimer = null;

const sound = new SoundEngine();
const scene = new DuelScene(sceneCanvas);
const replayRecorder = new ReplayRecorder();

function resizeFx() {
  const maxDpr = scene.isMobile ? 1.5 : 2;
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  fxCanvas.width = Math.floor(window.innerWidth * dpr);
  fxCanvas.height = Math.floor(window.innerHeight * dpr);
  fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resizeFx();
window.addEventListener('resize', resizeFx);

function vibrate(pattern) {
  if (navigator.vibrate) {
    try { navigator.vibrate(pattern); } catch (_) {}
  }
}

function showCallout(jp, tone = 'gold') {
  clearTimeout(calloutTimer);
  calloutJp.textContent = jp;
  if (tone === 'red') calloutJp.style.color = '#ff6b57';
  else if (tone === 'subtle') calloutJp.style.color = '#d8dee8';
  else calloutJp.style.color = '#eab962';
  calloutLayer.classList.add('show');
  calloutTimer = setTimeout(() => calloutLayer.classList.remove('show'), 560);
}

function flashVignette(type = 'hit') {
  clearTimeout(vignetteTimer);
  vignetteEl.classList.toggle('parry', type === 'parry');
  vignetteEl.style.opacity = type === 'parry' ? '0.62' : '0.9';
  vignetteTimer = setTimeout(() => {
    vignetteEl.style.opacity = '0';
  }, type === 'parry' ? 130 : 210);
}

function addClashFlash(x, y, size = 76, color = '#fff2c2') {
  clashFlashes.push({ x, y, size, color, life: 0.22, maxLife: 0.22 });
}

const combat = new CombatEngine({
  onPlayerSwing(power) {
    sound.playWhoosh(power, false);
  },
  onEnemySwing() {
    sound.playWhoosh(1.05, true);
  },
  onEnemyGlint() {
    sound.playGlint();
  },
  onFlowState(streak) {
    sound.playGlint();
    vibrate([16, 22, 16]);
    replayRecorder.recordEvent(combat, { type: 'flow', streak: streak || 3 });
  },
  onDash() {
    sound.playDash();
    vibrate(14);
    replayRecorder.recordEvent(combat, { type: 'dash' });
    if (scene.isXRPresenting()) xrInput.pulsePreset('dash');
  },
  onPivot() {
    sound.playStep(0.75);
    vibrate(10);
  },
  onStep(intensity) {
    sound.playStep(intensity);
  },
  onParry(quality, clashPoint = null, enemy = null) {
    const isPerfect = quality === 'perfect' || quality === true;
    const isHeavy = quality === 'heavy';
    const isGlance = quality === 'glance';
    sound.playParry(quality);
    const pt = clashPoint || scene.getClashPoint(combat);
    replayRecorder.recordEvent(combat, { type: 'parry', quality, x: pt.x, y: pt.y, z: pt.z });
    scene.sparks.burst(pt, isPerfect ? 46 : isHeavy ? 32 : 20, isPerfect ? 'parry' : 'block');
    if (scene.isXRPresenting()) {
      scene.triggerXRSwordRecoil(isHeavy ? 0.40 : isPerfect ? 0.24 : 0.32, enemy);
      xrInput.pulsePreset(isPerfect ? 'parry-perfect' : isHeavy ? 'parry-heavy' : isGlance ? 'parry-glance' : 'deflect');
      return;
    }
    addClashFlash(
      window.innerWidth * 0.5,
      window.innerHeight * 0.42,
      isPerfect ? 104 : isHeavy ? 82 : 58,
      isPerfect ? '#fff5cc' : isHeavy ? '#ff8e5c' : '#ffba66'
    );
    if (isPerfect) {
      flashVignette('parry');
      vibrate(26);
    } else if (isHeavy) {
      vibrate([22, 16, 22]);
    } else {
      vibrate(14);
    }
  },
  onNextWarrior(archetype, enemy) {
    scene.setEnemyArchetype(archetype, Boolean(enemy && enemy.isBoss));
    scene.clearEnemyScars();
    sound.playGlint();
  },
  onWaveStart(wave, waveDef) {
    if (waveCountEl) waveCountEl.textContent = String(wave);
    if (wave > 1) {
      sound.playTaiko();
    }
    if (waveDef && waveDef.isBoss) {
      showCallout(waveDef.kanji || '達人', 'red');
      vibrate([24, 24, 34]);
    } else if (waveDef && waveDef.kanji && wave > 1) {
      showCallout(waveDef.kanji, 'gold');
    }
  },
  onKunaiThrow() {
    sound.playGlint();
    sound.playWhoosh(0.85, true);
  },
  onKunaiDeflect(x, y, z) {
    sound.playParry('glance');
    scene.sparks.burst({ x, y, z }, 26, 'parry');
    if (scene.isXRPresenting()) {
      xrInput.pulsePreset('kunai');
      return;
    }
    addClashFlash(window.innerWidth * 0.5, window.innerHeight * 0.44, 72, '#fff5cc');
    flashVignette('parry');
    vibrate(18);
  },
  onEnemyHit(isLethal, x, z, dirX, dirZ, slashAngle = 0.5, isBossVitalBreak = false, enemyId = null, hitPoint = null, isPerfectCut = false) {
    sound.playEnemyCut(Boolean(isLethal), Boolean(isBossVitalBreak));
    const pt = hitPoint || scene.getClashPoint(combat);
    replayRecorder.recordEvent(combat, {
      type: 'cut',
      lethal: Boolean(isLethal),
      vitalBreak: Boolean(isBossVitalBreak),
      perfect: Boolean(isPerfectCut),
      x, z, dirX, dirZ, slashAngle, enemyId,
      ptX: pt.x, ptY: pt.y, ptZ: pt.z
    });
    scene.sparks.burst(pt, isLethal ? 32 : isBossVitalBreak ? 22 : 9, 'blood', { x: dirX, z: dirZ });
    scene.addBloodSplatter(x, z, dirX, dirZ, isLethal ? 1.25 : isBossVitalBreak ? 0.95 : 0.42);
    if (isLethal) {
      const yaw = Math.atan2(combat.player.x - x, combat.player.z - z);
      scene.spawnSlicedMantle(x, z, yaw, slashAngle, enemyId);
      if (scene.isXRPresenting()) {
        xrInput.pulsePreset('cut-lethal');
      } else {
        addClashFlash(window.innerWidth * 0.5, window.innerHeight * 0.42, 110, '#ff9d7a');
        vibrate([26, 18, 30]);
        showFiveRingsQuote();
      }
    } else if (isBossVitalBreak) {
      scene.addGlanceScar(slashAngle, true, enemyId);
      if (scene.isXRPresenting()) {
        xrInput.pulsePreset('cut-lethal');
      } else {
        addClashFlash(window.innerWidth * 0.5, window.innerHeight * 0.42, 92, '#ffd68a');
        vibrate([24, 14, 24]);
      }
    } else {
      scene.addGlanceScar(slashAngle, false, enemyId);
      if (scene.isXRPresenting()) {
        xrInput.pulsePreset('cut-glance');
      } else {
        vibrate(16);
      }
    }
  },
  onArmorHit(target, zoneId, kind, hpLeft, maxHp, hitPoint = null) {
    const isShatter = kind === 'shatter';
    const isBoss = Boolean(target?.isBoss);
    sound.playArmorCrack(isShatter);
    scene.spawnArmorHit(target?.id ?? 0, zoneId, kind, isBoss, hitPoint);
    replayRecorder.recordEvent(combat, {
      type: 'armorHit',
      enemyId: target?.id ?? 0,
      zoneId,
      kind,
      isBoss,
      x: target?.x ?? 0,
      z: target?.z ?? 0
    });
    if (scene.isXRPresenting()) {
      xrInput.pulsePreset(isShatter ? 'parry-perfect' : 'cut-glance');
      return;
    }
    const proj = target?._armorScreen?.[zoneId];
    const fx = (proj && proj.valid) ? proj.x : window.innerWidth * 0.5;
    const fy = (proj && proj.valid) ? proj.y : window.innerHeight * 0.44;
    debugLastArmorHit = { zoneId, kind, t: performance.now() };
    addClashFlash(fx, fy, isShatter ? 115 : 64, isBoss ? '#ffda7a' : '#8ef2ff');
    vibrate(isShatter ? [28, 16, 34] : 18);
  },
  onOfferChoices(cards, clearedWave) {
    if (scene.isXRPresenting()) {
      const tired = (combat.player.fatigue || 0) >= 2;
      xrUi.showOffer(cards, clearedWave, tired);
    } else {
      showOfferOverlay(cards, clearedWave);
    }
  },
  onBuildChange(build, upgrade) {
    if (upgrade && upgrade.slot === 'blade' && upgrade.bladeId) {
      scene.setPlayerBlade(upgrade.bladeId);
    }
    renderBuildGlyphs(build);
  },
  onVictory() {
    sound.playTaiko();
    recordEarnedSeals();
    if (scene.isXRPresenting()) {
      xrUi.showEndSlate(combat, true);
    } else {
      showVictory();
    }
    input.setEnabled(false);
  },
  onPlayerHit(x, z, dirX, dirZ) {
    const fatal = combat.player.maxStamina <= 0;
    if (fatal) {
      sound.playDeath();
    } else {
      sound.playPlayerWound();
    }
    replayRecorder.recordEvent(combat, { type: 'playerHit', x, z, dirX, dirZ, fatal });
    scene.addBloodSplatter(x, z, dirX, dirZ, 0.95);
    if (scene.isXRPresenting()) {
      xrUi.flashHit();
      xrInput.pulsePreset('player-hit');
      return;
    }
    flashVignette('hit');
    vibrate([45, 25, 45]);
  },
  onCallout(jp, tone) {
    if (scene.isXRPresenting()) {
      xrUi.showCallout(jp, tone);
    } else {
      showCallout(jp, tone);
    }
  },
  onDuelEnd() {
    sound.playTaiko();
    recordEarnedSeals();
    if (scene.isXRPresenting()) {
      xrUi.showEndSlate(combat, false);
    } else {
      showResult();
    }
    input.setEnabled(false);
  }
});

// WebXR 6DoF Input & Diegetic 3D UI (idle & zero-cost unless in immersive-vr session)
let activeXrSession = null;
let pendingExitToScroll = false;

const xrInput = new XRInputManager(scene, combat, {
  onSwingWhoosh(power) {
    sound.playWhoosh(power, false);
  }
});
const xrUi = new XRUiManager(scene, {
  onSelectOffer(cardId) {
    sound.playGlint();
    combat.applyUpgrade(cardId);
  },
  onPassOffer() {
    combat.skipUpgrade();
  },
  onRematch() {
    startXRDuel();
  },
  onEndless() {
    combat.continueEndless();
    sound.playTaiko();
  },
  onExitToScroll() {
    pendingExitToScroll = true;
    activeXrSession?.end().catch(() => {});
  }
});
scene.xrInput = xrInput;
scene.xrUi = xrUi;

const input = new DuelInput(shellEl, {
  onSlash(slash) {
    combat.playerSlash(slash);
  },
  onThrust(pos) {
    combat.playerThrust(pos);
  },
  onDash(sx, fy) {
    combat.playerDash(sx, fy);
  },
  onPivot() {
    combat.playerPivot();
  }
});

const BLADE_SEAL_META = {
  nodachi: { seal: '野', kind: 'overloaded' },
  wakizashi: { seal: '脇', kind: 'blade' },
  niten: { seal: '二', kind: 'blade' },
  muramasa: { seal: '呪', kind: 'overloaded' },
  bokken: { seal: '木', kind: 'blade' }
};

function renderBuildGlyphs(build) {
  if (!buildGlyphsEl) return;
  buildGlyphsEl.innerHTML = '';
  const items = [];
  if (build && build.blade && build.blade !== 'katana' && BLADE_SEAL_META[build.blade]) {
    items.push(BLADE_SEAL_META[build.blade]);
  }
  if (build && Array.isArray(build.passives)) {
    for (const id of build.passives) {
      const up = getUpgradeById(id);
      if (up) items.push({ seal: up.kanji.charAt(0), kind: up.kind });
    }
  }
  buildGlyphsEl.classList.toggle('hidden', items.length === 0);
  for (const it of items) {
    const el = document.createElement('span');
    el.className = `build-seal ${it.kind || ''}`.trim();
    el.textContent = it.seal;
    buildGlyphsEl.appendChild(el);
  }
}

function showOfferOverlay(cards, clearedWave) {
  if (!offerOverlay || !offerCardsEl) return;
  input.setEnabled(false);
  if (offerHeadEl) offerHeadEl.textContent = `波 ${clearedWave} · 選`;
  offerCardsEl.innerHTML = '';

  for (const card of cards) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ofuda-card ${card.kind || ''}`.trim();

    const whatHtml = card.what ? `<div class="ofuda-what">· ${card.what}</div>` : '';
    const prosHtml = (card.pros || []).map((t) => `<div class="ofuda-pro">+ ${t}</div>`).join('');
    const consHtml = (card.cons || []).map((t) => `<div class="ofuda-con">− ${t}</div>`).join('');

    btn.innerHTML = `
      <div class="ofuda-seal">${card.seal || '印'}</div>
      <div class="ofuda-kanji">${card.kanji}</div>
      <div class="ofuda-name">${card.name}</div>
      <div class="ofuda-rule"></div>
      <div class="ofuda-lines">${whatHtml}${prosHtml}${consHtml}</div>
    `;

    btn.addEventListener('click', () => {
      offerOverlay.classList.add('hidden');
      sound.playGlint();
      vibrate(18);
      combat.applyUpgrade(card.id);
      input.setEnabled(true);
    });
    offerCardsEl.appendChild(btn);
  }

  if (passBtnMain && passBtnSub) {
    const tired = (combat.player.fatigue || 0) >= 2;
    passBtnMain.textContent = tired ? 'REST · 息' : 'PASS · 退';
    passBtnSub.textContent = tired ? 'Clear tiredness' : 'Keep current stance';
  }
  offerOverlay.classList.remove('hidden');
}

btnOfferPass?.addEventListener('click', () => {
  if (offerOverlay) offerOverlay.classList.add('hidden');
  combat.skipUpgrade();
  input.setEnabled(true);
});

function isFullscreenActive() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

function requestDesktopFullscreen() {
  if (scene.isMobile || isFullscreenActive()) return;
  const target = shellEl || document.documentElement;
  const req = target.requestFullscreen || target.webkitRequestFullscreen || document.documentElement.requestFullscreen;
  if (!req) return;
  try {
    const res = req.call(target);
    if (res && typeof res.catch === 'function') res.catch(() => {});
  } catch (_) {}
}

function toggleDesktopFullscreen() {
  if (isFullscreenActive()) {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) {
      try {
        const res = exit.call(document);
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (_) {}
    }
  } else {
    requestDesktopFullscreen();
  }
}

let wasFullscreen = false;
function handleFullscreenChange() {
  const nowFs = isFullscreenActive();
  scene.resize();
  resizeFx();
  // If desktop player exits fullscreen via Esc mid-duel, pause cleanly so they don't eat a free hit
  if (wasFullscreen && !nowFs && combat.active && !combat.paused && !combat.finished && !combat.victoryTriggered) {
    showMenu();
  }
  wasFullscreen = nowFs;
}
document.addEventListener('fullscreenchange', handleFullscreenChange);
document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

function startDuel() {
  sound.unlock();
  requestDesktopFullscreen();
  duelPausedInMenu = false;
  if (btnStart) btnStart.textContent = 'DRAW';
  if (btnPauseMenu) btnPauseMenu.classList.add('hidden');
  if (modeToggleEl) modeToggleEl.classList.remove('hidden');
  if (diffToggleEl) diffToggleEl.classList.remove('hidden');
  if (btnArmorMod) btnArmorMod.classList.remove('hidden');
  if (btnSeals) btnSeals.classList.remove('hidden');

  recordedSealsThisRun = new Set();
  combat.reset();
  replayRecorder.reset();
  scene.setPlayerBlade(combat.player.build.blade || 'katana');
  scene.setOpponentStyle({ armorColor: 0x20293d, accentColor: 0xd4a44a }, combat.enemy.archetype, combat.enemy.isBoss);
  renderBuildGlyphs(combat.player.build);

  killCountEl.textContent = '0';
  if (waveCountEl) waveCountEl.textContent = '1';
  updateHud();

  menuOverlay.classList.add('hidden');
  resultOverlay.classList.add('hidden');
  if (victoryOverlay) victoryOverlay.classList.add('hidden');
  if (offerOverlay) offerOverlay.classList.add('hidden');
  if (scrollOverlay) scrollOverlay.classList.add('hidden');
  hudTop.classList.remove('hidden');
  hudPlayer.classList.remove('hidden');
  footworkZone.classList.remove('hidden');

  combat.start();
  input.setEnabled(true);
  sound.playTaiko();
}

function resumeDuel() {
  requestDesktopFullscreen();
  duelPausedInMenu = false;
  if (btnStart) btnStart.textContent = 'DRAW';
  if (btnPauseMenu) btnPauseMenu.classList.add('hidden');
  if (modeToggleEl) modeToggleEl.classList.remove('hidden');
  if (diffToggleEl) diffToggleEl.classList.remove('hidden');
  if (btnArmorMod) btnArmorMod.classList.remove('hidden');
  if (btnSeals) btnSeals.classList.remove('hidden');

  menuOverlay.classList.add('hidden');
  hudTop.classList.remove('hidden');
  hudPlayer.classList.remove('hidden');
  footworkZone.classList.remove('hidden');
  renderBuildGlyphs(combat.player.build);

  if (combat.pendingOffer && offerOverlay) {
    offerOverlay.classList.remove('hidden');
  } else {
    combat.paused = false;
    input.setEnabled(true);
  }
}

function showMenu() {
  const canPause = Boolean(combat.active && !combat.finished && !combat.victoryTriggered);
  if (canPause) {
    duelPausedInMenu = true;
    combat.paused = true;
    if (btnStart) btnStart.textContent = 'RESUME';
    if (btnPauseMenu) btnPauseMenu.classList.remove('hidden');
    if (modeToggleEl) modeToggleEl.classList.add('hidden');
    if (diffToggleEl) diffToggleEl.classList.add('hidden');
    if (btnArmorMod) btnArmorMod.classList.add('hidden');
    if (btnSeals) btnSeals.classList.add('hidden');
  } else {
    duelPausedInMenu = false;
    combat.active = false;
    if (btnStart) btnStart.textContent = 'DRAW';
    if (btnPauseMenu) btnPauseMenu.classList.add('hidden');
    if (modeToggleEl) modeToggleEl.classList.remove('hidden');
    if (diffToggleEl) diffToggleEl.classList.remove('hidden');
    if (btnArmorMod) btnArmorMod.classList.remove('hidden');
    if (btnSeals) btnSeals.classList.remove('hidden');
    updateSealsMenuCounter();
    syncModeToggleUi();
  }

  input.setEnabled(false);
  menuOverlay.classList.remove('hidden');
  resultOverlay.classList.add('hidden');
  if (victoryOverlay) victoryOverlay.classList.add('hidden');
  if (offerOverlay) offerOverlay.classList.add('hidden');
  if (scrollOverlay) scrollOverlay.classList.add('hidden');
  if (sealsOverlay) sealsOverlay.classList.add('hidden');
  if (buildGlyphsEl) buildGlyphsEl.classList.add('hidden');
  hudTop.classList.add('hidden');
  hudPlayer.classList.add('hidden');
  footworkZone.classList.add('hidden');
}

function showVictory() {
  if (!victoryOverlay) return;
  recordEarnedSeals();
  const diffSpec = DIFFICULTY_LEVELS[combat.difficulty] || DIFFICULTY_LEVELS.normal;
  const vicSub = victoryOverlay.querySelector('.wave-sub');
  if (vicSub) {
    const tierSuffix = (combat.difficulty && combat.difficulty !== 'normal')
      ? `${diffSpec.label}${combat.armorMode ? ' + 鎧' : ''}`
      : (combat.armorMode ? 'Ronin + 鎧' : '');
    vicSub.textContent = tierSuffix
      ? `Wave 10 · Kensei Felled · ${tierSuffix}`
      : 'Wave 10 · Kensei Felled';
  }
  if (vicKills) vicKills.textContent = String(combat.kills);
  if (vicParries) vicParries.textContent = String(combat.stats.parries);
  if (vicTime) vicTime.textContent = `${combat.elapsed.toFixed(1)}s`;
  if (btnVictoryReplay) btnVictoryReplay.classList.toggle('hidden', !replayRecorder.hasHighlight());
  victoryOverlay.classList.remove('hidden');
}

function continueEndless() {
  requestDesktopFullscreen();
  if (victoryOverlay) victoryOverlay.classList.add('hidden');
  combat.continueEndless();
  input.setEnabled(true);
  sound.playTaiko();
}

function showResult() {
  recordEarnedSeals();
  const run = {
    id: Date.now() + Math.random(),
    kills: combat.kills,
    parries: combat.stats.parries,
    time: Number(combat.elapsed.toFixed(1))
  };
  const diffSpec = DIFFICULTY_LEVELS[combat.difficulty] || DIFFICULTY_LEVELS.normal;
  if (resultWaveSub) {
    const tierSuffix = (combat.difficulty && combat.difficulty !== 'normal')
      ? `${diffSpec.label}${combat.armorMode ? ' + 鎧' : ''}`
      : (combat.armorMode ? 'Ronin + 鎧' : '');
    resultWaveSub.textContent = tierSuffix
      ? `Wave ${combat.wave} · ${tierSuffix}`
      : `Wave ${combat.wave}`;
  }
  statKills.textContent = String(run.kills);
  statParries.textContent = String(run.parries);
  statTime.textContent = `${run.time.toFixed(1)}s`;
  saveAndRenderRecords(run);
  if (btnResultReplay) btnResultReplay.classList.toggle('hidden', !replayRecorder.hasHighlight());
  resultOverlay.classList.remove('hidden');
}

let lastScrollCanvas = null;
let lastScrollBlob = null;
let lastScrollFile = null;

function openRunScroll() {
  if (!scrollOverlay || !scrollPreviewEl) return;
  recordEarnedSeals();
  const quote = lastQuoteIdx >= 0
    ? FIVE_RINGS_QUOTES[lastQuoteIdx]
    : FIVE_RINGS_QUOTES[Math.floor(Math.random() * FIVE_RINGS_QUOTES.length)];
  lastScrollCanvas = renderRunScroll(combat, quote);
  lastScrollBlob = null;
  lastScrollFile = null;
  scrollPreviewEl.src = lastScrollCanvas.toDataURL('image/png');
  scrollOverlay.classList.remove('hidden');

  // Pre-build PNG blob/File immediately while user views the scroll so tapping Save invokes
  // iOS navigator.share() synchronously within the tap gesture (avoids iOS NotAllowedError & blob fallback!)
  lastScrollCanvas.toBlob((blob) => {
    if (!blob) return;
    lastScrollBlob = blob;
    try {
      // Minimal File without forcing a custom filename or share title (extra title/text causes iOS to bundle a .txt file!)
      lastScrollFile = new File([blob], 'tsuba.png', { type: 'image/png' });
    } catch (_) {
      lastScrollFile = null;
    }
  }, 'image/png');
}

async function saveRunScroll() {
  if (!lastScrollCanvas) return;

  // Prefer native System Share Sheet synchronously (pure { files: [file] } — no title/text so iOS saves a clean image only!)
  if (lastScrollFile && typeof navigator.share === 'function') {
    const canShareFiles = !navigator.canShare || navigator.canShare({ files: [lastScrollFile] });
    if (canShareFiles) {
      try {
        await navigator.share({ files: [lastScrollFile] });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
  }

  // Fallback if blob wasn't ready yet on ultra-fast tap
  const blob = lastScrollBlob || await new Promise((resolve) => lastScrollCanvas.toBlob(resolve, 'image/png'));
  if (!blob) return;

  if (typeof navigator.share === 'function') {
    try {
      const file = new File([blob], 'tsuba.png', { type: 'image/png' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }

  // Desktop fallback: direct PNG download (never force a filename download on iOS/mobile)
  if (!scene.isMobile) {
    const filename = `tsuba-wave${combat.wave || 1}-${combat.kills || 0}felled.png`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
}

function returnToMainMenu() {
  if (activeReplay) closeHighlightReplay();
  duelPausedInMenu = false;
  combat.reset();
  replayRecorder.reset();
  scene.setPlayerBlade(combat.player.build.blade || 'katana');
  scene.setOpponentStyle({ armorColor: 0x20293d, accentColor: 0xd4a44a }, combat.enemy.archetype, combat.enemy.isBoss);
  renderBuildGlyphs(combat.player.build);
  updateHud();
  fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  fxHasPixels = false;
  showMenu();
}

btnStart?.addEventListener('click', () => {
  if (duelPausedInMenu) resumeDuel();
  else startDuel();
});
btnPauseMenu?.addEventListener('click', returnToMainMenu);
btnResultMenu?.addEventListener('click', returnToMainMenu);
btnVictoryMenu?.addEventListener('click', returnToMainMenu);
document.getElementById('btn-rematch').addEventListener('click', startDuel);
document.getElementById('btn-endless')?.addEventListener('click', continueEndless);
document.getElementById('btn-victory-again')?.addEventListener('click', startDuel);
document.getElementById('btn-result-scroll')?.addEventListener('click', openRunScroll);
document.getElementById('btn-victory-scroll')?.addEventListener('click', openRunScroll);
btnResultReplay?.addEventListener('click', () => openHighlightReplay('result'));
btnVictoryReplay?.addEventListener('click', () => openHighlightReplay('victory'));
document.getElementById('btn-scroll-save')?.addEventListener('click', saveRunScroll);
document.getElementById('btn-scroll-close')?.addEventListener('click', () => {
  if (scrollOverlay) scrollOverlay.classList.add('hidden');
});
document.getElementById('btn-menu').addEventListener('click', showMenu);

// --- Out-of-Body Cinematic Highlight Replay & Video Export ---
let activeReplay = null;
let replayReels = [];
let replayReelIdx = 0;
let replayReturnTo = null;
let replayCamIdx = 0;
const REPLAY_CAMS = [
  { id: 'orbit', label: 'ORBIT' },
  { id: 'low', label: 'LOW' },
  { id: 'overhead', label: 'CRANE' }
];
let replayRecCanvas = null;
let replayRecCtx = null;
let replayMediaRecorder = null;
let replayRecChunks = [];
let replayVideoBlob = null;
let replayVideoFile = null;
let replayVideoExt = 'webm';

function pickSupportedVideoMime() {
  if (typeof MediaRecorder === 'undefined') return '';
  const prefs = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm'
  ];
  for (const m of prefs) {
    try {
      if (MediaRecorder.isTypeSupported(m)) return m;
    } catch (_) {}
  }
  return '';
}

function resetReplayVideoUi() {
  if (replayMediaRecorder && replayMediaRecorder.state !== 'inactive') {
    try { replayMediaRecorder.stop(); } catch (_) {}
  }
  replayMediaRecorder = null;
  replayRecChunks = [];
  replayVideoBlob = null;
  replayVideoFile = null;
  if (btnReplayRecord) {
    const canRecord = typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function';
    btnReplayRecord.classList.toggle('hidden', !canRecord);
    btnReplayRecord.classList.remove('recording', 'ready');
    btnReplayRecord.textContent = 'SAVE VIDEO';
  }
}

function drawReplayCompositeFrame(clip) {
  if (!replayRecCanvas || !replayRecCtx) return;
  const w = replayRecCanvas.width;
  const h = replayRecCanvas.height;
  const ctx = replayRecCtx;

  ctx.fillStyle = '#06070b';
  ctx.fillRect(0, 0, w, h);

  // Draw live 3D courtyard canvas centered cleanly
  ctx.drawImage(sceneCanvas, 0, 0, w, h);

  // Subtle Kurosawa top & bottom cinema letterbox bars + minimalist colophon (proportionate on portrait phones!)
  const isPortrait = h > w;
  const barH = Math.round(h * (isPortrait ? 0.056 : 0.085));
  ctx.fillStyle = 'rgba(6, 7, 11, 0.94)';
  ctx.fillRect(0, 0, w, barH);
  ctx.fillRect(0, h - barH, w, barH);

  ctx.strokeStyle = 'rgba(234, 185, 98, 0.24)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, barH + 0.5);
  ctx.lineTo(w, barH + 0.5);
  ctx.moveTo(0, h - barH - 0.5);
  ctx.lineTo(w, h - barH - 0.5);
  ctx.stroke();

  const sum = clip?.summary;
  ctx.fillStyle = '#eab962';
  ctx.font = `700 ${Math.max(13, Math.round(w * (isPortrait ? 0.032 : 0.024)))}px -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('T S U B A  ·  影', Math.round(w * 0.045), Math.round(h - barH * 0.5));

  if (sum) {
    ctx.fillStyle = 'rgba(242, 236, 225, 0.78)';
    ctx.font = `600 ${Math.max(11, Math.round(w * (isPortrait ? 0.026 : 0.019)))}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'right';
    const meta = `${sum.waveLabel}  ·  斬 ${sum.kills}  ·  見切 ${sum.parries}`;
    ctx.fillText(meta, Math.round(w * 0.955), Math.round(h - barH * 0.5));
  }
}

async function shareOrDownloadReplayVideo() {
  if (!replayVideoBlob) return;
  const filename = `tsuba-highlight-wave${combat.wave || 1}.${replayVideoExt}`;
  if (replayVideoFile && typeof navigator.share === 'function') {
    const canShareFiles = !navigator.canShare || navigator.canShare({ files: [replayVideoFile] });
    if (canShareFiles) {
      try {
        await navigator.share({ files: [replayVideoFile] });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
  }
  const url = URL.createObjectURL(replayVideoBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 6000);
}

function startReplayVideoCapture() {
  if (!activeReplay || !btnReplayRecord) return;
  if (replayVideoBlob) {
    shareOrDownloadReplayVideo();
    return;
  }
  if (replayMediaRecorder && replayMediaRecorder.state === 'recording') {
    try { replayMediaRecorder.stop(); } catch (_) {}
    return;
  }

  sound.unlock();
  const srcW = sceneCanvas.width || window.innerWidth;
  const srcH = sceneCanvas.height || window.innerHeight;
  const scale = Math.min(1, 720 / Math.max(1, srcW));
  const recW = Math.max(360, Math.round((srcW * scale) / 2) * 2);
  const recH = Math.max(360, Math.round((srcH * scale) / 2) * 2);

  if (!replayRecCanvas) {
    replayRecCanvas = document.createElement('canvas');
    replayRecCtx = replayRecCanvas.getContext('2d');
  }
  replayRecCanvas.width = recW;
  replayRecCanvas.height = recH;

  const stream = replayRecCanvas.captureStream(30);
  const audioStream = !sound.muted ? sound.getCaptureAudioStream() : null;
  if (audioStream) {
    for (const track of audioStream.getAudioTracks()) {
      stream.addTrack(track);
    }
  }

  const mimeType = pickSupportedVideoMime();
  replayVideoExt = mimeType.includes('mp4') ? 'mp4' : 'webm';
  replayRecChunks = [];

  try {
    replayMediaRecorder = mimeType
      ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3800000 })
      : new MediaRecorder(stream);
  } catch (_) {
    replayMediaRecorder = new MediaRecorder(stream);
  }

  replayMediaRecorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) replayRecChunks.push(ev.data);
  };
  replayMediaRecorder.onstop = () => {
    const outType = replayMediaRecorder?.mimeType || mimeType || 'video/webm';
    const blob = new Blob(replayRecChunks, { type: outType });
    replayMediaRecorder = null;
    if (activeReplay) activeReplay.loop = true;
    if (blob.size > 0) {
      replayVideoBlob = blob;
      try {
        replayVideoFile = new File([blob], `tsuba-highlight.${replayVideoExt}`, { type: outType });
      } catch (_) {
        replayVideoFile = null;
      }
      if (btnReplayRecord) {
        btnReplayRecord.classList.remove('recording');
        btnReplayRecord.classList.add('ready');
        btnReplayRecord.textContent = scene.isMobile ? 'SHARE VIDEO' : 'DOWNLOAD';
      }
      if (!scene.isMobile) {
        shareOrDownloadReplayVideo();
      }
    } else {
      resetReplayVideoUi();
    }
  };

  activeReplay.loop = false;
  activeReplay.restart();
  drawReplayCompositeFrame(activeReplay.clip);
  replayMediaRecorder.start(250);
  btnReplayRecord.classList.add('recording');
  btnReplayRecord.classList.remove('ready');
  btnReplayRecord.textContent = 'REC ● 0%';
}

function loadReplayClip(clip) {
  if (!clip) return;
  resetReplayVideoUi();

  const s = clip.summary;
  if (replayBadgeEl) {
    replayBadgeEl.textContent = `${s.titleTag} · ${s.waveLabel} · 斬 ${s.kills} · 見切 ${s.parries}`;
  }
  if (btnReplayClip) {
    const multi = replayReels.length > 1;
    btnReplayClip.classList.toggle('hidden', !multi);
    if (multi) btnReplayClip.textContent = `CLIP ${replayReelIdx + 1}/${replayReels.length}`;
  }
  if (btnReplayToggle) btnReplayToggle.textContent = 'PAUSE';
  if (replayProgressEl) replayProgressEl.style.width = '0%';

  scene.setReplayMode(true, clip);
  activeReplay = new ReplayPlayer(clip, {
    onReset(c) {
      scene.resetReplayStage(c);
    },
    onCut(ev) {
      sound.playEnemyCut(Boolean(ev.lethal), Boolean(ev.vitalBreak));
      const pt = { x: ev.ptX ?? ev.x, y: ev.ptY ?? 1.25, z: ev.ptZ ?? ev.z };
      scene.sparks.burst(pt, ev.lethal ? 32 : ev.vitalBreak ? 22 : 9, 'blood', { x: ev.dirX, z: ev.dirZ });
      scene.addBloodSplatter(ev.x, ev.z, ev.dirX, ev.dirZ, ev.lethal ? 1.25 : ev.vitalBreak ? 0.95 : 0.42);
      if (ev.lethal) {
        const yaw = Math.atan2(-(ev.dirX || 0), -(ev.dirZ || 1));
        scene.spawnSlicedMantle(ev.x, ev.z, yaw, ev.slashAngle ?? 0.5, ev.enemyId);
      } else {
        scene.addGlanceScar(ev.slashAngle ?? 0.5, Boolean(ev.vitalBreak), ev.enemyId);
      }
    },
    onParry(ev) {
      sound.playParry(ev.quality);
      const isPerfect = ev.quality === 'perfect' || ev.quality === true;
      const isHeavy = ev.quality === 'heavy';
      scene.sparks.burst({ x: ev.x, y: ev.y, z: ev.z }, isPerfect ? 46 : isHeavy ? 32 : 20, isPerfect ? 'parry' : 'block');
    },
    onArmorHit(ev) {
      const isShatter = ev.kind === 'shatter';
      sound.playArmorCrack(isShatter);
      scene.spawnArmorHit(ev.enemyId, ev.zoneId, ev.kind, Boolean(ev.isBoss), { x: ev.x, y: 1.25, z: ev.z });
    },
    onPlayerHit(ev) {
      if (ev.fatal) sound.playDeath();
      else sound.playPlayerWound();
      scene.addBloodSplatter(ev.x, ev.z, ev.dirX, ev.dirZ, 0.95);
    },
    onFlow() {
      sound.playGlint();
      showCallout('連斬', 'gold');
    },
    onDash() {
      sound.playDash();
    },
    onComplete() {
      if (replayMediaRecorder && replayMediaRecorder.state === 'recording') {
        try { replayMediaRecorder.stop(); } catch (_) {}
      }
      if (btnReplayToggle) btnReplayToggle.textContent = 'REPLAY';
    }
  });
  activeReplay.setCameraMode(REPLAY_CAMS[replayCamIdx].id);
}

function openHighlightReplay(source = 'result') {
  const reels = replayRecorder.selectHighlightReels(24);
  if (!reels.length || !replayOverlay) return;
  sound.unlock();

  replayReels = reels;
  replayReelIdx = 0;
  replayReturnTo = source;
  replayCamIdx = 0;

  if (resultOverlay) resultOverlay.classList.add('hidden');
  if (victoryOverlay) victoryOverlay.classList.add('hidden');
  if (hudTop) hudTop.classList.add('hidden');
  if (hudPlayer) hudPlayer.classList.add('hidden');
  if (footworkZone) footworkZone.classList.add('hidden');
  if (buildGlyphsEl) buildGlyphsEl.classList.add('hidden');
  fxCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  if (btnReplayCam) btnReplayCam.textContent = REPLAY_CAMS[0].label;
  loadReplayClip(replayReels[0]);
  replayOverlay.classList.remove('hidden');
}

function closeHighlightReplay() {
  if (!activeReplay) return;
  resetReplayVideoUi();
  activeReplay = null;
  replayReels = [];
  replayReelIdx = 0;
  scene.setReplayMode(false);
  if (replayOverlay) replayOverlay.classList.add('hidden');
  if (replayReturnTo === 'victory' && victoryOverlay) {
    victoryOverlay.classList.remove('hidden');
  } else if (resultOverlay) {
    resultOverlay.classList.remove('hidden');
  }
  replayReturnTo = null;
}

btnReplayClose?.addEventListener('click', closeHighlightReplay);
btnReplayClip?.addEventListener('click', () => {
  if (replayReels.length <= 1) return;
  replayReelIdx = (replayReelIdx + 1) % replayReels.length;
  loadReplayClip(replayReels[replayReelIdx]);
});
btnReplayToggle?.addEventListener('click', () => {
  if (!activeReplay) return;
  const playing = activeReplay.togglePlay();
  btnReplayToggle.textContent = playing ? 'PAUSE' : 'PLAY';
});
btnReplayCam?.addEventListener('click', () => {
  if (!activeReplay) return;
  replayCamIdx = (replayCamIdx + 1) % REPLAY_CAMS.length;
  const cam = REPLAY_CAMS[replayCamIdx];
  activeReplay.setCameraMode(cam.id);
  btnReplayCam.textContent = cam.label;
});
btnReplayRecord?.addEventListener('click', startReplayVideoCapture);

let loadedAppVersion = '';

function syncModeToggleUi() {
  const isDuo = Boolean(combat.duoMode);
  const diff = combat.difficulty || 'normal';
  const isArmored = Boolean(combat.armorMode);
  if (btnModeSolo) {
    btnModeSolo.classList.toggle('active', !isDuo);
    btnModeSolo.setAttribute('aria-checked', String(!isDuo));
  }
  if (btnModeDuo) {
    btnModeDuo.classList.toggle('active', isDuo);
    btnModeDuo.setAttribute('aria-checked', String(isDuo));
  }
  for (const btn of diffOptBtns) {
    const active = btn.dataset.diff === diff;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-checked', String(active));
  }
  if (btnArmorMod) {
    btnArmorMod.classList.toggle('active', isArmored);
    btnArmorMod.setAttribute('aria-checked', String(isArmored));
  }
  if (armorModPillEl) {
    armorModPillEl.textContent = isArmored ? '+鎧 ON' : 'OFF';
  }
  const vEl = document.getElementById('app-version');
  if (vEl && loadedAppVersion) {
    const parts = [`v${loadedAppVersion}`];
    if (isDuo) parts.push('DUO');
    if (diff !== 'normal') parts.push((DIFFICULTY_LEVELS[diff]?.label || diff).toUpperCase());
    if (isArmored) parts.push('+鎧');
    vEl.textContent = parts.join(' · ');
  }
}

function selectDuelMode(isDuo) {
  combat.setDuoMode(isDuo);
  if (!combat.active) {
    combat.reset();
    scene.setOpponentStyle({ armorColor: 0x20293d, accentColor: 0xd4a44a }, combat.enemy.archetype, combat.enemy.isBoss);
  }
  syncModeToggleUi();
  vibrate(10);
}

function selectDifficulty(diffId) {
  combat.setDifficulty(diffId);
  try { localStorage.setItem(DIFF_KEY, combat.difficulty); } catch (_) {}
  if (!combat.active) {
    combat.reset();
    scene.setOpponentStyle({ armorColor: 0x20293d, accentColor: 0xd4a44a }, combat.enemy.archetype, combat.enemy.isBoss);
  }
  syncModeToggleUi();
  vibrate(10);
}

function toggleArmorMode() {
  combat.setArmorMode(!combat.armorMode);
  try { localStorage.setItem(ARMOR_KEY, combat.armorMode ? '1' : '0'); } catch (_) {}
  if (!combat.active) {
    combat.reset();
    scene.setOpponentStyle({ armorColor: 0x20293d, accentColor: 0xd4a44a }, combat.enemy.archetype, combat.enemy.isBoss);
  }
  syncModeToggleUi();
  vibrate(12);
}

// Restore saved difficulty & Plate modifier preferences unless URL explicitly specified them
try {
  const qs = new URLSearchParams(window.location.search);
  const urlHasDiff = qs.has('diff') || qs.has('difficulty');
  const urlHasArmor = qs.has('armor') || qs.has('plate');
  const savedDiff = localStorage.getItem(DIFF_KEY);
  const savedArmor = localStorage.getItem(ARMOR_KEY);
  let needsReset = false;
  if (!urlHasDiff && savedDiff) {
    if (savedDiff === 'shura') {
      // Seamless migration from legacy 4th Shura difficulty -> Master + Plate modifier
      combat.setDifficulty('master');
      if (!urlHasArmor && savedArmor === null) combat.setArmorMode(true);
      try {
        localStorage.setItem(DIFF_KEY, 'master');
        if (savedArmor === null) localStorage.setItem(ARMOR_KEY, '1');
      } catch (_) {}
      needsReset = true;
    } else if (Object.prototype.hasOwnProperty.call(DIFFICULTY_LEVELS, savedDiff)) {
      combat.setDifficulty(savedDiff);
      needsReset = true;
    }
  }
  if (!urlHasArmor && savedArmor !== null) {
    combat.setArmorMode(savedArmor === '1');
    needsReset = true;
  }
  if (needsReset && !combat.active) {
    combat.reset();
    scene.setOpponentStyle({ armorColor: 0x20293d, accentColor: 0xd4a44a }, combat.enemy.archetype, combat.enemy.isBoss);
  }
} catch (_) {}

btnModeSolo?.addEventListener('click', () => selectDuelMode(false));
btnModeDuo?.addEventListener('click', () => selectDuelMode(true));
for (const btn of diffOptBtns) {
  btn.addEventListener('click', () => selectDifficulty(btn.dataset.diff || 'normal'));
}
btnArmorMod?.addEventListener('click', toggleArmorMode);
btnSeals?.addEventListener('click', openSealsVault);
btnSealsClose?.addEventListener('click', closeSealsVault);
syncModeToggleUi();
updateSealsMenuCounter();

const btnChangelogToggle = document.getElementById('btn-changelog-toggle');
const changelogDrawer = document.getElementById('changelog-drawer');
const btnDebugPi = document.getElementById('btn-debug-pi');
const debugDrawer = document.getElementById('debug-drawer');
const chkDebugZones = document.getElementById('chk-debug-zones');
let debugShowArmorZones = false;
let debugLastArmorHit = null;

function syncDebugPiUi() {
  if (btnDebugPi) btnDebugPi.classList.toggle('active', Boolean(debugShowArmorZones));
}

btnDebugPi?.addEventListener('click', () => {
  if (!debugDrawer) return;
  debugDrawer.classList.toggle('hidden');
});

chkDebugZones?.addEventListener('change', () => {
  debugShowArmorZones = Boolean(chkDebugZones.checked);
  syncDebugPiUi();
});

btnChangelogToggle?.addEventListener('click', () => {
  if (!changelogDrawer) return;
  const open = changelogDrawer.classList.toggle('hidden') === false;
  btnChangelogToggle.setAttribute('aria-expanded', String(open));
});

const btnMenuMute = document.getElementById('btn-menu-mute');
function toggleMute() {
  sound.setMuted(!sound.muted);
  const icon = sound.muted ? '🔇' : '🔊';
  if (btnMute) btnMute.textContent = icon;
  if (btnMenuMute) btnMenuMute.textContent = icon;
}
btnMute.addEventListener('click', toggleMute);
btnMenuMute?.addEventListener('click', toggleMute);

btnFullscreen?.addEventListener('click', toggleDesktopFullscreen);

window.addEventListener('keydown', (e) => {
  if (e.code !== 'Escape') return;
  if (activeReplay) {
    closeHighlightReplay();
    return;
  }
  if (sealsOverlay && !sealsOverlay.classList.contains('hidden')) {
    closeSealsVault();
    return;
  }
  if (scrollOverlay && !scrollOverlay.classList.contains('hidden')) {
    scrollOverlay.classList.add('hidden');
    return;
  }
  if (duelPausedInMenu) {
    resumeDuel();
  } else if (combat.active && !combat.paused && !combat.finished && !combat.victoryTriggered) {
    showMenu();
  }
});

let heartbeatTimer = 0;

let lastBossPipSig = '';

function updateHud(dt = 0.016) {
  if (!combat.active) {
    if (bleedVignetteEl) bleedVignetteEl.style.opacity = '0';
    if (bossVitalsEl) bossVitalsEl.classList.add('hidden');
    return;
  }
  const p = combat.player;
  const e = combat.enemy;
  killCountEl.textContent = String(combat.kills);
  if (waveCountEl) waveCountEl.textContent = String(combat.wave);

  // Minimalist diamond pips for multi-vital rivals & bosses (zero bars or labels)
  if (bossVitalsEl) {
    const showVitals = Boolean(e && e.state !== 'defeated' && e.maxVitals > 1);
    bossVitalsEl.classList.toggle('hidden', !showVitals);
    if (showVitals) {
      const sig = `${e.maxVitals}:${e.vitals}`;
      if (sig !== lastBossPipSig) {
        lastBossPipSig = sig;
        bossVitalsEl.innerHTML = '';
        for (let i = 0; i < e.maxVitals; i++) {
          const pip = document.createElement('span');
          pip.className = i < e.vitals ? 'boss-pip full' : 'boss-pip';
          bossVitalsEl.appendChild(pip);
        }
      }
    } else {
      lastBossPipSig = '';
    }
  }
  const bleedPct = Math.max(0, Math.min(100, 100 - p.maxStamina));
  const fatiguePct = Math.max(0, Math.min(100 - bleedPct, p.fatigue || 0));
  staminaFillEl.style.width = `${Math.max(0, Math.min(100, p.stamina))}%`;
  staminaFillEl.classList.toggle('low', p.stamina < 32);
  if (staminaFatigueEl) {
    staminaFatigueEl.style.right = `${bleedPct}%`;
    staminaFatigueEl.style.width = `${fatiguePct}%`;
  }
  staminaBleedEl.style.width = `${bleedPct}%`;

  // Persistent peripheral crimson darkening + heartbeat/breathing when winded or bloodied
  const bloodLoss = Math.max(0, 1 - p.maxStamina / 100);
  const lowStam = Math.max(0, 1 - p.stamina / 35);
  const distress = Math.max(bloodLoss, lowStam * 0.8);

  if (bleedVignetteEl) {
    const spiritFade = Math.max(0, 1 - (combat.spiritT || 0) * 1.4);
    const baseOpacity = bloodLoss > 0.18 ? (bloodLoss - 0.18) * 0.82 : 0;
    const pulse = distress > 0.45 ? Math.sin(performance.now() * 0.0065) * 0.1 * distress : 0;
    bleedVignetteEl.style.opacity = String(Math.max(0, Math.min(0.85, (baseOpacity + pulse) * spiritFade)));
  }

  if (!combat.finished && !combat.paused && distress > 0.42) {
    heartbeatTimer -= dt;
    if (heartbeatTimer <= 0) {
      sound.playHeartbeat(distress);
      heartbeatTimer = Math.max(0.58, 1.18 - distress * 0.55);
    }
  } else {
    heartbeatTimer = 0.2;
  }
}

let fxHasPixels = false;

function drawFxOverlay(dt, now) {
  const w = window.innerWidth;
  const h = window.innerHeight;

  const e = combat.enemy;
  const attacker = (Array.isArray(combat.enemies)
    ? combat.enemies.find((en) => en && en.state !== 'defeated' && en.currentAttack && (en.state === 'windup' || en.state === 'strike'))
    : null) || e;
  const hasTelegraph = Boolean(
    combat.active && attacker && attacker.currentAttack && (attacker.state === 'windup' || attacker.state === 'strike') &&
    (attacker.state === 'strike' || attacker.stateT > 0.44)
  );
  const hasKunai = Boolean(combat.active && combat.projectiles && combat.projectiles.some((pr) => !pr.deflected));

  // Peripheral flank shimmer when a second active rival circles outside portrait view
  const flankCues = [];
  if (combat.active && !combat.finished && Array.isArray(combat.enemies) && combat.enemies.length > 1) {
    const p = combat.player;
    const lookYaw = scene.lookYaw || 0;
    const fwdX = Math.sin(lookYaw);
    const fwdZ = Math.cos(lookYaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;
    for (const other of combat.enemies) {
      if (!other || other === e || other.state === 'defeated') continue;
      const dx = other.x - p.x;
      const dz = other.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.05) continue;
      const fwdDot = (dx * fwdX + dz * fwdZ) / d;
      const sideDot = (dx * rightX + dz * rightZ) / d;
      if (fwdDot < 0.72 || Math.abs(sideDot) > 0.42) {
        const offAxis = Math.min(1, Math.max(Math.abs(sideDot), (0.72 - fwdDot) * 0.9));
        const prox = Math.max(0, Math.min(1, 1 - (d - 1.8) / 4.2));
        const hot = other.state === 'windup' || other.state === 'strike' || d < 2.95;
        flankCues.push({
          side: sideDot >= 0 ? 1 : -1,
          intensity: Math.max(0.22, offAxis * (0.45 + prox * 0.55)),
          hot
        });
      }
    }
  }
  const hasFlankCue = flankCues.length > 0;

  input.pruneTrail(now);
  const hasTrail = input.trail.length >= 2;
  const hasFlashes = clashFlashes.length > 0;
  const showDesktopCursor = Boolean(
    input.enabled &&
    input.mousePos &&
    combat.active &&
    !combat.paused &&
    !combat.finished &&
    !combat.victoryTriggered &&
    !scene.isXRPresenting()
  );
  shellEl.classList.toggle('desktop-aiming', showDesktopCursor);

  const showArmorDebug = Boolean(debugShowArmorZones && combat.active && !combat.finished && !scene.isXRPresenting());
  if (!hasTelegraph && !hasKunai && !hasFlankCue && !hasTrail && !hasFlashes && !showDesktopCursor && !showArmorDebug) {
    if (fxHasPixels) {
      fxCtx.clearRect(0, 0, w, h);
      fxHasPixels = false;
    }
    return;
  }

  fxCtx.clearRect(0, 0, w, h);
  fxHasPixels = true;

  // 0. Subtle peripheral edge crescent when a second active rival flanks off-screen
  if (hasFlankCue) {
    const pulse = 0.88 + Math.sin(now * 0.008) * 0.12;
    for (const cue of flankCues) {
      const ex = cue.side > 0 ? w : 0;
      const ey = h * 0.44;
      const rx = Math.min(44, w * 0.11);
      const ry = h * 0.20;
      const alpha = Math.min(0.62, cue.intensity * (cue.hot ? 0.58 : 0.38) * pulse);
      fxCtx.save();
      fxCtx.translate(ex, ey);
      fxCtx.scale(1, ry / rx);
      const grad = fxCtx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      if (cue.hot) {
        grad.addColorStop(0, `rgba(236, 108, 68, ${alpha})`);
        grad.addColorStop(0.55, `rgba(210, 72, 48, ${alpha * 0.42})`);
        grad.addColorStop(1, 'rgba(180, 48, 36, 0)');
      } else {
        grad.addColorStop(0, `rgba(128, 168, 232, ${alpha})`);
        grad.addColorStop(0.55, `rgba(88, 126, 198, ${alpha * 0.4})`);
        grad.addColorStop(1, 'rgba(60, 92, 160, 0)');
      }
      fxCtx.fillStyle = grad;
      fxCtx.beginPath();
      fxCtx.arc(0, 0, rx, 0, Math.PI * 2);
      fxCtx.fill();
      fxCtx.restore();
    }
  }

  // 1. Subtle steel-glint telegraph anchored on whichever rival is actually swinging!
  if (hasTelegraph) {
    const atk = attacker.currentAttack;
    const t = attacker.state === 'windup' ? attacker.stateT : 1;
    const hasProj = typeof attacker._screenX === 'number' && typeof attacker._screenY === 'number' && attacker._onScreen !== false;
    const cx = hasProj ? Math.max(42, Math.min(w - 42, attacker._screenX)) : w * 0.5;
    const cy = hasProj ? Math.max(80, Math.min(h * 0.72, attacker._screenY)) : h * 0.42;
    const alpha = attacker.state === 'strike'
      ? (1 - attacker.stateT) * 0.45
      : Math.min(0.42, (t - 0.44) * 0.78);

    fxCtx.save();
    if (atk.isThrust) {
      const r = 16 + (1 - Math.min(1, t)) * 22;
      fxCtx.strokeStyle = `rgba(255, 224, 150, ${alpha})`;
      fxCtx.lineWidth = 1.6;
      fxCtx.beginPath();
      fxCtx.arc(cx, cy, r, 0, Math.PI * 2);
      fxCtx.stroke();
    } else {
      const len = Math.min(w, h) * 0.24;
      const dx = Math.cos(atk.angle) * len;
      const dy = Math.sin(atk.angle) * len;

      const grad = fxCtx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
      grad.addColorStop(0, 'rgba(255, 240, 180, 0)');
      grad.addColorStop(0.5, `rgba(255, 228, 165, ${alpha})`);
      grad.addColorStop(1, 'rgba(255, 130, 95, 0)');

      fxCtx.strokeStyle = grad;
      fxCtx.lineWidth = 2;
      fxCtx.lineCap = 'round';
      fxCtx.beginPath();
      fxCtx.moveTo(cx - dx, cy - dy);
      fxCtx.lineTo(cx + dx, cy + dy);
      fxCtx.stroke();
    }
    fxCtx.restore();
  }

  // 1b. Subtle incoming kunai spark cue (fair warning for off-axis back-line throws in Waves 6+)
  if (hasKunai) {
    const p = combat.player;
    const lookYaw = scene.lookYaw || 0;
    const fwdX = Math.sin(lookYaw);
    const fwdZ = Math.cos(lookYaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;
    for (const pr of combat.projectiles) {
      if (pr.deflected) continue;
      const dx = pr.x - p.x;
      const dz = pr.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > 7.5 || d < 0.4) continue;
      const sideDot = (dx * rightX + dz * rightZ) / Math.max(0.01, d);
      const ix = Math.max(26, Math.min(w - 26, w * 0.5 + sideDot * w * 0.46));
      const iy = h * 0.43;
      const urgency = Math.max(0, Math.min(1, 1 - d / 7.5));
      const r = 4 + urgency * 6;
      fxCtx.save();
      const grad = fxCtx.createRadialGradient(ix, iy, 0, ix, iy, r * 2.2);
      grad.addColorStop(0, `rgba(255, 244, 200, ${0.4 + urgency * 0.55})`);
      grad.addColorStop(0.5, `rgba(255, 195, 110, ${0.2 + urgency * 0.3})`);
      grad.addColorStop(1, 'rgba(255, 160, 80, 0)');
      fxCtx.fillStyle = grad;
      fxCtx.beginPath();
      fxCtx.arc(ix, iy, r * 2.2, 0, Math.PI * 2);
      fxCtx.fill();
      fxCtx.restore();
    }
  }

  // 2. Player live swipe ink trail
  const trail = input.trail;
  if (hasTrail) {
    fxCtx.save();
    fxCtx.lineCap = 'round';
    fxCtx.lineJoin = 'round';
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1];
      const b = trail[i];
      if (b.fresh) continue;
      const age = (now - b.t) / 170;
      const fade = Math.max(0, 1 - age);
      const frac = i / trail.length;
      fxCtx.strokeStyle = combat.player.flowActive
        ? `rgba(248, 204, 84, ${fade * 0.94})`
        : combat.player.lungeBoost > 0.3
          ? `rgba(255, 218, 128, ${fade * 0.9})`
          : `rgba(244, 248, 255, ${fade * 0.85})`;
      fxCtx.lineWidth = Math.max(1.5, frac * 9.5 * fade);
      fxCtx.beginPath();
      fxCtx.moveTo(a.x, a.y);
      fxCtx.lineTo(b.x, b.y);
      fxCtx.stroke();
    }
    fxCtx.restore();
  }

  // 3. Soft radial steel-clash light bloom (lets the real 3D sparks carry the impact without 2D asterisks)
  for (let i = clashFlashes.length - 1; i >= 0; i--) {
    const f = clashFlashes[i];
    f.life -= dt;
    if (f.life <= 0) {
      clashFlashes.splice(i, 1);
      continue;
    }
    const t = f.life / f.maxLife;
    const r = f.size * (1.2 - t * 0.35);
    fxCtx.save();
    fxCtx.globalAlpha = t * 0.42;
    const grad = fxCtx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, f.color);
    grad.addColorStop(1, 'rgba(255, 220, 160, 0)');
    fxCtx.fillStyle = grad;
    fxCtx.beginPath();
    fxCtx.arc(f.x, f.y, r, 0, Math.PI * 2);
    fxCtx.fill();
    fxCtx.restore();
  }

  // 3b. π Debug overlay: draw the 6 live projected ō-yoroi armor hit zones (height-scaled, with helmet->shoulder capsule!)
  if (showArmorDebug) {
    const labels = { sodeL: 'S-L', sodeR: 'S-R', doL: 'D-L', doR: 'D-R', kusazuriL: 'K-L', kusazuriR: 'K-R' };
    const enemiesList = Array.isArray(combat.enemies) ? combat.enemies : (combat.enemy ? [combat.enemy] : []);
    fxCtx.save();
    fxCtx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    fxCtx.textAlign = 'center';
    fxCtx.textBaseline = 'middle';
    for (const en of enemiesList) {
      if (!en || en.state === 'defeated' || !en.armor || !en._armorScreen) continue;
      const dist = Math.hypot(en.x - combat.player.x, en.z - combat.player.z);
      const distScale = Math.max(0.74, Math.min(1.45, 2.25 / Math.max(1.2, dist)));
      const rad = Math.max(36, h * 0.095 * distScale);
      for (const id of Object.keys(en.armor)) {
        const pt = en._armorScreen[id];
        const pl = en.armor[id];
        if (!pt || !pt.valid || !pl) continue;
        const recent = debugLastArmorHit && debugLastArmorHit.zoneId === id && (now - debugLastArmorHit.t) < 650;
        const broken = pl.hp <= 0;
        const cracked = pl.hp > 0 && pl.hp < pl.maxHp;
        fxCtx.strokeStyle = recent
          ? 'rgba(255, 255, 255, 0.95)'
          : broken
            ? 'rgba(255, 110, 90, 0.55)'
            : cracked
              ? 'rgba(255, 210, 96, 0.85)'
              : 'rgba(116, 232, 255, 0.52)';
        fxCtx.lineWidth = recent ? 2.4 : 1.3;
        fxCtx.setLineDash(broken ? [4, 4] : []);
        const hasSeg = typeof pt.x2 === 'number' && typeof pt.y2 === 'number' && (Math.abs(pt.x2 - pt.x) > 2 || Math.abs(pt.y2 - pt.y) > 2);
        const rDraw = rad * 0.55;
        if (hasSeg) {
          fxCtx.beginPath();
          fxCtx.arc(pt.x, pt.y, rDraw * 0.72, 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.beginPath();
          fxCtx.arc(pt.x2, pt.y2, rDraw * 0.72, 0, Math.PI * 2);
          fxCtx.stroke();
          fxCtx.beginPath();
          fxCtx.moveTo(pt.x, pt.y);
          fxCtx.lineTo(pt.x2, pt.y2);
          fxCtx.stroke();
        } else {
          fxCtx.beginPath();
          fxCtx.arc(pt.x, pt.y, rDraw, 0, Math.PI * 2);
          fxCtx.stroke();
        }
        fxCtx.setLineDash([]);
        fxCtx.fillStyle = fxCtx.strokeStyle;
        const lx = hasSeg ? (pt.x + pt.x2) * 0.5 : pt.x;
        const ly = hasSeg ? (pt.y + pt.y2) * 0.5 : pt.y;
        fxCtx.fillText(`${labels[id] || id} ${pl.hp}`, lx, ly);
      }
    }
    fxCtx.restore();
  }

  // 4. Desktop-only high-contrast samurai blade cursor indicator (never drawn on touch/mobile)
  if (showDesktopCursor) {
    const mx = input.mousePos.x;
    const my = input.mousePos.y;
    const dragging = input.bladeId !== null && !input.guardActive;
    const guarding = input.guardActive;

    // Detect if cursor is aligned over an alive rival's vital torso/neck silhouette
    let onTarget = false;
    const enemiesList = Array.isArray(combat.enemies) ? combat.enemies : (combat.enemy ? [combat.enemy] : []);
    const minDim = Math.min(w, h);
    for (const en of enemiesList) {
      if (!en || en.state === 'defeated' || en._onScreen === false) continue;
      const tx = typeof en._screenTopX === 'number' ? en._screenTopX : en._screenX;
      const ty = typeof en._screenTopY === 'number' ? en._screenTopY : en._screenY;
      const bx = typeof en._screenBotX === 'number' ? en._screenBotX : en._screenX;
      const by = typeof en._screenBotY === 'number' ? en._screenBotY : en._screenY;
      if (typeof tx !== 'number' || typeof ty !== 'number') continue;
      const vx = bx - tx;
      const vy = by - ty;
      const lenSq = vx * vx + vy * vy;
      const t = lenSq > 1 ? Math.max(0, Math.min(1, ((mx - tx) * vx + (my - ty) * vy) / lenSq)) : 0;
      const d = Math.hypot(mx - (tx + t * vx), my - (ty + t * vy));
      if (d <= minDim * 0.14) {
        onTarget = true;
        break;
      }
    }

    const r = dragging ? 7 : guarding ? 15 : (onTarget ? 10.5 : 12);
    const strokeCol = dragging
      ? 'rgba(255, 248, 224, 0.96)'
      : guarding
        ? 'rgba(206, 228, 255, 0.92)'
        : onTarget
          ? 'rgba(255, 198, 96, 0.98)'
          : 'rgba(246, 236, 212, 0.90)';

    fxCtx.save();
    // Dark ink halo so the reticle stays effortlessly legible over both bright steel and dark smoke
    fxCtx.strokeStyle = 'rgba(8, 10, 16, 0.72)';
    fxCtx.lineWidth = 3.4;
    fxCtx.beginPath();
    fxCtx.arc(mx, my, r, 0, Math.PI * 2);
    fxCtx.stroke();

    fxCtx.strokeStyle = strokeCol;
    fxCtx.lineWidth = onTarget ? 1.8 : 1.4;
    fxCtx.beginPath();
    fxCtx.arc(mx, my, r, 0, Math.PI * 2);
    fxCtx.stroke();

    // 4 crisp hairline cardinal ticks
    if (!dragging) {
      const inner = r + 2.5;
      const outer = r + (onTarget ? 8.5 : 6.5);
      fxCtx.strokeStyle = 'rgba(8, 10, 16, 0.68)';
      fxCtx.lineWidth = 3.0;
      fxCtx.beginPath();
      fxCtx.moveTo(mx - outer, my); fxCtx.lineTo(mx - inner, my);
      fxCtx.moveTo(mx + inner, my); fxCtx.lineTo(mx + outer, my);
      fxCtx.moveTo(mx, my - outer); fxCtx.lineTo(mx, my - inner);
      fxCtx.moveTo(mx, my + inner); fxCtx.lineTo(mx, my + outer);
      fxCtx.stroke();

      fxCtx.strokeStyle = strokeCol;
      fxCtx.lineWidth = 1.4;
      fxCtx.beginPath();
      fxCtx.moveTo(mx - outer, my); fxCtx.lineTo(mx - inner, my);
      fxCtx.moveTo(mx + inner, my); fxCtx.lineTo(mx + outer, my);
      fxCtx.moveTo(mx, my - outer); fxCtx.lineTo(mx, my - inner);
      fxCtx.moveTo(mx, my + inner); fxCtx.lineTo(mx, my + outer);
      fxCtx.stroke();
    }

    // Center pinpoint diamond
    fxCtx.fillStyle = strokeCol;
    fxCtx.beginPath();
    fxCtx.arc(mx, my, onTarget || dragging ? 2.5 : 2.0, 0, Math.PI * 2);
    fxCtx.fill();
    fxCtx.restore();
  }
}

// Load version directly from manifest.json for the initial menu
(function loadManifestVersion() {
  const el = document.getElementById('app-version');
  if (!el) return;
  fetch('./manifest.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data && data.version) {
        loadedAppVersion = data.version;
        syncModeToggleUi();
      }
    })
    .catch(() => {});
})();

// iOS Require Install gate (forces standalone Home Screen launch on iPhone/iPad Safari)
(function checkIosInstallGate() {
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  if (isIos && !isStandalone && installOverlay) {
    menuOverlay.classList.add('hidden');
    installOverlay.classList.remove('hidden');
  }
})();

// Service Worker registration & update banner
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const next = reg.installing;
        if (!next) return;
        next.addEventListener('statechange', () => {
          if (next.state === 'installed' && navigator.serviceWorker.controller && updateBanner) {
            updateBanner.classList.remove('hidden');
          }
        });
      });
    }).catch(() => {});
  });
}

btnUpdateReload?.addEventListener('click', () => window.location.reload());

// --- WebXR Session Boot & Handedness Toggle (Meta Quest Browser) ---
const vrControlsEl = document.getElementById('vr-controls');
const btnEnterVr = document.getElementById('btn-enter-vr');
const btnHandRight = document.getElementById('btn-hand-right');
const btnHandLeft = document.getElementById('btn-hand-left');

function setDominantHandUi(hand) {
  const isLeft = hand === 'left';
  xrInput.setDominantHand(isLeft ? 'left' : 'right');
  if (btnHandRight) {
    btnHandRight.classList.toggle('active', !isLeft);
    btnHandRight.setAttribute('aria-checked', String(!isLeft));
  }
  if (btnHandLeft) {
    btnHandLeft.classList.toggle('active', isLeft);
    btnHandLeft.setAttribute('aria-checked', String(isLeft));
  }
}

btnHandRight?.addEventListener('click', () => setDominantHandUi('right'));
btnHandLeft?.addEventListener('click', () => setDominantHandUi('left'));

function startXRDuel() {
  xrUi.clearOffer();
  xrUi.clearEndSlate();
  xrInput.resetSessionTracking();
  recordedSealsThisRun = new Set();
  combat.xrMode = true;
  combat.reset();
  replayRecorder.reset();
  scene.setPlayerBlade(combat.player.build.blade || 'katana');
  scene.setOpponentStyle({ armorColor: 0x20293d, accentColor: 0xd4a44a }, combat.enemy.archetype, combat.enemy.isBoss);
  scene.syncXRControllerHandedness(xrInput.dominantHand);
  combat.start();
  sound.playTaiko();
}

async function enterVRSession() {
  if (!navigator.xr || activeXrSession) return;
  sound.unlock();
  try {
    const session = await navigator.xr.requestSession('immersive-vr', {
      optionalFeatures: ['local-floor', 'bounded-floor']
    });
    activeXrSession = session;
    pendingExitToScroll = false;
    input.setEnabled(false);
    menuOverlay.classList.add('hidden');
    resultOverlay.classList.add('hidden');
    if (victoryOverlay) victoryOverlay.classList.add('hidden');
    if (offerOverlay) offerOverlay.classList.add('hidden');
    if (scrollOverlay) scrollOverlay.classList.add('hidden');
    hudTop.classList.add('hidden');
    hudPlayer.classList.add('hidden');
    footworkZone.classList.add('hidden');
    if (buildGlyphsEl) buildGlyphsEl.classList.add('hidden');

    session.addEventListener('end', () => {
      activeXrSession = null;
      combat.xrMode = false;
      scene.setXRPresenting(false);
      xrUi.setVisible(false);
      xrInput.resetSessionTracking();
      if (pendingExitToScroll) {
        pendingExitToScroll = false;
        showResult();
        openRunScroll();
      } else {
        showMenu();
      }
    });

    await scene.renderer.xr.setSession(session);
    scene.setXRPresenting(true);
    xrUi.setVisible(true);
    startXRDuel();
  } catch (_) {
    activeXrSession = null;
  }
}

btnEnterVr?.addEventListener('click', enterVRSession);

if (navigator.xr && typeof navigator.xr.isSessionSupported === 'function') {
  navigator.xr.isSessionSupported('immersive-vr')
    .then((supported) => {
      if (supported && vrControlsEl) vrControlsEl.classList.remove('hidden');
    })
    .catch(() => {});
}

let lastTime = performance.now();
function loop(now) {
  const tNow = typeof now === 'number' ? now : performance.now();

  if (scene.isXRPresenting()) {
    const dt = Math.min(0.05, Math.max(0.004, (tNow - lastTime) / 1000));
    lastTime = tNow;
    xrInput.update(dt);
    combat.update(dt, xrInput);
    if (combat.active && !combat.paused) replayRecorder.sample(combat);
    scene.updateVisuals(dt, combat);
    xrUi.update(dt, combat, xrInput);
    return;
  }

  if (document.hidden) {
    lastTime = tNow;
    return;
  }

  // Cinematic Out-of-Body Highlight Replay loop (runs full 60fps with optional letterboxed video capture)
  if (activeReplay) {
    if (tNow - lastTime < 15.4) return;
    const dt = Math.min(0.05, (tNow - lastTime) / 1000);
    lastTime = tNow;

    const rState = activeReplay.update(dt);
    scene.updateReplayVisuals(dt, rState);
    const prog = activeReplay.getProgress();
    if (replayProgressEl) replayProgressEl.style.width = `${(prog * 100).toFixed(1)}%`;
    if (replayMediaRecorder && replayMediaRecorder.state === 'recording') {
      drawReplayCompositeFrame(activeReplay.clip);
      if (btnReplayRecord) btnReplayRecord.textContent = `REC ● ${Math.min(99, Math.round(prog * 100))}%`;
    }
    return;
  }

  // Keep active combat, spirit ascent & pre-card kill animations smooth at 60fps;
  // only throttle to ~8fps once a menu/card/victory/scroll overlay is actually on screen!
  const isSettledOrbit = combat.finished && (combat.spiritT || 0) >= 1;
  const overlayVisible = Boolean(
    (menuOverlay && !menuOverlay.classList.contains('hidden')) ||
    (offerOverlay && !offerOverlay.classList.contains('hidden')) ||
    (victoryOverlay && !victoryOverlay.classList.contains('hidden')) ||
    (scrollOverlay && !scrollOverlay.classList.contains('hidden')) ||
    (sealsOverlay && !sealsOverlay.classList.contains('hidden'))
  );
  const idleOverlay = (!combat.active || combat.paused) && overlayVisible;
  const minInterval = idleOverlay ? 125 : isSettledOrbit ? 66 : 15.4;
  if (tNow - lastTime < minInterval) return;

  const dt = Math.min(0.05, (tNow - lastTime) / 1000);
  lastTime = tNow;

  combat.update(dt, input);
  if (combat.active && !combat.paused) {
    replayRecorder.sample(combat);
  }
  scene.updateVisuals(dt, combat);
  updateHud(dt);
  drawFxOverlay(dt, tNow);
}

if (combat.player.build.blade && combat.player.build.blade !== 'katana') {
  scene.setPlayerBlade(combat.player.build.blade);
}

scene.renderer.setAnimationLoop(loop);
