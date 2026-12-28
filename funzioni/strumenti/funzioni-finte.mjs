// Un `@azure/functions` finto, per contare e provare le funzioni registrate da
// src/index.js fuori da Azure (dalla 0.70.0). Lo usano strumenti/conta-funzioni.mjs
// (collaudo su Linux, flusso di GitHub `funzioni-linux.yml`) e
// collaudi/trasferito.test.js, con un aggancio di `node:module` che fa
// risolvere `@azure/functions` qui. Non entra nel pacchetto: sta fuori da `src`.
//
// `app.http(nome, opzioni)` registra { nome, opzioni } in
// `globalThis.__funzioniRegistrate`, nell'ordine; `app.timer` (il controllo a orario dei
// giri) fa lo stesso con `tipo: 'timer'`. Le altre forme di `app` che index.js non usa
// non ci sono, così un uso nuovo si vede subito come errore.
const registrate = globalThis.__funzioniRegistrate || (globalThis.__funzioniRegistrate = []);

export const app = {
  http(nome, opzioni) {
    registrate.push({ nome, opzioni });
  },
  timer(nome, opzioni) {
    registrate.push({ nome, opzioni, tipo: 'timer' });
  },
};
