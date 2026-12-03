// Everything on screen: a pre-rendered track background (grass, asphalt, curbs, trees,
// grandstand, checkered start line), the cars, skid marks and dust, the HUD, and the
// title / countdown / paused / results screens.
import { FIELD, LAPS, PALETTE } from './config.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas, random) {
  const ctx = canvas.getContext('2d');
  let bg = null;
  let dpr = 1;
  let viewW = 0;
  let viewH = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = canvas.clientWidth || FIELD.width;
    viewH = canvas.clientHeight || FIELD.height;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
  }

  function tracePath(c, pts) {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
  }

  function buildBackground(track) {
    bg = document.createElement('canvas');
    bg.width = FIELD.width;
    bg.height = FIELD.height;
    const c = bg.getContext('2d');
    // Grass, mottled.
    c.fillStyle = PALETTE.grass;
    c.fillRect(0, 0, FIELD.width, FIELD.height);
    for (let i = 0; i < 900; i += 1) {
      c.fillStyle = random() < 0.5 ? PALETTE.grassDark : PALETTE.grassLight;
      c.globalAlpha = 0.25 + random() * 0.25;
      const r = 4 + random() * 16;
      c.beginPath();
      c.arc(random() * FIELD.width, random() * FIELD.height, r, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    // Mown stripes on the infield.
    c.save();
    c.globalAlpha = 0.06;
    c.fillStyle = '#ffffff';
    for (let x = -FIELD.height; x < FIELD.width; x += 90) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + 45, 0);
      c.lineTo(x + 45 + FIELD.height, FIELD.height);
      c.lineTo(x + FIELD.height, FIELD.height);
      c.closePath();
      c.fill();
    }
    c.restore();

    const pts = track.pts;
    const half = track.halfWidth;
    // Curbs: white base, red dashes over it, then the asphalt.
    c.lineJoin = 'round';
    c.lineCap = 'round';
    tracePath(c, pts);
    c.strokeStyle = PALETTE.curbWhite;
    c.lineWidth = half * 2 + 12;
    c.stroke();
    tracePath(c, pts);
    c.strokeStyle = PALETTE.curbRed;
    c.lineWidth = half * 2 + 12;
    c.setLineDash([26, 26]);
    c.stroke();
    c.setLineDash([]);
    tracePath(c, pts);
    c.strokeStyle = PALETTE.asphaltEdge;
    c.lineWidth = half * 2 + 2;
    c.stroke();
    tracePath(c, pts);
    c.strokeStyle = PALETTE.asphalt;
    c.lineWidth = half * 2;
    c.stroke();
    // Centre dashes.
    tracePath(c, pts);
    c.strokeStyle = 'rgba(245,245,240,0.55)';
    c.lineWidth = 3;
    c.setLineDash([26, 30]);
    c.stroke();
    c.setLineDash([]);

    // Checkered start/finish line across the asphalt.
    const sp = track.startPoint;
    const sa = track.startAngle;
    const nx = -Math.sin(sa);
    const ny = Math.cos(sa);
    const tx = Math.cos(sa);
    const ty = Math.sin(sa);
    const cols = 12;
    const rows = 2;
    const cell = (half * 2) / cols;
    for (let r = 0; r < rows; r += 1) {
      for (let col = 0; col < cols; col += 1) {
        const along = (r - 0.5) * 12;
        const across = -half + col * cell;
        c.fillStyle = (r + col) % 2 === 0 ? '#111111' : '#f5f5f0';
        const cx = sp[0] + tx * along + nx * across;
        const cy = sp[1] + ty * along + ny * across;
        c.save();
        c.translate(cx, cy);
        c.rotate(sa);
        c.fillRect(0, 0, 12, cell + 1);
        c.restore();
      }
    }

    // Infield banner beside the start/finish straight.
    c.fillStyle = '#22262e';
    roundRect(c, 640, 528, 210, 32, 6);
    c.fill();
    c.strokeStyle = PALETTE.accent;
    c.lineWidth = 2;
    roundRect(c, 640, 528, 210, 32, 6);
    c.stroke();
    c.fillStyle = PALETTE.accent;
    c.font = 'bold 15px ' + FONT;
    c.textAlign = 'center';
    c.fillText('EMBER CIRCUIT', 745, 549);

    // Trees and tyre stacks, only where the track is not.
    const treeSpots = [
      [640, 360], [350, 350], [950, 330], [800, 300], [500, 290],
      [60, 60], [1220, 60], [60, 680], [1220, 680], [640, 36],
      [60, 360], [1220, 360], [300, 60], [1000, 670], [150, 660],
    ];
    for (const [x, y] of treeSpots) {
      const near = track.nearest(x, y, 0);
      if (near.dist < half + 46) continue;
      c.fillStyle = '#2f6b33';
      c.beginPath(); c.arc(x, y, 20, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3f8a44';
      c.beginPath(); c.arc(x - 5, y - 6, 14, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#5aa864';
      c.beginPath(); c.arc(x - 8, y - 9, 7, 0, Math.PI * 2); c.fill();
    }
    const tyreSpots = [[150, 250], [1130, 330], [700, 690], [250, 660], [1050, 120]];
    for (const [x, y] of tyreSpots) {
      const near = track.nearest(x, y, 0);
      if (near.dist < half + 34) continue;
      for (const [ox, oy] of [[-10, 0], [10, 0], [0, -10]]) {
        c.fillStyle = '#1c1e22';
        c.beginPath(); c.arc(x + ox, y + oy, 9, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#3a3d44';
        c.beginPath(); c.arc(x + ox, y + oy, 4, 0, Math.PI * 2); c.fill();
      }
    }
  }

  function drawCar(c, car) {
    c.save();
    c.translate(car.x, car.y);
    c.rotate(car.angle);
    // Shadow.
    c.fillStyle = 'rgba(0,0,0,0.28)';
    roundRect(c, -17, -9, 36, 22, 7);
    c.fill();
    c.translate(-2, 0);
    // Body.
    c.fillStyle = car.dark;
    roundRect(c, -18, -11, 36, 22, 7);
    c.fill();
    c.fillStyle = car.color;
    roundRect(c, -18, -10, 34, 20, 6);
    c.fill();
    // Nose stripe + roof + windshield.
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.fillRect(2, -3, 12, 6);
    c.fillStyle = '#1c2733';
    roundRect(c, -6, -8, 10, 16, 3);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.25)';
    c.fillRect(-4, -8, 3, 16);
    // Headlights and tail lights.
    c.fillStyle = '#fff6c9';
    c.fillRect(16, -8, 2, 4);
    c.fillRect(16, 4, 2, 4);
    c.fillStyle = '#ff3b30';
    c.fillRect(-18, -8, 2, 4);
    c.fillRect(-18, 4, 2, 4);
    c.restore();
    // Name tag.
    c.font = 'bold 11px ' + FONT;
    c.textAlign = 'center';
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.fillText(car.name.toUpperCase(), car.x + 1, car.y + 29);
    c.fillStyle = car.isPlayer ? '#ffffff' : '#e8ecf1';
    c.fillText(car.name.toUpperCase(), car.x, car.y + 28);
    if (car.isPlayer) {
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(car.x, car.y - 30);
      c.lineTo(car.x - 6, car.y - 40);
      c.lineTo(car.x + 6, car.y - 40);
      c.closePath();
      c.fill();
    }
  }

  function panel(c, x, y, w, h) {
    c.fillStyle = PALETTE.panel;
    roundRect(c, x, y, w, h, 12);
    c.fill();
  }

  function drawHUD(c, state, ui) {
    const p = state.cars[state.cars.length - 1];
    const lap = Math.min(Math.max(p.lapsDone + 1, 1), LAPS);
    const pos = state.cars.length ? 1 + state.cars.filter((o) => o.total > p.total + 0.5).length : 4;
    // Top-left: lap.
    panel(c, 14, 12, 150, 62);
    c.textAlign = 'left';
    c.fillStyle = PALETTE.muted;
    c.font = 'bold 12px ' + FONT;
    c.fillText('LAP', 28, 32);
    c.fillStyle = PALETTE.text;
    c.font = 'bold 30px ' + FONT;
    c.fillText(`${lap}/${LAPS}`, 28, 62);
    // Top-centre: race time + best lap.
    panel(c, FIELD.width / 2 - 130, 12, 260, 80);
    c.textAlign = 'center';
    c.fillStyle = PALETTE.muted;
    c.font = 'bold 12px ' + FONT;
    c.fillText('TIME', FIELD.width / 2, 32);
    c.fillStyle = PALETTE.text;
    c.font = 'bold 26px ' + FONT;
    c.fillText(formatTime(state.raceTime), FIELD.width / 2, 60);
    c.fillStyle = PALETTE.muted;
    c.font = '11px ' + FONT;
    c.fillText(`BEST LAP ${formatTime(p.bestLap)}`, FIELD.width / 2, 80);
    // Top-right: speed + position.
    panel(c, FIELD.width - 214, 12, 200, 62);
    c.textAlign = 'right';
    c.fillStyle = PALETTE.muted;
    c.font = 'bold 12px ' + FONT;
    c.fillText('SPEED', FIELD.width - 28, 32);
    c.fillStyle = PALETTE.text;
    c.font = 'bold 30px ' + FONT;
    c.fillText(`${Math.round(Math.abs(p.speed) * 0.85)}`, FIELD.width - 78, 62);
    c.font = 'bold 14px ' + FONT;
    c.fillStyle = PALETTE.muted;
    c.fillText('km/h', FIELD.width - 28, 62);
    // Position badge.
    const posColor = pos === 1 ? '#ffb020' : pos === 2 ? '#cfd6de' : pos === 3 ? '#e08a4c' : '#8b93a3';
    c.fillStyle = posColor;
    c.beginPath();
    c.arc(FIELD.width - 34, 96, 22, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#14181f';
    c.font = 'bold 20px ' + FONT;
    c.textAlign = 'center';
    c.fillText(`${pos}`, FIELD.width - 34, 103);
    c.fillStyle = PALETTE.muted;
    c.font = 'bold 11px ' + FONT;
    c.fillText('POS', FIELD.width - 34, 128);

    // Countdown.
    if (state.phase === PHASE_COUNTDOWN) {
      const n = Math.ceil(state.countdown);
      c.textAlign = 'center';
      c.font = 'bold 110px ' + FONT;
      c.fillStyle = 'rgba(0,0,0,0.45)';
      c.fillText(n > 0 ? String(n) : 'GO!', FIELD.width / 2 + 4, 384);
      c.fillStyle = n > 0 ? '#ffffff' : PALETTE.good;
      c.fillText(n > 0 ? String(n) : 'GO!', FIELD.width / 2, 380);
    }
    // Centre message.
    if (state.message) {
      c.textAlign = 'center';
      c.font = 'bold 34px ' + FONT;
      c.fillStyle = PALETTE.accent;
      c.fillText(state.message, FIELD.width / 2, 200);
    }
    if (p.wrongWay > 0.7 && state.phase === PHASE_RACING) {
      c.textAlign = 'center';
      c.font = 'bold 30px ' + FONT;
      c.fillStyle = PALETTE.danger;
      c.fillText('WRONG WAY!', FIELD.width / 2, 240);
    }
    // Bottom hint.
    c.textAlign = 'left';
    c.font = '12px ' + FONT;
    c.fillStyle = 'rgba(255,255,255,0.75)';
    c.fillText('↑ accelerate · ↓ brake / reverse · ← → steer · P pause · R restart · M mute', 16, FIELD.height - 12);
    if (ui.muted) {
      c.textAlign = 'right';
      c.fillText('MUTED', FIELD.width - 16, FIELD.height - 12);
    }
  }

  function drawTitle(c, state, ui) {
    c.fillStyle = 'rgba(10, 14, 20, 0.45)';
    c.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(c, FIELD.width / 2 - 330, 108, 660, 430);
    c.textAlign = 'center';
    c.fillStyle = PALETTE.accent;
    c.font = 'bold 64px ' + FONT;
    c.fillText('EMBER CIRCUIT', FIELD.width / 2, 190);
    c.fillStyle = PALETTE.text;
    c.font = 'bold 19px ' + FONT;
    c.fillText('A top-down arcade racer — 3 laps, 4 cars, one champion.', FIELD.width / 2, 226);
    c.fillStyle = PALETTE.muted;
    c.font = '15px ' + FONT;
    c.fillText('Out-drive Vex, Juno and Pip around the Ember Circuit.', FIELD.width / 2, 256);
    c.fillText('Stay on the asphalt — the grass is slow. Cut no corners; the clock knows.', FIELD.width / 2, 280);
    c.fillStyle = PALETTE.text;
    c.font = 'bold 15px ' + FONT;
    c.fillText('↑ / W  accelerate      ↓ / S  brake & reverse', FIELD.width / 2, 326);
    c.fillText('← → / A D  steer      P  pause      R  restart      M  mute', FIELD.width / 2, 352);
    if (ui.bestMs) {
      c.fillStyle = PALETTE.good;
      c.font = 'bold 16px ' + FONT;
      c.fillText(`YOUR BEST RACE: ${formatTime(ui.bestMs / 1000)}`, FIELD.width / 2, 396);
    }
    const blink = Math.floor(performance.now() / 500) % 2 === 0;
    if (blink) {
      c.fillStyle = '#ffffff';
      c.font = 'bold 24px ' + FONT;
      c.fillText('PRESS ENTER OR CLICK TO RACE', FIELD.width / 2, 452);
    }
    c.fillStyle = PALETTE.muted;
    c.font = '12px ' + FONT;
    c.fillText('An original game — art, track and sounds made for this race.', FIELD.width / 2, 512);
  }

  function drawPaused(c) {
    c.fillStyle = 'rgba(10, 14, 20, 0.55)';
    c.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(c, FIELD.width / 2 - 210, FIELD.height / 2 - 80, 420, 160);
    c.textAlign = 'center';
    c.fillStyle = PALETTE.text;
    c.font = 'bold 44px ' + FONT;
    c.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 8);
    c.fillStyle = PALETTE.muted;
    c.font = '16px ' + FONT;
    c.fillText('P to resume · R to restart', FIELD.width / 2, FIELD.height / 2 + 34);
  }

  function ordinal(n) {
    return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
  }

  function drawOver(c, state, ui) {
    const p = state.cars[state.cars.length - 1];
    const pos = 1 + state.cars.filter((o) => o.total > p.total + 0.5).length;
    const rows = [...state.cars].sort((a, b) => {
      if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime;
      if (a.finishTime !== null) return -1;
      if (b.finishTime !== null) return 1;
      return b.total - a.total;
    });
    c.fillStyle = 'rgba(10, 14, 20, 0.5)';
    c.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(c, FIELD.width / 2 - 300, 84, 600, 500);
    c.textAlign = 'center';
    c.fillStyle = pos === 1 ? PALETTE.accent : PALETTE.text;
    c.font = 'bold 52px ' + FONT;
    c.fillText(pos === 1 ? 'YOU WIN!' : 'RACE COMPLETE!', FIELD.width / 2, 152);
    c.fillStyle = PALETTE.text;
    c.font = 'bold 26px ' + FONT;
    c.fillText(`You finished ${ordinal(pos)} of 4`, FIELD.width / 2, 192);
    c.font = '18px ' + FONT;
    c.fillStyle = PALETTE.muted;
    c.fillText(`Total time  ${formatTime(p.finishTime)}      Best lap  ${formatTime(p.bestLap)}`, FIELD.width / 2, 224);
    if (ui.bestMs) {
      c.fillStyle = PALETTE.good;
      c.font = 'bold 15px ' + FONT;
      c.fillText(`BEST RACE: ${formatTime(ui.bestMs / 1000)}`, FIELD.width / 2, 250);
    }
    // Results table.
    const top = 286;
    c.textAlign = 'left';
    c.font = 'bold 14px ' + FONT;
    c.fillStyle = PALETTE.muted;
    c.fillText('POS', FIELD.width / 2 - 260, top);
    c.fillText('DRIVER', FIELD.width / 2 - 200, top);
    c.fillText('TIME', FIELD.width / 2 + 60, top);
    c.fillText('BEST LAP', FIELD.width / 2 + 170, top);
    rows.forEach((car, i) => {
      const y = top + 34 + i * 34;
      c.font = 'bold 18px ' + FONT;
      c.fillStyle = car.isPlayer ? '#ffffff' : PALETTE.text;
      c.fillText(`${i + 1}`, FIELD.width / 2 - 260, y);
      c.fillStyle = car.color;
      c.beginPath();
      c.arc(FIELD.width / 2 - 208, y - 6, 7, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = car.isPlayer ? '#ffffff' : PALETTE.text;
      c.fillText(car.name, FIELD.width / 2 - 192, y);
      c.fillText(car.finishTime !== null ? formatTime(car.finishTime) : '—', FIELD.width / 2 + 60, y);
      c.fillText(formatTime(car.bestLap), FIELD.width / 2 + 170, y);
    });
    c.textAlign = 'center';
    c.fillStyle = PALETTE.muted;
    c.font = '15px ' + FONT;
    c.fillText('R — race again      ENTER — back to the title screen', FIELD.width / 2, 552);
  }

  function draw(state, ui) {
    resize();
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    const ox = (canvas.width - FIELD.width * scale) / 2;
    const oy = (canvas.height - FIELD.height * scale) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#10141b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    if (!bg) buildBackground(state.track);
    ctx.drawImage(bg, 0, 0);
    // Skid marks.
    ctx.strokeStyle = 'rgba(20,20,24,0.4)';
    ctx.lineWidth = 3;
    for (const s of state.skids) {
      ctx.globalAlpha = Math.min(1, s.life / 4);
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Particles.
    for (const pt of state.particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = pt.kind === 'dust' ? a * 0.55 : a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (pt.kind === 'dust' ? 1 + (1 - a) : 1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Cars, slowest first so the leader draws on top.
    const cars = [...state.cars].sort((a, b) => a.total - b.total);
    for (const car of cars) drawCar(ctx, car);
    if (ui.screen !== SCREEN_TITLE) drawHUD(ctx, state, ui);
    if (ui.screen === SCREEN_TITLE) drawTitle(ctx, state, ui);
    else if (ui.screen === SCREEN_PAUSED) drawPaused(ctx);
    else if (ui.screen === SCREEN_OVER) drawOver(ctx, state, ui);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  return { draw, resize };
}

export { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING };
