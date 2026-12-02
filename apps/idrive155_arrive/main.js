'use strict';
/**
 * IDRIVE155 Arrive — custom Unlock / Lock lamp sequences (parked only).
 * Each step: lamp · fade|snap · seconds. Liquid Glass UI.
 */
const fs = require('fs');
const path = require('path');
const mgu = require('./kit/mgu');
const { Diag } = require('./kit/diag');
const parkedWatch = require('./kit/parked');
const { LampDriver } = require('./lamps');
const G = require('./design/glass');
const T = G.T;

const W = 1600, H = 520;
const LAMPS = [
    { id: 'drl', label: 'DRL', fn: ['drl'] },
    { id: 'indL', label: 'Bal', fn: ['indL'] },
    { id: 'indR', label: 'Jobb', fn: ['indR'] },
    { id: 'indBoth', label: 'Mindkettő', fn: ['indL', 'indR'] },
    { id: 'high', label: 'Távoli', fn: ['high'] },
    { id: 'fog', label: 'Köd', fn: ['fog'] },
];
const EFFECTS = [{ id: 'snap', label: 'Fel/le' }, { id: 'fade', label: 'Fade' }];
const SECS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5];
const EDIT = ['lamp', 'effect', 'sec'];

function lampOf(id) { return LAMPS.find((l) => l.id === id) || LAMPS[0]; }
function effectOf(id) { return EFFECTS.find((e) => e.id === id) || EFFECTS[0]; }
function defaults() {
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

mgu.run({
    async start(ctx) {
        const { ui, log } = ctx;
        const diag = new Diag(ctx.signals, log);
        diag.quiet = true; diag.busyMs = 60; diag.init();
        const lamps = new LampDriver(diag, log);
        const parked = parkedWatch.watch(ctx, log);

        const storeFile = path.join(ctx.dataDir || '/tmp', 'arrive-seq.json');
        let seq = defaults();
        try {
            if (fs.existsSync(storeFile)) seq = Object.assign(defaults(), JSON.parse(fs.readFileSync(storeFile, 'utf8')));
        } catch (e) { log.warn('arrive load: ' + e); }

        let mode = 'unlock';
        let stepIdx = 0;
        let edit = 'lamp';
        let softFocus = 0;
        let status = 'Szekvencia szerkesztő';
        let playing = false;
        let playIdx = 0;
        let playMode = 'unlock';
        let playTimer = null;
        let ccuLast = null;

        const steps = () => seq[mode];
        function cur() {
            const s = steps();
            if (!s.length) return null;
            stepIdx = Math.max(0, Math.min(stepIdx, s.length - 1));
            return s[stepIdx];
        }
        function persist() {
            try { fs.writeFileSync(storeFile, JSON.stringify(seq)); } catch (e) { log.warn('arrive save: ' + e); }
        }

        function addStep() {
            steps().push({ lamp: 'drl', effect: 'snap', sec: 1 });
            stepIdx = steps().length - 1;
            edit = 'lamp';
            persist();
            status = 'Lépés hozzáadva';
            return render();
        }
        function delStep() {
            const s = steps();
            if (!s.length) return render();
            s.splice(stepIdx, 1);
            stepIdx = Math.max(0, Math.min(stepIdx, s.length - 1));
            persist();
            status = 'Lépés törölve';
            return render();
        }
        function cycleValue() {
            const st = cur();
            if (!st) return addStep();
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
            return render();
        }
        function bumpEdit(d) {
            const i = EDIT.indexOf(edit);
            edit = EDIT[(i + d + EDIT.length) % EDIT.length];
            return render();
        }
        function moveStep(d) {
            const n = Math.max(steps().length, 1);
            stepIdx = (stepIdx + d + n) % n;
            return render();
        }

        function clearPlay() {
            clearTimeout(playTimer); playTimer = null; playing = false;
        }
        async function hardStop() {
            clearPlay();
            try { await lamps.stop(); } catch (e) { /* ignore */ }
            status = 'Stop';
            return render();
        }

        async function runStep() {
            if (!playing) return;
            if (parked.moving()) { status = 'Mozgás — leállítva'; return hardStop(); }
            const list = seq[playMode];
            const st = list[playIdx];
            if (!st) return hardStop();
            status = playMode.toUpperCase() + ' ' + (playIdx + 1) + '/' + list.length + ' · ' + lampOf(st.lamp).label;
            render();
            const ok = await lamps.start();
            if (!ok) { status = 'Nincs diagnosztika'; playing = false; return render(); }
            const names = lampOf(st.lamp).fn;
            const hold = Math.max(200, Math.round(st.sec * 1000));
            if (st.effect === 'fade') {
                const slices = 4;
                const slice = Math.max(120, Math.round(hold / slices));
                for (let i = 0; i < slices && playing; i++) {
                    for (let j = 0; j < names.length; j++) await lamps.pulse(names[j], slice);
                }
            } else {
                for (let j = 0; j < names.length; j++) await lamps.pulse(names[j], hold);
            }
            if (!playing) return;
            playIdx++;
            if (playIdx >= list.length) {
                playing = false;
                try { await lamps.stop(); } catch (e) { /* ignore */ }
                status = 'Kész';
                return render();
            }
            playTimer = setTimeout(() => { runStep().catch((e) => log.warn('arrive play: ' + e)); }, 80);
        }

        function play(which) {
            if (parked.moving()) { status = 'Csak álló autón'; return render(); }
            playMode = which || mode;
            if (!seq[playMode].length) { status = 'Üres szekvencia'; return render(); }
            clearPlay();
            playing = true;
            playIdx = 0;
            runStep().catch((e) => log.warn('arrive play: ' + e));
            return render();
        }

        ui.onClick('BTN_MODE', () => {
            softFocus = 0;
            mode = mode === 'unlock' ? 'lock' : 'unlock';
            stepIdx = 0;
            status = mode === 'unlock' ? 'UNLOCK szerkesztés' : 'LOCK szerkesztés';
            render();
        });
        ui.onClick('BTN_ADD', () => { softFocus = 1; addStep(); });
        ui.onClick('BTN_PLAY', () => { softFocus = 2; playing ? hardStop() : play(mode); });
        ui.onClick('BTN_DEL', () => { softFocus = 3; delStep(); });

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
            if ((df === 1 || df === 2) && !(L && (L.df === 1 || L.df === 2))) bumpEdit(-1);
            else if ((df === 7 || df === 8) && !(L && (L.df === 7 || L.df === 8))) bumpEdit(1);
            else if ((df === 4 || df === 5) && !(L && (L.df === 4 || L.df === 5))) cycleValue();
            else if ((df === 10 || df === 11) && !(L && (L.df === 10 || L.df === 11))) cycleValue();
            else if (d) moveStep(d > 0 ? 1 : -1);
            else if (press) cycleValue();
        });
        ui.onVisible((name, on) => {
            if (name !== 'MAIN') return;
            try { ctx.controller.grab(!!on); } catch (e) { /* ignore */ }
            if (!on) hardStop();
        });
        try { ctx.controller.grab(true); } catch (e) { /* ignore */ }

        process.on('exit', () => { try { lamps.stop(); } catch (e) { /* ignore */ } });
        ['SIGTERM', 'SIGINT', 'SIGHUP'].forEach((s) => process.on(s, () => { lamps.stop(); process.exit(0); }));

        function render() {
            const cv = ctx.canvas(W, H).clear(T.bgDeep);
            if (cv.gradientRect) cv.gradientRect(0, 0, W, H, [[0, T.bgDeep], [1, T.bgWash]]);
            cv.fillRect(0, 0, 5, H, T.accent);
            cv.fillRect(5, 0, 3, H, T.accent2);

            G.brand(cv, 48, 42);
            G.title(cv, 48, 88, 'Arrive');
            G.subtitle(cv, 48, 116, 'Unlock / Lock szekvencia · lámpa · mód · idő');
            G.badge(cv, W - 260, 36, 200, 34, playing ? 'PLAY' : (parked.moving() ? 'MOVING' : 'EDIT'),
                playing ? T.accent : (parked.moving() ? T.danger : T.ok));

            G.button(cv, 48, 138, 200, 48, 'UNLOCK', {
                primary: mode === 'unlock', on: mode === 'unlock',
                run: () => { mode = 'unlock'; stepIdx = 0; render(); }, key: 'tab-u',
            });
            G.button(cv, 268, 138, 200, 48, 'LOCK', {
                primary: mode === 'lock', on: mode === 'lock',
                run: () => { mode = 'lock'; stepIdx = 0; render(); }, key: 'tab-l',
            });

            G.panel(cv, 48, 204, 700, 250);
            cv.text(mode.toUpperCase() + ' · LÉPÉSEK', 68, 228, 12, T.textFaint, { font: 'bold', literal: true });
            const list = steps();
            if (!list.length) {
                cv.text('Nincs lépés — Hozzáad', 68, 300, 18, T.textDim, { literal: true });
            }
            list.forEach((st, i) => {
                const y = 244 + i * 38;
                if (y > 430) return;
                const focused = i === stepIdx && !playing;
                const live = playing && playMode === mode && i === playIdx;
                G.panel(cv, 66, y, 664, 32, {
                    radius: 10,
                    fill: live ? G.rgba(T.accent, 0.22) : focused ? G.rgba('#ffffff', 0.12) : G.rgba('#ffffff', 0.04),
                    accent: focused || live ? T.accent : null,
                });
                cv.text((i + 1) + '.  ' + lampOf(st.lamp).label, 86, y + 22, 15, focused || live ? T.text : T.textDim, { font: 'bold', literal: true });
                cv.text(effectOf(st.effect).label + '  ·  ' + Number(st.sec).toFixed(1) + ' s', 340, y + 22, 13, T.textFaint, { literal: true });
                if (typeof cv.target === 'function') {
                    cv.target(66, y, 664, 32, () => { stepIdx = i; render(); }, 'step:' + i, 10);
                }
            });

            G.panel(cv, 780, 204, 772, 250);
            cv.text('SZERKESZTŐ', 800, 228, 12, T.textFaint, { font: 'bold', literal: true });
            const st = cur();
            if (!st) {
                cv.text('Adj hozzá egy lépést', 800, 300, 18, T.textDim, { literal: true });
            } else {
                cv.text('VILÁGÍTÁS' + (edit === 'lamp' ? '  ←' : ''), 800, 258, 12, edit === 'lamp' ? T.accent : T.textFaint, { font: 'bold', literal: true });
                let lx = 800, ly = 268;
                LAMPS.forEach((l) => {
                    const on = st.lamp === l.id;
                    G.button(cv, lx, ly, 112, 38, l.label, {
                        primary: on, on,
                        run: () => { st.lamp = l.id; edit = 'lamp'; persist(); render(); },
                        key: 'lamp:' + l.id,
                    });
                    lx += 120;
                    if (lx > 1480) { lx = 800; ly += 46; }
                });
                cv.text('MÓD' + (edit === 'effect' ? '  ←' : ''), 800, 368, 12, edit === 'effect' ? T.accent : T.textFaint, { font: 'bold', literal: true });
                EFFECTS.forEach((e, i) => {
                    const on = st.effect === e.id;
                    G.button(cv, 800 + i * 170, 378, 150, 40, e.label, {
                        primary: on, on,
                        run: () => { st.effect = e.id; edit = 'effect'; persist(); render(); },
                        key: 'eff:' + e.id,
                    });
                });
                cv.text('IDŐ' + (edit === 'sec' ? '  ←' : ''), 1160, 368, 12, edit === 'sec' ? T.accent : T.textFaint, { font: 'bold', literal: true });
                G.button(cv, 1160, 378, 150, 40, Number(st.sec).toFixed(1) + ' s', {
                    primary: edit === 'sec', on: edit === 'sec',
                    run: () => { edit = 'sec'; cycleValue(); },
                    key: 'sec',
                });
            }

            G.button(cv, 48, 470, 150, 36, '+ Lépés', { run: () => addStep(), key: 'add' });
            G.button(cv, 214, 470, 150, 36, playing ? 'Stop' : 'Play', {
                primary: true, on: playing, run: () => (playing ? hardStop() : play(mode)), key: 'play',
            });
            G.button(cv, 380, 470, 130, 36, 'Töröl', { run: () => delStep(), key: 'del' });

            cv.text(status, 540, 494, 14, T.textFaint, { literal: true });
            return ui.image('MAIN_GFX', cv);
        }

        ctx.loop('MAIN', 8, () => render());
        log.info('idrive155_arrive started');
    },
});
