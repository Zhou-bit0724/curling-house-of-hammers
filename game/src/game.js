// game.js — HouseOfHammersGame, the match state machine: title menu, aiming with
// curl + charged power, sliding with sweeping, AI turns, hog-line rule, end scoring,
// hammer passing, extra ends on a tie, and the win/lose/draw ceremony.

import { SHEET, PHYSICS, DIFFICULTIES, END_CHOICES, STONES_PER_END, clamp, otherTeam, speedForPower } from './config.js';
import { createStone, launchStone, stepPhysics, anyStoneMoving, scoreEnd, shotStone, distanceToButton, isInHouse, stoneSpeed } from './physics.js';
import { chooseAiShot } from './ai.js';
import { SoundEngine } from './audio.js';
import { applyShotScene } from './shots.js';

export class HouseOfHammersGame {
  constructor() {
    this.sound = new SoundEngine();
    this.rng = Math.random;
    this.phase = 'title';            // title | aim | ai-aim | sliding | end-summary | match-over
    this.paused = false;
    this.helpOpen = false;
    this.scoreboardOpen = false;
    this.insetOn = true;
    this.shotMode = false;           // frozen deterministic scene for screenshots
    this.time = 0;
    this.menuEnds = 4;
    this.menuDifficulty = 'pro';
    this.difficulty = 'pro';
    this.totalEnds = 4;
    this.end = 1;
    this.scores = { red: 0, yellow: 0 };
    this.endScores = [];             // per-end {red, yellow} for the scoreboard strip
    this.hammerHistory = [];         // hammer team of each end, for the scoreboard
    this.stats = freshStats();       // takeouts / buttons / guards / hogged per team
    this.hammer = 'red';
    this.nextHammer = 'red';
    this.stones = [];
    this.thrown = { red: 0, yellow: 0 };
    this.shotIndex = 0;              // 0..15 within an end; hammer throws last
    this.activeStone = null;
    this.aimAngle = 0;
    this.curl = 0.55;
    this.power = 0;
    this.charging = false;
    this.powerDirection = 1;
    this.sweepHeld = false;
    this.mouseSweepEnergy = 0;
    this.sweepIntensity = 0;
    this.aiPlan = null;
    this.aiTimer = 0;
    this.fastForward = false;
    this.toast = null;               // {title, sub, ttl}
    this.particles = [];
    this.brushTrail = [];            // {x, y, age, strength} frost streaks from sweeping
    this.lastEndResult = null;       // {team, points, countingIds}
    this.winner = null;
    this.clickRegions = [];
    this.preShot = null;
    this.setupTitleScene();
  }

  // ---------- match flow ----------

  setupTitleScene() {
    this.stones = [];
    const demo = [
      ['red', 1022, 332], ['yellow', 1078, 384], ['red', 1096, 318],
      ['yellow', 990, 398], ['red', 1052, 414], ['yellow', 1136, 352],
    ];
    for (const [team, x, y] of demo) {
      const s = createStone(team, x, y);
      s.angle = (x + y) % 3;
      this.stones.push(s);
    }
    this.seedBrushTrail(560, 452, 980, 372, 46);
    this.scores = { red: 0, yellow: 0 };
    this.end = 1; this.hammer = 'red';
    this.thrown = { red: 5, yellow: 5 };
  }

  seedBrushTrail(x0, y0, x1, y1, count) {
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const wave = Math.sin(t * 22) * 6;
      this.brushTrail.push({
        x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t + wave,
        age: t * 2.2, strength: 0.82 + 0.18 * Math.sin(t * Math.PI),
      });
    }
  }

  startMatch() {
    this.totalEnds = this.menuEnds;
    this.difficulty = this.menuDifficulty;
    this.scores = { red: 0, yellow: 0 };
    this.endScores = [];
    this.hammerHistory = [];
    this.stats = freshStats();
    this.end = 1;
    this.hammer = 'red';            // you open with the hammer — make it count
    this.winner = null;
    this.sound.ensureStarted();
    this.sound.click();
    this.beginEnd();
    this.showToast('END 1 — YOU HAVE HAMMER', 'Draw, guard, or peel: eight stones each');
  }

  beginEnd() {
    this.stones = [];
    this.thrown = { red: 0, yellow: 0 };
    this.shotIndex = 0;
    this.activeStone = null;
    this.brushTrail = [];
    this.particles = [];
    this.lastEndResult = null;
    this.hammerHistory[this.end - 1] = this.hammer;
    this.setupTurn();
  }

  currentTeam() {
    return this.shotIndex % 2 === 0 ? otherTeam(this.hammer) : this.hammer;
  }

  stonesRemaining(team) {
    return STONES_PER_END - this.thrown[team];
  }

  setupTurn() {
    this.power = 0;
    this.charging = false;
    this.sweepIntensity = 0;
    if (this.currentTeam() === 'yellow') {
      this.aiPlan = chooseAiShot(this, this.rng);
      this.aimAngle = this.aiPlan.angle;
      this.curl = this.aiPlan.curl;
      this.aiTimer = 1.15;
      this.phase = 'ai-aim';
    } else {
      this.aiPlan = null;
      this.phase = 'aim';
    }
  }

  deliver(angle, speed, curl) {
    const team = this.currentTeam();
    const stone = createStone(team, SHEET.hackX, SHEET.centerY);
    launchStone(stone, angle, speed, curl);
    this.stones.push(stone);
    this.activeStone = stone;
    this.thrown[team]++;
    this.phase = 'sliding';
    this.sweepIntensity = 0;
    const shot = shotStone(this.stones.filter((s) => s !== stone));
    this.preShot = {
      team,
      opponentInPlay: this.stones.filter((s) => s.inPlay && s.team !== team).map((s) => s.id),
      shotTeamBefore: shot ? shot.team : null,
    };
    this.sound.ensureStarted();
    this.sound.deliveryWhoosh();
  }

  releaseChargedShot() {
    if (this.phase !== 'aim' || !this.charging) return;
    this.charging = false;
    this.deliver(this.aimAngle, speedForPower(Math.max(6, this.power)), this.curl);
  }

  // ---------- per-frame update ----------

  update(rawDt) {
    const dt = Math.min(rawDt, 0.05) * (this.fastForward && this.phase === 'sliding' ? 2.6 : 1);
    if (!this.shotMode) this.time += dt;
    this.ageEffects(dt);
    if (this.toast) { this.toast.ttl -= dt; if (this.toast.ttl <= 0) this.toast = null; }
    if (this.paused || this.helpOpen || this.shotMode) return;

    if (this.phase === 'aim' && this.charging) {
      this.power += this.powerDirection * dt * 62;
      if (this.power >= 100) { this.power = 100; this.powerDirection = -1; }
      if (this.power <= 0) { this.power = 0; this.powerDirection = 1; }
    }

    if (this.phase === 'ai-aim') {
      this.aiTimer -= dt;
      if (this.aiTimer <= 0 && this.aiPlan) {
        const plan = this.aiPlan;
        this.deliver(plan.angle, plan.speed, plan.curl);
      }
    }

    if (this.phase === 'sliding') this.updateSliding(dt);
  }

  updateSliding(dt) {
    const stone = this.activeStone;
    const aiSweeping = stone && stone.team === 'yellow' && this.aiPlan && this.aiPlan.sweep &&
      stoneSpeed(stone) < 270 && stone.x > SHEET.nearHogX;
    const playerSweeping = stone && stone.team === 'red' &&
      (this.sweepHeld || this.mouseSweepEnergy > 0.35);
    const wantSweep = Boolean(aiSweeping || playerSweeping) && stone && stone.moving;
    this.sweepIntensity = clamp(this.sweepIntensity + (wantSweep ? dt * 2.6 : -dt * 1.8), 0, 1);
    this.mouseSweepEnergy = Math.max(0, this.mouseSweepEnergy - dt * 1.6);

    if (stone && stone.moving && this.sweepIntensity > 0.12) this.layBrushTrail(stone);
    if (stone && stone.moving) {
      stone.trail.push({ x: stone.x, y: stone.y });
      if (stone.trail.length > 90) stone.trail.shift();
    }

    const events = stepPhysics(
      this.stones, dt,
      stone && stone.moving ? stone.id : null,
      this.sweepIntensity,
    );
    for (const event of events) {
      if (event.type === 'collision') {
        this.sound.clack(event.impact);
        this.burstIceSpray(event.x, event.y, Math.min(26, 6 + event.impact / 18));
        if (event.impact > 260) this.showToast('TAKEOUT!', 'Granite on granite — that one is gone', 1.6);
      }
    }
    this.sound.setIceLevels(stone && stone.moving ? stoneSpeed(stone) : 0, this.sweepIntensity);

    if (!anyStoneMoving(this.stones)) this.finishShot();
  }

  // Two brush heads work the ice just ahead of the stone; each pass leaves a frost
  // streak that fades over a few seconds (the visible sweeping trail).
  brushPositions(stone) {
    const speed = Math.max(1, stoneSpeed(stone));
    const ux = stone.vx / speed, uy = stone.vy / speed;
    const wave = Math.sin(this.time * 26) * 16;
    const ahead = SHEET.stoneRadius + 20;
    return [-1, 1].map((side) => ({
      x: stone.x + ux * ahead + -uy * (side * 17 + wave),
      y: stone.y + uy * ahead + ux * (side * 17 + wave),
      side,
    }));
  }

  layBrushTrail(stone) {
    for (const brush of this.brushPositions(stone)) {
      this.brushTrail.push({ x: brush.x, y: brush.y, age: 0, strength: this.sweepIntensity });
    }
    if (this.brushTrail.length > 700) this.brushTrail.splice(0, this.brushTrail.length - 700);
  }

  burstIceSpray(x, y, count) {
    for (let i = 0; i < count; i++) {
      const a = this.rng() * Math.PI * 2;
      const v = 40 + this.rng() * 170;
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
        age: 0, life: 0.45 + this.rng() * 0.5, size: 1.4 + this.rng() * 2.6,
        colour: this.rng() < 0.75 ? '#ffffff' : '#bfe6ff', gravity: 260,
      });
    }
  }

  confettiBurst() {
    const colours = ['#ff4757', '#ffc93c', '#3fa7ff', '#ffffff', '#7bed9f'];
    for (let i = 0; i < 160; i++) {
      this.particles.push({
        x: 240 + this.rng() * 800, y: 90 + this.rng() * 60,
        vx: (this.rng() - 0.5) * 160, vy: 60 + this.rng() * 190,
        age: 0, life: 2.2 + this.rng() * 1.6, size: 3 + this.rng() * 4,
        colour: colours[i % colours.length], gravity: 130, confetti: true,
      });
    }
  }

  ageEffects(dt) {
    for (const p of this.particles) {
      p.age += dt;
      p.vy += (p.gravity || 0) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.confetti) p.x += Math.sin((this.time + p.age) * 6) * 26 * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
    for (const t of this.brushTrail) t.age += dt;
    this.brushTrail = this.brushTrail.filter((t) => t.age < 7);
  }

  // ---------- shot / end resolution ----------

  finishShot() {
    const stone = this.activeStone;
    this.sound.setIceLevels(0, 0);
    let hogged = false;
    if (stone && stone.inPlay && !stone.touchedStone && stone.x < SHEET.farHogX) {
      stone.inPlay = false;                    // hog-line rule: untouched and short = removed
      hogged = true;
    }
    this.announceShot(stone, hogged);
    this.activeStone = null;
    this.shotIndex++;
    if (this.shotIndex >= STONES_PER_END * 2) this.finishEnd();
    else this.setupTurn();
  }

  announceShot(stone, hogged) {
    if (!stone) return;
    const who = stone.team === 'red' ? 'You' : 'AI';
    const removed = this.preShot
      ? this.preShot.opponentInPlay.filter((id) => !this.stones.find((s) => s.id === id && s.inPlay)).length
      : 0;
    if (hogged) this.stats[stone.team].hogged++;
    if (removed > 0) this.stats[stone.team].takeouts += removed;
    if (stone.inPlay && isInHouse(stone) && distanceToButton(stone) < 42) this.stats[stone.team].buttons++;
    if (stone.inPlay && !isInHouse(stone) && stone.x > SHEET.farHogX &&
        stone.x < SHEET.teeX - SHEET.houseRadius && Math.abs(stone.y - SHEET.centerY) < 80) {
      this.stats[stone.team].guards++;
    }
    if (hogged) {
      this.showToast('HOGGED!', `${who === 'You' ? 'Your' : 'The AI'} stone never crossed the hog line`, 2.2);
      if (stone.team === 'red') this.sound.groan();
    } else if (removed > 0) {
      this.showToast(removed > 1 ? 'DOUBLE TAKEOUT!' : 'TAKEOUT!', `${who} removed ${removed} stone${removed > 1 ? 's' : ''}`, 2.2);
      this.sound.cheer(removed > 1);
    } else if (stone.inPlay && isInHouse(stone) && distanceToButton(stone) < 42) {
      this.showToast('DRAW TO THE BUTTON!', `${who} nestled it right on the pin`, 2.2);
      if (stone.team === 'red') this.sound.cheer(false);
    } else if (stone.inPlay && !isInHouse(stone) && stone.x > SHEET.farHogX &&
               stone.x < SHEET.teeX - SHEET.houseRadius && Math.abs(stone.y - SHEET.centerY) < 80) {
      this.showToast('GUARD UP', `${who} posted a guard in front of the house`, 1.8);
    } else if (!stone.inPlay) {
      this.showToast('THROUGH THE HOUSE', `${who} ran it out the back`, 1.8);
      if (stone.team === 'red') this.sound.groan();
    }
  }

  finishEnd() {
    const result = scoreEnd(this.stones);
    this.lastEndResult = {
      team: result.team, points: result.points,
      countingIds: result.counting.map((c) => c.stone.id),
      rankedIds: result.ranked.map((r) => r.stone.id),
    };
    if (result.team) this.scores[result.team] += result.points;
    this.endScores.push({
      red: result.team === 'red' ? result.points : 0,
      yellow: result.team === 'yellow' ? result.points : 0,
    });
    // Hammer passes to the team that did not score; a blank end keeps it where it is.
    this.nextHammer = result.team ? otherTeam(result.team) : this.hammer;
    this.phase = 'end-summary';
    if (result.team === 'red') { this.sound.cheer(result.points >= 3); if (result.points >= 3) this.confettiBurst(); }
    if (result.team === 'yellow') this.sound.groan();
  }

  advanceFromSummary() {
    const matchDecided = this.end >= this.totalEnds && this.scores.red !== this.scores.yellow;
    if (matchDecided) {
      this.winner = this.scores.red > this.scores.yellow ? 'red' : 'yellow';
      this.phase = 'match-over';
      if (this.winner === 'red') { this.sound.fanfare(); this.confettiBurst(); }
      return;
    }
    this.end++;
    this.hammer = this.nextHammer;
    this.beginEnd();
    const extra = this.end > this.totalEnds;
    this.showToast(
      extra ? `EXTRA END — TIED ${this.scores.red}–${this.scores.yellow}` : `END ${this.end} OF ${this.totalEnds}`,
      this.hammer === 'red' ? 'You hold the hammer' : 'AI holds the hammer — steal it back',
    );
  }

  showToast(title, sub = '', ttl = 2.4) {
    this.toast = { title, sub, ttl };
  }

  // ---------- menu / button actions (wired by input.js) ----------

  handleAction(action) {
    this.sound.ensureStarted();
    if (action === 'start' && this.phase === 'title') this.startMatch();
    else if (action === 'cycle-ends' && this.phase === 'title') {
      const i = END_CHOICES.indexOf(this.menuEnds);
      this.menuEnds = END_CHOICES[(i + 1) % END_CHOICES.length];
      this.sound.click();
    } else if (action === 'cycle-difficulty' && this.phase === 'title') {
      const keys = Object.keys(DIFFICULTIES);
      this.menuDifficulty = keys[(keys.indexOf(this.menuDifficulty) + 1) % keys.length];
      this.sound.click();
    } else if (action === 'next' && this.phase === 'end-summary') { this.sound.click(); this.advanceFromSummary(); }
    else if (action === 'restart') { this.phase = 'title'; this.setupTitleScene(); this.sound.click(); }
    else if (action === 'pause') this.paused = !this.paused;
    else if (action === 'mute') this.sound.toggleMute();
    else if (action === 'help') this.helpOpen = !this.helpOpen;
    else if (action === 'inset') this.insetOn = !this.insetOn;
    else if (action === 'scoreboard') this.scoreboardOpen = !this.scoreboardOpen;
  }

  // Deterministic scenes for the entry screenshots (?shot=cover|aim|sweep|score).
  applyShotScene(name) {
    applyShotScene(this, name);
  }

  snapshot() {
    return {
      phase: this.phase, end: this.end, totalEnds: this.totalEnds,
      scores: { ...this.scores }, hammer: this.hammer,
      currentTeam: this.phase === 'aim' || this.phase === 'ai-aim' || this.phase === 'sliding'
        ? this.currentTeam() : null,
      thrown: { ...this.thrown },
      stonesInPlay: this.stones.filter((s) => s.inPlay).length,
      stonesInHouse: this.stones.filter(isInHouse).length,
      sweepIntensity: Number(this.sweepIntensity.toFixed(2)),
      stats: JSON.parse(JSON.stringify(this.stats)),
      winner: this.winner,
    };
  }
}

function freshStats() {
  return {
    red: { takeouts: 0, buttons: 0, guards: 0, hogged: 0 },
    yellow: { takeouts: 0, buttons: 0, guards: 0, hogged: 0 },
  };
}

export { PHYSICS };
