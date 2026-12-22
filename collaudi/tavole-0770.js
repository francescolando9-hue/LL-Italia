// Le tavole dei ritocchi della terza prova (0.72.3), per il Designer: un solo aiuto, chiamato dai collaudi
// (64, 51, 120, 122, 125) SOLO quando c'è la leva SCHERMATE. Non è un collaudo (non comincia con due cifre).
//
//   SCHERMATE=<cartella> TIMBRO=<AAAAMMGGhhmm> node collaudi/esegui.js 64-     (la cartella è un argomento:
//   nessun percorso di L: sta nel file, il collaudo 22 sulla riservatezza lo vieta)
//
// Per ogni tavola quattro PNG, a viewport (non a pagina intera: la barra fissa metterebbe la testata a metà
// immagine): 1536 e 390 px, in chiaro e in scuro. Nome: App[Descrizione][1536|390][Chiaro|Scuro][AAAAMMGGhhmm]Claude.png.
const fs = require('fs');
const path = require('path');

const SCHERMATE = process.env.SCHERMATE || '';
const TIMBRO = process.env.TIMBRO || '';
const MISURE = [[1536, 864], [390, 844]];

// `pagina`: la pagina già nello stato da fotografare. `opzioni.sel`: l'elemento da portare al centro (senza: in cima);
// `opzioni.blocco`: 'center' (predefinito), 'start' o 'end' per scrollIntoView;
// `opzioni.prima(larghezza)`: rifà lo stato prima di ogni scatto (per ciò che dura pochi secondi);
// `opzioni.misure`: [[larghezza, altezza]] se non servono tutte e due.
async function scatta(pagina, descrizione, opzioni = {}) {
  if (!SCHERMATE) return [];
  fs.mkdirSync(SCHERMATE, { recursive: true });
  const prima = pagina.viewportSize();
  const scritte = [];
  for (const [w, h] of opzioni.misure || MISURE) {
    await pagina.setViewportSize({ width: w, height: h });
    for (const [schema, nomeTema] of [['light', 'Chiaro'], ['dark', 'Scuro']]) {
      await pagina.emulateMedia({ colorScheme: schema });
      // L'app tiene il tema suo (window.temaApp), non solo quello del sistema.
      await pagina.evaluate(t => (window.temaApp ? window.temaApp.imposta(t) : null), schema === 'dark' ? 'scuro' : 'chiaro');
      if (opzioni.prima) await opzioni.prima(w, schema);
      await pagina.evaluate(([sel, blocco]) => {
        const x = sel && document.querySelector(sel);
        if (x) x.scrollIntoView({ block: blocco }); else window.scrollTo(0, 0);
      }, [opzioni.sel || '', opzioni.blocco || 'center']);
      await pagina.waitForTimeout(350);
      const file = `App${descrizione}${w}${nomeTema}${TIMBRO}Claude.png`;
      await pagina.screenshot({ path: path.join(SCHERMATE, file) });
      scritte.push(file);
    }
  }
  await pagina.emulateMedia({ colorScheme: 'light' });
  await pagina.evaluate(() => (window.temaApp ? window.temaApp.imposta('chiaro') : null));
  if (prima) await pagina.setViewportSize(prima);
  return scritte;
}

module.exports = { scatta, SCHERMATE };
