// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and race over.
//
// ?seed=N fixes the track-side randomness. ?shot=start|play|play2|finish (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, PLAYER, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BEEP, EVENT_BUMP, EVENT_FINISH, EVENT_GO, EVENT_LAP, PHASE_RACING } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, createRandom(seed ^ 0x9e3779b9));
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, { screen: scene.screen, bestMs: scene.bestMs, muted: false });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function toTitle() {
    world.reset(true);
    screen = SCREEN_TITLE;
    announce('Ember Circuit. Press Enter or click to race.');
  }

  function startRace() {
    audio.unlock();
    world.startRace();
    screen = SCREEN_PLAY;
    announce('Race starting. 3, 2, 1, go.');
  }

  function finishRace() {
    screen = SCREEN_OVER;
    const p = world.player();
    if (p.finishTime !== null) {
      const ms = Math.round(p.finishTime * 1000);
      if (best === 0 || ms < best) {
        best = ms;
        saveBest(best);
      }
    }
    audio.finish();
    announce(`Race over. You finished. Total time ${p.finishTime !== null ? p.finishTime.toFixed(2) : '—'} seconds.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.unlock();
      audio.setMuted(!audio.isMuted());
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) startRace();
    else if (actions & ACTION_CONFIRM && screen === SCREEN_OVER) toTitle();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    const events = world.step(STEP, {
      steer: input.steer(),
      throttle: input.throttle(),
      brake: input.brake(),
    });
    if (events & EVENT_BEEP) audio.beep();
    if (events & EVENT_GO) audio.go();
    if (events & EVENT_LAP) audio.lap();
    if (events & EVENT_BUMP) audio.bump();
    if (events & EVENT_FINISH) finishRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_OVER) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_OVER)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const p = world.player();
    audio.engine(
      Math.min(1, Math.abs(p.speed) / PLAYER.maxSpeed),
      screen === SCREEN_PLAY && world.state.phase === PHASE_RACING,
    );
    renderer.draw(world.state, { screen, bestMs: best, muted: audio.isMuted() });
  }

  // Leaving the tab pauses a running race rather than letting it run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  world.reset(true);
  announce('Ember Circuit. Press Enter or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
