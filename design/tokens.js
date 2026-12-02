'use strict';
/**
 * IDRIVE155 Liquid Glass — shared design tokens (kit-safe hex colours).
 * Emulator CSS keeps rgba() variants; canvas apps use hex + rgba()/withAlpha.
 */
const Glass = {
    bgDeep: '#07090f',
    bgWash: '#101522',
    // translucent fills are applied via rgba(hex, a) → [r,g,b,a]
    glassHex: '#ffffff',
    glassLoHex: '#080c14',
    text: '#f3f6fb',
    textDim: '#9aa6b8',
    textFaint: '#667287',
    accent: '#5ec8ff',
    accent2: '#ff6b8a',
    ok: '#3dd68c',
    warn: '#ffb020',
    danger: '#ff4d55',
    amber: '#ffb020',
    white: '#ffffff',
    lampAmber: '#ffb020',
    lampWhite: '#f5f7fb',
    lampFog: '#fff2b0',
    lampRed: '#ff3b42',
    radius: 18,
    radiusSm: 12,
    radiusPill: 999,
    screenW: 1600,
    screenH: 520,
    softkeyH: 56,
    brand: 'iDrive155',
};

module.exports = { Glass };
