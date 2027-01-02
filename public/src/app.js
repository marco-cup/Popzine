import { MODELS, SHEETS, sheetDims, slotLabel, spreadKey } from './models.js';
import { drawContent, renderSide, effectiveDpi } from './render.js';
import { buildPdf, download } from './pdf.js';

// ---------- stato ----------
const project = {
  modelId: null,
  sheet: 'A4',
  contents: {}, // chiave: numero di pagina, 'copertina', 'retro' o "a+b" per una doppia pagina
  merged: new Set(),
  selected: null,
  guides: true,
};
const model = () => MODELS[project.modelId];
let book = null; // anteprima 3D (three.js), solo nella fase Crea
let bookTimer = 0;
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function hasContent() { return Object.values(project.contents).some((c) => c && c.img); }
window.addEventListener('beforeunload', (e) => { if (hasContent()) { e.preventDefault(); e.returnValue = ''; } });
// Un file lasciato fuori da una pagina non deve far aprire l'immagine al browser.
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

// ---------- chiavi e riquadri ----------
function keyIsSpread(key) { return String(key).includes('+'); }
function boxMm(key) {
  const { cw, ch } = sheetDims(model(), project.sheet);
  return { w: keyIsSpread(key) ? 2 * cw : cw, h: ch };
}
function keyLabel(key) {
  if (keyIsSpread(key)) { const [a, b] = String(key).split('+'); return `Doppia pagina ${a}–${b}`; }
  const slot = /^\d+$/.test(key) ? Number(key) : key;
  return slotLabel(model(), slot);
}
function newContent(img, name) { return { img, name, fit: 'cover', zoom: 1, ox: 0, oy: 0, rot: 0 }; }

function loadImage(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) return reject(new Error('Questo file non è un\'immagine (PNG, JPEG, WebP, GIF o SVG).'));
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Non riesco ad aprire questa immagine. Prova a salvarla come PNG o JPEG.'));
    img.src = URL.createObjectURL(file);
  });
}

async function putFile(key, file) {
  try {
    const img = await loadImage(file);
    project.contents[key] = newContent(img, file.name);
    project.selected = key;
    refresh();
  } catch (err) { toast(err.message); }
}

// Più file lasciati sulla lista: riempiono le pagine vuote in ordine.
async function fillEmpty(files) {
  const keys = editorKeys().filter((k) => !(project.contents[k] && project.contents[k].img));
  for (const file of files) {
    const key = keys.shift();
    if (!key) { toast('Non ci sono più pagine vuote.'); break; }
    try { project.contents[key] = newContent(await loadImage(file), file.name); } catch (err) { toast(err.message); }
  }
  refresh();
}

function editorKeys() {
  const keys = [];
  for (const sp of model().spreads) {
    const key = spreadKey(sp.a, sp.b);
    if (project.merged.has(key)) keys.push(key);
    else keys.push(String(sp.a), String(sp.b));
  }
  return keys;
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 4000);
}

// ---------- viste ----------
function route() {
  const hash = location.hash.replace(/^#\/?/, '');
  if (!project.modelId && hash && hash !== '') { location.hash = '#/'; return; }
  const view = hash || 'home';
  const main = $('#app');
  if (book) { book.dispose(); book = null; }
  if (view === 'crea') main.innerHTML = creaView();
  else if (view === 'stampa') main.innerHTML = stampaView();
  else if (view === 'piega') main.innerHTML = piegaView();
  else main.innerHTML = homeView();
  bind(view);
  refresh();
  const h1 = $('h1', main);
  if (h1) h1.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

function header() {
  const m = model();
  return `<header class="top">
    <a class="brand" href="#/">Libricini</a>
    ${m ? `<span class="badge">Modello ${m.id} · ${esc(m.name)} · ${esc(project.sheet)}</span>` : ''}
    ${m ? `<label class="sheet-select">Foglio
      <select id="sheet">${Object.keys(SHEETS).map((s) => `<option ${s === project.sheet ? 'selected' : ''}>${s}</option>`).join('')}</select>
    </label>` : ''}
  </header>`;
}

function rail(current) {
  const steps = [['crea', '1 · Crea'], ['stampa', '2 · Stampa'], ['piega', '3 · Piega']];
  return `<nav aria-label="Fasi"><ol class="rail">${steps.map(([id, label]) =>
    `<li><a href="#/${id}" ${id === current ? 'aria-current="step"' : ''}>${label}</a></li>`).join('')}</ol></nav>`;
}

function homeView() {
  const cards = Object.values(MODELS).map((m) => `
    <article class="card model-card">
      <canvas class="model-thumb" data-thumb="${m.id}" role="img" aria-label="Schema del foglio del modello ${m.id}"></canvas>
      <h3>${m.id} · ${esc(m.name)}</h3>
      <p>${esc(m.tagline)}</p>
      <ul class="spec">${m.specs.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
      <button type="button" class="btn" data-choose="${m.id}">Usa questo modello</button>
    </article>`).join('');
  return `${header()}
  <main class="page">
    <section class="hero">
      <h1 tabindex="-1">Un libricino da un solo foglio</h1>
      <p>Scegli come tagliare e piegare il foglio, riempi le pagine con le tue immagini, stampa e piega. Gratis, senza account: le immagini restano nel tuo browser.</p>
    </section>
    <section aria-labelledby="h-cat">
      <h2 id="h-cat">Scegli un modello</h2>
      <div class="cards">${cards}
        <article class="card ghost"><h3>Altri modelli</h3><p>Arrivano dopo la prova su carta.</p></article>
      </div>
    </section>
  </main>`;
}

function creaView() {
  const m = model();
  const rows = m.spreads.map((sp) => {
    const key = spreadKey(sp.a, sp.b);
    const merged = project.merged.has(key);
    const tile = (k, label, wide) => `<button type="button" class="tile ${wide ? 'wide' : ''}" data-key="${esc(k)}" aria-label="${esc(label)}">
        <canvas data-tile="${esc(k)}"></canvas><span class="tile-label">${esc(label)}</span></button>`;
    const body = merged
      ? tile(key, keyLabel(key), true)
      : `${tile(String(sp.a), keyLabel(String(sp.a)))}${sp.mergeable
          ? `<button type="button" class="merge" data-merge="${esc(key)}" aria-label="Unisci ${esc(keyLabel(String(sp.a)))} e ${esc(keyLabel(String(sp.b)))} in una doppia pagina" title="Unisci in una doppia pagina">${linkIcon}</button>`
          : '<span class="merge-gap" aria-hidden="true"></span>'}${tile(String(sp.b), keyLabel(String(sp.b)))}`;
    return `<li class="spread">
      ${sp.title ? `<span class="spread-title">${esc(sp.title)}</span>` : ''}
      <div class="spread-row">${body}</div>
      ${merged ? `<button type="button" class="link" data-split="${esc(key)}">Separa le pagine</button>` : ''}
    </li>`;
  }).join('');
  return `${header()}
  <div class="layout">
    ${rail('crea')}
    <main class="col-main">
      <h1 tabindex="-1">Crea</h1>
      <p class="muted">Tocca una pagina e carica un'immagine, oppure trascina le immagini sulle pagine. Trascinandone diverse sulla lista riempi le pagine vuote in ordine.</p>
      <label class="btn2 file-btn">Carica più immagini<input type="file" id="multi" accept="image/*" multiple></label>
      <ol class="spreads" id="spreads">${rows}</ol>
      <a class="btn" href="#/stampa">Avanti: stampa →</a>
    </main>
    <aside class="col-side">
      <section class="panel" id="editor" aria-labelledby="h-edit"></section>
      <section class="panel" aria-labelledby="h-3d">
        <h2 id="h-3d">Anteprima 3D</h2>
        <div id="book3d" class="book3d"><p class="muted">Carico l'anteprima 3D…</p></div>
        <div class="book-nav">
          <button type="button" class="tool" id="bprev" aria-label="Pagina precedente">←</button>
          <span id="blabel" aria-live="polite">Copertina</span>
          <button type="button" class="tool" id="bnext" aria-label="Pagina successiva">→</button>
        </div>
      </section>
      <section class="panel" aria-labelledby="h-sheet">
        <h2 id="h-sheet">Foglio di stampa</h2>
        <div class="sheets" id="sheets"></div>
        <p class="muted">Così esce dalla stampante: le righe capovolte sono già girate.</p>
      </section>
    </aside>
  </div>`;
}

function editorHtml() {
  const key = project.selected;
  if (!key) return `<h2 id="h-edit">Modifica</h2><p class="muted">Scegli una pagina a sinistra.</p>`;
  const c = project.contents[key];
  const { w, h } = boxMm(key);
  const dpi = effectiveDpi(c, w, h);
  return `<h2 id="h-edit">${esc(keyLabel(key))}</h2>
    <canvas id="edit-canvas" tabindex="0" aria-label="Anteprima di ${esc(keyLabel(key))}. Trascina per spostare l'immagine, rotella per lo zoom; da tastiera frecce per spostare, + e - per lo zoom."></canvas>
    ${c && c.img ? `
      <label class="zoom">Zoom <input type="range" id="zoom" min="0.2" max="6" step="0.01" value="${c.zoom}"></label>
      <div class="tools">
        <button type="button" class="tool ${c.fit === 'cover' ? 'on' : ''}" data-fit="cover">Riempi</button>
        <button type="button" class="tool ${c.fit === 'contain' ? 'on' : ''}" data-fit="contain">Adatta</button>
        <button type="button" class="tool" data-act="rotate">Ruota 90°</button>
        <button type="button" class="tool" data-act="center">Centra</button>
        <button type="button" class="tool" data-act="clear">Svuota</button>
      </div>
      <p class="muted ${dpi < 150 ? 'warn-text' : ''}">${esc(c.name)} · circa ${dpi} dpi in stampa${dpi < 150 ? ': potrebbe sgranare' : ''}</p>`
    : `<p class="muted">Pagina vuota: in stampa resta bianca.</p>`}
    <label class="btn2 file-btn">${c && c.img ? 'Sostituisci immagine' : 'Carica immagine'}<input type="file" id="single" accept="image/*"></label>`;
}

function stampaView() {
  const m = model();
  const keys = editorKeys();
  const empty = keys.filter((k) => !(project.contents[k] && project.contents[k].img));
  const low = keys.filter((k) => { const c = project.contents[k]; const b = boxMm(k); const d = effectiveDpi(c, b.w, b.h); return d && d < 150; });
  return `${header()}
  <div class="layout">
    ${rail('stampa')}
    <main class="col-main">
      <h1 tabindex="-1">Stampa</h1>
      <section class="panel">
        <h2>${m.duplex ? 'Il PDF ha due pagine: fronte e retro' : 'Il PDF ha una pagina'}</h2>
        <div class="sheets big" id="sheets"></div>
        <label class="check"><input type="checkbox" id="guides" ${project.guides ? 'checked' : ''}> Segni di piega e taglio nel PDF</label>
      </section>
      <section class="panel">
        <h2>Prima di stampare</h2>
        <ul class="warnings">
          <li class="warn">${m.duplex
            ? 'Stampa <strong>fronte e retro</strong>, capovolgendo sul <strong>lato lungo</strong>.'
            : 'Stampa <strong>solo fronte</strong>.'} Sempre al <strong>100%</strong>, senza "adatta alla pagina".</li>
          ${m.duplex ? '<li>Non sei sicuro della stampante? Stampa prima il foglio di prova: la C deve finire dietro la pagina 1.</li>' : ''}
          ${empty.length ? `<li>${empty.length} ${empty.length === 1 ? 'pagina è vuota e resterà bianca' : 'pagine sono vuote e resteranno bianche'}: ${esc(empty.map(keyLabel).join(', '))}.</li>` : ''}
          ${low.length ? `<li class="warn">Bassa risoluzione, potrebbe sgranare: ${esc(low.map(keyLabel).join(', '))}.</li>` : ''}
          <li>Le stampanti di casa di solito non stampano gli ultimi millimetri del bordo.</li>
        </ul>
      </section>
    </main>
    <aside class="col-side">
      <section class="panel">
        <h2>Scarica</h2>
        <button type="button" class="btn" id="export">Esporta il PDF</button>
        <button type="button" class="btn2" id="test">Foglio di prova</button>
        <p class="muted">Il PDF si crea qui nel browser: le immagini non vengono caricate da nessuna parte.</p>
      </section>
      <section class="panel">
        <h2>Vai in copisteria?</h2>
        <p class="quote" id="shop-msg">Buongiorno, mi stampa questo PDF su ${esc(project.sheet)}, ${m.duplex ? 'fronte e retro capovolgendo sul lato lungo' : 'solo fronte'}, al 100% senza ridimensionare? Grazie.</p>
        <button type="button" class="btn2" id="copy">Copia il messaggio</button>
      </section>
    </aside>
  </div>`;
}

function piegaView() {
  const m = model();
  return `${header()}
  <div class="layout">
    ${rail('piega')}
    <main class="col-main">
      <h1 tabindex="-1">Piega · modello ${m.id}</h1>
      <ol class="fold-steps">${m.fold.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
    </main>
    <aside class="col-side">
      <section class="panel">
        <h2>Lo schema del foglio</h2>
        <div class="sheets" id="sheets"></div>
        <p class="muted">Numeri e frecce indicano dove finisce ogni pagina. Linee rosse: tagli.</p>
      </section>
    </aside>
  </div>`;
}

const linkIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';

// ---------- disegno ----------
function sizeCanvas(canvas, cssW, cssH) {
  const dpr = window.devicePixelRatio || 1;
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  return canvas.getContext('2d');
}

function drawTile(canvas) {
  const key = canvas.dataset.tile;
  const { w, h } = boxMm(key);
  const cssH = 150;
  const ctx = sizeCanvas(canvas, (cssH * w) / h, cssH);
  const c = project.contents[key];
  drawContent(ctx, c, canvas.width, canvas.height);
  if (!(c && c.img)) {
    ctx.fillStyle = '#8a857a';
    ctx.font = `${Math.round(canvas.height * 0.09)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('+ immagine', canvas.width / 2, canvas.height / 2);
  }
}

function drawEditor() {
  const canvas = $('#edit-canvas');
  if (!canvas) return;
  const key = project.selected;
  const { w, h } = boxMm(key);
  const panelW = Math.min(canvas.parentElement.clientWidth - 2, 380);
  const cssW = Math.max(120, Math.min(panelW, (300 * w) / h));
  const ctx = sizeCanvas(canvas, cssW, (cssW * h) / w);
  drawContent(ctx, project.contents[key], canvas.width, canvas.height);
}

function drawSheets(big) {
  const box = $('#sheets');
  if (!box) return;
  const m = model();
  const { W } = sheetDims(m, project.sheet);
  const test = location.hash.includes('piega');
  const cssW = big ? Math.min(box.clientWidth / (m.duplex ? 2.1 : 1.05), 460) : Math.min(box.clientWidth / (m.duplex ? 2.1 : 1), 330);
  box.innerHTML = '';
  for (const side of m.duplex ? ['front', 'back'] : ['front']) {
    const fig = document.createElement('figure');
    const canvas = renderSide(m, project.sheet, side, project, { pxPerMm: (cssW * (window.devicePixelRatio || 1)) / W, guides: true, numbers: true, empty: test });
    canvas.style.width = `${cssW}px`;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', side === 'front' ? 'Fronte del foglio' : 'Retro del foglio');
    const cap = document.createElement('figcaption');
    cap.textContent = side === 'front' ? 'Fronte' : 'Retro (girando sul lato lungo)';
    fig.append(canvas, cap);
    box.append(fig);
  }
}

// Una pagina come canvas, in orientamento di lettura; le doppie pagine unite si dividono a metà.
function pageCanvases() {
  const m = model();
  const { cw, ch } = sheetDims(m, project.sheet);
  const W = 320, H = Math.round((W * ch) / cw);
  const cache = new Map();
  return m.sequence.map((slot) => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const sp = m.spreads.find((x) => (x.a === slot || x.b === slot) && project.merged.has(spreadKey(x.a, x.b)));
    if (sp) {
      const key = spreadKey(sp.a, sp.b);
      if (!cache.has(key)) {
        const big = document.createElement('canvas');
        big.width = 2 * W; big.height = H;
        drawContent(big.getContext('2d'), project.contents[key], big.width, big.height);
        cache.set(key, big);
      }
      ctx.drawImage(cache.get(key), sp.a === slot ? 0 : W, 0, W, H, 0, 0, W, H);
    } else {
      drawContent(ctx, project.contents[String(slot)], W, H);
    }
    const content = sp ? project.contents[spreadKey(sp.a, sp.b)] : project.contents[String(slot)];
    if (!(content && content.img)) {
      ctx.fillStyle = '#c9c9c5';
      ctx.textAlign = 'center';
      ctx.font = '600 64px system-ui, sans-serif';
      ctx.fillText(typeof slot === 'number' ? String(slot) : (slot === 'copertina' ? 'Copertina' : 'Retro').slice(0, 9), W / 2, H / 2 + 20);
    }
    return c;
  });
}

function bookLabel() {
  const m = model();
  if (!book || book.open === 0) return 'Copertina';
  if (book.open === book.count) return 'Retro';
  const s = m.sequence;
  return `Pagine ${s[2 * book.open - 1]}–${s[2 * book.open]}`;
}

async function initBook() {
  const box = $('#book3d');
  if (!box) return;
  const { cw, ch } = sheetDims(model(), project.sheet);
  try {
    const { createBook } = await import('./book3d.js');
    const b = await createBook(box, cw / ch);
    if (!$('#book3d') || $('#book3d') !== box) { b.dispose(); return; } // la vista è cambiata nel frattempo
    box.querySelector('p')?.remove();
    book = b;
    book.setPages(pageCanvases());
    const nav = (d) => { book.go(d); $('#blabel').textContent = bookLabel(); };
    $('#bprev').addEventListener('click', () => nav(-1));
    $('#bnext').addEventListener('click', () => nav(1));
    box.tabIndex = 0;
    box.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') nav(-1); if (e.key === 'ArrowRight') nav(1); });
  } catch (err) {
    console.error(err);
    box.innerHTML = '<p class="muted">L\'anteprima 3D non è disponibile su questo browser o senza connessione. Il foglio di stampa qui sotto resta valido.</p>';
    $('.book-nav')?.remove();
  }
}

function scheduleBook() {
  if (!book) return;
  clearTimeout(bookTimer);
  bookTimer = setTimeout(() => { if (book) book.setPages(pageCanvases()); }, 250);
}

let frame = 0;
function refresh() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    $$('[data-thumb]').forEach((c) => {
      const m = MODELS[c.dataset.thumb];
      const { W, H } = sheetDims(m, 'A4');
      const cssW = m.orientation === 'landscape' ? 260 : 190;
      const side = renderSide(m, 'A4', 'front', { contents: {}, merged: new Set() }, { pxPerMm: (cssW * 2) / W, guides: true, numbers: true, empty: true });
      c.width = side.width; c.height = side.height; c.style.width = `${cssW}px`; c.style.height = `${(cssW * H) / W}px`;
      c.getContext('2d').drawImage(side, 0, 0);
    });
    $$('[data-tile]').forEach(drawTile);
    $$('.tile').forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.key === project.selected)));
    drawEditor();
    drawSheets(location.hash.includes('stampa'));
    scheduleBook();
  });
}

function renderEditorPanel() {
  const panel = $('#editor');
  if (!panel) return;
  panel.innerHTML = editorHtml();
  bindEditor();
  refresh();
}

// ---------- eventi ----------
function bind(view) {
  const sheet = $('#sheet');
  if (sheet) sheet.addEventListener('change', () => { project.sheet = sheet.value; route(); });

  if (view === 'home') {
    $$('[data-choose]').forEach((b) => b.addEventListener('click', () => {
      if (project.modelId && project.modelId !== b.dataset.choose && hasContent()
        && !confirm('Cambiando modello le pagine attuali vengono svuotate. Continuare?')) return;
      if (project.modelId !== b.dataset.choose) { project.contents = {}; project.merged = new Set(); project.selected = null; }
      project.modelId = b.dataset.choose;
      location.hash = '#/crea';
    }));
  }

  if (view === 'crea') {
    const list = $('#spreads');
    list.addEventListener('click', (e) => {
      const tile = e.target.closest('.tile');
      const merge = e.target.closest('[data-merge]');
      const split = e.target.closest('[data-split]');
      if (tile) { project.selected = tile.dataset.key; renderEditorPanel(); }
      if (merge) {
        project.merged.add(merge.dataset.merge);
        project.selected = merge.dataset.merge;
        route();
      }
      if (split) {
        project.merged.delete(split.dataset.split);
        if (project.selected === split.dataset.split) project.selected = split.dataset.split.split('+')[0];
        route();
      }
    });
    list.addEventListener('dragover', (e) => {
      e.preventDefault();
      $$('.tile.drop').forEach((t) => t.classList.remove('drop'));
      const tile = e.target.closest('.tile');
      if (tile) tile.classList.add('drop');
    });
    list.addEventListener('dragleave', () => $$('.tile.drop').forEach((t) => t.classList.remove('drop')));
    list.addEventListener('drop', (e) => {
      e.preventDefault();
      $$('.tile.drop').forEach((t) => t.classList.remove('drop'));
      const files = [...e.dataTransfer.files];
      const tile = e.target.closest('.tile');
      if (tile && files.length === 1) putFile(tile.dataset.key, files[0]).then(renderEditorPanel);
      else if (files.length) fillEmpty(files).then(renderEditorPanel);
    });
    $('#multi').addEventListener('change', (e) => { fillEmpty([...e.target.files]).then(renderEditorPanel); e.target.value = ''; });
    if (!project.selected) project.selected = editorKeys()[0];
    renderEditorPanel();
    initBook();
  }

  if (view === 'stampa') {
    $('#guides').addEventListener('change', (e) => { project.guides = e.target.checked; });
    const run = async (btn, test) => {
      const label = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Preparo il PDF…';
      try {
        const bytes = await buildPdf(model(), project.sheet, project, { guides: project.guides, test });
        download(bytes, `libricino-${model().id}-${project.sheet}${test ? '-prova' : ''}.pdf`);
      } catch (err) {
        console.error(err);
        toast('Non sono riuscito a creare il PDF. Controlla la connessione (serve per caricare la libreria PDF) e riprova.');
      } finally { btn.disabled = false; btn.textContent = label; }
    };
    $('#export').addEventListener('click', (e) => run(e.currentTarget, false));
    $('#test').addEventListener('click', (e) => run(e.currentTarget, true));
    $('#copy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText($('#shop-msg').textContent); toast('Messaggio copiato.'); }
      catch { toast('Copia non riuscita: seleziona il testo e copialo a mano.'); }
    });
  }
}

function bindEditor() {
  const key = project.selected;
  const single = $('#single');
  if (single) single.addEventListener('change', (e) => { if (e.target.files[0]) putFile(key, e.target.files[0]).then(renderEditorPanel); e.target.value = ''; });
  const canvas = $('#edit-canvas');
  if (!canvas) return;
  const c = () => project.contents[key];
  const changed = (rebuild) => { if (rebuild) renderEditorPanel(); else refresh(); };

  canvas.addEventListener('dragover', (e) => e.preventDefault());
  canvas.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) putFile(key, f).then(renderEditorPanel); });

  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!c()) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, ox: c().ox, oy: c().oy };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const r = canvas.getBoundingClientRect();
    c().ox = drag.ox + (e.clientX - drag.x) / r.width;
    c().oy = drag.oy + (e.clientY - drag.y) / r.height;
    changed(false);
  });
  const end = () => { if (drag) { drag = null; renderEditorPanel(); } };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => {
    if (!c()) return;
    e.preventDefault();
    c().zoom = Math.min(6, Math.max(0.2, c().zoom * Math.exp(-e.deltaY * 0.0015)));
    const z = $('#zoom'); if (z) z.value = c().zoom;
    changed(false);
  }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    if (!c()) return;
    const step = e.shiftKey ? 0.05 : 0.01;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) { c().ox += moves[e.key][0]; c().oy += moves[e.key][1]; }
    else if (e.key === '+' || e.key === '=') c().zoom = Math.min(6, c().zoom * 1.05);
    else if (e.key === '-') c().zoom = Math.max(0.2, c().zoom / 1.05);
    else return;
    e.preventDefault();
    changed(false);
  });
  const zoom = $('#zoom');
  if (zoom) {
    zoom.addEventListener('input', () => { c().zoom = Number(zoom.value); changed(false); });
    zoom.addEventListener('change', () => renderEditorPanel());
  }
  $$('[data-fit]').forEach((b) => b.addEventListener('click', () => { Object.assign(c(), { fit: b.dataset.fit, zoom: 1, ox: 0, oy: 0 }); changed(true); }));
  $$('[data-act]').forEach((b) => b.addEventListener('click', () => {
    const act = b.dataset.act;
    if (act === 'rotate') c().rot = (c().rot + 90) % 360;
    if (act === 'center') Object.assign(c(), { ox: 0, oy: 0, zoom: 1 });
    if (act === 'clear') delete project.contents[key];
    changed(true);
  }));
}

window.addEventListener('resize', () => refresh());
route();
