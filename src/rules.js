import * as THREE from 'three';
import { MODES } from './config.js';

export class Rules {
  constructor(game) { this.game = game; this.scores = [0, 0]; this.timeLeft = 300; this.tick = 0; this.flagReset = [0, 0]; }
  get teams() { return MODES[this.game.mode]?.teams ?? true; }
  reset(mode) {
    const g = this.game; this.scores = [0, 0]; this.timeLeft = MODES[mode].duration; this.tick = 0;
    for (const f of g.world.flags) { f.carrier = null; f.group.position.copy(f.home); f.group.visible = mode === 'ctf'; }
    for (const p of g.world.points) { p.owner = -1; p.progress = 0; p.ring.visible = mode === 'military' || (mode === 'hill' && p.name === 'A'); p.ring.material.color.setHex(0xf1d477); }
    this.flagReset = [0, 0];
  }
  kill(attacker, victim) {
    const g = this.game;
    for (const f of g.world.flags) if (f.carrier === victim) { f.carrier = null; f.group.position.copy(victim.position); this.flagReset[f.team] = 18; }
    if (g.mode === 'infection' && attacker?.team === 1) {
      victim.team = 1; if (victim === g.player) { g.ui.toast('ТЫ ЗАРАЖЁН · догоняй выживших'); g.player.handsMode = true; }
    }
    if (attacker && (g.mode === 'tdm' || g.mode === 'military')) this.scores[attacker.team]++;
  }
  update(dt) {
    const g = this.game;
    if (g.network.connected) { this.timeLeft = Math.max(0, (g.network.endsAt - Date.now()) / 1000); return; }
    if (this.timeLeft > 0) this.timeLeft = Math.max(0, this.timeLeft - dt);
    const entities = [g.player, ...g.bots.list].filter(e => e.hp > 0);
    if (g.mode === 'ctf') this.flags(dt, entities);
    if (g.mode === 'hill' || g.mode === 'military') this.capture(dt, entities);
    if (g.mode === 'infection') {
      const survivors = [g.player, ...g.bots.list].filter(e => e.team === 0);
      this.scores = [survivors.length, g.bots.list.length + 1 - survivors.length];
      if (!survivors.length) { g.endMatch(g.player.team === 1, 'Все бойцы заражены'); return; }
      if (this.timeLeft === 0) { g.endMatch(g.player.team === 0, 'Выжившие удержались до эвакуации'); return; }
    }
    if (g.mode !== 'sandbox' && g.mode !== 'infection') {
      const target = MODES[g.mode].target;
      if (g.mode === 'ffa') {
        const best = [g.player, ...g.bots.list].sort((a, b) => b.kills - a.kills)[0];
        this.scores = [g.player.kills, Math.max(0, ...g.bots.list.map(b => b.kills))];
        if (best.kills >= target || this.timeLeft === 0) g.endMatch(best === g.player, `${best.name} — лучший боец`);
      } else if (Math.max(...this.scores) >= target || this.timeLeft === 0) {
        g.endMatch(this.scores[g.player.team] > this.scores[1 - g.player.team], 'Операция завершена');
      }
    }
  }
  flags(dt, entities) {
    const g = this.game;
    for (const f of g.world.flags) {
      if (f.carrier) {
        f.group.position.copy(f.carrier.position).add(new THREE.Vector3(0, 1.3, .5));
        const home = g.world.flags[f.carrier.team];
        if (!home.carrier && home.group.position.distanceTo(home.home) < 1 && f.carrier.position.distanceTo(home.home) < 3.4) {
          this.scores[f.carrier.team]++; if (f.carrier === g.player) g.reward(100, 35);
          g.ui.toast(`${f.carrier.name} доставил флаг!`); f.carrier = null; f.group.position.copy(f.home); g.audio.pickup();
        }
      } else {
        if (this.flagReset[f.team] > 0) { this.flagReset[f.team] -= dt; if (this.flagReset[f.team] <= 0) f.group.position.copy(f.home); }
        for (const e of entities) if (e.position.distanceTo(f.group.position) < 2.5) {
          if (e.team !== f.team) { f.carrier = e; this.flagReset[f.team] = 0; g.ui.toast(`${e.name} взял флаг`); break; }
          if (f.group.position.distanceTo(f.home) > 1) { f.group.position.copy(f.home); this.flagReset[f.team] = 0; g.ui.toast('Флаг возвращён'); }
        }
      }
    }
  }
  capture(dt, entities) {
    const g = this.game;
    for (const point of g.world.points) {
      if (g.mode === 'hill' && point.name !== 'A') continue;
      const count = [0, 0];
      for (const e of entities) if (Math.hypot(e.position.x - point.x, e.position.z - point.z) < 6.6 && e.position.y < 7) count[e.team]++;
      const team = count[0] && !count[1] ? 0 : count[1] && !count[0] ? 1 : -1;
      if (team !== -1) {
        point.progress += (team === 0 ? -1 : 1) * dt * 25;
        point.progress = Math.max(-100, Math.min(100, point.progress));
        if (point.progress <= -100) point.owner = 0;
        if (point.progress >= 100) point.owner = 1;
        if ((point.owner === 0 && point.progress > -10) || (point.owner === 1 && point.progress < 10)) point.owner = -1;
      }
      point.ring.material.color.setHex(point.owner === 0 ? 0x59d3bd : point.owner === 1 ? 0xee956f : 0xf1d477);
      if (g.mode === 'hill') point.scoringTeam = team;
    }
    this.tick += dt;
    if (this.tick >= 1) {
      this.tick -= 1;
      for (const p of g.world.points) {
        const team = g.mode === 'hill' ? (p.name === 'A' ? p.scoringTeam : -1) : p.owner;
        if (team >= 0) this.scores[team]++;
      }
    }
  }
  objective() {
    const g = this.game;
    if (g.mode === 'ctf') { const f = g.world.flags[1 - g.player.team]; return f.carrier === g.player ? 'ДОСТАВЬ ФЛАГ НА СВОЮ БАЗУ' : 'ЗАХВАТИ ВРАЖЕСКИЙ ФЛАГ'; }
    if (g.mode === 'hill') return 'УДЕРЖИВАЙ ЦЕНТРАЛЬНУЮ ПЛОЩАДКУ';
    if (g.mode === 'military') return 'ЗАХВАТЫВАЙ СЕКТОРЫ A · B · C';
    if (g.mode === 'infection') return g.player.team === 1 ? 'ЗАРАЗИ ОСТАЛЬНЫХ · ПОДОЙДИ И НАЖМИ ОГОНЬ' : 'ПРОДЕРЖИСЬ ДО ЭВАКУАЦИИ';
    if (g.mode === 'sandbox') return 'ИССЛЕДУЙ ОСТРОВ · НАЙДИ СЕКРЕТ НА ВЕРШИНЕ';
    return `ЦЕЛЬ: ${MODES[g.mode].target} УСТРАНЕНИЙ`;
  }
}
