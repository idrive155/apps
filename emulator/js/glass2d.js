/** Canvas2D Liquid Glass helpers for emulator app previews. */
export const T = {
  bgDeep: '#07090f',
  glassLo: 'rgba(8,12,20,0.55)',
  glassHi: 'rgba(255,255,255,0.14)',
  glass: 'rgba(255,255,255,0.08)',
  strokeSoft: 'rgba(255,255,255,0.12)',
  stroke: 'rgba(255,255,255,0.28)',
  specular: 'rgba(255,255,255,0.45)',
  text: '#f3f6fb',
  textDim: 'rgba(243,246,251,0.62)',
  textFaint: 'rgba(243,246,251,0.38)',
  accent: '#5ec8ff',
  accent2: '#ff6b8a',
  ok: '#3dd68c',
  danger: '#ff4d55',
  amber: '#ffb020',
  brand: 'iDrive155',
};

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, opts = {}) {
  const r = opts.radius ?? 18;
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = opts.fill || T.glassLo;
  ctx.fill();
  roundRect(ctx, x + 2, y + 2, w - 4, Math.max(3, h * 0.08), r * 0.6);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fill();
  roundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = opts.stroke || T.strokeSoft;
  ctx.lineWidth = 1.25;
  ctx.stroke();
  if (opts.accent) {
    roundRect(ctx, x, y, 5, h, 3);
    ctx.fillStyle = opts.accent;
    ctx.fill();
  }
}

export function button(ctx, x, y, w, h, label, opts = {}) {
  const r = opts.radius ?? 12;
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = opts.primary
    ? (opts.on ? 'rgba(94,200,255,0.55)' : 'rgba(94,200,255,0.28)')
    : (opts.on ? T.glassHi : T.glass);
  ctx.fill();
  roundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = opts.on || opts.primary ? T.accent : T.strokeSoft;
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.fillStyle = T.text;
  ctx.font = `700 ${Math.round(h * 0.36)}px Saira, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(label), x + w / 2, y + h / 2 + 1);
  return { x, y, w, h, id: opts.id || label };
}

export function badge(ctx, x, y, w, h, label, color) {
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = color.replace(')', ', 0.18)').replace('rgb(', 'rgba(').replace('#', '');
  // simple alpha fill
  ctx.fillStyle = hexAlpha(color, 0.18);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.font = `700 ${Math.round(h * 0.42)}px Saira, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
}

export function brand(ctx, x, y) {
  ctx.fillStyle = T.accent;
  ctx.font = '700 18px Saira, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(T.brand, x, y);
}

function hexAlpha(hex, a) {
  if (hex.startsWith('rgba') || hex.startsWith('rgb')) return hex;
  const s = hex.replace('#', '');
  const r = parseInt(s.slice(0, 2), 16), g = parseInt(s.slice(2, 4), 16), b = parseInt(s.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}
