// TSUBA — Out-of-Body Highlight Recorder & Cinematic Replay Engine
// Captures lightweight 20Hz duel keyframes + discrete steel/blood events during live play,
// selects the single best 20–26s chained action/Flow streak, and drives smooth 3rd-person playback.

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export class ReplayRecorder {
  constructor() {
    this.reset();
  }

  reset() {
    this.frames = [];
    this.events = [];
    this.fallenLog = []; // { t, x, z, yaw, archetype, isPlayer }
    this.bloodLog = [];  // { t, x, z, dirX, dirZ, intensity }
    this._lastSampleT = -99;
    this._lastFallenCount = 0;
    this._lastYaw = Math.PI;
    this._maxFrames = 36000; // ~10 min at native 60Hz
  }

  sample(combat, force = false) {
    if (!combat || !combat.active) return;
    const t = combat.elapsed || 0;
    if (!force && t - this._lastSampleT < 0.015) return;
    this._lastSampleT = t;

    const p = combat.player;
    const tgt = combat.enemy;
    let yaw = this._lastYaw;
    if (tgt) {
      const dx = tgt.x - p.x;
      const dz = tgt.z - p.z;
      if (Math.hypot(dx, dz) > 0.05) yaw = Math.atan2(dx, dz);
    }
    this._lastYaw = yaw;

    // Track newly planted fallen blades so replay reveals them at the exact moment of defeat
    const fb = combat.fallenBlades || [];
    if (fb.length > this._lastFallenCount) {
      for (let i = this._lastFallenCount; i < fb.length; i++) {
        const b = fb[i];
        this.fallenLog.push({
          t,
          x: b.x,
          z: b.z,
          yaw: b.yaw,
          archetype: b.archetype,
          isPlayer: Boolean(b.isPlayer)
        });
      }
      this._lastFallenCount = fb.length;
    }

    const alive = (combat.enemies || []).filter((e) => e && e.state !== 'defeated');
    const es = alive.map((e) => {
      let armorSnap = null;
      if (e.armor) {
        armorSnap = {};
        for (const k of Object.keys(e.armor)) {
          armorSnap[k] = { hp: e.armor[k].hp, maxHp: e.armor[k].maxHp };
        }
      }
      return {
        id: e.id,
        arch: e.archetype || 'ronin',
        boss: Boolean(e.isBoss),
        x: e.x,
        z: e.z,
        vx: e.vx || 0,
        vz: e.vz || 0,
        st: e.state || 'idle',
        stT: e.stateT || 0,
        stDur: e.stateDur || 0.5,
        stance: e.stance || 'chudan',
        atkAngle: e.currentAttack ? (e.currentAttack.angle ?? 0.5) : null,
        atkThrust: e.currentAttack ? Boolean(e.currentAttack.isThrust) : false,
        atkOff: e.currentAttack ? Boolean(e.currentAttack.offhand) : false,
        atkWeight: e.currentAttack ? (e.currentAttack.weight || 1) : 1,
        defAngle: e.deflectAngle || 0,
        vitals: e.vitals || 1,
        maxVitals: e.maxVitals || 1,
        parryDir: e.parryDir || 1,
        armor: armorSnap
      };
    });

    this.frames.push({
      t,
      wave: combat.wave || 1,
      kills: combat.kills || 0,
      parries: combat.stats?.parries || 0,
      fallenIdx: this.fallenLog.length,
      p: {
        x: p.x,
        z: p.z,
        vx: p.vx || 0,
        vz: p.vz || 0,
        yaw,
        action: p.action || 'idle',
        actionT: p.actionT || 0,
        chamberFrac: p.chamberFrac || 0.22,
        slashAngle: p.slashAngle || 0,
        slashPower: p.slashPower || 1,
        tipX: p.tip ? p.tip.x : 0.08,
        tipY: p.tip ? p.tip.y : 0.16,
        blade: p.build?.blade || 'katana',
        flow: Boolean(p.flowActive),
        guard: Boolean(p.guardActive),
        guardAngle: p.guardBladeAngle || 0,
        dash: (p.dashTimer || 0) > 0,
        hp: p.hp ?? 1,
        maxStamina: p.maxStamina ?? 100
      },
      es
    });

    if (this.frames.length > this._maxFrames) {
      const trim = 2000;
      const cutoffT = this.frames[trim].t;
      this.frames.splice(0, trim);
      this.events = this.events.filter((ev) => ev.t >= cutoffT);
    }
  }

  recordEvent(combat, evt) {
    if (!combat || !combat.active) return;
    const t = combat.elapsed || 0;
    const aliveCount = (combat.enemies || []).filter((e) => e && e.state !== 'defeated').length;
    const wave = combat.wave || 1;
    const isBoss = Boolean(combat.enemy?.isBoss || combat.waveDef?.isBoss);
    const lowHp = (combat.player?.maxStamina ?? 100) < 45;
    this.events.push({ t, aliveCount, wave, isBoss, lowHp, ...evt });
    if (evt.type === 'cut' || evt.type === 'playerHit') {
      this.bloodLog.push({
        t,
        x: evt.x,
        z: evt.z,
        dirX: evt.dirX || 0,
        dirZ: evt.dirZ || 1,
        intensity: evt.type === 'playerHit' ? 0.95 : (evt.lethal ? 1.25 : evt.vitalBreak ? 0.95 : 0.42)
      });
    }
    this.sample(combat, true);
  }

  hasHighlight() {
    if (this.frames.length < 6) return false;
    const span = this.frames[this.frames.length - 1].t - this.frames[0].t;
    return span >= 1.5;
  }

  selectBestHighlight(targetDur = 24) {
    const reels = this.selectHighlightReels(targetDur);
    return reels.length > 0 ? reels[0] : null;
  }

  selectHighlightReels(targetDur = 24) {
    if (!this.hasHighlight()) return [];

    const firstT = this.frames[0].t;
    const lastT = this.frames[this.frames.length - 1].t;
    const totalDur = lastT - firstT;

    const overlaps = (aStart, aEnd, picked) => {
      for (const p of picked) {
        const ov = Math.min(aEnd, p.endT) - Math.max(aStart, p.startT);
        const minLen = Math.max(1, Math.min(aEnd - aStart, p.endT - p.startT));
        if (ov / minLen > 0.45) return true;
      }
      return false;
    };

    const scoreWindow = (wStart, wEnd, mode = 'climax') => {
      let score = 0;
      let kills = 0;
      let perfectKills = 0;
      let parries = 0;
      let perfectParries = 0;
      let flowTriggers = 0;
      let bossHits = 0;
      const killTimes = [];

      for (const ev of this.events) {
        if (ev.t < wStart || ev.t > wEnd) continue;
        const wMult = 1 + Math.min(0.85, ((ev.wave || 1) - 1) * 0.055);
        const isDuo = (ev.aliveCount || 1) >= 2;

        if (ev.type === 'flow') {
          flowTriggers += 1;
          if (mode === 'flow') score += 34;
          else if (mode === 'climax') score += 14 * wMult;
          else if (mode === 'boss' && ev.isBoss) score += 14;
        } else if (ev.type === 'cut') {
          if (ev.lethal) {
            kills += 1;
            killTimes.push(ev.t);
            if (ev.perfect) perfectKills += 1;
            if (ev.isBoss) bossHits += 2;
            if (mode === 'flow') {
              score += ev.perfect ? 18 : 8;
              if (isDuo) score += 4;
            } else if (mode === 'boss') {
              if (ev.isBoss) score += 32 * wMult;
            } else {
              score += 10 * wMult + (ev.perfect ? 3 : 0);
              if (isDuo) score += 6.5;
              if (ev.isBoss) score += 12;
              if (ev.lowHp) score += 4.5;
            }
          } else if (ev.vitalBreak) {
            if (ev.isBoss) bossHits += 1;
            if (mode === 'boss') {
              if (ev.isBoss) score += 22 * wMult;
            } else if (mode === 'climax') {
              score += 11 * wMult + (ev.lowHp ? 3 : 0);
            } else {
              score += 4;
            }
          } else if (mode === 'climax') {
            score += 2;
          }
        } else if (ev.type === 'parry') {
          parries += 1;
          const isPerf = ev.quality === 'perfect' || ev.quality === true;
          if (isPerf) perfectParries += 1;
          if (ev.isBoss) bossHits += 0.6;
          if (mode === 'climax') {
            score += (isPerf ? 9 : 4.5) * wMult + (isDuo ? 3 : 0) + (ev.lowHp ? 2.5 : 0);
          } else if (mode === 'boss' && ev.isBoss) {
            score += (isPerf ? 10 : 5) * wMult;
          } else if (mode === 'flow') {
            score += isPerf ? 3 : 1;
          }
        } else if (ev.type === 'armorHit') {
          const isShatter = ev.kind === 'shatter';
          if (mode === 'climax') {
            score += (isShatter ? 9.5 : 3.5) * wMult + (isDuo ? 2.5 : 0);
          } else if (mode === 'boss' && ev.isBoss) {
            score += (isShatter ? 11 : 4) * wMult;
          }
        } else if (ev.type === 'playerHit') {
          if (mode === 'climax') {
            score += ev.fatal ? 10 : 3.5;
          } else if (mode === 'boss' && ev.isBoss) {
            score += 4;
          }
        }
      }

      // Chained kill burst bonus (3+ kills inside any 9s stretch)
      let maxChain = 0;
      for (let i = 0; i < killTimes.length; i++) {
        let chain = 1;
        for (let j = i + 1; j < killTimes.length; j++) {
          if (killTimes[j] - killTimes[i] <= 9.0) chain++;
        }
        if (chain > maxChain) maxChain = chain;
      }

      if (mode === 'climax') {
        if (parries >= 3) score += parries * 3.2;
        if (kills >= 2 && parries >= 2) score += 15; // True steel-on-steel duel variety!
        if (maxChain >= 3) score += maxChain * 3.5;
        score += (wEnd / Math.max(1, lastT)) * 5.0;
      } else if (mode === 'flow') {
        if (maxChain >= 3) score += maxChain * 6.5;
        if (perfectKills >= 3) score += perfectKills * 3.5;
      }

      return { score, kills, perfectKills, parries, perfectParries, flowTriggers, bossHits };
    };

    // Build shared candidate start anchors across the entire run
    const anchors = new Set();
    if (totalDur <= targetDur + 3) {
      anchors.add(firstT);
    } else {
      for (let t = firstT; t <= lastT - targetDur; t += 1.5) {
        anchors.add(Number(t.toFixed(2)));
      }
      anchors.add(Math.max(firstT, lastT - targetDur));
      for (const ev of this.events) {
        if (ev.type === 'flow' || ev.type === 'parry' || (ev.type === 'cut' && (ev.lethal || ev.vitalBreak))) {
          anchors.add(Math.max(firstT, Math.min(lastT - targetDur, ev.t - 3.0)));
          anchors.add(Math.max(firstT, Math.min(lastT - targetDur, ev.t - targetDur * 0.5)));
          anchors.add(Math.max(firstT, Math.min(lastT - targetDur, ev.t - targetDur + 2.5)));
        }
      }
    }

    const buildClip = (rawStart, rawEnd, titleTag, reelKind) => {
      let wStart = rawStart;
      let wEnd = rawEnd;
      const winEvents = this.events.filter((ev) => ev.t >= wStart && ev.t <= wEnd);
      if (winEvents.length > 0 && reelKind !== 'finale') {
        const firstAction = winEvents[0].t;
        const lastAction = winEvents[winEvents.length - 1].t;
        wStart = Math.max(firstT, Math.min(wStart, firstAction - 1.2));
        if (firstAction - wStart > 2.4) {
          wStart = Math.max(firstT, firstAction - 1.4);
        }
        wEnd = Math.min(lastT, Math.max(lastAction + 1.85, wStart + 8.0));
        if (wEnd - wStart > 28) wEnd = wStart + 28;
      }

      const clipFrames = this.frames.filter((f) => f.t >= wStart - 0.1 && f.t <= wEnd + 0.1);
      if (clipFrames.length < 2) return null;
      const actualStart = clipFrames[0].t;
      const actualEnd = clipFrames[clipFrames.length - 1].t;
      const clipEvents = this.events.filter((ev) => ev.t >= actualStart && ev.t <= actualEnd);
      const stats = scoreWindow(actualStart, actualEnd, 'climax');
      const waveStart = clipFrames[0].wave;
      const waveEnd = clipFrames[clipFrames.length - 1].wave;
      const waveLabel = waveStart === waveEnd ? `波 ${waveStart}` : `波 ${waveStart}–${waveEnd}`;

      return {
        reelKind,
        startT: actualStart,
        endT: actualEnd,
        duration: Math.max(0.5, actualEnd - actualStart),
        frames: clipFrames,
        events: clipEvents,
        fallenLog: this.fallenLog.filter((b) => b.t <= actualEnd),
        initialBlood: this.bloodLog.filter((b) => b.t < actualStart),
        summary: {
          titleTag,
          waveLabel,
          kills: stats.kills,
          perfectKills: stats.perfectKills,
          parries: stats.parries,
          hasFlow: stats.flowTriggers > 0
        }
      };
    };

    const pickBestForMode = (mode, picked, minScore = 1) => {
      let bestStart = firstT;
      let bestEnd = Math.min(lastT, firstT + targetDur);
      let bestRes = null;

      for (const start of anchors) {
        const end = Math.min(lastT, start + targetDur);
        if (overlaps(start, end, picked)) continue;
        const res = scoreWindow(start, end, mode);
        if (res.score >= minScore && (!bestRes || res.score > bestRes.score)) {
          bestRes = res;
          bestStart = start;
          bestEnd = end;
        }
      }
      if (!bestRes) return null;
      return { start: bestStart, end: bestEnd, res: bestRes };
    };

    const reels = [];

    // 1. BEST DUEL: Highest overall steel-on-steel intensity (parries + 2v1 pressure + boss breaks + late-wave kills)
    const climaxPick = pickBestForMode('climax', reels, 0);
    if (climaxPick) {
      const r = climaxPick.res;
      const tag = r.bossHits >= 2
        ? '激闘 · MASTER DUEL'
        : r.parries >= 3 && r.kills >= 2
          ? '激闘 · BEST DUEL'
          : r.flowTriggers > 0
            ? '連斬 · FLOW STREAK'
            : '激闘 · FIERCEST';
      const clip = buildClip(climaxPick.start, climaxPick.end, tag, 'best');
      if (clip) reels.push(clip);
    }

    if (totalDur > targetDur + 6) {
      // 2. FLOW: Cleanest uncontested kill streak (only if genuinely distinct from Climax)
      const flowPick = pickBestForMode('flow', reels, 36);
      if (flowPick && (flowPick.res.flowTriggers > 0 || flowPick.res.perfectKills >= 3)) {
        const clip = buildClip(flowPick.start, flowPick.end, '連斬 · FLOW STREAK', 'flow');
        if (clip) reels.push(clip);
      }

      // 3. BOSS DUEL or FINAL STAND (whichever is distinct and adds a fresh highlight)
      const bossPick = pickBestForMode('boss', reels, 28);
      if (bossPick && bossPick.res.bossHits >= 2) {
        const clip = buildClip(bossPick.start, bossPick.end, '達人 · BOSS DUEL', 'boss');
        if (clip) reels.push(clip);
      }

      if (reels.length < 3) {
        const finStart = Math.max(firstT, lastT - targetDur);
        const finEnd = lastT;
        if (!overlaps(finStart, finEnd, reels)) {
          const lastFrame = this.frames[this.frames.length - 1];
          const finTag = (lastFrame?.p?.hp ?? 1) <= 0 ? '最期 · FINAL STAND' : '勝 · FINALE';
          const clip = buildClip(finStart, finEnd, finTag, 'finale');
          if (clip) reels.push(clip);
        }
      }
    }

    return reels;
  }
}

export class ReplayPlayer {
  constructor(clip, callbacks = {}) {
    this.clip = clip;
    this.cb = callbacks;
    this.cameraMode = 'orbit'; // 'orbit' | 'low' | 'overhead'
    this.loop = true;
    this.restart();
  }

  restart() {
    this.playing = true;
    this.finished = false;
    this.curT = this.clip.startT;
    this.eventCursor = 0;
    this.slowMoTimer = 0;
    this.slowMoScale = 1.0;
    this.cameraShake = 0;
    this.orbitAngle = 0.55;
    this.cb.onReset?.(this.clip);
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
  }

  togglePlay() {
    if (this.finished) {
      this.restart();
      return true;
    }
    this.playing = !this.playing;
    return this.playing;
  }

  getProgress() {
    return Math.max(0, Math.min(1, (this.curT - this.clip.startT) / this.clip.duration));
  }

  update(dt) {
    this.cameraShake = Math.max(0, this.cameraShake - dt * 4.5);

    if (this.playing && !this.finished) {
      if (this.slowMoTimer > 0) {
        this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
        const targetScale = this.slowMoTimer > 0 ? this.slowMoScale : 1.0;
        this.currentScale = lerp(this.currentScale ?? 1.0, targetScale, Math.min(1, dt * 16));
      } else {
        this.currentScale = lerp(this.currentScale ?? 1.0, 1.0, Math.min(1, dt * 10));
      }

      const simDt = dt * (this.currentScale || 1.0);
      this.curT += simDt;
      this.orbitAngle += dt * (this.cameraMode === 'overhead' ? 0.22 : 0.30);

      // Fire discrete FX/SFX events in exact chronological order
      const evs = this.clip.events;
      while (this.eventCursor < evs.length && evs[this.eventCursor].t <= this.curT) {
        const ev = evs[this.eventCursor++];
        this._dispatchEvent(ev);
      }

      if (this.curT >= this.clip.endT) {
        if (this.loop) {
          this.restart();
        } else {
          this.curT = this.clip.endT;
          this.finished = true;
          this.playing = false;
          this.cb.onComplete?.();
        }
      }
    }

    return this._sampleState();
  }

  _dispatchEvent(ev) {
    if (ev.type === 'cut') {
      if (ev.lethal) {
        this.cameraShake = Math.max(this.cameraShake, 0.44);
      } else if (ev.vitalBreak) {
        this.cameraShake = Math.max(this.cameraShake, 0.36);
      }
      this.cb.onCut?.(ev);
    } else if (ev.type === 'parry') {
      if (ev.quality === 'perfect' || ev.quality === true) {
        this.cameraShake = Math.max(this.cameraShake, 0.36);
      }
      this.cb.onParry?.(ev);
    } else if (ev.type === 'armorHit') {
      this.cameraShake = Math.max(this.cameraShake, ev.kind === 'shatter' ? 0.45 : 0.24);
      this.cb.onArmorHit?.(ev);
    } else if (ev.type === 'playerHit') {
      this.cameraShake = Math.max(this.cameraShake, 0.65);
      this.cb.onPlayerHit?.(ev);
    } else if (ev.type === 'flow') {
      this.cb.onFlow?.(ev);
    } else if (ev.type === 'dash') {
      this.cb.onDash?.(ev);
    }
  }

  _sampleState() {
    const frames = this.clip.frames;
    let hi = frames.length - 1;
    let lo = 0;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (frames[mid].t < this.curT) lo = mid + 1;
      else hi = mid;
    }
    const idxB = Math.max(0, Math.min(frames.length - 1, lo));
    const idxA = Math.max(0, idxB - 1);
    const fa = frames[idxA];
    const fb = frames[idxB];
    const span = fb.t - fa.t;
    const alpha = span > 1e-4 ? Math.max(0, Math.min(1, (this.curT - fa.t) / span)) : 0;

    // Interpolate player smoothly
    const pa = fa.p;
    const pb = fb.p;
    const sameAction = pa.action === pb.action && pb.actionT >= pa.actionT;
    const curAction = alpha < 0.5 ? pa.action : pb.action;

    // Look ahead up to 0.22s for an upcoming slash/thrust so the 3rd-person blade visibly draws back
    // into a long, flowing samurai windup (matching the live mouse/finger draw before onSlash fires!)
    let anticipation = null;
    if (curAction === 'idle' && !(alpha < 0.5 ? pa.guard : pb.guard)) {
      const lookAhead = 0.22;
      for (let k = idxB; k < frames.length; k++) {
        const fk = frames[k];
        const dtAhead = fk.t - this.curT;
        if (dtAhead > lookAhead) break;
        if (dtAhead >= 0 && (fk.p.action === 'slash' || fk.p.action === 'thrust')) {
          anticipation = {
            type: fk.p.action,
            angle: fk.p.slashAngle || 0,
            progress: Math.max(0, Math.min(1, 1 - dtAhead / lookAhead))
          };
          break;
        }
      }
    }

    // Look behind up to 0.22s for a just-completed slash so the blade glides through zanshin follow-through
    let followThrough = null;
    if (curAction === 'idle' && !(alpha < 0.5 ? pa.guard : pb.guard)) {
      const lookBack = 0.22;
      for (let k = idxA; k >= 0; k--) {
        const fk = frames[k];
        const dtBehind = this.curT - fk.t;
        if (dtBehind > lookBack) break;
        if (dtBehind >= 0 && fk.p.action === 'slash') {
          followThrough = {
            angle: fk.p.slashAngle || 0,
            progress: Math.max(0, Math.min(1, dtBehind / lookBack))
          };
          break;
        }
      }
    }

    const player = {
      x: lerp(pa.x, pb.x, alpha),
      z: lerp(pa.z, pb.z, alpha),
      vx: lerp(pa.vx, pb.vx, alpha),
      vz: lerp(pa.vz, pb.vz, alpha),
      yaw: lerpAngle(pa.yaw, pb.yaw, alpha),
      action: curAction,
      actionT: sameAction ? lerp(pa.actionT, pb.actionT, alpha) : (alpha < 0.5 ? pa.actionT : pb.actionT),
      chamberFrac: pb.chamberFrac || 0.22,
      slashAngle: sameAction ? lerpAngle(pa.slashAngle, pb.slashAngle, alpha) : (alpha < 0.5 ? pa.slashAngle : pb.slashAngle),
      slashPower: lerp(pa.slashPower, pb.slashPower, alpha),
      anticipation,
      followThrough,
      tip: {
        x: lerp(pa.tipX ?? 0.08, pb.tipX ?? 0.08, alpha),
        y: lerp(pa.tipY ?? 0.16, pb.tipY ?? 0.16, alpha)
      },
      guardActive: alpha < 0.5 ? pa.guard : pb.guard,
      guardBladeAngle: lerpAngle(pa.guardAngle, pb.guardAngle, alpha),
      dashTimer: (alpha < 0.5 ? pa.dash : pb.dash) ? 0.15 : 0,
      flowActive: alpha < 0.5 ? pa.flow : pb.flow,
      hp: alpha < 0.5 ? pa.hp : pb.hp,
      maxStamina: lerp(pa.maxStamina, pb.maxStamina, alpha),
      bladeBlood: 0.4,
      build: { blade: pb.blade || 'katana', passives: [] }
    };

    // Interpolate enemies matched by id
    const mapB = new Map();
    for (const eb of fb.es) mapB.set(eb.id, eb);
    const enemies = [];
    for (const ea of fa.es) {
      const eb = mapB.get(ea.id);
      if (eb) {
        const sameSt = ea.st === eb.st && eb.stT >= ea.stT;
        const atkAngle = (alpha < 0.5 ? ea.atkAngle : eb.atkAngle);
        enemies.push({
          id: ea.id,
          archetype: ea.arch,
          isBoss: ea.boss,
          x: lerp(ea.x, eb.x, alpha),
          z: lerp(ea.z, eb.z, alpha),
          vx: lerp(ea.vx, eb.vx, alpha),
          vz: lerp(ea.vz, eb.vz, alpha),
          state: alpha < 0.5 ? ea.st : eb.st,
          stateT: sameSt ? lerp(ea.stT, eb.stT, alpha) : (alpha < 0.5 ? ea.stT : eb.stT),
          stateDur: eb.stDur || 0.5,
          stance: alpha < 0.5 ? ea.stance : eb.stance,
          currentAttack: atkAngle !== null ? {
            angle: atkAngle,
            isThrust: alpha < 0.5 ? ea.atkThrust : eb.atkThrust,
            offhand: alpha < 0.5 ? ea.atkOff : eb.atkOff,
            weight: alpha < 0.5 ? ea.atkWeight : eb.atkWeight
          } : null,
          deflectAngle: eb.defAngle || 0,
          vitals: eb.vitals,
          maxVitals: eb.maxVitals,
          parryDir: eb.parryDir || 1,
          armor: alpha < 0.5 ? (ea.armor || null) : (eb.armor || null)
        });
      } else if (alpha < 0.65) {
        enemies.push({
          id: ea.id,
          archetype: ea.arch,
          isBoss: ea.boss,
          x: ea.x,
          z: ea.z,
          vx: ea.vx,
          vz: ea.vz,
          state: ea.st,
          stateT: ea.stT,
          stateDur: ea.stDur || 0.5,
          stance: ea.stance,
          currentAttack: ea.atkAngle !== null ? {
            angle: ea.atkAngle,
            isThrust: ea.atkThrust,
            offhand: ea.atkOff,
            weight: ea.atkWeight
          } : null,
          deflectAngle: ea.defAngle || 0,
          vitals: ea.vitals,
          maxVitals: ea.maxVitals,
          parryDir: ea.parryDir || 1,
          armor: ea.armor || null
        });
      }
    }

    const fallenBlades = this.clip.fallenLog.filter((b) => b.t <= this.curT);

    return {
      isReplay: true,
      active: true,
      finished: false,
      wave: fb.wave,
      kills: fb.kills,
      elapsed: this.curT,
      cameraShake: this.cameraShake,
      parryZoom: 0,
      pivotTimer: 0,
      targetSwitchTimer: 0,
      player,
      enemies,
      enemy: enemies[0] || null,
      waitingLine: [],
      projectiles: [],
      fallenBlades,
      replayMeta: {
        cameraMode: this.cameraMode,
        orbitAngle: this.orbitAngle,
        timeScale: this.currentScale || 1.0,
        progress: this.getProgress(),
        summary: this.clip.summary
      }
    };
  }
}
