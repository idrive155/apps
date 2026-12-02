/**
 * Lights — parked lamp controls preview (Liquid Glass).
 */
import { T, panel, button, badge, brand } from '../glass2d.js';

export const meta = {
  id: 'idrive155_lights',
  title: 'Lights',
  icon: '../design/icons/light.png',
  softkeys: [
    { id: 'BTN_UP', label: 'Fel' },
    { id: 'BTN_DOWN', label: 'Le' },
    { id: 'BTN_OK', label: 'OK' },
    { id: 'BTN_STOP', label: 'Stop' },
  ],
};

const OPTIONS = [
  { id: 'left', label: 'Bal index', lamps: { L: true } },
  { id: 'right', label: 'Jobb index', lamps: { R: true } },
  { id: 'both', label: 'Mindkét index', lamps: { L: true, R: true } },
  { id: 'high', label: 'Távoli', lamps: { high: true, drl: true } },
  { id: 'fog', label: 'Köd', lamps: { fog: true, drl: true } },
  { id: 'disco', label: 'Disco', lamps: null },
  { id: 'stop', label: 'Minden ki', lamps: {} },
];

export function create(host) {
  let focus = 0;
  let mode = 'idle';
  let disco = 0;
  const hits = [];

  function clearLamps(extra) {
    host.chassis.set({
      lamps: Object.assign(
        { L: false, R: false, high: false, fog: false, brake: false, reverse: false, drl: true },
        extra || {},
      ),
    });
  }

  function activate() {
    const opt = OPTIONS[focus];
    if (!opt) return;
    if (opt.id === 'stop') { mode = 'idle'; clearLamps(); return; }
    if (opt.id === 'disco') {
      mode = mode === 'disco' ? 'idle' : 'disco';
      if (mode !== 'disco') clearLamps();
      return;
    }
    mode = mode === opt.id ? 'idle' : opt.id;
    if (mode === 'idle') clearLamps();
    else clearLamps(opt.lamps);
  }

  return {
    softkeys: meta.softkeys,
    onSoftkey(id) {
      if (id === 'BTN_UP') focus = (focus - 1 + OPTIONS.length) % OPTIONS.length;
      if (id === 'BTN_DOWN') focus = (focus + 1) % OPTIONS.length;
      if (id === 'BTN_OK') activate();
      if (id === 'BTN_STOP') { mode = 'idle'; clearLamps(); }
    },
    onRotary(delta, press) {
      if (press) { activate(); return; }
      if (delta) focus = (focus + (delta > 0 ? 1 : -1) + OPTIONS.length) % OPTIONS.length;
    },
    onTap(x, y) {
      for (const h of hits) {
        if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
          focus = h.i;
          activate();
        }
      }
    },
    draw(ctx, W, H) {
      hits.length = 0;
      if (mode === 'disco') {
        disco += 0.08;
        const phase = Math.floor(disco) % 4;
        const map = [
          { L: true }, { R: true }, { L: true, R: true }, { high: true, fog: true, drl: true },
        ][phase];
        clearLamps(map);
      }

      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#07090f');
      g.addColorStop(1, '#101522');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = T.accent;
      ctx.fillRect(0, 0, 5, H);

      brand(ctx, 48, 42);
      ctx.fillStyle = T.text;
      ctx.font = '700 42px Saira, sans-serif';
      ctx.fillText('Lights', 48, 92);
      ctx.fillStyle = T.textDim;
      ctx.font = '400 18px Saira, sans-serif';
      ctx.fillText('Exterior lamps · parked only', 48, 124);

      const moving = host.chassis.moving();
      badge(ctx, W - 300, 36, 240, 36, moving ? 'MOVING' : 'PARKED', moving ? T.danger : T.ok);

      panel(ctx, 48, 160, 1504, 300);
      OPTIONS.forEach((opt, i) => {
        const y = 178 + i * 38;
        const on = mode === opt.id || (opt.id === 'disco' && mode === 'disco');
        const focused = i === focus;
        panel(ctx, 70, y, 1460, 34, {
          radius: 10,
          fill: on ? 'rgba(255,176,32,0.18)' : focused ? 'rgba(94,200,255,0.14)' : 'rgba(255,255,255,0.04)',
          stroke: focused ? T.accent : T.strokeSoft,
          accent: on || focused ? (on ? T.amber : T.accent) : null,
        });
        ctx.fillStyle = focused || on ? T.text : T.textDim;
        ctx.font = '700 18px Saira, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(opt.label, 96, y + 23);
        if (on) {
          ctx.fillStyle = T.amber;
          ctx.font = '700 14px Saira, sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText('BE', 1500, y + 23);
        }
        hits.push({ x: 70, y, w: 1460, h: 34, i });
      });

      ctx.fillStyle = T.textFaint;
      ctx.font = '400 14px Saira, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Fel / Le or turn · OK toggles · watch the car on the right', 48, 500);
      host.setSoftkeyFocus(Math.min(focus, 3));
    },
  };
}
