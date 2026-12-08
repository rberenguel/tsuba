// TSUBA — Between-Wave Offerings (Blades, Techniques, Cursed Techniques & Recovery)

export const BLADE_STATS = {
  katana: {
    reach: 2.52,
    thrustReach: 2.92,
    chamberMult: 1.0,
    staminaCostMult: 1.0,
    moveSpeedMult: 1.0,
    parryLeverage: 1.0,
    guardSinMin: 0.36,
    zeroParryRecoil: false,
    vitalNorm: 0.145,
    grazeLethal: false,
    selfBleedOnSwing: 0
  },
  nodachi: {
    reach: 3.06,
    thrustReach: 3.45,
    chamberMult: 1.32,
    staminaCostMult: 1.28,
    moveSpeedMult: 0.94,
    parryLeverage: 1.35,
    guardSinMin: 0.36,
    zeroParryRecoil: false,
    vitalNorm: 0.145,
    grazeLethal: false,
    selfBleedOnSwing: 0
  },
  wakizashi: {
    reach: 2.08,
    thrustReach: 2.45,
    chamberMult: 0.55,
    staminaCostMult: 0.70,
    moveSpeedMult: 1.18,
    parryLeverage: 0.75,
    guardSinMin: 0.36,
    zeroParryRecoil: false,
    vitalNorm: 0.145,
    grazeLethal: false,
    selfBleedOnSwing: 0
  },
  niten: {
    reach: 2.46,
    thrustReach: 2.86,
    chamberMult: 0.92,
    staminaCostMult: 1.0,
    moveSpeedMult: 1.04,
    parryLeverage: 1.04,
    guardSinMin: 0.20,
    zeroParryRecoil: true,
    vitalNorm: 0.112,
    grazeLethal: false,
    selfBleedOnSwing: 0
  },
  muramasa: {
    reach: 2.58,
    thrustReach: 2.98,
    chamberMult: 0.94,
    staminaCostMult: 1.05,
    moveSpeedMult: 1.02,
    parryLeverage: 1.08,
    guardSinMin: 0.36,
    zeroParryRecoil: false,
    vitalNorm: 0.145,
    grazeLethal: true,
    selfBleedOnSwing: 1.0
  },
  bokken: {
    reach: 2.58,
    thrustReach: 2.94,
    chamberMult: 0.92,
    staminaCostMult: 0.90,
    moveSpeedMult: 1.04,
    parryLeverage: 1.38,
    guardSinMin: 0.30,
    zeroParryRecoil: false,
    vitalNorm: 0.165,
    grazeLethal: false,
    nonLethalFirstHit: true,
    parryStaggerBonus: 0.42,
    parryKnockback: true,
    selfBleedOnSwing: 0
  }
};

export const UPGRADE_CATALOG = [
  // --- BLADES (Change / add weapon) ---
  {
    id: 'blade_nodachi',
    bladeId: 'nodachi',
    slot: 'blade',
    kind: 'overloaded',
    seal: '刀',
    kanji: '野太刀',
    name: 'Nodachi',
    what: 'Change blade',
    pros: ['Longer reach · heavier parries'],
    cons: ['Slower, heavier swings']
  },
  {
    id: 'blade_wakizashi',
    bladeId: 'wakizashi',
    slot: 'blade',
    kind: 'blade',
    seal: '刀',
    kanji: '脇差',
    name: 'Wakizashi',
    what: 'Change blade',
    pros: ['Faster swings & footwork'],
    cons: ['Shorter reach · lighter parries']
  },
  {
    id: 'blade_niten',
    bladeId: 'niten',
    slot: 'blade',
    kind: 'blade',
    seal: '二',
    kanji: '二天',
    name: 'Twin Blades',
    what: 'Add off-hand blade',
    pros: ['Wider guard · instant parry recovery'],
    cons: ['Must cut dead-center to 1-shot']
  },
  {
    id: 'blade_muramasa',
    bladeId: 'muramasa',
    slot: 'blade',
    kind: 'overloaded',
    seal: '呪',
    kanji: '村正',
    name: 'Muramasa',
    what: 'New cursed blade',
    pros: ['Even glancing hits kill'],
    cons: ['Every swing wounds you']
  },
  {
    id: 'blade_bokken',
    bladeId: 'bokken',
    slot: 'blade',
    kind: 'blade',
    seal: '木',
    kanji: '木刀',
    name: 'Bokken',
    what: 'Change blade (oak)',
    pros: ['Huge parry stagger · knocks enemies back'],
    cons: ['Takes two clean hits to defeat an enemy']
  },

  // --- CLEAN TECHNIQUES (Pure passive upgrades) ---
  {
    id: 'maai_ring',
    slot: 'passive',
    kind: 'kata',
    seal: '型',
    kanji: '間合',
    name: 'Maai Ring',
    what: 'Visual aid',
    pros: ['Shows your blade reach on the ground'],
    cons: []
  },
  {
    id: 'mushin',
    slot: 'passive',
    kind: 'kata',
    seal: '型',
    kanji: '無心',
    name: 'Mushin',
    what: 'Parry technique',
    pros: ['Clean parries make your next cut instant'],
    cons: []
  },
  {
    id: 'iron_tsuba',
    slot: 'passive',
    kind: 'kata',
    seal: '型',
    kanji: '鉄鍔',
    name: 'Iron Tsuba',
    what: 'Guard technique',
    pros: ['Hold-guard blocks heavy blades · easier guard parry'],
    cons: []
  },
  {
    id: 'swallow_reversal',
    slot: 'passive',
    kind: 'kata',
    seal: '型',
    kanji: '燕返し',
    name: 'Swallow Reversal',
    what: 'Slash technique',
    pros: ['Swiping back right after a block breaks their guard'],
    cons: []
  },
  {
    id: 'zanshin',
    slot: 'passive',
    kind: 'kata',
    seal: '型',
    kanji: '残心',
    name: 'Zanshin',
    what: 'Kill technique',
    pros: ['Killing an enemy briefly staggers nearby rivals'],
    cons: []
  },
  {
    id: 'kuzushi',
    slot: 'passive',
    kind: 'kata',
    seal: '型',
    kanji: '崩し',
    name: 'Long Stagger',
    what: 'Parry technique',
    pros: ['Parries leave enemies staggered much longer'],
    cons: []
  },

  // --- CURSED TECHNIQUES (Strong power at a steep cost) ---
  {
    id: 'glass_edge',
    slot: 'passive',
    kind: 'overloaded',
    seal: '狂',
    kanji: '薄刃',
    name: 'Glass Edge',
    what: 'Cursed technique',
    pros: ['Faster swings & thrusts'],
    cons: ['Enemy hits wound much deeper']
  },
  {
    id: 'tunnel_gaze',
    slot: 'passive',
    kind: 'overloaded',
    seal: '狂',
    kanji: '一点',
    name: 'Tunnel Gaze',
    what: 'Cursed technique',
    pros: ['Enemy swings are noticeably slower'],
    cons: ['Slower strafing & backing up']
  },
  {
    id: 'one_cut',
    slot: 'passive',
    kind: 'overloaded',
    seal: '狂',
    kanji: '一太刀',
    name: 'One Cut',
    what: 'Cursed technique',
    pros: ['Your slashes cut straight through enemy guards'],
    cons: ['Any enemy hit kills you instantly']
  },

  // --- RECOVERY (Repeatable) ---
  {
    id: 'bind_wounds',
    slot: 'triage',
    kind: 'triage',
    seal: '癒',
    kanji: '手当て',
    name: 'Bind Wounds',
    what: 'Full recovery',
    pros: ['Heal all wounds & tiredness'],
    cons: []
  }
];

const BY_ID = new Map(UPGRADE_CATALOG.map((u) => [u.id, u]));

export function getUpgradeById(id) {
  return BY_ID.get(id) || null;
}

function pickRandom(arr, excludeIds) {
  const pool = arr.filter((u) => !excludeIds.has(u.id));
  if (pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Decides whether to offer a between-wave pair of faded washi cards (returns null to skip silently).
 * - Wave 1: always offers (teaches the system right away)
 * - Pre-boss waves (4, 9, 14...): offers Recovery vs Major Blade/Technique choice
 * - Post-boss waves (5, 10, 15...): always offers a strong Master pair
 * - Other waves: ~75% chance of an offering
 */
export function rollBetweenWaveOffer(waveCleared, player, duoMode = false) {
  const isPreBoss = (waveCleared % 5) === 4;
  const isPostBoss = (waveCleared % 5) === 0;
  const criticallyWounded = (player.maxStamina ?? 100) < 50;

  // Keep pacing brisk & unpredictable: ~25% of non-milestone waves offer nothing at all
  // (never skip when critically wounded < 50% health so the heal-vs-power dilemma always fires)
  if (!criticallyWounded && waveCleared > 1 && !isPreBoss && !isPostBoss && Math.random() < 0.25) {
    return null;
  }

  const owned = new Set(player.build?.passives || []);
  const currentBlade = player.build?.blade || 'katana';
  const exclude = new Set(owned);
  for (const u of UPGRADE_CATALOG) {
    if (u.slot === 'blade' && u.bladeId === currentBlade) exclude.add(u.id);
  }
  // Unlock Zanshin from Wave 3+ in 1v1 (immediately in 2v1) so Bokken + Zanshin is genuinely buildable before Wave 7 duo fights!
  if (!duoMode && waveCleared < 3) {
    exclude.add('zanshin');
  }

  const blades = UPGRADE_CATALOG.filter((u) => u.slot === 'blade');
  const katas = UPGRADE_CATALOG.filter((u) => u.kind === 'kata');
  const overloaded = UPGRADE_CATALOG.filter((u) => u.kind === 'overloaded' && u.slot === 'passive');
  const triage = BY_ID.get('bind_wounds');
  // "Good" cards for low-HP tension: drawback-free techniques + powerhouse blades (Muramasa & Bokken)
  const goodCards = UPGRADE_CATALOG.filter(
    (u) => u.id !== 'bind_wounds' && (
      (Array.isArray(u.cons) && u.cons.length === 0) ||
      u.id === 'blade_muramasa' ||
      u.id === 'blade_bokken'
    )
  );

  // Blade synergy nudge: holding Bokken boosts Zanshin (Musashi); holding Nodachi boosts Swallow Reversal (Kojirō)
  let synergyCard = null;
  if (currentBlade === 'bokken' && !exclude.has('zanshin')) {
    synergyCard = BY_ID.get('zanshin');
  } else if (currentBlade === 'nodachi' && !exclude.has('swallow_reversal')) {
    synergyCard = BY_ID.get('swallow_reversal');
  }

  const cards = [];

  // Under 50% health: ALWAYS pair Bind Wounds against one strong, tempting "good" card
  // (drawback-free kata, Muramasa, or Bokken) to force the gamble: heal now or push your luck?
  if (criticallyWounded) {
    cards.push(triage);
    exclude.add(triage.id);
    if (synergyCard && Math.random() < 0.50) {
      cards.push(synergyCard);
      exclude.add(synergyCard.id);
    } else {
      const temptation = pickRandom(goodCards, exclude) || pickRandom([...blades, ...overloaded, ...katas], exclude);
      if (temptation) {
        cards.push(temptation);
        exclude.add(temptation.id);
      }
    }
    return cards.length > 0 ? cards : null;
  }

  if (isPreBoss) {
    // Recovery vs power dilemma right before Iaido Master / Kensei / Warlord
    if (player.maxStamina < 95) {
      cards.push(triage);
      exclude.add(triage.id);
    }
    if (synergyCard && cards.length < 2 && Math.random() < 0.50) {
      cards.push(synergyCard);
      exclude.add(synergyCard.id);
    }
    const majorPool = [...blades, ...overloaded, ...katas];
    while (cards.length < 2) {
      const c = pickRandom(majorPool, exclude);
      if (!c) break;
      cards.push(c);
      exclude.add(c.id);
    }
    return cards.length > 0 ? cards : null;
  }

  if (isPostBoss) {
    // Reward after felling a Master: strong blade or technique
    if (synergyCard && Math.random() < 0.55) {
      cards.push(synergyCard);
      exclude.add(synergyCard.id);
    }
    if (cards.length < 2) {
      const first = pickRandom([...blades, ...overloaded], exclude) || pickRandom(katas, exclude);
      if (first) {
        cards.push(first);
        exclude.add(first.id);
      }
    }
    while (cards.length < 2) {
      const second = pickRandom([...katas, ...overloaded, ...blades], exclude);
      if (!second) break;
      cards.push(second);
      exclude.add(second.id);
    }
    return cards.length > 0 ? cards : null;
  }

  // Regular wave offering: mix blades, clean techniques, cursed trade-offs, and recovery when wounded
  const needsHeal = player.maxStamina <= 72 && Math.random() < 0.45;
  if (needsHeal) {
    cards.push(triage);
    exclude.add(triage.id);
  }
  if (synergyCard && cards.length < 2 && Math.random() < 0.48) {
    cards.push(synergyCard);
    exclude.add(synergyCard.id);
  }

  while (cards.length < 2) {
    const r = Math.random();
    let pick = null;
    if (r < 0.36) {
      pick = pickRandom(blades, exclude);
    } else if (r < 0.72) {
      pick = pickRandom(katas, exclude);
    } else {
      pick = pickRandom(overloaded, exclude);
    }
    if (!pick) {
      pick = pickRandom([...katas, ...blades, ...overloaded], exclude);
    }
    if (!pick) break;
    cards.push(pick);
    exclude.add(pick.id);
  }

  return cards.length > 0 ? cards : null;
}
