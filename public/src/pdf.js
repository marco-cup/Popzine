// Esportazione del PDF di stampa, generato nel browser: le immagini non lasciano il computer.
import { sheetDims } from './models.js';
import { renderSide } from './render.js';

const PT_PER_MM = 72 / 25.4;
let pdfLib = null;

async function loadPdfLib() {
  if (!pdfLib) pdfLib = await import('https://esm.sh/pdf-lib@1.17.1');
  return pdfLib;
}

function canvasToJpeg(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) return reject(new Error('Il browser non è riuscito a creare l\'immagine del foglio.'));
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, 'image/jpeg', 0.92);
  });
}

// test = true: foglio di prova con numeri e frecce, senza immagini.
export async function buildPdf(model, sheetKey, project, { guides, test }) {
  const { PDFDocument, rgb } = await loadPdfLib();
  const { W, H, cw, ch, dpi } = sheetDims(model, sheetKey);
  const doc = await PDFDocument.create();
  doc.setTitle(`Libricino · modello ${model.id} ${model.name}${test ? ' · foglio di prova' : ''}`);
  doc.setCreator('Libricini');
  const sides = model.duplex ? ['front', 'back'] : ['front'];
  for (const side of sides) {
    const canvas = renderSide(model, sheetKey, side, project, {
      pxPerMm: (test ? 100 : dpi) / 25.4,
      guides: false,
      numbers: test,
      empty: test,
    });
    const jpg = await doc.embedJpg(await canvasToJpeg(canvas));
    const page = doc.addPage([W * PT_PER_MM, H * PT_PER_MM]);
    page.drawImage(jpg, { x: 0, y: 0, width: W * PT_PER_MM, height: H * PT_PER_MM });
    if ((guides || test) && side === 'front') {
      const y = (mm) => (H - mm) * PT_PER_MM;
      const fold = { thickness: 0.4, color: rgb(0.62, 0.62, 0.62), dashArray: [3, 3] };
      for (let i = 1; i < model.cols; i++) {
        page.drawLine({ start: { x: i * cw * PT_PER_MM, y: 0 }, end: { x: i * cw * PT_PER_MM, y: H * PT_PER_MM }, ...fold });
      }
      for (let j = 1; j < model.rows; j++) {
        page.drawLine({ start: { x: 0, y: y(j * ch) }, end: { x: W * PT_PER_MM, y: y(j * ch) }, ...fold });
      }
      for (const c of model.cuts) {
        page.drawLine({
          start: { x: c.x1 * cw * PT_PER_MM, y: y(c.y1 * ch) },
          end: { x: c.x2 * cw * PT_PER_MM, y: y(c.y2 * ch) },
          thickness: 1.2, color: rgb(0.76, 0.25, 0.05), dashArray: [6, 3],
        });
      }
    }
  }
  return doc.save();
}

export function download(bytes, filename) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
