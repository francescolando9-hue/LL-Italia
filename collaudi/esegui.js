// Esegue i collaudi, in fila, e dice se qualcosa non torna.
//
//   node collaudi/esegui.js              tutti
//   node collaudi/esegui.js offline      solo quelli col nome che contiene «offline»
//
// Esce con codice 1 se anche un solo controllo fallisce: serve a poterlo
// mettere davanti a un rilascio senza doverlo leggere a occhio.
const fs = require('fs');
const path = require('path');
const aiuto = require('./aiuto');

const FILTRO = process.argv.slice(2).filter(a => !a.startsWith('-'));

async function principale() {
  if (!fs.existsSync(aiuto.MATERIALE)) {
    console.error('Manca il materiale di prova. Esegui prima:\n  node collaudi/materiale.js');
    process.exit(1);
  }

  const files = fs.readdirSync(__dirname)
    // Dalla 0.66.7 i numeri arrivano a tre cifre (100-…): in ordine di numero.
    .filter(n => /^\d{2,}-.*\.js$/.test(n))
    .filter(n => FILTRO.length === 0 || FILTRO.some(f => n.includes(f)))
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10) || a.localeCompare(b));
  if (files.length === 0) { console.error('Nessun collaudo corrisponde a', FILTRO.join(' ')); process.exit(1); }
  // Le leve di `aiuto.js` (`--cpu=N`, `--ritardo-letture=ms`) si dichiarano in
  // testa: un verde ottenuto in condizioni diverse da quelle di tutti i giorni
  // va letto sapendolo.
  const leve = process.argv.slice(2).filter(a => a.startsWith('-'));
  if (leve.length > 0) console.log(`Condizioni di prova: ${leve.join(' ')}`);

  // Il server dell'app si spegne e si riaccende: il collaudo offline lo
  // spegne apposta, ed è l'unico modo onesto di provarlo.
  let statico = await aiuto.avviaStatico();
  const app = {
    get indirizzo() { return statico.indirizzo; },
    chiudi: () => statico.chiudi(),
    riavvia: async () => { statico = await aiuto.avviaStatico(); },
  };
  const flow = await aiuto.avviaFlow();
  const browser = await aiuto.apriBrowser();

  const esiti = [];
  for (const file of files) {
    const collaudo = require(path.join(__dirname, file));
    const registro = aiuto.creaRegistro(collaudo.nome);
    console.log(`\n${'='.repeat(70)}\n${file} — ${collaudo.nome}`);
    if (collaudo.descrizione) console.log(collaudo.descrizione);
    const avvio = Date.now();
    try {
      // Il flow finto riparte com'è all'accensione: ogni collaudo trova le
      // stesse condizioni, che giri da solo o nella suite. Fino alla 0.41.0 si
      // azzeravano solo ricevuti, stato e risposte, e le guardie restavano
      // come le aveva lasciate il collaudo prima: dal 17 al 24 si partiva con
      // `deduplica` accesa, lasciata dal 16, e dal 17 in poi `giaPresenti` non
      // era mai a zero (trappola 9 di aiuto.js; misurato il 27/10/2026, nessun
      // controllo cambia esito).
      flow.azzera();
      flow.stato.stato = 200;
      flow.stato.risposte = null;
      flow.stato.decisioni = null;
      flow.stato.riunione = null;
      flow.stato.deduplica = false;
      flow.stato.nonRispondere = false;
      flow.stato.giaPresenti = 0;
      await collaudo.esegui({ browser, app, flow, registro, aiuto });
      esiti.push({ file, falliti: registro.falliti, secondi: (Date.now() - avvio) / 1000 });
    } catch (errore) {
      console.log(`   ✗ ESPLOSO — ${errore.message}`);
      esiti.push({ file, falliti: registro.falliti + 1, secondi: (Date.now() - avvio) / 1000, errore: errore.message });
    }
    // Le pagine lasciate aperte si chiudono qui: continuano a chiedere accessi e conteggi al flow
    // finto ogni pochi minuti, e le loro richieste finiscono nei conti dei collaudi dopo (trappola
    // 11 di aiuto.js). Si dice quale collaudo le ha lasciate: deve chiuderle lui.
    const aperti = browser.contexts();
    if (aperti.length > 0) console.log(`   Attenzione: ${file} ha lasciato aperti ${aperti.length} dispositivi, chiusi adesso.`);
    for (const c of aperti) await c.close().catch(() => {});
    // Un collaudo può aver spento il server: si rimette in piedi per il
    // prossimo, altrimenti il guasto si propaga e la diagnosi si confonde.
    try { await fetch(app.indirizzo + '/index.html'); } catch { await app.riavvia(); }
  }

  await browser.close();
  await flow.chiudi();
  try { await app.chiudi(); } catch { /* già chiuso da un collaudo */ }

  console.log(`\n${'='.repeat(70)}\nRIEPILOGO`);
  let falliti = 0;
  for (const e of esiti) {
    falliti += e.falliti;
    console.log(`  ${e.falliti === 0 ? '✓' : `✗ ${e.falliti} controlli falliti`}  ${e.file}  (${e.secondi.toFixed(1)}s)`
      + (e.errore ? ` — ${e.errore}` : ''));
  }
  console.log(falliti === 0 ? '\nTutto a posto.' : `\n${falliti} controlli falliti.`);
  process.exit(falliti === 0 ? 0 : 1);
}

principale().catch(e => { console.error('FALLITO:', e.stack || e.message); process.exit(1); });
