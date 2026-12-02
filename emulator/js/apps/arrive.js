/**
 * Arrive — Unlock / Lock sequence builder (Liquid Glass).
 */
import { T, panel, button, badge, brand } from '../glass2d.js';

export const meta = {
  id: 'idrive155_arrive',
  title: 'Arrive',
  icon: '../design/icons/arrive.png',
  softkeys: [
    { id: 'BTN_MODE', label: 'Unlock/Lock' },
    { id: 'BTN_ADD', label: 'Hozzáad' },
    { id: 'BTN_PLAY', label: 'Play' },
    { id: 'BTN_DEL', label: 'Töröl' },
  ],
};

const LAMPS = [
  { id: 'drl', label: 'DRL', emu: { drl: true } },
  { id: 'indL', label: 'Bal', emu: { L: true } },
  { id: 'indR', label: 'Jobb', emu: { R: true } },
  { id: 'indBoth', label: 'Mindkettő', emu: { L: true, R: true } },
  { id: 'high', label: 'Távoli', emu: { high: true, drl: true } },
  { id: 'fog', label: 'Köd', emu: { fog: true, drl: true } },
];
const EFFECTS = [
  { id: 'snap', label: 'Fel / le' },
  { id: 'fade', label: 'Fade' },
];
const SECS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5];
const EDIT = ['lamp', 'effect', 'sec'];

function lampOf(id) { return LAMPS.find((l) => l.id === id) || LAMPS[0]; }
function effectOf(id) { return EFFECTS.find((e) => e.id === id) || EFFECTS[0]; }
function emptyLamps() {
  return { L: false, R: false, high: false, fog: false, brake: false, reverse: false, drl: false };
}
function defaultSeq() {
  return {
    unlock: [
      { lamp: 'drl', effect: 'fade', sec: 1 },
      { lamp: 'indBoth', effect: 'snap', sec: 0.8 },
      { lamp: 'high', effect: 'snap', sec: 0.5 },
    ],
    lock: [
      { lamp: 'indBoth', effect: 'snap', sec: 0.6 },
      { lamp: 'drl', effect: 'fade', sec: 1.5 },
    ],
  };
}
function loadSeq() {
  try {
    const raw = localStorage.getItem('idrive155_arrive_seq');
    if (raw) return Object.assign(defaultSeq(), JSON.parse(raw));
  } catch (e) { /* ignore */ }
  return defaultSeq();
}
function saveSeq(seq) {
  try { localStorage.setItem('idrive155_arrive_seq', JSON.stringify(seq)); } catch (e) { /* ignore */ }
}

export function create(host) {
  let seq = loadSeq();
  let mode = 'unlock';
  let stepIdx = 0;
  let edit = 'lamp';
  let softFocus = 0;
  let playing = false;
  let playIdx = 0;
  let playT0 = 0;
  let playMode = 'unlock';
  const hits = [];

  const steps = () => seq[mode];
  const cur = () => {
    const s = steps();
    if (!s.length) return null;
    stepIdx = Math.max(0, Math.min(stepIdx, s.length - 1));
    return s[stepIdx];
  };
  const persist = () => saveSeq(seq);

  function addStep() {
    steps().push({ lamp: 'drl', effect: 'snap', sec: 1 });
    stepIdx = steps().length - 1;
    edit = 'lamp';
    persist();
  }
  function delStep() {
    const s = steps();
    if (!s.length) return;
    s.splice(stepIdx, 1);
    stepIdx = Math.max(0, Math.min(stepIdx, s.length - 1));
    persist();
    if (!playing) host.chassis.set({ lamps: emptyLamps() });
  }
  function cycleValue() {
    const st = cur();
    if (!st) { addStep(); return; }
    if (edit === 'lamp') {
      const i = LAMPS.findIndex((l) => l.id === st.lamp);
      st.lamp = LAMPS[(i + 1) % LAMPS.length].id;
    } else if (edit === 'effect') {
      st.effect = st.effect === 'fade' ? 'snap' : 'fade';
    } else {
      const i = Math.max(0, SECS.indexOf(st.sec));
      st.sec = SECS[(i + 1) % SECS.length];
    }
    persist();
  }
  function bumpEdit(d) {
    const i = EDIT.indexOf(edit);
    edit = EDIT[(i + d + EDIT.length) % EDIT.length];
  }

  function stopPlay() {
    playing = false;
    host.chassis.set({
      lamps: Object.assign(emptyLamps(), { drl: !host.chassis.get().locked }),
      welcome: { active: false, step: 0, t: 0 },
    });
  }
  function play(which) {
    playMode = which || mode;
    if (!seq[playMode].length) return;
    if (playMode === 'unlock' && host.chassis.get().locked) host.chassis.unlock();
    if (playMode === 'lock') {
      host.chassis.set({ locked: true, ignition: false, doors: { fl: false, fr: false, rl: false, rr: false, trunk: false } });
    }
    playing = true;
    playIdx = 0;
    playT0 = host.time();
  }
  function tickPlay() {
    if (!playing) return;
    const list = seq[playMode];
    const st = list[playIdx];
    if (!st) { stopPlay(); return; }
    const elapsed = host.time() - playT0;
    let lamps = Object.assign(emptyLamps(), lampOf(st.lamp).emu);
    if (st.effect === 'fade') {
      const u = Math.min(1, elapsed / Math.max(0.05, st.sec));
      if (u < 0.2 && Math.floor(host.time() * 14) % 2) lamps = emptyLamps();
      if (u > 0.85 && Math.floor(host.time() * 10) % 2) lamps = emptyLamps();
    }
    host.chassis.set({ lamps, welcome: { active: true, step: playIdx, t: elapsed } });
    if (elapsed >= st.sec) {
      playIdx++;
      playT0 = host.time();
      if (playIdx >= list.length) stopPlay();
    }
  }

  host._arrivePlay = play;

  function hit(x, y) {
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
    }
    return null;
  }

  return {
    softkeys: meta.softkeys,
    onSoftkey(id) {
      if (id === 'BTN_MODE') {
        softFocus = 0;
        mode = mode === 'unlock' ? 'lock' : 'unlock';
        stepIdx = 0;
      }
      if (id === 'BTN_ADD') { softFocus = 1; addStep(); }
      if (id === 'BTN_PLAY') { softFocus = 2; playing ? stopPlay() : play(mode); }
      if (id === 'BTN_DEL') { softFocus = 3; delStep(); }
    },
    onRotary(delta, press) {
      if (press) {
        // press cycles: lamp → effect → sec values; long logic: first advance edit field every 3? Keep simple: cycle current field value
        cycleValue();
        return;
      }
      if (!delta) return;
      const n = Math.max(steps().length, 1);
      stepIdx = (stepIdx + (delta > 0 ? 1 : -1) + n) % n;
    },
    onTap(x, y) {
      const h = hit(x, y);
      if (!h) return;
      if (h.kind === 'mode') { mode = h.id; stepIdx = 0; }
      if (h.kind === 'step') { stepIdx = h.i; }
      if (h.kind === 'setLamp') { const st = cur(); if (st) { st.lamp = h.id; edit = 'lamp'; persist(); } }
      if (h.kind === 'setEffect') { const st = cur(); if (st) { st.effect = h.id; edit = 'effect'; persist(); } }
      if (h.kind === 'bumpSec') { edit = 'sec'; cycleValue(); }
      if (h.kind === 'add') addStep();
      if (h.kind === 'play') playing ? stopPlay() : play(mode);
      if (h.kind === 'del') delStep();
      if (h.kind === 'editField') { edit = h.id; bumpEdit(0); }
    },
    draw(ctx, W, H) {
      hits.length = 0;
      tickPlay();

      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#07090f');
      g.addColorStop(1, '#121826');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = T.accent;
      ctx.fillRect(0, 0, 5, H);
      ctx.fillStyle = T.accent2;
      ctx.fillRect(5, 0, 3, H);

      brand(ctx, 48, 42);
      ctx.fillStyle = T.text;
      ctx.font = '700 40px Saira, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Arrive', 48, 88);
      ctx.fillStyle = T.textDim;
      ctx.font = '400 16px Saira, sans-serif';
      ctx.fillText('Unlock és Lock szekvencia — lámpa · mód · másodperc', 48, 116);
      badge(ctx, W - 260, 36, 200, 34, playing ? 'PLAY' : 'EDIT', playing ? T.accent : T.ok);

      [['unlock', 'UNLOCK'], ['lock', 'LOCK']].forEach((pair, i) => {
        const on = mode === pair[0];
        const b = button(ctx, 48 + i * 220, 138, 200, 48, pair[1], { primary: on, on });
        hits.push({ kind: 'mode', id: pair[0], x: b.x, y: b.y, w: b.w, h: b.h });
      });

      panel(ctx, 48, 204, 700, 250);
      ctx.fillStyle = T.textFaint;
      ctx.font = '700 12px Saira, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(mode.toUpperCase() + ' · LÉPÉSEK', 68, 228);

      const list = steps();
      if (!list.length) {
        ctx.fillStyle = T.textDim;
        ctx.font = '400 17px Saira, sans-serif';
        ctx.fillText('Nincs lépés — Hozzáad', 68, 300);
      }
      list.forEach((st, i) => {
        const y = 244 + i * 38;
        if (y > 430) return;
        const focused = i === stepIdx && !playing;
        const live = playing && playMode === mode && i === playIdx;
        panel(ctx, 66, y, 664, 32, {
          radius: 10,
          fill: live ? 'rgba(94,200,255,0.22)' : focused ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.04)',
          stroke: focused || live ? T.accent : T.strokeSoft,
          accent: focused || live ? T.accent : null,
        });
        ctx.fillStyle = focused || live ? T.text : T.textDim;
        ctx.font = '700 15px Saira, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText((i + 1) + '.  ' + lampOf(st.lamp).label, 86, y + 21);
        ctx.fillStyle = T.textFaint;
        ctx.font = '400 13px Saira, sans-serif';
        ctx.fillText(effectOf(st.effect).label + '  ·  ' + Number(st.sec).toFixed(1) + ' s', 340, y + 21);
        hits.push({ kind: 'step', i, x: 66, y, w: 664, h: 32 });
      });

      panel(ctx, 780, 204, 772, 250);
      ctx.fillStyle = T.textFaint;
      ctx.font = '700 12px Saira, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('SZERKESZTŐ', 800, 228);

      const st = cur();
      if (!st) {
        ctx.fillStyle = T.textDim;
        ctx.font = '400 17px Saira, sans-serif';
        ctx.fillText('Adj hozzá egy lépést', 800, 300);
      } else {
        ctx.fillStyle = edit === 'lamp' ? T.accent : T.textFaint;
        ctx.font = '700 12px Saira, sans-serif';
        ctx.fillText('VILÁGÍTÁS', 800, 258);
        let lx = 800, ly = 268;
        LAMPS.forEach((l) => {
          const on = st.lamp === l.id;
          const b = button(ctx, lx, ly, 112, 38, l.label, { primary: on, on });
          hits.push({ kind: 'setLamp', id: l.id, x: b.x, y: b.y, w: b.w, h: b.h });
          lx += 120;
          if (lx > 1480) { lx = 800; ly += 46; }
        });

        ctx.fillStyle = edit === 'effect' ? T.accent : T.textFaint;
        ctx.font = '700 12px Saira, sans-serif';
        ctx.fillText('MÓD', 800, 368);
        EFFECTS.forEach((e, i) => {
          const on = st.effect === e.id;
          const b = button(ctx, 800 + i * 170, 378, 150, 40, e.label, { primary: on, on });
          hits.push({ kind: 'setEffect', id: e.id, x: b.x, y: b.y, w: b.w, h: b.h });
        });

        ctx.fillStyle = edit === 'sec' ? T.accent : T.textFaint;
        ctx.font = '700 12px Saira, sans-serif';
        ctx.fillText('IDŐ', 1160, 368);
        const bSec = button(ctx, 1160, 378, 150, 40, Number(st.sec).toFixed(1) + ' s', {
          primary: edit === 'sec', on: edit === 'sec',
        });
        hits.push({ kind: 'bumpSec', x: bSec.x, y: bSec.y, w: bSec.w, h: bSec.h });
      }

      const a1 = button(ctx, 48, 470, 150, 36, '+ Lépés');
      const a2 = button(ctx, 214, 470, 150, 36, playing ? 'Stop' : 'Play', { primary: true, on: playing });
      const a3 = button(ctx, 380, 470, 130, 36, 'Töröl');
      hits.push({ kind: 'add', x: a1.x, y: a1.y, w: a1.w, h: a1.h });
      hits.push({ kind: 'play', x: a2.x, y: a2.y, w: a2.w, h: a2.h });
      hits.push({ kind: 'del', x: a3.x, y: a3.y, w: a3.w, h: a3.h });

      ctx.fillStyle = T.textFaint;
      ctx.font = '400 13px Saira, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Tekerő = lépés · nyomás = érték váltása · Unlock/Lock a fenti tabokon', 540, 494);

      host.setSoftkeyFocus(softFocus);
    },
  };
}
