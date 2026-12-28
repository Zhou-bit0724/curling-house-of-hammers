// input.js — keyboard and mouse: mouse aims, A/D sets curl, hold-and-release charges
// power, holding (or scrubbing) the mouse sweeps, plus pause/mute/help/cam keys and
// canvas button clicks routed through the renderer's click regions.

import { SHEET, VIEW, clamp } from './config.js';

export function attachInput(game, canvas) {
  const toGameCoords = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  };

  let lastMouse = null;
  canvas.addEventListener('mousemove', (event) => {
    const pos = toGameCoords(event);
    if (game.phase === 'aim') {
      const angle = Math.atan2(pos.y - SHEET.centerY, Math.max(60, pos.x - SHEET.hackX));
      game.aimAngle = clamp(angle, -0.34, 0.34);
    }
    if (game.phase === 'sliding' && lastMouse) {
      // Scrubbing the mouse back and forth is sweeping, just like the real brushes.
      const scrub = Math.abs(pos.x - lastMouse.x) + Math.abs(pos.y - lastMouse.y);
      game.mouseSweepEnergy = clamp(game.mouseSweepEnergy + scrub / 160, 0, 1.4);
    }
    lastMouse = pos;
  });

  canvas.addEventListener('mousedown', (event) => {
    game.sound.ensureStarted();
    const pos = toGameCoords(event);
    const region = [...game.clickRegions].reverse()
      .find((r) => pos.x >= r.x && pos.x <= r.x + r.w && pos.y >= r.y && pos.y <= r.y + r.h);
    if (region) { game.handleAction(region.action); return; }
    if (game.phase === 'aim' && !game.paused && !game.helpOpen) {
      game.charging = true;
      game.power = Math.max(game.power, 4);
      game.powerDirection = 1;
    }
    if (game.phase === 'sliding') game.sweepHeld = true;
  });

  window.addEventListener('mouseup', () => {
    if (game.phase === 'aim' && game.charging) game.releaseChargedShot();
    game.sweepHeld = false;
  });

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
    if (event.repeat && key !== 'f') return;
    game.sound.ensureStarted();

    if (key === 'p') game.handleAction('pause');
    else if (key === 'm') game.handleAction('mute');
    else if (key === 'h') game.handleAction('help');
    else if (key === 'z') game.handleAction('inset');
    else if (key === 's') game.handleAction('scoreboard');
    else if (key === 'f' || key === 'shift') game.fastForward = true;
    else if (key === 'r' && game.phase !== 'title') game.handleAction('restart');
    else if (game.phase === 'title') {
      if (key === 'enter' || key === ' ') game.handleAction('start');
      else if (key === 'e') game.handleAction('cycle-ends');
      else if (key === '1') game.menuDifficulty = 'club';
      else if (key === '2') game.menuDifficulty = 'pro';
      else if (key === '3') game.menuDifficulty = 'champion';
    } else if (game.phase === 'aim') {
      if (key === 'a' || key === 'q' || key === 'arrowleft') game.curl = clamp(game.curl - 0.14, -1, 1);
      else if (key === 'd' || key === 'e' || key === 'arrowright') game.curl = clamp(game.curl + 0.14, -1, 1);
      else if (key === 'arrowup') game.aimAngle = clamp(game.aimAngle - 0.006, -0.34, 0.34);
      else if (key === 'arrowdown') game.aimAngle = clamp(game.aimAngle + 0.006, -0.34, 0.34);
      else if (key === ' ' && !game.charging) {
        game.charging = true;
        game.power = Math.max(game.power, 4);
        game.powerDirection = 1;
      }
    } else if (game.phase === 'sliding') {
      if (key === ' ') game.sweepHeld = true;
    } else if (game.phase === 'end-summary') {
      if (key === 'enter' || key === ' ') game.handleAction('next');
    } else if (game.phase === 'match-over') {
      if (key === 'enter' || key === ' ') game.handleAction('restart');
    }
  });

  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'f' || key === 'shift') game.fastForward = false;
    if (key === ' ') {
      if (game.phase === 'aim' && game.charging) game.releaseChargedShot();
      game.sweepHeld = false;
    }
  });
}
