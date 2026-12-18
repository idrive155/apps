/**
 * Gate — Shelly Cloud / LAN preview. No secrets in defaults.
 */
import { T, panel, button, badge, brand } from '../glass2d.js';

export const meta = {
  id: 'idrive155_gate',
  title: 'Gate',
  icon: '../design/icons/gate.png',
  softkeys: [
    { id: 'BTN_OPEN', label: 'Nyitás' },
    { id: 'BTN_CFG', label: 'Beállít' },
    { id: 'BTN_TEST', label: 'Teszt' },
    { id: 'BTN_SAVE', label: 'Mentés' },
  ],
};

const MODES = ['cloud', 'lan'];
const FIELDS_CLOUD = ['mode', 'cloudServer', 'deviceId', 'channel'];
const FIELDS_LAN = ['mode', 'o0', 'o1', 'o2', 'o3', 'channel'];

function emptyCfg() {
  return {
    mode: 'cloud',
    cloudServer: '',
    deviceId: '',
    authKey: '',
    octets: [192, 168, 1, 50],
    channel: 0,
    online: false,
  };
}

function loadCfg() {
  try {
    const raw = localStorage.getItem('idrive155_gate_cfg');
    if (raw) {
      const c = Object.assign(emptyCfg(), JSON.parse(raw));
      if (c.mode === 'hq') c.mode = 'cloud';
      return c;
    }
  } catch (e) { /* ignore */ }
  return emptyCfg();
}
function saveCfg(cfg) {
  try { localStorage.setItem('idrive155_gate_cfg', JSON.stringify(cfg)); } catch (e) { /* ignore */ }
}
function fieldsFor(mode) {
  return mode === 'lan' ? FIELDS_LAN : FIELDS_CLOUD;
}
function cfgReady(cfg) {
  if (cfg.mode === 'lan') return true;
  return !!(cfg.cloudServer && cfg.deviceId);
}
function summary(cfg) {
  if (cfg.mode === 'lan') return 'LAN · ' + cfg.octets.join('.') + ' · ch' + cfg.channel;
  const host = String(cfg.cloudServer || '').replace(/^https?:\/\//, '') || '(nincs server)';
  return 'Cloud · ' + (cfg.deviceId || '(id)') + ' · ' + host;
}
function mask(s) {
  const t = String(s || '');
  if (!t) return '(üres)';
  return '…' + t.slice(-4);
}

export function create(host) {
  let cfg = loadCfg();
  let screen = 'main';
  let focus = 0;
  let softFocus = 0;
  let status = 'Írd be a Shelly Cloud adataidat';
  let busy = false;
  let flashUntil = 0;
  let lastOk = null;
  const hits = [];

  function bump(d) {
    const fields = fieldsFor(cfg.mode);
    const f = fields[focus] || 'mode';
    if (f === 'mode') {
      let i = MODES.indexOf(cfg.mode); if (i < 0) i = 0;
      cfg.mode = MODES[(i + d + MODES.length) % MODES.length];
      focus = 0;
    } else if (f === 'channel') cfg.channel = (cfg.channel + d + 4) % 4;
    else if (f && f.startsWith('o')) {
      const i = Number(f[1]);
      cfg.octets[i] = (cfg.octets[i] + d + 256) % 256;
    }
  }

  function openGate() {
    if (busy) return;
    if (!cfgReady(cfg)) {
      status = 'Hiányos beállítás';
      lastOk = false;
      return;
    }
    busy = true;
    flashUntil = host.time() + 0.9;
    status = 'Impulzus → ' + cfg.mode;
    host.chassis.set({ lamps: { L: false, R: false, high: false, fog: true, brake: false, reverse: true, drl: true } });
    setTimeout(() => {
      busy = false;
      lastOk = true;
      cfg.online = true;
      status = 'Kapu jel OK · ' + cfg.mode + ' (mock)';
      host.chassis.set({ lamps: { L: false, R: false, high: false, fog: false, brake: false, reverse: false, drl: !host.chassis.get().locked } });
    }, 700);
  }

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
      if (id === 'BTN_OPEN') { softFocus = 0; openGate(); }
      if (id === 'BTN_CFG') { softFocus = 1; screen = screen === 'cfg' ? 'main' : 'cfg'; }
      if (id === 'BTN_TEST') {
        softFocus = 2;
        if (!cfgReady(cfg)) { status = 'Hiányos beállítás'; return; }
        cfg.online = true;
        status = cfg.mode.toUpperCase() + ' OK (mock)';
        saveCfg(cfg);
      }
      if (id === 'BTN_SAVE') { softFocus = 3; saveCfg(cfg); status = 'Mentve · ' + summary(cfg); screen = 'main'; }
    },
    onRotary(delta, press) {
      if (screen === 'cfg') {
        if (press) { bump(1); return; }
        if (delta) bump(delta > 0 ? 1 : -1);
      } else if (press) openGate();
    },
    onTap(x, y) {
      const h = hit(x, y);
      if (!h) return;
      if (h.kind === 'open') openGate();
      if (h.kind === 'cfg') screen = 'cfg';
      if (h.kind === 'main') screen = 'main';
      if (h.kind === 'save') { saveCfg(cfg); status = 'Mentve · ' + summary(cfg); screen = 'main'; }
      if (h.kind === 'field') { focus = h.i; bump(1); }
      if (h.kind === 'test') {
        if (!cfgReady(cfg)) { status = 'Hiányos beállítás'; return; }
        cfg.online = true; status = 'OK (mock)';
      }
    },
    draw(ctx, W, H) {
      hits.length = 0;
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
      ctx.fillText('Gate', 48, 88);
      ctx.fillStyle = T.textDim;
      ctx.font = '400 16px Saira, sans-serif';
      ctx.fillText('Shelly Cloud közvetlenül · nincs HQ URL', 48, 116);

      const ready = cfgReady(cfg);
      const online = ready && cfg.online !== false;
      const tag = cfg.mode === 'lan' ? 'LAN' : 'CLOUD';
      badge(ctx, W - 300, 36, 240, 34, !ready ? (tag + ' CFG') : online ? (tag + ' OK') : (tag + ' OFF'), !ready ? T.textDim : online ? T.ok : T.danger);

      if (screen === 'main') {
        panel(ctx, 48, 160, 900, 280, { accent: T.accent });
        ctx.fillStyle = T.text;
        ctx.font = '700 32px Saira, sans-serif';
        ctx.fillText(summary(cfg), 80, 220);
        ctx.fillStyle = T.textDim;
        ctx.font = '400 20px Saira, sans-serif';
        ctx.fillText(cfg.mode === 'cloud' ? ('Auth ' + mask(cfg.authKey) + ' · ch' + cfg.channel) : ('ch ' + cfg.channel), 80, 268);
        ctx.fillStyle = T.textFaint;
        ctx.font = '400 18px Saira, sans-serif';
        ctx.fillText(status, 80, 320);
        ctx.font = '400 15px Saira, sans-serif';
        ctx.fillText('POST /device/relay/control · turn=on', 80, 380);

        const flashed = host.time() < flashUntil;
        const b = button(ctx, 1020, 200, 500, 160, busy ? '…' : 'NYITÁS', { primary: true, on: flashed || lastOk === true });
        hits.push({ kind: 'open', x: b.x, y: b.y, w: b.w, h: b.h });
        const b2 = button(ctx, 1020, 380, 240, 48, 'Beállít');
        const b3 = button(ctx, 1280, 380, 240, 48, 'Teszt');
        hits.push({ kind: 'cfg', x: b2.x, y: b2.y, w: b2.w, h: b2.h });
        hits.push({ kind: 'test', x: b3.x, y: b3.y, w: b3.w, h: b3.h });
      } else {
        panel(ctx, 48, 150, 1504, 320);
        ctx.fillStyle = T.textFaint;
        ctx.font = '700 14px Saira, sans-serif';
        ctx.fillText('CLOUD HOST / DEVICE / CSATORNA', 80, 190);
        const fields = fieldsFor(cfg.mode);
        fields.forEach((f, idx) => {
          const on = focus === idx;
          let label = f;
          let value = f;
          if (f === 'mode') { label = 'Mód'; value = cfg.mode.toUpperCase(); }
          if (f === 'cloudServer') { label = 'Cloud'; value = cfg.cloudServer || '(üres)'; }
          if (f === 'deviceId') { label = 'Device'; value = cfg.deviceId || '(üres)'; }
          if (f === 'channel') { label = 'Csatorna'; value = String(cfg.channel); }
          if (f && f.startsWith('o')) { label = 'IP.' + f[1]; value = String(cfg.octets[Number(f[1])]); }
          const x = 80 + (idx % 4) * 320;
          const y = 220 + Math.floor(idx / 4) * 100;
          ctx.fillStyle = on ? T.accent : T.textFaint;
          ctx.font = '700 12px Saira, sans-serif';
          ctx.fillText(label, x, y);
          const btn = button(ctx, x, y + 12, 280, 56, value, { primary: on, on });
          hits.push({ kind: 'field', i: idx, x: btn.x, y: btn.y, w: btn.w, h: btn.h });
        });
        const s = button(ctx, 1100, 240, 200, 56, 'Mentés', { primary: true });
        const back = button(ctx, 1320, 240, 180, 56, 'Vissza');
        hits.push({ kind: 'save', x: s.x, y: s.y, w: s.w, h: s.h });
        hits.push({ kind: 'main', x: back.x, y: back.y, w: back.w, h: back.h });
      }

      host.setSoftkeyFocus(softFocus);
    },
  };
}
