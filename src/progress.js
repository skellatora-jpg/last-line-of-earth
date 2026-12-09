// Progression & persistence: XP/levels, skill tree, unlocks, Dragon Balls, intel, settings, difficulty.
import { G } from './core.js';
import { SFX, Audio } from './audio.js';
import { UI } from './ui.js';

const KEY = 'dbllo_save_v1';
export const DEFAULT_SETTINGS = { master: 0.8, sfx: 0.8, music: 0.6, voice: 0.7, blips: true, subtitles: true, subSize: 1, speedLines: true, impactFlash: true, bossCards: true, sensitivity: 1, invertY: false, fov: 95, shake: 1, quality: 2, difficulty: 1 };

export const SKILLS = [
  { id: 'vitality', name: 'Saiyan Conditioning', max: 3, cost: 1, desc: '+20 max health per rank.' },
  { id: 'shield', name: 'GP Shield Capacitor', max: 3, cost: 1, desc: '+25 shield, faster recharge per rank.' },
  { id: 'dash', name: 'Dash Thrusters', max: 2, cost: 2, desc: '+1 dash charge per rank.' },
  { id: 'afterimage', name: 'Afterimage Technique', max: 2, cost: 1, req: 'dash', desc: 'Dashes grant longer invulnerability and leave a ki afterimage.' },
  { id: 'ki', name: 'Ki Control', max: 3, cost: 1, desc: '+25 max ki and faster ki regeneration.' },
  { id: 'kiai', name: 'Kiai Shockwave [X]', max: 3, cost: 2, req: 'ki', desc: 'Unlock a ki shout that deflects nearby projectiles and blasts enemies. Ranks increase radius & melee power.' },
  { id: 'marksman', name: 'Marksman', max: 3, cost: 1, desc: '+10% weapon damage, +5% fire rate per rank.' },
  { id: 'ammo', name: 'Capsule Ammo Packs', max: 2, cost: 1, desc: '+25% ammo capacity per rank.' },
  { id: 'scavenger', name: 'Scavenger', max: 2, cost: 1, desc: 'Enemies drop more pickups.' },
  { id: 'grappleStrike', name: 'Grapple Strike', max: 2, cost: 2, desc: 'Grappling onto an enemy ends in a devastating flying kick.' },
  { id: 'ultimate', name: 'Last Line Mastery [V]', max: 2, cost: 2, reqFlag: 'ultimate', desc: 'Empowers your Last Line ki beam (unlocked by story).' },
];
export const WISHES = [ // one wish is in force at a time; the dragon can be summoned again to change it
  { id: 'onehit', name: 'ONE-HIT KILLS', tag: 'POWER BEYOND MORTALS', desc: 'Every enemy falls to a single hit from any weapon. Bosses take four times the damage.' },
  { id: 'arsenal', name: 'ENDLESS ARSENAL', tag: 'EVERY WEAPON, NO RELOADS', desc: 'Carry every weapon in the game from the first mission, and never run out of ammunition.' },
  { id: 'fly', name: 'FLIGHT', tag: 'FLY LIKE A Z FIGHTER', desc: 'On foot you can fly: jump, then hold JUMP to climb and SLIDE to sink. Let go to hover.' },
];
export const DIFFICULTIES = [
  { name: 'RECRUIT', dmg: 0.6, hp: 0.8, bh: 0.8, acc: 0.8, fire: 0.85, bossHp: 0.75 },
  { name: 'SOLDIER', dmg: 1, hp: 1, bh: 1, acc: 1, fire: 1, bossHp: 1 },
  { name: 'ELITE', dmg: 1.35, hp: 1.25, bh: 1.18, acc: 1.25, fire: 1.2, bossHp: 1.25 },
  { name: 'LEGENDARY', dmg: 1.8, hp: 1.5, bh: 1.35, acc: 1.5, fire: 1.35, bossHp: 1.5 },
];

function fresh() {
  return { level: 1, xp: 0, points: 1, skills: {}, flags: {}, weapons: ['blaster', 'rifle'], completed: {}, best: {}, dragonBalls: [], intel: [], wish: null, sideDone: {}, endless: { best: 0 }, bossRush: { best: null }, ammoStart: { rifle: 180, shells: 16, cells: 12, rail: 8 }, playTime: 0 };
}
export const Progress = {
  load() {
    let s = null; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    G.save = Object.assign(fresh(), s && s.save || {});
    G.settings = Object.assign({}, DEFAULT_SETTINGS, s && s.settings || {});
    if (G.save.wish && !WISHES.some(w => w.id === G.save.wish)) { G.save.flags.legendary = true; G.save.wish = null; } // a wish from an older version
    this.applyDifficulty();
  },
  save() { try { localStorage.setItem(KEY, JSON.stringify({ save: G.save, settings: G.settings })); } catch (e) {} },
  reset() { G.save = fresh(); this.save(); },
  hasSave() { return !!(G.save && Object.keys(G.save.completed).length); },
  xpFor(level) { return Math.round(120 * Math.pow(level, 1.45)); },
  addXP(n, label) {
    if (!n || !G.save) return; G.save.xp += n; G.stats && (G.stats.xp += n);
    if (label) UI.toast(`${label}  +${n} XP`, '#ffe060', 1.2); else UI.xpPop && UI.xpPop(n);
    while (G.save.xp >= this.xpFor(G.save.level)) { G.save.xp -= this.xpFor(G.save.level); G.save.level++; G.save.points++; SFX.play('levelUp'); UI.banner(`LEVEL ${G.save.level}`, 'Skill point earned — open SKILLS in the pause menu'); }
  },
  skill(id) { return G.save.skills[id] || 0; },
  canBuy(sk) {
    const r = this.skill(sk.id); if (r >= sk.max) return false; if (G.save.points < sk.cost) return false;
    if (sk.req && !this.skill(sk.req)) return false; if (sk.reqFlag && !G.save.flags[sk.reqFlag]) return false; return true;
  },
  buy(id) { const sk = SKILLS.find(s => s.id === id); if (!sk || !this.canBuy(sk)) return false; G.save.points -= sk.cost; G.save.skills[id] = this.skill(id) + 1; this.save(); SFX.play('uiOk'); return true; },
  respec() { let refund = 0; for (const sk of SKILLS) refund += (G.save.skills[sk.id] || 0) * sk.cost; G.save.points += refund; G.save.skills = {}; this.save(); },
  unlockWeapon(id) { if (!G.save.weapons.includes(id)) { G.save.weapons.push(id); this.save(); if (G.player) { if (G.wish !== 'arsenal') G.player.weapons = this.unlockedWeapons(); G.player.selectWeapon(id); } } },
  unlockedWeapons() { return G.save.weapons.slice(); },
  setFlag(f, v = true) { G.save.flags[f] = v; this.save(); },
  has(f) { return !!G.save.flags[f]; },
  collectDragonBall(n) {
    if (G.save.dragonBalls.includes(n)) return; G.save.dragonBalls.push(n); this.save();
    UI.banner(`${n}-STAR DRAGON BALL`, `${G.save.dragonBalls.length} / 7 collected`);
    if (G.save.dragonBalls.length === 7) setTimeout(() => UI.banner('ALL SEVEN DRAGON BALLS', 'Summon the Eternal Dragon from the main menu'), 3500);
  },
  collectIntel(id) { if (G.save.intel.includes(id)) return; G.save.intel.push(id); this.save(); UI.banner('INTEL RECOVERED', 'Read it in the Archive'); this.addXP(50); },
  makeWish(id) { G.save.wish = id || null; if (id) G.save.flags.legendary = true; this.save(); this.applyDifficulty(); }, // meeting the dragon also unlocks LEGENDARY difficulty
  applyDifficulty() {
    const d = DIFFICULTIES[G.settings.difficulty ?? 1] || DIFFICULTIES[1];
    G.difficultyDmg = d.dmg; G.difficultyHp = d.hp; G.difficultyBH = d.bh; G.difficultyAcc = d.acc; G.difficultyFire = d.fire; G.difficultyBossHp = d.bossHp;
    G.difficultyDmgTaken = 1; G.wish = G.save && G.save.wish || null;
    G.wishDamage = G.wish === 'onehit' ? 4 : 1; // what bosses feel; ordinary enemies simply die (actors.js)
  },
  completeMission(id, stats) {
    const first = !G.save.completed[id]; G.save.completed[id] = true;
    const b = G.save.best[id]; const score = stats.score;
    if (!b || score > b.score) G.save.best[id] = { score, time: stats.time, rank: stats.rank };
    this.save(); return first;
  },
};
