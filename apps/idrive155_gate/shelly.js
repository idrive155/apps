'use strict';
/**
 * Shelly gate pulse — Shelly Cloud (same as HQ-manager) or optional LAN.
 * Cloud: one ON only; device Auto-off releases. Do not send OFF / toggle_after
 * or a second edge can stop a gate motor mid-travel.
 */
const net = require('./net');

function authHeader(user, pass) {
    if (!user && !pass) return {};
    const token = Buffer.from(String(user || '') + ':' + String(pass || ''), 'utf8').toString('base64');
    return { authorization: 'Basic ' + token };
}

function baseUrl(host) {
    let h = String(host || '').trim();
    if (!h) return null;
    if (!/^https?:\/\//i.test(h)) h = 'http://' + h;
    return h.replace(/\/+$/, '');
}

function cloudServer(cfg) {
    let s = String(cfg.cloudServer || '').trim();
    if (!s) return null;
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    return s.replace(/\/+$/, '');
}

async function detectLan(cfg) {
    const base = baseUrl(cfg.host);
    if (!base) return { ok: false, error: 'no host', mode: 'lan' };
    const r = await net.get(base + '/shelly', {
        timeoutMs: 4000,
        accept: 'application/json',
        headers: authHeader(cfg.user, cfg.pass),
    });
    if (!r.ok) return { ok: false, error: r.error || ('http ' + r.status), online: false, mode: 'lan' };
    const gen = (r.json && (r.json.gen || r.json.Gen)) || 1;
    return {
        ok: true,
        online: true,
        mode: 'lan',
        gen: Number(gen) || 1,
        type: (r.json && (r.json.type || r.json.model || r.json.app)) || 'shelly',
        raw: r.json,
    };
}

async function detectCloud(cfg) {
    const server = cloudServer(cfg);
    const authKey = String(cfg.authKey || '').trim();
    const deviceId = String(cfg.deviceId || '').trim();
    if (!server || !authKey || !deviceId) {
        return { ok: false, error: 'cloud cfg hiányos (server / auth_key / device id)', mode: 'cloud' };
    }
    const form = 'auth_key=' + encodeURIComponent(authKey)
        + '&id=' + encodeURIComponent(deviceId);
    const r = await net.request('POST', server + '/device/status', {
        timeoutMs: 10000,
        accept: 'application/json',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: form,
    });
    if (!r.ok) return { ok: false, error: r.error || ('http ' + r.status), mode: 'cloud' };
    const isok = r.json && (r.json.isok === true || r.json.data);
    if (!isok && r.json && r.json.errors) {
        return { ok: false, error: JSON.stringify(r.json.errors).slice(0, 120), mode: 'cloud' };
    }
    return { ok: true, online: true, mode: 'cloud', type: 'shelly-cloud', raw: r.json };
}

async function detect(cfg) {
    if (String(cfg.mode || 'cloud') === 'lan') return detectLan(cfg);
    return detectCloud(cfg);
}

async function pulseLan(cfg) {
    const base = baseUrl(cfg.host);
    if (!base) return { ok: false, error: 'no host', via: 'lan' };
    const ch = Math.max(0, Number(cfg.channel) || 0);
    const sec = Math.max(0.2, Math.min(10, Number(cfg.pulse) || 1));
    const gen = String(cfg.gen || 'auto');
    const headers = authHeader(cfg.user, cfg.pass);
    const opts = { timeoutMs: 6000, accept: 'application/json', headers };

    let useGen2 = gen === '2' || gen === 'gen2';
    if (gen === 'auto') {
        const d = await detectLan(cfg);
        if (d.ok && d.gen >= 2) useGen2 = true;
        else if (!d.ok) useGen2 = true;
    }

    if (useGen2) {
        const url = base + '/rpc/Switch.Set?id=' + ch + '&on=true&toggle_after=' + sec;
        const r = await net.get(url, opts);
        if (r.ok) return { ok: true, via: 'lan-gen2', status: r.status, body: r.json || r.text };
        if (gen === '2' || gen === 'gen2') {
            return { ok: false, error: r.error || ('http ' + r.status), via: 'lan-gen2' };
        }
    }

    const url1 = base + '/relay/' + ch + '?turn=on&timer=' + sec;
    const r1 = await net.get(url1, opts);
    if (r1.ok) return { ok: true, via: 'lan-gen1', status: r1.status, body: r1.json || r1.text };
    return { ok: false, error: r1.error || ('http ' + r1.status), via: 'lan-gen1' };
}

/**
 * Shelly Cloud — single ON. Device Auto-off (~0.5s) releases the contact.
 * Same path as HQ-manager: POST {server}/device/relay/control
 */
async function pulseCloud(cfg) {
    const server = cloudServer(cfg);
    const authKey = String(cfg.authKey || '').trim();
    const deviceId = String(cfg.deviceId || '').trim();
    const channel = Math.max(0, Number(cfg.channel) || 0);
    if (!server || !authKey || !deviceId) {
        return { ok: false, error: 'cloud cfg hiányos', via: 'cloud' };
    }
    const form = 'auth_key=' + encodeURIComponent(authKey)
        + '&id=' + encodeURIComponent(deviceId)
        + '&channel=' + encodeURIComponent(String(channel))
        + '&turn=on';
    const r = await net.request('POST', server + '/device/relay/control', {
        timeoutMs: 15000,
        accept: 'application/json',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: form,
    });
    if (!r.ok) {
        return { ok: false, error: r.error || ('http ' + r.status + ' ' + String(r.text || '').slice(0, 120)), via: 'cloud' };
    }
    if (r.json && r.json.isok === false) {
        const err = r.json.errors ? JSON.stringify(r.json.errors).slice(0, 120) : 'cloud isok=false';
        return { ok: false, error: err, via: 'cloud' };
    }
    return { ok: true, via: 'cloud', status: r.status, body: r.json || r.text };
}

async function pulse(cfg) {
    if (String(cfg.mode || 'cloud') === 'lan') return pulseLan(cfg);
    return pulseCloud(cfg);
}

module.exports = {
    detect,
    pulse,
    pulseLan,
    pulseCloud,
    baseUrl,
    cloudServer,
    authHeader,
};
