// Disegno delle pagine e del foglio di stampa su canvas. Lo stesso codice serve
// per le anteprime e per il PDF, così ciò che si vede è ciò che si stampa.
import { sheetDims, spreadKey } from './models.js';

export function imageSize(img) {
  return { iw: img.naturalWidth || img.width, ih: img.naturalHeight || img.height };
}

// Scala di base (unità del riquadro per pixel dell'immagine) prima dello zoom.
function baseScale(content, w, h) {
  const { iw, ih } = imageSize(content.img);
  const turned = content.rot % 180 !== 0;
  const rw = turned ? ih : iw, rh = turned ? iw : ih;
  return content.fit === 'contain' ? Math.min(w / rw, h / rh) : Math.max(w / rw, h / rh);
}

// Disegna un contenuto (immagine inquadrata) in un riquadro w x h del contesto.
export function drawContent(ctx, content, w, h) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  if (!content || !content.img) return;
  const { iw, ih } = imageSize(content.img);
  const s = baseScale(content, w, h) * content.zoom;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.translate(w / 2 + content.ox * w, h / 2 + content.oy * h);
  ctx.rotate((content.rot * Math.PI) / 180);
  ctx.scale(s, s);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(content.img, -iw / 2, -ih / 2);
  ctx.restore();
}

// Risoluzione effettiva in stampa (dpi) di un contenuto in un riquadro di wMm x hMm.
export function effectiveDpi(content, wMm, hMm) {
  if (!content || !content.img) return null;
  const mmPerPx = baseScale(content, wMm, hMm) * content.zoom;
  return Math.round(25.4 / mmPerPx);
}

function drawPlaceholder(ctx, w, h, text, sub) {
  ctx.save();
  ctx.fillStyle = '#c9c9c5';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(Math.min(w, h) * 0.32)}px system-ui, sans-serif`;
  ctx.fillText(String(text), w / 2, h / 2);
  if (sub) {
    ctx.fillStyle = '#8a857a';
    ctx.font = `${Math.max(9, Math.round(Math.min(w, h) * 0.07))}px system-ui, sans-serif`;
    ctx.fillText(sub, w / 2, h * 0.78);
  }
  // freccia verso l'alto
  ctx.strokeStyle = '#8a857a';
  ctx.lineWidth = Math.max(1, w * 0.008);
  const ax = w / 2, ay = h * 0.08, al = h * 0.06;
  ctx.beginPath();
  ctx.moveTo(ax, ay + al); ctx.lineTo(ax, ay);
  ctx.moveTo(ax - al * 0.4, ay + al * 0.4); ctx.lineTo(ax, ay); ctx.lineTo(ax + al * 0.4, ay + al * 0.4);
  ctx.stroke();
  ctx.restore();
}

// Disegna un riquadro (pagina o doppia pagina) e lo posa sul foglio con la sua rotazione.
function placeBox(ctx, x, y, w, h, rot, paint) {
  const tmp = document.createElement('canvas');
  tmp.width = Math.max(1, Math.round(w));
  tmp.height = Math.max(1, Math.round(h));
  paint(tmp.getContext('2d'), tmp.width, tmp.height);
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(tmp, -w / 2, -h / 2, w, h);
  ctx.restore();
}

// Restituisce un canvas con un lato del foglio ('front' o 'back').
// opts: { pxPerMm, guides, numbers, empty }
export function renderSide(model, sheetKey, side, project, opts) {
  const { W, H, cw, ch } = sheetDims(model, sheetKey);
  const k = opts.pxPerMm;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * k);
  canvas.height = Math.round(H * k);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const items = side === 'front' ? model.front : model.back;
  const byslot = new Map(items.map((it) => [String(it.slot), it]));
  const done = new Set();
  const contents = opts.empty ? {} : project.contents;

  // Doppie pagine unite: un solo riquadro largo due celle.
  for (const sp of model.spreads) {
    const key = spreadKey(sp.a, sp.b);
    if (!project.merged.has(key)) continue;
    const ca = byslot.get(String(sp.a)), cb = byslot.get(String(sp.b));
    if (!ca || !cb) continue;
    const x = Math.min(ca.col, cb.col) * cw * k, y = ca.row * ch * k;
    placeBox(ctx, x, y, 2 * cw * k, ch * k, ca.rot, (c, w, h) => {
      const content = contents[key];
      if (content && content.img) drawContent(c, content, w, h);
      else if (opts.numbers) {
        drawPlaceholder(c, w / 2, h, sp.a);
        c.save(); c.translate(w / 2, 0); drawPlaceholder(c, w / 2, h, sp.b); c.restore();
      }
    });
    done.add(String(sp.a)); done.add(String(sp.b));
  }
  for (const it of items) {
    if (done.has(String(it.slot))) continue;
    placeBox(ctx, it.col * cw * k, it.row * ch * k, cw * k, ch * k, it.rot, (c, w, h) => {
      const content = contents[String(it.slot)];
      if (content && content.img) drawContent(c, content, w, h);
      else if (opts.numbers) {
        const lab = model.labels[it.slot];
        const big = typeof it.slot === 'number' ? it.slot : (it.slot === 'copertina' ? 'C' : 'R');
        drawPlaceholder(c, w, h, big, lab);
      }
    });
  }
  if (opts.guides) drawGuides(ctx, model, side, W, H, cw, ch, k);
  return canvas;
}

function drawGuides(ctx, model, side, W, H, cw, ch, k) {
  ctx.save();
  const lw = Math.max(1, k * 0.25);
  if (side === 'front') {
    ctx.strokeStyle = '#9e9e9e';
    ctx.lineWidth = lw;
    ctx.setLineDash([k * 1.5, k * 1.5]);
    ctx.beginPath();
    for (let i = 1; i < model.cols; i++) { ctx.moveTo(i * cw * k, 0); ctx.lineTo(i * cw * k, H * k); }
    for (let j = 1; j < model.rows; j++) { ctx.moveTo(0, j * ch * k); ctx.lineTo(W * k, j * ch * k); }
    ctx.stroke();
    ctx.strokeStyle = '#c2410c';
    ctx.lineWidth = lw * 2.2;
    ctx.setLineDash([k * 3, k * 1.5]);
    ctx.beginPath();
    for (const c of model.cuts) { ctx.moveTo(c.x1 * cw * k, c.y1 * ch * k); ctx.lineTo(c.x2 * cw * k, c.y2 * ch * k); }
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#e2e2de';
    ctx.lineWidth = lw;
    ctx.setLineDash([]);
    for (const it of model.back) ctx.strokeRect(it.col * cw * k, it.row * ch * k, cw * k, ch * k);
  }
  ctx.restore();
}
