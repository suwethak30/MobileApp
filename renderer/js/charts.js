/* Duevia lightweight canvas charts (no external chart library required). */
window.DueviaCharts = (function () {
  'use strict';

  const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
  let resizeBound = false;

  function bindResize() {
    if (resizeBound) return;
    resizeBound = true;
    let timer = null;
    window.addEventListener('resize', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        document.querySelectorAll('canvas').forEach(function (canvas) {
          if (typeof canvas._draw === 'function') canvas._draw();
        });
      }, 90);
    });
  }

  function prepare(canvas) {
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return null;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    return { ctx: ctx, w: rect.width, h: rect.height };
  }

  function donut(canvas, segments, centerLabel) {
    if (!canvas) return;
    bindResize();
    const items = Array.isArray(segments) ? segments : [];

    function draw() {
      const env = prepare(canvas);
      if (!env) return;
      const ctx = env.ctx;
      const w = env.w;
      const h = env.h;
      const total = items.reduce(function (sum, item) { return sum + (Number(item.value) || 0); }, 0);

      const cx = w / 2;
      const cy = h / 2;
      const outer = Math.max(24, Math.min(w, h) / 2 - 8);
      const thickness = Math.max(14, Math.min(24, outer * 0.34));
      const radius = outer - thickness / 2;

      // Background track
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = '#edf1f7';
      ctx.lineWidth = thickness;
      ctx.stroke();

      if (total > 0) {
        const visible = items.filter(function (item) { return item.value > 0; });
        const gap = visible.length > 1 ? 0.05 : 0;
        let start = -Math.PI / 2;
        visible.forEach(function (item) {
          const sweep = (item.value / total) * Math.PI * 2;
          const a0 = start + gap / 2;
          const a1 = start + sweep - gap / 2;
          if (a1 > a0) {
            ctx.beginPath();
            ctx.arc(cx, cy, radius, a0, a1);
            ctx.strokeStyle = item.color;
            ctx.lineWidth = thickness;
            ctx.lineCap = 'butt';
            ctx.stroke();
          }
          start += sweep;
        });
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#13213a';
      ctx.font = '700 ' + Math.min(28, Math.max(20, outer * 0.5)) + 'px ' + FONT;
      ctx.fillText(String(total), cx, cy - 7);
      ctx.fillStyle = '#64718a';
      ctx.font = '600 11px ' + FONT;
      ctx.fillText(centerLabel || 'Total', cx, cy + 15);
    }

    canvas._draw = draw;
    draw();
  }

  function topRoundedRect(ctx, x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h));
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  }

  function wrapLabel(label, maxChars) {
    const words = String(label || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let current = '';
    words.forEach(function (word) {
      const candidate = current ? current + ' ' + word : word;
      if (candidate.length <= maxChars || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    });
    if (current) lines.push(current);
    return lines.slice(0, 2);
  }

  function bars(canvas, items, options) {
    if (!canvas) return;
    bindResize();
    const data = Array.isArray(items) ? items : [];
    const opts = options || {};

    function draw() {
      const env = prepare(canvas);
      if (!env) return;
      const ctx = env.ctx;
      const w = env.w;
      const h = env.h;

      const padTop = 26;
      const padBottom = 42;
      const padX = 4;
      const plotH = Math.max(20, h - padTop - padBottom);
      const plotTop = padTop;
      const baseY = plotTop + plotH;
      const maxVal = Math.max(1, data.reduce(function (m, item) { return Math.max(m, Number(item.value) || 0); }, 0));

      // Horizontal guide lines
      ctx.strokeStyle = '#edf1f7';
      ctx.lineWidth = 1;
      [0, 0.5, 1].forEach(function (fraction) {
        const y = Math.round(baseY - plotH * fraction) + 0.5;
        ctx.beginPath();
        ctx.moveTo(padX, y);
        ctx.lineTo(w - padX, y);
        ctx.stroke();
      });

      if (!data.length) return;

      const slot = (w - padX * 2) / data.length;
      const barW = Math.max(16, Math.min(42, slot * 0.5));

      data.forEach(function (item, index) {
        const value = Number(item.value) || 0;
        const cx = padX + slot * index + slot / 2;
        const x = cx - barW / 2;
        const barH = value > 0 ? Math.max(4, (value / maxVal) * plotH) : 0;
        const y = baseY - barH;

        if (barH > 0) {
          topRoundedRect(ctx, x, y, barW, barH, 6);
          ctx.fillStyle = item.color || '#2f6fed';
          ctx.fill();
        }

        // Value label
        ctx.fillStyle = value > 0 ? '#13213a' : '#9aa7ba';
        ctx.font = '700 12px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(String(value), cx, (value > 0 ? y : baseY) - 8);

        // Wrapped category label
        const lines = wrapLabel(item.label, 11);
        ctx.fillStyle = '#5b6982';
        ctx.font = '600 11px ' + FONT;
        ctx.textBaseline = 'middle';
        const lineH = 13;
        const startY = baseY + 16 + ((lines.length - 1) * lineH) / 2;
        lines.forEach(function (line, lineIndex) {
          ctx.fillText(line, cx, startY + lineIndex * lineH);
        });
      });
    }

    canvas._draw = draw;
    draw();
  }

  return { donut: donut, bars: bars };
})();
