# Popzine — Libricini

Web app per creare un libricino da un solo foglio: scegli un modello di taglio e piega, riempi le pagine con le tue immagini, scarica il PDF, stampa e piega.

- Tutto gira nel browser: le immagini non vengono caricate da nessuna parte.
- Nessuna build: i file statici sono in `public/`. Il PDF usa pdf-lib, caricata da esm.sh quando serve.

## Modelli

Ogni modello è uno schema di dati in `public/src/models.js`: griglia, posizione e rotazione di ogni pagina, tagli, doppie pagine unibili, retro.

- **A · Mini-zine**: 8 pagine, griglia 4×2, riga alta capovolta, un taglio centrale, solo fronte.
- **B · Fisarmonica**: 16 pagine + copertina, griglia 4×4, righe 2 e 4 capovolte, tre tagli a serpentina, copertine sul retro (fronte-retro sul lato lungo).

## Struttura

- `public/src/models.js` schemi dei modelli
- `public/src/render.js` disegno delle pagine e del foglio (anteprime e PDF)
- `public/src/pdf.js` esportazione PDF
- `public/src/app.js` interfaccia: home, Crea, Stampa, Piega
