'use strict';
/**
 * IDRIVE155 Gate — Shelly Cloud pulse (same API path as HQ-manager), optional LAN.
 * No secrets shipped: each user enters cloud server, auth key, device id.
 */
const fs = require('fs');
const path = require('path');
const mgu = require('./kit/mgu');
const G = require('./design/glass');
const shelly = require('./shelly');
const T = G.T;

const W = 1600, H = 520;
const MODES = ['cloud', 'lan'];
const PULSES = [0.5, 1, 1.5, 2, 3, 5];
const GENS = ['auto', '1', '2'];
const CHARSET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._:/';

function defaults() {
    return {
        mode: 'cloud',
        cloudServer: '',
        authKey: '',
        deviceId: '',
        host: '192.168.1.50',
        octets: [192, 168, 1, 50],
        channel: 0,
        pulse: 1,
        gen: 'auto',
        user: '',
        pass: '',
        editCursor: 0,
    };
}

function hostFromOctets(o) {
    return o.map((n) => Math.max(0, Math.min(255, n | 0))).join('.');
}

function maskSecret(s, keep) {
    const t = String(s || '');
    if (!t) return '(üres)';
    const k = keep || 4;
    if (t.length <= k) return '••••';
    return '…' + t.slice(-k);
}

function fieldsFor(mode) {
    if (mode === 'lan') return ['mode', 'o0', 'o1', 'o2', 'o3', 'channel', 'pulse', 'gen'];
    return ['mode', 'cloudServer', 'deviceId', 'authKey', 'channel'];
}

function isTextField(f) {
    return f === 'authKey' || f === 'deviceId' || f === 'cloudServer';
}

function bumpString(str, cursor, delta) {
    let s = String(str || '');
    if (!s.length) return { str: CHARSET[0], cursor: 0 };
    let c = Math.max(0, Math.min(s.length - 1, cursor | 0));
    const ch = s[c];
    let i = CHARSET.indexOf(ch);
    if (i < 0) i = 0;
    i = (i + delta + CHARSET.length) % CHARSET.length;
    s = s.slice(0, c) + CHARSET[i] + s.slice(c + 1);
    return { str: s, cursor: c };
}

function extendString(str, cursor, insert) {
    let s = String(str || '');
    let c = Math.max(0, Math.min(s.length, cursor | 0));
    if (insert) {
        s = s.slice(0, c) + CHARSET[0] + s.slice(c);
        return { str: s, cursor: c };
    }
    if (!s.length) return { str: s, cursor: 0 };
    if (c >= s.length) c = s.length - 1;
    s = s.slice(0, c) + s.slice(c + 1);
    if (c > 0 && c >= s.length) c = s.length - 1;
    return { str: s, cursor: Math.max(0, c) };
}

function displayText(f, cfg) {
    const s = String(cfg[f] || '');
    if (f === 'authKey') return maskSecret(s, 4);
    if (!s) return '(üres · nyomj)';
    const c = cfg.editCursor | 0;
    const shown = (s.slice(0, c) + '[' + (s[c] || '') + ']' + s.slice(c + 1));
    return shown.length > 22 ? ('…' + shown.slice(-20)) : shown;
}

mgu.run({
    async start(ctx) {
        const { ui, log } = ctx;
        const storeFile = path.join(ctx.dataDir || '/tmp', 'gate-cfg.json');
        let cfg = defaults();
        try {
            if (fs.existsSync(storeFile)) {
                const loaded = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
                cfg = Object.assign(defaults(), loaded);
                if (!cfg.octets && cfg.host) {
                    const p = String(cfg.host).replace(/^https?:\/\//, '').split('.')
                        .map((x) => parseInt(x, 10));
                    if (p.length === 4 && p.every((n) => !isNaN(n))) cfg.octets = p;
                }
            }
        } catch (e) { log.warn('gate load: ' + e); }
        cfg.host = hostFromOctets(cfg.octets);
        // Drop legacy HQ fields; force cloud/lan only.
        if (cfg.mode === 'hq' || !MODES.includes(cfg.mode)) cfg.mode = 'cloud';
        delete cfg.hqBase;
        delete cfg.hqSite;
        delete cfg.hqToken;
        cfg.cloudServer = String(cfg.cloudServer || '');
        cfg.authKey = String(cfg.authKey || '');
        cfg.deviceId = String(cfg.deviceId || '');

        let screen = 'main';
        let focus = 0;
        let softFocus = 0;
        let status = 'Írd be a Shelly Cloud adataidat (Beállít)';
        let busy = false;
        let lastOk = null;
        let shellyOnline = null;
        let ccuLast = null;
        let flashUntil = 0;

        function fieldList() { return fieldsFor(cfg.mode); }

        function persist() {
            cfg.host = hostFromOctets(cfg.octets);
            try {
                fs.writeFileSync(storeFile, JSON.stringify({
                    mode: cfg.mode,
                    cloudServer: cfg.cloudServer,
                    authKey: cfg.authKey,
                    deviceId: cfg.deviceId,
                    host: cfg.host,
                    octets: cfg.octets,
                    channel: cfg.channel,
                    pulse: cfg.pulse,
                    gen: cfg.gen,
                    user: cfg.user,
                    pass: cfg.pass,
                }));
            } catch (e) { log.warn('gate save: ' + e); }
        }

        function summaryLine() {
            if (cfg.mode === 'lan') return 'LAN · ' + cfg.host + ' · ch' + cfg.channel;
            const host = String(cfg.cloudServer || '').replace(/^https?:\/\//, '') || '(nincs server)';
            return 'Cloud · ' + (cfg.deviceId || '(nincs id)') + ' · ' + host;
        }

        function cfgReady() {
            if (cfg.mode === 'lan') return !!cfg.host;
            return !!(cfg.cloudServer && cfg.authKey && cfg.deviceId);
        }

        async function refreshDetect() {
            if (!cfgReady()) {
                shellyOnline = false;
                status = 'Hiányos beállítás · Beállít';
                return render();
            }
            const d = await shelly.detect(cfg);
            shellyOnline = !!d.ok;
            if (d.ok) status = (cfg.mode === 'lan' ? 'Shelly OK' : 'Cloud OK') + (d.type ? ' · ' + d.type : '');
            else status = 'Nem elérhető · ' + (d.error || 'offline');
            return render();
        }

        async function openGate() {
            if (busy) return;
            if (!cfgReady()) {
                status = 'Hiányos beállítás · Beállít';
                lastOk = false;
                return render();
            }
            busy = true;
            flashUntil = Date.now() + 900;
            status = 'Impulzus… (' + cfg.mode + ')';
            render();
            const r = await shelly.pulse(cfg);
            busy = false;
            lastOk = !!r.ok;
            if (r.ok) {
                status = 'Kapu jel OK · ' + (r.detail || r.via);
                shellyOnline = true;
            } else {
                status = 'Hiba: ' + (r.error || 'sikertelen');
                shellyOnline = false;
            }
            log.info('gate pulse: ' + JSON.stringify({ ok: r.ok, via: r.via, error: r.error }).slice(0, 200));
            return render();
        }

        function bumpField(d) {
            const fields = fieldList();
            if (focus >= fields.length) focus = 0;
            const f = fields[focus];
            if (f === 'mode') {
                let i = MODES.indexOf(cfg.mode); if (i < 0) i = 0;
                cfg.mode = MODES[(i + d + MODES.length) % MODES.length];
                focus = 0;
            } else if (isTextField(f)) {
                const r = bumpString(cfg[f], cfg.editCursor, d);
                cfg[f] = r.str;
                cfg.editCursor = r.cursor;
            } else if (f === 'o0' || f === 'o1' || f === 'o2' || f === 'o3') {
                const i = Number(f[1]);
                cfg.octets[i] = (cfg.octets[i] + d + 256) % 256;
                cfg.host = hostFromOctets(cfg.octets);
            } else if (f === 'channel') {
                cfg.channel = (cfg.channel + d + 4) % 4;
            } else if (f === 'pulse') {
                let i = PULSES.indexOf(cfg.pulse); if (i < 0) i = 1;
                cfg.pulse = PULSES[(i + d + PULSES.length) % PULSES.length];
            } else if (f === 'gen') {
                let i = GENS.indexOf(cfg.gen); if (i < 0) i = 0;
                cfg.gen = GENS[(i + d + GENS.length) % GENS.length];
            }
            return render();
        }

        function moveCursor(d) {
            const fields = fieldList();
            const f = fields[focus];
            if (!isTextField(f)) return;
            const s = String(cfg[f] || '');
            if (!s.length) { cfg.editCursor = 0; return render(); }
            cfg.editCursor = Math.max(0, Math.min(s.length - 1, (cfg.editCursor | 0) + d));
            return render();
        }

        ui.onClick('BTN_OPEN', () => openGate());
        ui.onClick('BTN_CFG', () => { softFocus = 1; screen = screen === 'cfg' ? 'main' : 'cfg'; render(); });
        ui.onClick('BTN_TEST', () => { softFocus = 2; refreshDetect(); });
        ui.onClick('BTN_SAVE', () => {
            softFocus = 3;
            persist();
            status = 'Mentve · ' + summaryLine();
            render();
        });

        ctx.controller.onInput((v) => {
            const k = Number(v.frontRotaryEncoderOperation);
            const pb = Number(v.frontRotaryEncoderPushButton);
            const df = Number(v.frontRotaryEncoderDeflection);
            const L = ccuLast; ccuLast = { k, pb, df };
            if (pb === 15 && df === 15) return;
            let d = L ? ((k - L.k + 32768) & 0xffff) - 32768 : 0;
            if (Math.abs(d) > 64) d = 0;
            const down = (x) => x === 1 || x === 2;
            const press = down(pb) && !(L && down(L.pb));
            if (screen === 'cfg') {
                const fields = fieldList();
                if ((df === 4 || df === 5) && !(L && (L.df === 4 || L.df === 5))) {
                    focus = (focus + 1) % fields.length; render(); return;
                }
                if ((df === 10 || df === 11) && !(L && (L.df === 10 || L.df === 11))) {
                    focus = (focus - 1 + fields.length) % fields.length; render(); return;
                }
                if ((df === 2 || df === 3) && !(L && (L.df === 2 || L.df === 3))) { moveCursor(1); return; }
                if ((df === 8 || df === 9) && !(L && (L.df === 8 || L.df === 9))) { moveCursor(-1); return; }
                if (d) bumpField(d > 0 ? 1 : -1);
                else if (press) {
                    const f = fields[focus];
                    if (isTextField(f)) {
                        const r = extendString(cfg[f], (cfg.editCursor | 0) + 1, true);
                        cfg[f] = r.str;
                        cfg.editCursor = r.cursor;
                        render();
                    } else bumpField(1);
                }
            } else if (press) openGate();
        });
        ui.onVisible((name, on) => {
            if (name !== 'MAIN') return;
            try { ctx.controller.grab(!!on); } catch (e) { /* ignore */ }
            if (on && cfgReady()) refreshDetect();
        });
        try { ctx.controller.grab(true); } catch (e) { /* ignore */ }

        function render() {
            const cv = ctx.canvas(W, H).clear(T.bgDeep);
            if (cv.gradientRect) cv.gradientRect(0, 0, W, H, [[0, T.bgDeep], [1, T.bgWash]]);
            cv.fillRect(0, 0, 5, H, T.accent);
            cv.fillRect(5, 0, 3, H, T.accent2);

            G.brand(cv, 48, 42);
            G.title(cv, 48, 88, 'Gate');
            G.subtitle(cv, 48, 116, 'Shelly Cloud · egy ON (Auto-off) · opcionális LAN');

            const netC = shellyOnline == null ? T.textDim : shellyOnline ? T.ok : T.danger;
            const badge = cfg.mode === 'lan' ? 'LAN' : 'CLOUD';
            G.badge(cv, W - 320, 36, 260, 36,
                !cfgReady() ? (badge + ' CFG') : shellyOnline == null ? (badge + ' ?') : shellyOnline ? (badge + ' OK') : (badge + ' OFF'),
                !cfgReady() ? T.textDim : netC);

            if (screen === 'main') {
                G.panel(cv, 48, 160, 900, 280, { accent: T.accent });
                cv.text(summaryLine(), 80, 220, 32, T.text, { font: 'bold', literal: true });
                if (cfg.mode === 'lan') {
                    cv.text('Csatorna ' + cfg.channel + '  ·  ' + cfg.pulse + ' s  ·  gen ' + cfg.gen, 80, 268, 20, T.textDim, { literal: true });
                } else {
                    cv.text('Auth ' + maskSecret(cfg.authKey, 4) + '  ·  ch' + cfg.channel + '  ·  Auto-off ON', 80, 268, 20, T.textDim, { literal: true });
                }
                cv.text(status, 80, 320, 22, T.textFaint, { literal: true });
                cv.text('Ugyanaz a Shelly Cloud API, mint a HQ · kulcsok csak a kocsin.', 80, 380, 16, T.textFaint, { literal: true });

                const flashed = Date.now() < flashUntil;
                G.button(cv, 1020, 200, 500, 160, busy ? '…' : 'NYITÁS', {
                    primary: true, on: flashed || lastOk === true,
                    run: () => openGate(), key: 'open',
                });
                G.button(cv, 1020, 380, 240, 48, 'Beállít', { run: () => { screen = 'cfg'; render(); }, key: 'cfg' });
                G.button(cv, 1280, 380, 240, 48, 'Teszt', { run: () => refreshDetect(), key: 'test' });
            } else {
                G.panel(cv, 48, 140, 1504, 340);
                cv.text('SHELLY CLOUD · tekerő betű · E/W mező · N/S kurzor · nyomás = új karakter', 80, 178, 16, T.textDim, { literal: true });

                const fields = fieldList();
                fields.forEach((f, idx) => {
                    const col = idx % 4;
                    const row = Math.floor(idx / 4);
                    const x = 80 + col * 360;
                    const y = 210 + row * 100;
                    const on = focus === idx;
                    let label = f;
                    let value = '';
                    if (f === 'mode') { label = 'Mód'; value = cfg.mode.toUpperCase(); }
                    else if (f === 'cloudServer') { label = 'Cloud host'; value = displayText('cloudServer', cfg); }
                    else if (f === 'deviceId') { label = 'Device ID'; value = displayText('deviceId', cfg); }
                    else if (f === 'authKey') { label = 'Auth key'; value = displayText('authKey', cfg); }
                    else if (f.startsWith('o')) { label = 'IP.' + f[1]; value = String(cfg.octets[Number(f[1])]); }
                    else if (f === 'channel') { label = 'Csatorna'; value = String(cfg.channel); }
                    else if (f === 'pulse') { label = 'Impulzus'; value = cfg.pulse + ' s'; }
                    else if (f === 'gen') { label = 'API'; value = 'gen ' + cfg.gen; }

                    cv.text(label, x, y, 13, on ? T.accent : T.textFaint, { font: 'bold', literal: true });
                    G.button(cv, x, y + 10, 320, 52, value, {
                        primary: on, on,
                        run: () => { focus = idx; bumpField(1); },
                        key: 'f' + idx,
                    });
                });

                G.button(cv, 1100, 420, 200, 48, 'Mentés', {
                    primary: true,
                    run: () => { persist(); status = 'Mentve · ' + summaryLine(); screen = 'main'; render(); },
                    key: 'save',
                });
                G.button(cv, 1320, 420, 180, 48, 'Vissza', {
                    run: () => { screen = 'main'; render(); }, key: 'back',
                });
            }

            cv.text('POST /device/relay/control · turn=on · nincs HQ proxy', 48, 500, 14, T.textFaint, { literal: true });
            return ui.image('MAIN_GFX', cv);
        }

        ctx.loop('MAIN', 6, () => render());
        persist();
        if (cfgReady()) refreshDetect();
        else render();
        log.info('idrive155_gate started · mode=' + cfg.mode);
    },
});
