// The race itself: car physics, AI drivers, lap counting, collisions, dust and skid marks.
// Progress is measured along the track centreline, so only driving the circuit banks laps.
import { AI, COUNTDOWN_SECONDS, LAPS, PLAYER, PLAYER_CAR, STEP } from './config.js';
import { buildTrack } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_BEEP = 4;
export const EVENT_GO = 8;
export const EVENT_BUMP = 16;

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

const TAU = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Steer + throttle for a car that follows the centreline like a decent club racer. */
function autopilot(car, track, maxSpeed) {
  const spacing = track.spacing;
  const lookAhead = Math.max(10, Math.round((55 + Math.abs(car.speed) * 0.30) / spacing));
  const targetIdx = (car.sampleIdx + lookAhead) % track.count;
  const tp = track.pts[targetIdx];
  const tangent = track.angle[targetIdx];
  const nx = -Math.sin(tangent);
  const ny = Math.cos(tangent);
  const tx = tp[0] + nx * car.laneOffset;
  const ty = tp[1] + ny * car.laneOffset;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(desired - car.angle);
  const steer = clamp(diff * 2.4, -1, 1);
  // Slow for the bend ahead: the sharper the turn, the slower the target speed.
  const bend = track.curvatureAhead(car.sampleIdx, 130);
  let targetSpeed = maxSpeed * (bend > 0.9 ? 0.52 : bend > 0.55 ? 0.68 : bend > 0.3 ? 0.85 : 1);
  if (Math.abs(diff) > 0.7) targetSpeed = Math.min(targetSpeed, maxSpeed * 0.6);
  return { steer, throttle: car.speed < targetSpeed, brake: car.speed > targetSpeed + 25 };
}

export function createWorld(random) {
  const track = buildTrack();
  const state = {
    track,
    phase: PHASE_COUNTDOWN,
    demo: false,
    autoDrive: false,
    countdown: COUNTDOWN_SECONDS + 0.99,
    lastBeep: COUNTDOWN_SECONDS + 1,
    raceTime: 0,
    cars: [],
    particles: [],
    skids: [],
    message: null,
    messageUntil: 0,
    playerFinished: false,
  };

  function placeOnGrid(car, gridIndex) {
    const row = Math.floor(gridIndex / 2);
    const col = gridIndex % 2;
    const idx = (track.startIndex - (row + 1) * 16 + track.count) % track.count;
    const tangent = track.angle[idx];
    const nx = -Math.sin(tangent);
    const ny = Math.cos(tangent);
    const lateral = col === 0 ? -22 : 22;
    car.x = track.pts[idx][0] + nx * lateral;
    car.y = track.pts[idx][1] + ny * lateral;
    car.angle = tangent;
    car.speed = 0;
    car.sampleIdx = idx;
    car.prevProgress = track.progressOf(idx);
    car.total = -(row + 1) * 16 * track.spacing;
    car.lapsDone = 0;
    car.lapStart = 0;
    car.lapTimes = [];
    car.bestLap = null;
    car.finishTime = null;
    car.wrongWay = 0;
    car.offTrack = false;
    car.laneOffset = (random() - 0.5) * 36;
    car.dustTimer = 0;
  }

  function reset(demo) {
    state.demo = !!demo;
    state.phase = demo ? PHASE_RACING : PHASE_COUNTDOWN;
    state.countdown = COUNTDOWN_SECONDS + 0.99;
    state.lastBeep = COUNTDOWN_SECONDS + 1;
    state.raceTime = 0;
    state.particles = [];
    state.skids = [];
    state.message = null;
    state.playerFinished = false;
    const defs = [...AI.map((a) => ({ ...a, isPlayer: false })), { ...PLAYER_CAR, isPlayer: true, maxSpeed: PLAYER.maxSpeed, skill: 1 }];
    state.cars = defs.map((def, i) => {
      const car = { ...def, x: 0, y: 0, angle: 0, speed: 0, sampleIdx: track.startIndex, prevProgress: 0, total: 0, lapsDone: 0, lapStart: 0, lapTimes: [], bestLap: null, finishTime: null, wrongWay: 0, offTrack: false, laneOffset: 0, dustTimer: 0 };
      placeOnGrid(car, i);
      return car;
    });
  }

  function player() {
    return state.cars[state.cars.length - 1];
  }

  function positionOf(car) {
    let pos = 1;
    for (const other of state.cars) if (other.total > car.total + 0.5) pos += 1;
    return pos;
  }

  function driveCar(car, ctl, dt, maxSpeed) {
    const off = car.offTrack;
    const cap = off ? PLAYER.offTrackMax : maxSpeed;
    if (ctl.throttle && car.speed < cap) car.speed += PLAYER.accel * dt;
    if (ctl.brake) {
      car.speed -= (car.speed > 20 ? PLAYER.brake : PLAYER.accel * 0.8) * dt;
      if (car.speed < -PLAYER.reverseMax) car.speed = -PLAYER.reverseMax;
    }
    if (!ctl.throttle && !ctl.brake) {
      car.speed -= car.speed * 0.4 * dt;
      if (Math.abs(car.speed) < 4) car.speed = 0;
    }
    if (off) car.speed -= car.speed * 1.1 * dt;
    if (car.speed > cap) car.speed = Math.max(cap, car.speed - PLAYER.brake * dt);
    const grip = clamp(Math.abs(car.speed) / 150, 0, 1) * (1 - 0.3 * clamp(Math.abs(car.speed) / Math.max(cap, 1), 0, 1));
    car.angle += ctl.steer * PLAYER.steerRate * grip * dt * (car.speed < 0 ? -1 : 1);
    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;
  }

  function updateProgress(car, dt) {
    const near = track.nearest(car.x, car.y, car.sampleIdx);
    car.sampleIdx = near.index;
    car.offTrack = near.dist > track.halfWidth;
    if (near.dist < track.halfWidth + 55) {
      const prog = track.progressOf(near.index);
      let delta = prog - car.prevProgress;
      if (delta > track.length / 2) delta -= track.length;
      if (delta < -track.length / 2) delta += track.length;
      if (Math.abs(delta) < 60) {
        car.total += delta;
        if (delta < -0.5) car.wrongWay += dt;
        else car.wrongWay = Math.max(0, car.wrongWay - dt * 2);
      }
      car.prevProgress = prog;
    }
    // Lap crossings, one event per whole lap.
    const done = Math.floor(car.total / track.length);
    if (done > car.lapsDone && !state.demo) {
      car.lapsDone = done;
      const lapTime = state.raceTime - car.lapStart;
      car.lapStart = state.raceTime;
      if (done <= LAPS) {
        car.lapTimes.push(lapTime);
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      }
      if (done >= LAPS && car.finishTime === null) car.finishTime = state.raceTime;
    }
    if (done > car.lapsDone && state.demo) car.lapsDone = done;
  }

  function collide(dt) {
    const cars = state.cars;
    let bumped = false;
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2;
        if (d > 0.01 && d < min) {
          const nx = dx / d;
          const ny = dy / d;
          const overlap = (min - d) / 2;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
          const av = Math.cos(a.angle) * a.speed * nx + Math.sin(a.angle) * a.speed * ny;
          const bv = Math.cos(b.angle) * b.speed * nx + Math.sin(b.angle) * b.speed * ny;
          const rel = bv - av;
          if (rel < 0) {
            const impulse = -rel * 0.55;
            const aAlong = av + impulse * 0.5;
            const bAlong = bv - impulse * 0.5;
            a.speed = a.speed * 0.92 + (aAlong - av) * 0.9;
            b.speed = b.speed * 0.92 + (bAlong - bv) * 0.9;
            if (Math.abs(rel) > 120) bumped = true;
            for (let k = 0; k < 5; k += 1) {
              state.particles.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, vx: (random() - 0.5) * 160, vy: (random() - 0.5) * 160, life: 0.3, maxLife: 0.3, size: 2.5, color: '#ffd94a', kind: 'spark' });
            }
          }
        }
      }
    }
    return bumped;
  }

  function spawnEffects(car, ctl, dt) {
    if (car.offTrack && Math.abs(car.speed) > 70) {
      car.dustTimer -= dt;
      if (car.dustTimer <= 0) {
        car.dustTimer = 0.05;
        state.particles.push({ x: car.x - Math.cos(car.angle) * 14 + (random() - 0.5) * 16, y: car.y - Math.sin(car.angle) * 14 + (random() - 0.5) * 16, vx: (random() - 0.5) * 30, vy: (random() - 0.5) * 30, life: 0.7, maxLife: 0.7, size: 7 + random() * 6, color: '#c9b18a', kind: 'dust' });
      }
    }
    if (Math.abs(ctl.steer) > 0.75 && Math.abs(car.speed) > 250 && !car.offTrack) {
      const rx = -Math.sin(car.angle);
      const ry = Math.cos(car.angle);
      const bx = car.x - Math.cos(car.angle) * 13;
      const by = car.y - Math.sin(car.angle) * 13;
      state.skids.push({ x1: bx + rx * 9, y1: by + ry * 9, x2: bx + rx * 9 - Math.cos(car.angle) * car.speed * dt, y2: by + ry * 9 - Math.sin(car.angle) * car.speed * dt, life: 4 });
      state.skids.push({ x1: bx - rx * 9, y1: by - ry * 9, x2: bx - rx * 9 - Math.cos(car.angle) * car.speed * dt, y2: by - ry * 9 - Math.sin(car.angle) * car.speed * dt, life: 4 });
      if (state.skids.length > 600) state.skids.splice(0, state.skids.length - 600);
    }
  }

  function step(dt, input) {
    let events = 0;
    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown -= dt;
      const whole = Math.ceil(state.countdown);
      if (whole < state.lastBeep && whole >= 1) {
        state.lastBeep = whole;
        events |= EVENT_BEEP;
      }
      if (state.countdown <= 0) {
        state.phase = PHASE_RACING;
        state.raceTime = 0;
        for (const car of state.cars) { car.lapStart = 0; }
        events |= EVENT_GO;
      }
      return events;
    }
    if (state.phase === PHASE_RACING || state.phase === PHASE_FINISHED) {
      if (state.phase === PHASE_RACING) state.raceTime += dt;
      const p = player();
      for (const car of state.cars) {
        let ctl;
        if (car.isPlayer && state.phase === PHASE_RACING && !state.demo && !state.autoDrive) {
          ctl = { steer: input.steer, throttle: input.throttle, brake: input.brake };
        } else {
          let max = car.maxSpeed;
          if (!car.isPlayer) {
            const gap = p.total - car.total;
            if (gap < -500) max *= 0.92; // too far ahead: ease off
            else if (gap > 500) max *= 1.08; // too far behind: catch up
          }
          ctl = autopilot(car, track, max * (car.skill ?? 1));
        }
        driveCar(car, ctl, dt, car.isPlayer ? PLAYER.maxSpeed : car.maxSpeed);
        spawnEffects(car, ctl, dt);
        const lapsBefore = car.lapsDone;
        updateProgress(car, dt);
        if (car.isPlayer && car.lapsDone > lapsBefore && car.lapsDone <= LAPS) {
          events |= EVENT_LAP;
          if (car.lapsDone === LAPS - 1) {
            state.message = 'FINAL LAP';
            state.messageUntil = state.raceTime + 2.5;
          }
        }
      }
      if (collide(dt) && !state.demo) events |= EVENT_BUMP;
      if (state.phase === PHASE_RACING && p.finishTime !== null) {
        state.phase = PHASE_FINISHED;
        state.playerFinished = true;
        events |= EVENT_FINISH;
      }
      if (state.message && state.raceTime > state.messageUntil) state.message = null;
    }
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.skids.length - 1; i >= 0; i -= 1) {
      state.skids[i].life -= dt;
      if (state.skids[i].life <= 0) state.skids.splice(i, 1);
    }
    return events;
  }

  reset(false);
  return {
    state,
    step,
    reset,
    player,
    positionOf,
    startRace() {
      reset(false);
    },
  };
}

export { STEP };
