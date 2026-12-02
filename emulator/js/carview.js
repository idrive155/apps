/**
 * Top-down exterior car preview — lamp states from chassis.
 */
export function drawCar(ctx, w, h, chassis) {
  const s = chassis.get();
  const lamps = s.lamps || {};
  ctx.clearRect(0, 0, w, h);

  // ground wash
  const g = ctx.createRadialGradient(w * 0.5, h * 0.62, 10, w * 0.5, h * 0.55, w * 0.45);
  g.addColorStop(0, 'rgba(94,200,255,0.10)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5, cy = h * 0.52;
  const bw = Math.min(w * 0.38, 160), bh = Math.min(h * 0.72, 210);

  // body
  round(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 36, '#1a2233');
  round(ctx, cx - bw * 0.36, cy - bh * 0.32, bw * 0.72, bh * 0.22, 14, '#121826');
  round(ctx, cx - bw * 0.36, cy + bh * 0.08, bw * 0.72, bh * 0.26, 14, '#121826');
  round(ctx, cx - bw * 0.30, cy - bh * 0.08, bw * 0.60, bh * 0.22, 12, '#243044');

  const glow = (x, y, ww, hh, on, color) => {
    round(ctx, x, y, ww, hh, 6, on ? color : '#2a3140');
    if (on) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      round(ctx, x - 4, y - 4, ww + 8, hh + 8, 10, color);
      ctx.restore();
    }
  };

  // front indicators / headlights
  glow(cx - bw / 2 - 6, cy - bh / 2 + 10, 16, 20, lamps.L, '#ffb020');
  glow(cx + bw / 2 - 10, cy - bh / 2 + 10, 16, 20, lamps.R, '#ffb020');
  glow(cx - 28, cy - bh / 2 - 4, 22, 10, lamps.high || lamps.drl, lamps.high ? '#f5f7fb' : '#cfd8e8');
  glow(cx + 6, cy - bh / 2 - 4, 22, 10, lamps.high || lamps.drl, lamps.high ? '#f5f7fb' : '#cfd8e8');
  glow(cx - bw / 2 - 10, cy - bh * 0.18, 12, 16, lamps.fog, '#fff2b0');
  glow(cx + bw / 2 - 2, cy - bh * 0.18, 12, 16, lamps.fog, '#fff2b0');

  // rear
  glow(cx - bw / 2 - 6, cy + bh / 2 - 28, 16, 18, lamps.L || lamps.brake, lamps.brake ? '#ff3b42' : '#ffb020');
  glow(cx + bw / 2 - 10, cy + bh / 2 - 28, 16, 18, lamps.R || lamps.brake, lamps.brake ? '#ff3b42' : '#ffb020');
  glow(cx - 20, cy + bh / 2 - 6, 40, 8, lamps.reverse, '#f5f7fb');

  // lock badge
  ctx.fillStyle = s.locked ? 'rgba(255,77,85,0.9)' : 'rgba(61,214,140,0.9)';
  ctx.font = '600 12px Saira, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(s.locked ? 'LOCKED' : 'UNLOCKED', cx, 22);
}

function round(ctx, x, y, w, h, r, fill) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
