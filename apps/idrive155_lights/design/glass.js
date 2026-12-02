'use strict';
/**
 * Liquid Glass drawing helpers for kit canvases (hex / [r,g,b,a] only).
 */
const { Glass: T } = require('./tokens');

function parseHex(hex) {
    const s = String(hex).replace('#', '');
    return [
        parseInt(s.slice(0, 2), 16),
        parseInt(s.slice(2, 4), 16),
        parseInt(s.slice(4, 6), 16),
    ];
}

/** kit-safe colour: hex → [r,g,b,a255] */
function rgba(hex, a) {
    if (Array.isArray(hex)) return hex.length === 4 ? hex : [hex[0], hex[1], hex[2], 255];
    const [r, g, b] = parseHex(hex);
    return [r, g, b, a === undefined ? 255 : Math.round(a * 255)];
}

function panel(cv, x, y, w, h, opts) {
    opts = opts || {};
    const r = opts.radius != null ? opts.radius : T.radius;
    const fill = opts.fill || rgba(T.glassLoHex, 0.55);
    cv.roundRect(x, y, w, h, r, fill);
    cv.roundRect(x + 2, y + 2, w - 4, Math.max(3, h * 0.08), r * 0.6, rgba('#ffffff', 0.10));
    if (typeof cv.strokeRoundRect === 'function') {
        try { cv.strokeRoundRect(x, y, w, h, r, 1.5, opts.stroke || rgba('#ffffff', 0.14)); } catch (e) { /* ignore */ }
    }
    if (opts.accent) cv.roundRect(x, y, 5, h, 3, opts.accent);
    return { x, y, w, h, r };
}

function button(cv, x, y, w, h, label, opts) {
    opts = opts || {};
    const on = !!opts.on;
    const primary = !!opts.primary;
    const r = opts.radius != null ? opts.radius : T.radiusSm;
    const fill = primary
        ? rgba(T.accent, on ? 0.55 : 0.32)
        : rgba('#ffffff', on ? 0.16 : 0.08);
    cv.roundRect(x, y, w, h, r, fill);
    cv.roundRect(x + 1, y + 1, w - 2, Math.max(2, h * 0.35), r * 0.7, rgba('#ffffff', on ? 0.18 : 0.08));
    if (typeof cv.strokeRoundRect === 'function') {
        try { cv.strokeRoundRect(x, y, w, h, r, 1.25, on || primary ? T.accent : rgba('#ffffff', 0.18)); } catch (e) { /* ignore */ }
    }
    const size = opts.size || Math.round(h * 0.38);
    cv.text(String(label), x + w / 2, y + h / 2 + size * 0.35, size, T.text, {
        align: 'center', font: 'bold', literal: true,
    });
    if (typeof cv.target === 'function' && opts.run) cv.target(x, y, w, h, opts.run, opts.key || label, r);
    return w;
}

function badge(cv, x, y, w, h, label, color) {
    cv.roundRect(x, y, w, h, h / 2, rgba(color, 0.18));
    cv.text(label, x + w / 2, y + h / 2 + 7, Math.round(h * 0.42), color, {
        align: 'center', font: 'bold', literal: true,
    });
}

function readout(cv, x, y, w, h, label, value, unit) {
    panel(cv, x, y, w, h, { radius: T.radiusSm });
    cv.text(String(label).toUpperCase(), x + 18, y + 28, 14, T.textFaint, { font: 'bold', literal: true, spacing: 1.5 });
    cv.text(String(value), x + 18, y + h - 22, Math.round(h * 0.42), T.text, { font: 'bold', literal: true });
    if (unit) cv.text(String(unit), x + w - 18, y + h - 24, 16, T.textDim, { align: 'right', literal: true });
}

function brand(cv, x, y) {
    cv.text(T.brand, x, y, 18, T.accent, { font: 'bold', literal: true });
}

function title(cv, x, y, text) {
    cv.text(text, x, y, 40, T.text, { font: 'bold', literal: true });
}

function subtitle(cv, x, y, text) {
    cv.text(text, x, y, 18, T.textDim, { literal: true });
}

module.exports = {
    T, Glass: T, rgba, panel, button, badge, readout, brand, title, subtitle,
};
