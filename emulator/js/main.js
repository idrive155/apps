import { createChassis } from './chassis.js';
import { drawCar } from './carview.js';
import { apps } from './apps/registry.js';

const chassis = createChassis();
const screen = document.getElementById('screen');
const sctx = screen.getContext('2d');
const car = document.getElementById('car');
const cctx = car.getContext('2d');
const bezel = document.getElementById('bezel');
const softkeysEl = document.getElementById('softkeys');
const appList = document.getElementById('app-list');
const lockBtn = document.getElementById('btn-lock');
const unlockBtn = document.getElementById('btn-unlock');
const rotaryEl = document.getElementById('rotary');
const mark = rotaryEl.querySelector('.mark');
const chipLock = document.getElementById('chip-lock');

const W = 1600, H = 520;
let appMod = apps[0];
let app = null;
let softFocus = 0;
let angle = 0;
let lastAng = null;
let clock = 0;

function resizeCanvases() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const sw = screen.clientWidth, sh = screen.clientHeight;
  screen.width = Math.round(sw * dpr);
  screen.height = Math.round(sh * dpr);
  sctx.setTransform(dpr * (sw / W), 0, 0, dpr * (sh / H), 0, 0);

  const cw = car.clientWidth, ch = car.clientHeight;
  car.width = Math.round(cw * dpr);
  car.height = Math.round(ch * dpr);
  cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

const host = {
  chassis,
  time: () => clock,
  setSoftkeyFocus(i) { softFocus = i; renderSoftkeys(); },
};

function loadApp(mod) {
  appMod = mod;
  app = mod.create(host);
  renderSoftkeys();
  [...appList.querySelectorAll('button')].forEach((b) => {
    b.classList.toggle('active', b.dataset.id === mod.meta.id);
  });
}

function renderSoftkeys() {
  const keys = (app && app.softkeys) || appMod.meta.softkeys || [];
  softkeysEl.innerHTML = '';
  keys.forEach((k, i) => {
    const b = document.createElement('button');
    b.textContent = k.label;
    if (i === softFocus) b.classList.add('focus');
    b.addEventListener('click', () => app && app.onSoftkey(k.id));
    softkeysEl.appendChild(b);
  });
}

function paint() {
  clock += 1 / 60;
  resizeCanvases();
  const locked = chassis.get().locked;
  bezel.classList.toggle('off', locked);
  chipLock.textContent = locked ? 'LOCKED' : 'UNLOCKED';
  chipLock.classList.toggle('on', !locked);

  if (!locked && app) {
    sctx.clearRect(0, 0, W, H);
    app.draw(sctx, W, H);
  } else {
    sctx.fillStyle = '#05070c';
    sctx.fillRect(0, 0, W, H);
  }

  drawCar(cctx, car.clientWidth, car.clientHeight, chassis);
  mark.style.transform = `rotate(${angle}deg)`;
  requestAnimationFrame(paint);
}

// app launcher
apps.forEach((mod) => {
  const b = document.createElement('button');
  b.dataset.id = mod.meta.id;
  const img = document.createElement('img');
  img.src = new URL('../../design/icons/' + (mod.meta.id.includes('arrive') ? 'arrive' : 'light') + '.png', import.meta.url).href;
  img.alt = '';
  b.appendChild(img);
  b.appendChild(document.createTextNode(mod.meta.title));
  b.addEventListener('click', () => loadApp(mod));
  appList.appendChild(b);
});

unlockBtn.addEventListener('click', () => {
  chassis.unlock();
  if (host._arrivePlay) host._arrivePlay('unlock');
});
lockBtn.addEventListener('click', () => {
  if (host._arrivePlay) host._arrivePlay('lock');
  else chassis.lock();
});

// touch on screen
function toLogical(ev) {
  const r = screen.getBoundingClientRect();
  return {
    x: ((ev.clientX - r.left) / r.width) * W,
    y: ((ev.clientY - r.top) / r.height) * H,
  };
}
screen.addEventListener('pointerdown', (ev) => {
  if (chassis.get().locked || !app) return;
  const p = toLogical(ev);
  app.onTap && app.onTap(p.x, p.y);
});

// rotary: drag around center, wheel = step, click = press
rotaryEl.addEventListener('pointerdown', (ev) => {
  rotaryEl.setPointerCapture(ev.pointerId);
  lastAng = Math.atan2(ev.offsetY - 44, ev.offsetX - 44);
});
rotaryEl.addEventListener('pointermove', (ev) => {
  if (lastAng == null || !app || chassis.get().locked) return;
  const a = Math.atan2(ev.offsetY - 44, ev.offsetX - 44);
  let d = a - lastAng;
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  if (Math.abs(d) > 0.2) {
    angle = (angle + d * 57.3) % 360;
    app.onRotary(d > 0 ? 1 : -1, false);
    lastAng = a;
  }
});
rotaryEl.addEventListener('pointerup', () => { lastAng = null; });
rotaryEl.addEventListener('click', (ev) => {
  if (ev.detail === 0) return;
  if (!app || chassis.get().locked) return;
  // treat quick click without much drag as press — use dblclick-free: small movement presses on pointerup via flag
});
let pressArmed = true;
rotaryEl.addEventListener('pointerdown', () => { pressArmed = true; });
rotaryEl.addEventListener('pointermove', (ev) => {
  if (Math.hypot(ev.movementX, ev.movementY) > 3) pressArmed = false;
});
rotaryEl.addEventListener('pointerup', () => {
  if (pressArmed && app && !chassis.get().locked) app.onRotary(0, true);
});

window.addEventListener('keydown', (ev) => {
  if (!app || chassis.get().locked) {
    if (ev.key === 'u') chassis.unlock();
    if (ev.key === 'l') chassis.lock();
    return;
  }
  if (ev.key === 'ArrowUp') { app.onSoftkey('BTN_UP'); app.onSoftkey('BTN_PREV'); }
  if (ev.key === 'ArrowDown') { app.onSoftkey('BTN_DOWN'); app.onSoftkey('BTN_NEXT'); }
  if (ev.key === 'ArrowLeft') app.onRotary(-1, false);
  if (ev.key === 'ArrowRight') app.onRotary(1, false);
  if (ev.key === 'Enter' || ev.key === ' ') app.onRotary(0, true);
  if (ev.key === 'u') chassis.unlock();
  if (ev.key === 'l') chassis.lock();
});

window.addEventListener('wheel', (ev) => {
  if (!app || chassis.get().locked) return;
  if (ev.target === rotaryEl || rotaryEl.contains(ev.target) || ev.target === screen) {
    ev.preventDefault();
    app.onRotary(ev.deltaY > 0 ? 1 : -1, false);
  }
}, { passive: false });

// dummy speed slider
const speed = document.getElementById('speed');
const speedOut = document.getElementById('speed-out');
speed.addEventListener('input', () => {
  const v = Number(speed.value);
  speedOut.textContent = v + ' km/h';
  chassis.set({ speed: v, gear: v > 0 ? 'D' : 'P', rpm: v > 0 ? 1800 + v * 20 : (chassis.get().locked ? 0 : 800) });
});

loadApp(apps[0]);
chassis.lock();
requestAnimationFrame(paint);
window.addEventListener('resize', resizeCanvases);
