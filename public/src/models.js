// Schemi dei modelli di libricino.
// Coordinate in celle della griglia: col da sinistra, row dall'alto. rot in gradi (0 o 180).
// Il retro ("back") è descritto come lo vede chi guarda il retro del foglio dopo averlo girato.

export const SHEETS = {
  A4: { w: 210, h: 297, dpi: 300 },
  A3: { w: 297, h: 420, dpi: 250 },
  A2: { w: 420, h: 594, dpi: 200 },
};

const A = {
  id: 'A',
  name: 'Mini-zine',
  tagline: 'Il classico: un foglio, un taglio al centro, si chiude a croce.',
  specs: ['8 pagine', '1 taglio', 'Solo fronte'],
  orientation: 'landscape',
  cols: 4,
  rows: 2,
  duplex: false,
  front: [
    { slot: 1, col: 0, row: 0, rot: 180 },
    { slot: 8, col: 1, row: 0, rot: 180 },
    { slot: 7, col: 2, row: 0, rot: 180 },
    { slot: 6, col: 3, row: 0, rot: 180 },
    { slot: 2, col: 0, row: 1, rot: 0 },
    { slot: 3, col: 1, row: 1, rot: 0 },
    { slot: 4, col: 2, row: 1, rot: 0 },
    { slot: 5, col: 3, row: 1, rot: 0 },
  ],
  back: [],
  cuts: [{ x1: 1, y1: 1, x2: 3, y2: 1 }],
  labels: { 1: 'Copertina', 8: 'Retro' },
  // Pagine in ordine di lettura, dalla copertina al retro (per il libro 3D).
  sequence: [1, 2, 3, 4, 5, 6, 7, 8],
  // Righe dell'editor, in ordine di lettura: a = pagina di sinistra, b = di destra.
  spreads: [
    { a: 8, b: 1, title: 'Retro e copertina', mergeable: true },
    { a: 2, b: 3, mergeable: true },
    { a: 4, b: 5, mergeable: true },
    { a: 6, b: 7, mergeable: true },
  ],
  fold: [
    'Stampa il foglio solo fronte, al 100%, in orizzontale.',
    'Piega il foglio a metà in orizzontale e riaprilo.',
    'Piegalo in quattro in verticale, a fisarmonica, e riaprilo: vedi le 8 caselle.',
    'Piegalo a metà in verticale e taglia dal lato della piega lungo la linea rossa, fino a metà foglio.',
    'Riapri, ripiega a metà in orizzontale e spingi le estremità verso il centro: il taglio si apre a croce.',
    'Chiudi le pagine attorno alla copertina e schiaccia le pieghe.',
  ],
};

const B = {
  id: 'B',
  name: 'Fisarmonica',
  tagline: 'Tagli a serpentina, una striscia piegata a fisarmonica, copertina sul retro del foglio.',
  specs: ['16 pagine + copertina', '3 tagli', 'Fronte e retro', 'Niente colla'],
  orientation: 'portrait',
  cols: 4,
  rows: 4,
  duplex: true,
  front: [
    { slot: 1, col: 0, row: 0, rot: 0 }, { slot: 2, col: 1, row: 0, rot: 0 },
    { slot: 3, col: 2, row: 0, rot: 0 }, { slot: 4, col: 3, row: 0, rot: 0 },
    { slot: 8, col: 0, row: 1, rot: 180 }, { slot: 7, col: 1, row: 1, rot: 180 },
    { slot: 6, col: 2, row: 1, rot: 180 }, { slot: 5, col: 3, row: 1, rot: 180 },
    { slot: 9, col: 0, row: 2, rot: 0 }, { slot: 10, col: 1, row: 2, rot: 0 },
    { slot: 11, col: 2, row: 2, rot: 0 }, { slot: 12, col: 3, row: 2, rot: 0 },
    { slot: 16, col: 0, row: 3, rot: 180 }, { slot: 15, col: 1, row: 3, rot: 180 },
    { slot: 14, col: 2, row: 3, rot: 180 }, { slot: 13, col: 3, row: 3, rot: 180 },
  ],
  // Girando il foglio sul lato lungo sinistra e destra si scambiano:
  // la copertina (dietro la pagina 1) va in alto a destra, il retro (dietro la 16) in basso a destra, capovolto.
  back: [
    { slot: 'copertina', col: 3, row: 0, rot: 0 },
    { slot: 'retro', col: 3, row: 3, rot: 180 },
  ],
  cuts: [
    { x1: 0, y1: 1, x2: 3, y2: 1 },
    { x1: 1, y1: 2, x2: 4, y2: 2 },
    { x1: 0, y1: 3, x2: 3, y2: 3 },
  ],
  labels: { copertina: 'Copertina', retro: 'Retro', 1: 'dietro: copertina', 16: 'dietro: retro' },
  sequence: ['copertina', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 'retro'],
  spreads: [
    { a: 'copertina', b: 'retro', title: 'Copertine (retro del foglio)', mergeable: false },
    { a: 1, b: 2, mergeable: true }, { a: 3, b: 4, mergeable: true },
    { a: 5, b: 6, mergeable: true }, { a: 7, b: 8, mergeable: true },
    { a: 9, b: 10, mergeable: true }, { a: 11, b: 12, mergeable: true },
    { a: 13, b: 14, mergeable: true }, { a: 15, b: 16, mergeable: true },
  ],
  fold: [
    'Stampa fronte e retro, al 100%, capovolgendo sul lato lungo.',
    'Piega il foglio in quattro in orizzontale e in verticale per segnare la griglia, poi riaprilo.',
    'Taglia le tre linee rosse: la prima parte dal bordo sinistro, la seconda dal destro, la terza dal sinistro. Ognuna si ferma una casella prima del bordo.',
    'Apri il foglio: è diventato una lunga striscia a serpentina, dalla pagina 1 alla 16.',
    'Piega la striscia a fisarmonica: tra le due pagine di una doppia pagina (1–2, 3–4…) la piega va verso l\'interno, tra una doppia pagina e la successiva verso l\'esterno.',
    'Chiudi il blocco: la copertina è dietro la pagina 1, il retro dietro la pagina 16.',
  ],
};

export const MODELS = { A, B };

export function sheetDims(model, sheetKey) {
  const s = SHEETS[sheetKey];
  const long = Math.max(s.w, s.h), short = Math.min(s.w, s.h);
  const W = model.orientation === 'landscape' ? long : short;
  const H = model.orientation === 'landscape' ? short : long;
  return { W, H, cw: W / model.cols, ch: H / model.rows, dpi: s.dpi };
}

export function slotLabel(model, slot) {
  if (slot === 'copertina') return 'Copertina';
  if (slot === 'retro') return 'Retro';
  if (model.id === 'A' && model.labels[slot]) return `Pagina ${slot} · ${model.labels[slot].toLowerCase()}`;
  return `Pagina ${slot}`;
}

export const spreadKey = (a, b) => `${a}+${b}`;
