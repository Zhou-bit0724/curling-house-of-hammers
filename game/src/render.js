// render.js — all artwork is code-drawn on canvas: aurora-lit arena, pebbled ice,
// painted house rings, glossy granite stones, sweepers with frost brush trails,
// the scoreboard HUD (end + hammer + score always visible), house-cam inset,
// title / summary / help panels and particle effects. No images, no fonts loaded.

import { VIEW, SHEET, TEAMS, DIFFICULTIES, clamp, otherTeam } from './config.js';
import { simulatePath, scoreEnd, stoneSpeed, isInHouse } from './physics.js';
import { scatterPoints } from './random.js';

const FONT = '"Arial Black", Arial, Helvetica, sans-serif';
const BODY = 'Arial, Helvetica, sans-serif';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.pebble = scatterPoints(12345, 2600, SHEET.x, SHEET.y, SHEET.width, SHEET.height);
    this.crowdTop = scatterPoints(777, 420, 0, 0, VIEW.width, 30);
    this.iceStreaks = scatterPoints(999, 90, SHEET.x, SHEET.y, SHEET.width, SHEET.height);
  }

  draw(game) {
    const c = this.ctx;
    game.clickRegions = [];
    this.drawArenaBackdrop(game);
    this.drawSheet(game);
    this.drawBrushTrail(game);
    this.drawAimPreview(game);
    this.drawSweepers(game);
    this.drawStones(game);
    this.drawParticles(game);
    if (game.insetOn && !['title', 'end-summary', 'match-over'].includes(game.phase)) this.drawHouseCamInset(game);
    this.drawHud(game);
    this.drawBottomBar(game);
    if (game.toast && game.phase !== 'title') this.drawToast(game);
    if (game.phase === 'title') this.drawTitleScreen(game);
    if (game.phase === 'end-summary') this.drawEndSummary(game);
    if (game.phase === 'match-over') this.drawMatchOver(game);
    if (game.scoreboardOpen) this.drawScoreboard(game);
    if (game.helpOpen) this.drawHelpOverlay(game);
    if (game.paused) this.drawPausedOverlay(game);
    c.restore?.();
  }

  // ---------- backdrop & sheet ----------

  drawArenaBackdrop(game) {
    const c = this.ctx;
    const grad = c.createLinearGradient(0, 0, 0, VIEW.height);
    grad.addColorStop(0, '#07122e');
    grad.addColorStop(0.5, '#0b1e42');
    grad.addColorStop(1, '#050b1d');
    c.fillStyle = grad;
    c.fillRect(0, 0, VIEW.width, VIEW.height);
    // Aurora ribbons drifting over the arena roof.
    for (let band = 0; band < 3; band++) {
      c.beginPath();
      for (let x = 0; x <= VIEW.width; x += 32) {
        const y = 26 + band * 22 + Math.sin(x / 210 + game.time * 0.35 + band * 1.7) * 15;
        x === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
      }
      c.strokeStyle = ['rgba(64,255,190,0.20)', 'rgba(80,180,255,0.16)', 'rgba(190,110,255,0.12)'][band];
      c.lineWidth = 17 - band * 4;
      c.lineCap = 'round';
      c.stroke();
    }
    // Crowd speckle along the top stand.
    for (const p of this.crowdTop) {
      c.fillStyle = `rgba(210,228,255,${p.a + 0.08})`;
      c.beginPath(); c.arc(p.x, p.y + 4, p.r, 0, Math.PI * 2); c.fill();
    }
  }

  drawSheet(game) {
    const c = this.ctx;
    const { x, y, width, height, centerY } = SHEET;
    // Side boards with sponsor-style lettering.
    c.fillStyle = '#12264d';
    this.roundRect(x - 14, y - 14, width + 28, height + 28, 20); c.fill();
    c.strokeStyle = '#2f5aa8'; c.lineWidth = 3; c.stroke();
    // Ice.
    const ice = c.createLinearGradient(x, y, x + width, y + height);
    ice.addColorStop(0, '#dceefb');
    ice.addColorStop(0.45, '#eef7ff');
    ice.addColorStop(1, '#d4e9f9');
    c.fillStyle = ice;
    this.roundRect(x, y, width, height, 12); c.fill();
    c.save();
    this.roundRect(x, y, width, height, 12); c.clip();
    // Pebbled texture + long skate-polish streaks.
    for (const p of this.pebble) {
      c.fillStyle = `rgba(120,170,220,${p.a})`;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill();
    }
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 5;
    for (const s of this.iceStreaks) {
      c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x + 90 + s.r * 60, s.y + 3); c.stroke();
    }
    // Free-guard zone tint between far hog line and the house.
    c.fillStyle = 'rgba(255,201,60,0.10)';
    c.fillRect(SHEET.farHogX, y, SHEET.teeX - SHEET.houseRadius - SHEET.farHogX, height);
    this.drawHouseRings(SHEET.teeX, centerY, SHEET.houseRadius);
    // Lines: centre, tee, hog lines (red), back line.
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(40,90,160,0.55)';
    c.beginPath(); c.moveTo(x, centerY); c.lineTo(x + width, centerY); c.stroke();
    c.beginPath(); c.moveTo(SHEET.teeX, y); c.lineTo(SHEET.teeX, y + height); c.stroke();
    c.strokeStyle = '#d7263d'; c.lineWidth = 7;
    for (const hx of [SHEET.nearHogX, SHEET.farHogX]) {
      c.beginPath(); c.moveTo(hx, y); c.lineTo(hx, y + height); c.stroke();
    }
    c.strokeStyle = 'rgba(40,90,160,0.8)'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(SHEET.backX, y); c.lineTo(SHEET.backX, y + height); c.stroke();
    // Hack: two footholds the deliverer pushes from.
    c.fillStyle = '#26324a';
    this.roundRect(SHEET.hackX - 26, centerY - 30, 34, 15, 5); c.fill();
    this.roundRect(SHEET.hackX - 26, centerY + 15, 34, 15, 5); c.fill();
    c.fillStyle = 'rgba(30,60,110,0.75)';
    c.font = `700 15px ${BODY}`;
    c.fillText('HACK', SHEET.hackX - 4, centerY + 62);
    c.fillText('HOG LINE', SHEET.farHogX, y + 24);
    c.fillText('BACK LINE', SHEET.backX - 8, y + height - 12);
    c.save();
    c.translate(SHEET.teeX, y + height - 14);
    c.fillText('TEE', 0, 0);
    c.restore();
    c.restore();
  }

  drawHouseRings(cx, cy, radius) {
    const c = this.ctx;
    const rings = [
      [radius, '#1d5fc4'], [radius * 0.66, '#ffffff'],
      [radius * 0.4, '#d7263d'], [radius * 0.16, '#ffffff'],
    ];
    for (const [r, colour] of rings) {
      c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fillStyle = colour; c.fill();
      c.strokeStyle = 'rgba(20,50,100,0.35)'; c.lineWidth = 2; c.stroke();
    }
    c.beginPath(); c.arc(cx, cy, 5, 0, Math.PI * 2);
    c.fillStyle = '#123a75'; c.fill();
  }

  // ---------- stones, trail, sweepers ----------

  drawBrushTrail(game) {
    const c = this.ctx;
    for (const t of game.brushTrail) {
      const fade = clamp(1 - t.age / 7, 0, 1) * t.strength;
      if (fade <= 0.02) continue;
      c.fillStyle = `rgba(255,255,255,${0.68 * fade})`;
      c.beginPath();
      c.ellipse(t.x, t.y, 27, 13.5, 0.4, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = `rgba(110,205,255,${0.72 * fade})`;
      c.beginPath();
      c.ellipse(t.x, t.y, 13, 6, 0.4, 0, Math.PI * 2);
      c.fill();
      if (t.strength > 0.7 && t.age < 1.4) {   // sparkle on fresh frost
        c.fillStyle = `rgba(255,255,255,${0.9 * fade})`;
        c.fillRect(t.x - 1, t.y - 5, 2, 10);
        c.fillRect(t.x - 5, t.y - 1, 10, 2);
      }
    }
  }

  drawStones(game) {
    const c = this.ctx;
    const { ranked } = scoreEnd(game.stones);
    const shotId = ranked.length ? ranked[0].stone.id : null;
    const counting = new Set(game.phase === 'end-summary' && game.lastEndResult
      ? game.lastEndResult.countingIds : []);
    for (const stone of game.stones) {
      if (!stone.inPlay) continue;
      // Fading path ribbon behind a sliding stone.
      if (stone.moving && stone.trail.length > 2) {
        c.strokeStyle = TEAMS[stone.team].accent + '55';
        c.lineWidth = 7; c.lineCap = 'round';
        c.beginPath();
        stone.trail.forEach((p, i) => (i === 0 ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y)));
        c.stroke();
      }
      this.drawStone(stone.x, stone.y, SHEET.stoneRadius, stone.team, stone.angle, stone.id);
      if (stone.id === shotId && game.phase !== 'title') {
        // Crown marker over shot stone.
        c.fillStyle = '#ffb703';
        c.strokeStyle = '#8a5a00'; c.lineWidth = 1.5;
        const cx = stone.x, cy = stone.y - SHEET.stoneRadius - 13;
        c.beginPath();
        c.moveTo(cx - 10, cy + 6); c.lineTo(cx - 10, cy - 4); c.lineTo(cx - 4, cy + 1);
        c.lineTo(cx, cy - 8); c.lineTo(cx + 4, cy + 1); c.lineTo(cx + 10, cy - 4);
        c.lineTo(cx + 10, cy + 6); c.closePath(); c.fill(); c.stroke();
      }
      if (counting.has(stone.id)) {
        const n = game.lastEndResult.countingIds.indexOf(stone.id) + 1;
        const pulse = 1 + Math.sin(game.time * 5) * 0.08;
        c.strokeStyle = '#ffb703'; c.lineWidth = 4;
        c.beginPath(); c.arc(stone.x, stone.y, (SHEET.stoneRadius + 8) * pulse, 0, Math.PI * 2); c.stroke();
        c.fillStyle = '#ffb703';
        c.beginPath(); c.arc(stone.x + 20, stone.y - 20, 13, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#3a2a00';
        c.font = `900 17px ${BODY}`; c.textAlign = 'center';
        c.fillText(String(n), stone.x + 20, stone.y - 14);
      }
    }
  }

  drawStone(x, y, r, team, angle, seedId = 1) {
    const c = this.ctx;
    const t = TEAMS[team];
    c.fillStyle = 'rgba(20,50,90,0.30)';
    c.beginPath(); c.ellipse(x + 3, y + 6, r * 1.02, r * 0.82, 0, 0, Math.PI * 2); c.fill();
    const body = c.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.15, x, y, r);
    body.addColorStop(0, '#f4f7fa');
    body.addColorStop(0.55, '#c3ccd6');
    body.addColorStop(1, '#7e8b99');
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = body; c.fill();
    c.strokeStyle = '#54626f'; c.lineWidth = 2; c.stroke();
    // Granite speckle, fixed per stone.
    c.fillStyle = 'rgba(70,85,100,0.5)';
    for (let i = 0; i < 7; i++) {
      const a = seedId * 2.39 + i * 0.9;
      c.beginPath();
      c.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, 1.4, 0, Math.PI * 2);
      c.fill();
    }
    // Coloured top + handle bar, rotating with the stone's curl.
    const top = c.createRadialGradient(x - r * 0.25, y - r * 0.3, 2, x, y, r * 0.72);
    top.addColorStop(0, t.stoneLight);
    top.addColorStop(0.6, t.stone);
    top.addColorStop(1, t.stoneDark);
    c.beginPath(); c.arc(x, y, r * 0.7, 0, Math.PI * 2);
    c.fillStyle = top; c.fill();
    c.save();
    c.translate(x, y); c.rotate(angle);
    c.fillStyle = t.handle;
    this.roundRect(-r * 0.62, -3.4, r * 1.24, 6.8, 3.4); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1.4; c.stroke();
    c.beginPath(); c.arc(0, 0, 4.4, 0, Math.PI * 2);
    c.fillStyle = '#2b3442'; c.fill();
    c.restore();
    c.fillStyle = 'rgba(255,255,255,0.75)';
    c.beginPath(); c.ellipse(x - r * 0.42, y - r * 0.5, r * 0.3, r * 0.16, -0.7, 0, Math.PI * 2); c.fill();
  }

  drawSweepers(game) {
    const stone = game.activeStone;
    // The skip stands behind the house, broom raised, calling the line.
    if (game.phase === 'aim' || game.phase === 'sliding' || game.phase === 'ai-aim') {
      this.drawFigure(SHEET.teeX - 196, SHEET.centerY + 204, 'red', -0.4, game.time, true);
    }
    if (!stone || !stone.inPlay || game.sweepIntensity <= 0.1) return;
    if (game.phase !== 'sliding' && game.phase !== 'title') return;
    const brushes = game.brushPositions(stone);
    const speed = Math.max(1, stoneSpeed(stone));
    const ux = stone.vx / speed, uy = stone.vy / speed;
    brushes.forEach((brush, i) => {
      const fx = brush.x - ux * 56 + -uy * brush.side * 14, fy = brush.y - uy * 56 + ux * brush.side * 14;
      this.drawFigure(fx, fy, stone.team, Math.atan2(uy, ux), game.time + i * 2, false);
      const c = this.ctx;
      c.strokeStyle = '#8a5a2b'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(fx, fy); c.lineTo(brush.x, brush.y); c.stroke();
      c.save();
      c.translate(brush.x, brush.y);
      c.rotate(Math.atan2(uy, ux) + Math.PI / 2 + Math.sin(game.time * 26) * 0.25);
      c.fillStyle = TEAMS[stone.team].stone;
      this.roundRect(-17, -5, 34, 10, 4); c.fill();
      c.fillStyle = '#f7e7b0';
      for (let b = -14; b <= 14; b += 4) c.fillRect(b, 4, 2.4, 6);
      c.restore();
    });
  }

  // A top-down curler: jacket disc, head, shoulders, optional raised broom (skip).
  drawFigure(x, y, team, facing, time, isSkip) {
    const c = this.ctx;
    const bob = Math.sin(time * 10) * 1.6;
    c.fillStyle = 'rgba(20,50,90,0.28)';
    c.beginPath(); c.ellipse(x + 3, y + 8, 17, 12, 0, 0, Math.PI * 2); c.fill();
    c.save();
    c.translate(x, y + bob * 0.3);
    c.rotate(facing);
    // Shoulders/jacket as a round top-down torso, head toward the facing direction.
    c.fillStyle = TEAMS[team].stoneDark;
    c.beginPath(); c.arc(0, 0, 16, 0, Math.PI * 2); c.fill();
    c.fillStyle = TEAMS[team].stone;
    c.beginPath(); c.arc(0, 0, 13.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff';
    c.fillRect(-13, -2.4, 26, 4.8);
    c.fillStyle = '#f2c79b';
    c.beginPath(); c.arc(7, 0, 7.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#33302e';
    c.beginPath(); c.arc(5.4, 0, 7.2, Math.PI * 0.6, Math.PI * 1.4); c.fill();
    if (isSkip) {
      c.strokeStyle = '#8a5a2b'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(8, 12); c.lineTo(30, 26); c.stroke();
      c.fillStyle = TEAMS[team].stone;
      this.roundRect(24, 22, 22, 9, 4); c.fill();
    }
    c.restore();
  }

  drawAimPreview(game) {
    if (game.phase !== 'aim' && game.phase !== 'ai-aim') return;
    const c = this.ctx;
    const team = game.currentTeam();
    const speed = game.phase === 'ai-aim' && game.aiPlan
      ? game.aiPlan.speed
      : 205 + (Math.max(game.power, 44) / 100) * 420;
    const path = simulatePath(game.aimAngle, speed, game.curl);
    // Dotted curl arc: the bend is the whole point of the handle.
    path.points.forEach((p, i) => {
      const t = i / Math.max(1, path.points.length - 1);
      c.fillStyle = team === 'red' ? `rgba(215,38,61,${0.95 - t * 0.45})` : `rgba(214,150,10,${0.95 - t * 0.45})`;
      c.beginPath(); c.arc(p.x, p.y, 6.5 - t * 3, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 1.6; c.stroke();
    });
    // Ghost stone where it would come to rest.
    c.save();
    c.globalAlpha = 0.55;
    this.drawStone(path.endX, path.endY, SHEET.stoneRadius, team, game.aimAngle, 99);
    c.restore();
    c.strokeStyle = '#123a75'; c.lineWidth = 3;
    c.beginPath(); c.arc(path.endX, path.endY, SHEET.stoneRadius + 7, 0, Math.PI * 2); c.stroke();
    // Deliverer crouched at the hack with the stone.
    this.drawFigure(SHEET.hackX - 34, SHEET.centerY, team, game.aimAngle, game.time, false);
    this.drawStone(SHEET.hackX, SHEET.centerY, SHEET.stoneRadius, team, game.aimAngle + game.curl * 0.7, 7);
  }

  drawParticles(game) {
    const c = this.ctx;
    for (const p of game.particles) {
      const fade = clamp(1 - p.age / p.life, 0, 1);
      c.globalAlpha = fade;
      c.fillStyle = p.colour;
      if (p.confetti) c.fillRect(p.x, p.y, p.size, p.size * 0.55);
      else { c.beginPath(); c.arc(p.x, p.y, p.size, 0, Math.PI * 2); c.fill(); }
    }
    c.globalAlpha = 1;
  }

  drawHouseCamInset(game) {
    const c = this.ctx;
    const cx = 116, cy = 528, r = 80;
    c.save();
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2);
    c.fillStyle = '#eaf5ff'; c.fill();
    c.clip();
    const scale = r / (SHEET.houseRadius + 34);
    const map = (x, y) => [cx + (x - SHEET.teeX) * scale, cy + (y - SHEET.centerY) * scale];
    this.drawHouseRings(cx, cy, SHEET.houseRadius * scale);
    c.strokeStyle = 'rgba(40,90,160,0.5)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(cx - r, cy); c.lineTo(cx + r, cy); c.stroke();
    c.beginPath(); c.moveTo(cx, cy - r); c.lineTo(cx, cy + r); c.stroke();
    for (const stone of game.stones) {
      if (!stone.inPlay || !isInHouse(stone)) continue;
      const [mx, my] = map(stone.x, stone.y);
      this.drawStone(mx, my, SHEET.stoneRadius * scale * 1.15, stone.team, stone.angle, stone.id);
    }
    c.restore();
    c.strokeStyle = '#2f5aa8'; c.lineWidth = 4;
    c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#123a75';
    this.roundRect(cx - 52, cy + r - 13, 104, 24, 8); c.fill();
    c.fillStyle = '#ffffff';
    c.font = `800 14px ${BODY}`; c.textAlign = 'center';
    c.fillText('HOUSE CAM', cx, cy + r + 4);
  }

  // ---------- HUD & bottom bar ----------

  drawHud(game) {
    const c = this.ctx;
    c.fillStyle = 'rgba(6,16,38,0.88)';
    this.roundRect(14, 8, VIEW.width - 28, 76, 16); c.fill();
    c.strokeStyle = 'rgba(120,180,255,0.5)'; c.lineWidth = 2; c.stroke();
    this.drawTeamPanel(game, 'red', 26);
    this.drawTeamPanel(game, 'yellow', VIEW.width - 26 - 330);
    // Centre: end, hammer, phase.
    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    c.font = `900 31px ${FONT}`;
    const endLabel = game.end > game.totalEnds ? `EXTRA END` : `END ${game.end} / ${game.totalEnds}`;
    c.fillText(endLabel, VIEW.width / 2, 52);
    const hammerTeam = TEAMS[game.hammer];
    c.font = `800 19px ${BODY}`;
    c.fillStyle = hammerTeam.accent;
    c.fillText(`HAMMER: ${hammerTeam.name}${game.hammer === 'red' ? ' (YOU)' : ' (AI)'}`, VIEW.width / 2 - 14, 76);
    this.drawHammerIcon(VIEW.width / 2 + 118, 68, hammerTeam.accent);
    c.fillStyle = 'rgba(190,220,255,0.9)';
    c.font = `700 14px ${BODY}`;
    const phaseText = {
      title: 'CHAMPIONSHIP FINAL', aim: 'YOUR SHOT', 'ai-aim': 'AI IS CALLING THE SHOT…',
      sliding: game.activeStone?.team === 'red' ? 'SWEEP! HOLD SPACE / MOUSE' : 'AI STONE RUNNING…',
      'end-summary': 'END COMPLETE', 'match-over': 'MATCH COMPLETE',
    }[game.phase];
    c.fillText(`${phaseText} · ${DIFFICULTIES[game.difficulty].name}`, VIEW.width / 2, 24);
  }

  drawTeamPanel(game, team, x) {
    const c = this.ctx;
    const t = TEAMS[team];
    const active = (game.phase === 'aim' || game.phase === 'ai-aim' || game.phase === 'sliding') &&
      game.currentTeam() === team;
    c.fillStyle = active ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)';
    this.roundRect(x, 16, 330, 60, 12); c.fill();
    if (active) { c.strokeStyle = t.accent; c.lineWidth = 3; c.stroke(); }
    this.drawStone(x + 34, 46, 21, team, 0.5, team === 'red' ? 3 : 5);
    c.textAlign = 'left';
    c.fillStyle = '#ffffff';
    c.font = `900 25px ${FONT}`;
    c.fillText(t.label, x + 66, 42);
    c.font = `900 40px ${FONT}`;
    c.fillStyle = t.accent;
    c.textAlign = 'right';
    c.fillText(String(game.scores[team]), x + 318, 58);
    // Stones remaining as pips.
    const remaining = game.stonesRemaining(team);
    for (let i = 0; i < 8; i++) {
      c.beginPath();
      c.arc(x + 74 + i * 21, 62, 7.5, 0, Math.PI * 2);
      c.fillStyle = i < remaining ? t.stone : 'rgba(255,255,255,0.18)';
      c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1.4; c.stroke();
    }
    if (game.hammer === team) this.drawHammerIcon(x + 272, 58, '#ffb703');
  }

  drawHammerIcon(x, y, colour) {
    const c = this.ctx;
    c.save();
    c.translate(x, y); c.rotate(-0.6);
    c.fillStyle = '#c98d4b';
    c.fillRect(-3, -2, 6, 22);
    c.fillStyle = colour;
    this.roundRect(-13, -13, 26, 12, 3); c.fill();
    c.restore();
  }

  drawBottomBar(game) {
    const c = this.ctx;
    c.fillStyle = 'rgba(6,16,38,0.9)';
    this.roundRect(14, 634, VIEW.width - 28, 76, 16); c.fill();
    c.strokeStyle = 'rgba(120,180,255,0.45)'; c.lineWidth = 2; c.stroke();
    // Power meter with guard / draw / takeout weight zones.
    this.meterLabel(36, 656, 'POWER — HOLD SPACE, RELEASE TO DELIVER');
    const px = 36, pw = 430;
    const zones = [[0, 38, '#3fa7ff', 'GUARD'], [38, 60, '#2ecc71', 'DRAW'], [60, 84, '#ffb703', 'HIT'], [84, 100, '#ff4757', 'PEEL']];
    for (const [a, b, colour, label] of zones) {
      c.fillStyle = colour + '44';
      c.fillRect(px + (a / 100) * pw, 664, ((b - a) / 100) * pw, 22);
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.font = `700 12px ${BODY}`; c.textAlign = 'center';
      c.fillText(label, px + ((a + b) / 200) * pw, 679);
    }
    const power = game.phase === 'aim' ? game.power : 0;
    c.fillStyle = '#ffffff';
    c.fillRect(px + (power / 100) * pw - 3, 660, 6, 30);
    c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 2;
    c.strokeRect(px, 664, pw, 22);
    // Curl selector.
    this.meterLabel(510, 656, 'CURL  A / D  (LEFT / RIGHT)');
    const cx0 = 510, cw = 210;
    c.fillStyle = 'rgba(255,255,255,0.12)';
    this.roundRect(cx0, 664, cw, 22, 8); c.fill();
    c.fillStyle = '#8fd0ff';
    c.beginPath(); c.arc(cx0 + cw / 2 + game.curl * (cw / 2 - 14), 675, 11, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff';
    c.font = `800 13px ${BODY}`; c.textAlign = 'center';
    c.fillText('◀', cx0 + 18, 681);
    c.fillText('▶', cx0 + cw - 18, 681);
    // Sweep meter.
    this.meterLabel(762, 656, 'SWEEP');
    c.fillStyle = 'rgba(255,255,255,0.12)';
    this.roundRect(762, 664, 150, 22, 8); c.fill();
    c.fillStyle = '#54e0ff';
    if (game.sweepIntensity > 0.01) {
      this.roundRect(762, 664, 150 * game.sweepIntensity, 22, 8); c.fill();
    }
    // Controls reminder + small buttons.
    c.fillStyle = 'rgba(205,228,255,0.92)';
    c.font = `600 13.5px ${BODY}`;
    c.textAlign = 'left';
    c.fillText('Mouse aim · A/D curl · hold+release power', 932, 660);
    c.fillText('Sweep hold mouse/space · F fast · Z cam · H help', 932, 682);
    this.smallButton(game, 936, 688, 64, 18, game.paused ? '▶ RUN' : '❚❚ PAUSE', 'pause');
    this.smallButton(game, 1008, 688, 76, 18, game.sound.muted ? '🔇 MUTED' : '🔊 SOUND', 'mute');
    this.smallButton(game, 1092, 688, 62, 18, '? HELP', 'help');
  }

  meterLabel(x, y, text) {
    const c = this.ctx;
    c.fillStyle = 'rgba(190,220,255,0.95)';
    c.font = `800 14px ${BODY}`;
    c.textAlign = 'left';
    c.fillText(text, x, y);
  }

  smallButton(game, x, y, w, h, label, action) {
    const c = this.ctx;
    c.fillStyle = 'rgba(255,255,255,0.14)';
    this.roundRect(x, y, w, h, 6); c.fill();
    c.fillStyle = '#ffffff';
    c.font = `700 12px ${BODY}`; c.textAlign = 'center';
    c.fillText(label, x + w / 2, y + h - 5);
    game.clickRegions.push({ x, y, w, h, action });
  }

  drawToast(game) {
    const c = this.ctx;
    const { title, sub } = game.toast;
    c.font = `900 40px ${FONT}`;
    const w = Math.max(c.measureText(title).width + 70, 420);
    const x = VIEW.width / 2 - w / 2, y = 104;
    c.fillStyle = 'rgba(8,20,46,0.88)';
    this.roundRect(x, y, w, sub ? 78 : 58, 16); c.fill();
    c.strokeStyle = '#ffb703'; c.lineWidth = 3; c.stroke();
    c.textAlign = 'center';
    c.fillStyle = '#ffd166';
    c.fillText(title, VIEW.width / 2, y + 42);
    if (sub) {
      c.fillStyle = '#eaf3ff';
      c.font = `600 17px ${BODY}`;
      c.fillText(sub, VIEW.width / 2, y + 66);
    }
  }

  // ---------- panels ----------

  bigButton(game, x, y, w, h, label, action, primary = false) {
    const c = this.ctx;
    const grad = c.createLinearGradient(x, y, x, y + h);
    if (primary) { grad.addColorStop(0, '#ff5a6e'); grad.addColorStop(1, '#c91835'); }
    else { grad.addColorStop(0, '#1d3a6e'); grad.addColorStop(1, '#12264d'); }
    c.fillStyle = grad;
    this.roundRect(x, y, w, h, 14); c.fill();
    c.strokeStyle = primary ? '#ffd9de' : 'rgba(150,200,255,0.7)';
    c.lineWidth = 2.5; c.stroke();
    c.fillStyle = '#ffffff';
    c.font = `900 ${primary ? 27 : 20}px ${FONT}`;
    c.textAlign = 'center';
    c.fillText(label, x + w / 2, y + h / 2 + (primary ? 10 : 7));
    game.clickRegions.push({ x, y, w, h, action });
  }

  drawTitleScreen(game) {
    const c = this.ctx;
    c.textAlign = 'center';
    c.shadowColor = 'rgba(10,40,90,0.55)';
    c.shadowBlur = 0; c.shadowOffsetY = 5;
    c.font = `900 82px ${FONT}`;
    c.lineWidth = 12; c.strokeStyle = '#0d2c5c';
    c.strokeText('HOUSE OF HAMMERS', VIEW.width / 2, 196);
    c.fillStyle = '#ffffff';
    c.fillText('HOUSE OF HAMMERS', VIEW.width / 2, 196);
    c.shadowOffsetY = 0;
    c.font = `900 30px ${FONT}`;
    c.fillStyle = '#c91835';
    c.fillText('锤 定 冰 壶  ·  CHAMPIONSHIP CURLING', VIEW.width / 2, 238);
    c.font = `600 19px ${BODY}`;
    c.fillStyle = '#123a75';
    c.fillText('Out-draw, out-guard and out-peel the AI skip. Closest stone scores — hammer throws last.', 560, 268);
    // Menu card, lower left so the house and the sliding stone stay in frame.
    c.fillStyle = 'rgba(6,16,38,0.9)';
    this.roundRect(44, 428, 404, 186, 18); c.fill();
    c.strokeStyle = 'rgba(140,200,255,0.65)'; c.lineWidth = 2.5; c.stroke();
    this.bigButton(game, 68, 448, 356, 58, '▶  START MATCH', 'start', true);
    this.bigButton(game, 68, 518, 172, 44, `ENDS: ${game.menuEnds}`, 'cycle-ends');
    this.bigButton(game, 252, 518, 172, 44, DIFFICULTIES[game.menuDifficulty].name, 'cycle-difficulty');
    c.fillStyle = 'rgba(205,228,255,0.9)';
    c.font = `600 15px ${BODY}`;
    c.fillText('Enter to start · E ends · 1/2/3 difficulty · H help', 246, 592);
  }

  drawEndSummary(game) {
    const c = this.ctx;
    const result = game.lastEndResult || { team: null, points: 0 };
    c.fillStyle = 'rgba(6,16,38,0.92)';
    this.roundRect(44, 168, 452, 360, 20); c.fill();
    c.strokeStyle = '#ffb703'; c.lineWidth = 3; c.stroke();
    c.textAlign = 'center';
    c.fillStyle = '#ffd166';
    c.font = `900 30px ${FONT}`;
    c.fillText(`END ${game.end} COMPLETE`, 270, 216);
    c.font = `900 54px ${FONT}`;
    if (result.team) {
      c.fillStyle = TEAMS[result.team].accent;
      c.fillText(`${TEAMS[result.team].name} SCORES ${result.points}`, 270, 282);
    } else {
      c.fillStyle = '#ffffff';
      c.fillText('BLANK END', 270, 282);
    }
    c.fillStyle = '#eaf3ff';
    c.font = `600 19px ${BODY}`;
    c.fillText(result.team
      ? `${result.points} stone${result.points > 1 ? 's' : ''} closer than the best ${TEAMS[otherTeam(result.team)].name} stone`
      : 'No stones in the house — hammer stays put', 270, 316);
    c.font = `900 44px ${FONT}`;
    c.fillStyle = '#ffffff';
    c.fillText(`RED ${game.scores.red} — ${game.scores.yellow} YELLOW`, 270, 376);
    c.font = `600 18px ${BODY}`;
    c.fillStyle = 'rgba(205,228,255,0.95)';
    const nextLabel = game.end >= game.totalEnds && game.scores.red !== game.scores.yellow
      ? 'That settles the championship'
      : `Next hammer: ${TEAMS[game.nextHammer].name}${game.nextHammer === 'red' ? ' (you)' : ' (AI)'}`;
    c.fillText(nextLabel, 270, 412);
    // Per-end score strip.
    game.endScores.forEach((s, i) => {
      const x = 84 + i * 62;
      c.fillStyle = 'rgba(255,255,255,0.1)';
      this.roundRect(x, 428, 52, 44, 8); c.fill();
      c.fillStyle = '#ffd166';
      c.font = `800 13px ${BODY}`;
      c.fillText(`E${i + 1}`, x + 26, 446);
      c.fillStyle = '#ffffff';
      c.font = `900 17px ${BODY}`;
      c.fillText(`${s.red}–${s.yellow}`, x + 26, 466);
    });
    const last = game.end >= game.totalEnds && game.scores.red !== game.scores.yellow;
    this.bigButton(game, 104, 478, 332, 40, last ? 'SEE FINAL RESULT ▶' : 'NEXT END ▶', 'next', true);
  }

  drawMatchOver(game) {
    const c = this.ctx;
    c.fillStyle = 'rgba(4,10,26,0.55)';
    c.fillRect(0, 0, VIEW.width, VIEW.height);
    c.fillStyle = 'rgba(6,16,38,0.95)';
    this.roundRect(340, 138, 600, 428, 24); c.fill();
    c.strokeStyle = '#ffb703'; c.lineWidth = 4; c.stroke();
    c.textAlign = 'center';
    const won = game.winner === 'red';
    // Trophy.
    c.fillStyle = '#ffb703';
    c.beginPath();
    c.moveTo(600, 196); c.lineTo(680, 196); c.lineTo(668, 262); c.lineTo(612, 262); c.closePath(); c.fill();
    c.strokeStyle = '#ffb703'; c.lineWidth = 9;
    c.beginPath(); c.arc(592, 222, 24, Math.PI * 0.4, Math.PI * 1.5); c.stroke();
    c.beginPath(); c.arc(688, 222, 24, Math.PI * 1.5, Math.PI * 0.6); c.stroke();
    c.fillRect(632, 262, 16, 26);
    c.fillRect(604, 288, 72, 12);
    c.font = `900 58px ${FONT}`;
    c.fillStyle = won ? '#ffd166' : '#ffffff';
    c.fillText(won ? 'CHAMPION!' : 'AI TAKES IT', VIEW.width / 2, 372);
    c.font = `900 46px ${FONT}`;
    c.fillStyle = '#ffffff';
    c.fillText(`RED ${game.scores.red} — ${game.scores.yellow} YELLOW`, VIEW.width / 2, 432);
    c.font = `600 19px ${BODY}`;
    c.fillStyle = 'rgba(205,228,255,0.95)';
    c.fillText(won ? 'The hammer was yours and you swung it true. 锤定冰壶!' : 'So close — run it back and steal an end.', VIEW.width / 2, 464);
    c.font = `700 16.5px ${BODY}`;
    c.fillStyle = 'rgba(255,209,102,0.95)';
    const rs = game.stats.red, ys = game.stats.yellow;
    c.fillText(`Takeouts ${rs.takeouts}–${ys.takeouts} · Buttons ${rs.buttons}–${ys.buttons} · Guards ${rs.guards}–${ys.guards} · Hogged ${rs.hogged}–${ys.hogged}`, VIEW.width / 2, 492);
    this.bigButton(game, 474, 506, 332, 48, '↻  PLAY AGAIN', 'restart', true);
  }

  drawHelpOverlay(game) {
    const c = this.ctx;
    c.fillStyle = 'rgba(4,10,26,0.72)';
    c.fillRect(0, 0, VIEW.width, VIEW.height);
    c.fillStyle = 'rgba(6,16,38,0.97)';
    this.roundRect(290, 96, 700, 528, 22); c.fill();
    c.strokeStyle = 'rgba(140,200,255,0.7)'; c.lineWidth = 3; c.stroke();
    c.textAlign = 'center';
    c.fillStyle = '#ffd166';
    c.font = `900 38px ${FONT}`;
    c.fillText('HOW TO PLAY', VIEW.width / 2, 152);
    const rows = [
      ['Mouse', 'Aim the delivery line (dotted arc = predicted curl)'],
      ['A / D or Q / E', 'Set handle curl — the stone bends late as it slows'],
      ['Hold Space / mouse', 'Charge power, release to deliver from the hack'],
      ['Hold mouse / Space', 'Sweep while your stone slides: farther + straighter'],
      ['F (hold)', 'Fast-forward a sliding stone'],
      ['Z', 'Toggle the house-cam inset'],
      ['P / M / H', 'Pause / mute / this help'],
      ['S', 'Scoreboard: per-end scores, hammer, match stats'],
      ['R', 'Back to the title screen'],
    ];
    c.textAlign = 'left';
    rows.forEach(([key, desc], i) => {
      const y = 200 + i * 40;
      c.fillStyle = '#8fd0ff';
      c.font = `800 19px ${BODY}`;
      c.fillText(key, 340, y);
      c.fillStyle = '#eaf3ff';
      c.font = `600 18px ${BODY}`;
      c.fillText(desc, 560, y);
    });
    c.fillStyle = 'rgba(205,228,255,0.95)';
    c.font = `600 17px ${BODY}`;
    c.fillText('Closest stone to the button scores 1 per stone inside the opponent\'s best.', 340, 540);
    c.fillText('Hammer (last stone) passes to the team that did not score; blank ends keep it.', 340, 568);
    c.fillText('A stone that stops short of the far hog line untouched is hogged and removed.', 340, 596);
  }

  drawPausedOverlay() {
    const c = this.ctx;
    c.fillStyle = 'rgba(4,10,26,0.55)';
    c.fillRect(0, 0, VIEW.width, VIEW.height);
    c.textAlign = 'center';
    c.fillStyle = '#ffffff';
    c.font = `900 64px ${FONT}`;
    c.fillText('PAUSED', VIEW.width / 2, 360);
    c.font = `600 20px ${BODY}`;
    c.fillText('Press P to resume', VIEW.width / 2, 400);
  }

  // Broadcast scoreboard (S): every end's score, who held hammer, and match stats.
  drawScoreboard(game) {
    const c = this.ctx;
    c.fillStyle = 'rgba(4,10,26,0.66)';
    c.fillRect(0, 0, VIEW.width, VIEW.height);
    const ends = Math.max(game.totalEnds, game.endScores.length, game.end);
    const w = 190 + ends * 74;
    const x = VIEW.width / 2 - w / 2, y = 168;
    c.fillStyle = 'rgba(6,16,38,0.97)';
    this.roundRect(x, y, w, 300, 20); c.fill();
    c.strokeStyle = '#ffb703'; c.lineWidth = 3; c.stroke();
    c.textAlign = 'center';
    c.fillStyle = '#ffd166';
    c.font = `900 32px ${FONT}`;
    c.fillText('SCOREBOARD', VIEW.width / 2, y + 48);
    const colX = (i) => x + 150 + i * 74;
    c.font = `800 16px ${BODY}`;
    c.fillStyle = 'rgba(205,228,255,0.9)';
    for (let i = 0; i < ends; i++) c.fillText(i >= game.totalEnds ? 'EX' : `END ${i + 1}`, colX(i), y + 86);
    c.fillText('TOTAL', colX(ends) - 6, y + 86);
    for (const [row, team] of [[0, 'red'], [1, 'yellow']]) {
      const ry = y + 132 + row * 58;
      this.drawStone(x + 42, ry - 8, 17, team, 0.5, row + 3);
      c.textAlign = 'left';
      c.fillStyle = '#ffffff';
      c.font = `900 21px ${FONT}`;
      c.fillText(TEAMS[team].name, x + 68, ry);
      c.textAlign = 'center';
      c.font = `900 27px ${FONT}`;
      for (let i = 0; i < ends; i++) {
        const played = i < game.endScores.length;
        const value = played ? game.endScores[i][team] : (i === game.end - 1 ? '·' : '–');
        c.fillStyle = played && game.endScores[i][team] > 0 ? TEAMS[team].accent : 'rgba(255,255,255,0.75)';
        c.fillText(String(value), colX(i), ry);
        if (game.hammerHistory[i] === team) this.drawHammerIcon(colX(i) + 24, ry - 20, '#ffb703');
      }
      c.fillStyle = TEAMS[team].accent;
      c.font = `900 34px ${FONT}`;
      c.fillText(String(game.scores[team]), colX(ends) - 6, ry);
    }
    c.fillStyle = 'rgba(205,228,255,0.95)';
    c.font = `600 17px ${BODY}`;
    const rs = game.stats.red, ys = game.stats.yellow;
    c.fillText(`Takeouts ${rs.takeouts}–${ys.takeouts} · Draws to button ${rs.buttons}–${ys.buttons} · Guards ${rs.guards}–${ys.guards} · Hogged ${rs.hogged}–${ys.hogged}`, VIEW.width / 2, y + 252);
    c.fillText('Hammer icon = last stone that end · press S to close', VIEW.width / 2, y + 280);
  }

  roundRect(x, y, w, h, r) {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
}
