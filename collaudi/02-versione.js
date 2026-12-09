// La versione dichiarata deve essere quella che sta GIRANDO, non quella
// installata. La differenza non è accademica: è costata una mattina di
// «l'ho aggiornata e non funziona» su un telefono che il codice nuovo non
// aveva mai eseguito, e manda in raccolta un VersioneApp sbagliato.
const { nuovoTelefono, attendiInstallazione, configura, materiale } = require('./aiuto');

module.exports = {
  nome: 'Versione in uso e versione pronta',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const { contesto, pagina, errori } = await nuovoTelefono(browser);
    await configura(pagina, app.indirizzo, {
      foto: { endpoint: flow.endpoint('foto'), token: 'PROVA', conservaUltime: 10, limiteMB: 20 },
    });
    await attendiInstallazione(pagina);

    registro.titolo('Le due costanti sono allineate');
    const versioni = await pagina.evaluate(async () => {
      const m = await import('./core/versione.js');
      return {
        codice: m.VERSIONE_CODICE,
        inUso: await m.versioneApp(),
        installata: await m.versioneInstallata(),
        aggiornamento: await m.aggiornamentoPronto(),
      };
    });
    registro.dice('versioni', versioni);
    registro.controlla('sw.js e core/versione.js dicono lo stesso numero',
      versioni.codice === versioni.installata,
      'se falliscono qui, una delle due costanti non è stata incrementata al rilascio');
    registro.controlla('nessun aggiornamento in attesa quando coincidono', versioni.aggiornamento === false);

    // Dalla 0.62.0 (revisione D, 5): la terza copia del numero sta in
    // funzioni/package.json, e un rilascio correttivo la porta con le altre due.
    const fs = require('fs');
    const path = require('path');
    const radice = path.join(__dirname, '..');
    const delSw = (fs.readFileSync(path.join(radice, 'sw.js'), 'utf8').match(/const VERSIONE = '([^']+)'/) || [])[1];
    const delleFunzioni = JSON.parse(fs.readFileSync(path.join(radice, 'funzioni', 'package.json'), 'utf8')).version;
    registro.controlla('funzioni/package.json dice lo stesso numero di sw.js e core/versione.js',
      delleFunzioni === delSw && delSw === versioni.codice, `sw.js ${delSw} · versione.js ${versioni.codice} · funzioni ${delleFunzioni}`);

    // Dalla 0.62.0 (revisione D, 1): ogni file che la shell importa in modo
    // statico, a qualunque profondità, sta nel precache. Uno solo che manca e,
    // senza rete, il grafo dei moduli non si carica: non si apre nessuna pagina.
    registro.titolo('Ogni import statico della shell è nel precache');
    const testoSw = fs.readFileSync(path.join(radice, 'sw.js'), 'utf8');
    const elenco = (testoSw.match(/const RISORSE = \[([\s\S]*?)\];/) || [])[1] || '';
    const risorse = new Set([...elenco.matchAll(/'\.\/([^']+)'/g)].map(m => m[1]));
    const visti = new Set();
    const daVedere = ['core/app.js'];
    while (daVedere.length) {
      const rel = daVedere.pop();
      if (visti.has(rel)) continue;
      visti.add(rel);
      const testo = fs.readFileSync(path.join(radice, rel), 'utf8');
      const statici = [...testo.matchAll(/^\s*import\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/gm)].map(m => m[1]);
      for (const s of statici) {
        if (!s.startsWith('.')) continue;
        daVedere.push(path.posix.normalize(path.posix.join(path.posix.dirname(rel), s)));
      }
    }
    const mancanti = [...visti].filter(f => !risorse.has(f)).sort();
    registro.dice('file importati dalla shell', String(visti.size));
    registro.controlla('nessun file importato manca da RISORSE di sw.js', visti.size > 20 && mancanti.length === 0, mancanti.join(', ') || 'nessuno');

    registro.titolo('Pacchetto nuovo sceso, pagina ancora vecchia');
    // È il caso del difetto: si finge una cache di versione superiore, come
    // dopo un aggiornamento arrivato mentre l'app era in secondo piano.
    await pagina.evaluate(() => caches.open('llitalia-9.9.9'));
    await pagina.goto(app.indirizzo + '/index.html#/informazioni');
    await aiuto.attendi(pagina, () => !document.body.textContent.includes('Lettura in corso'),
      'Informazioni pronta', 20000);
    const info = await pagina.$eval('.info-elenco', e => e.textContent.replace(/\s+/g, ' ').trim());
    registro.controlla('dichiara in uso la versione che sta girando',
      info.includes(`Versione in uso${versioni.codice}`), info.slice(0, 80));
    registro.controlla('e segnala separatamente quella pronta', info.includes('Versione pronta9.9.9'));

    await pagina.reload();
    const barra = await pagina.waitForSelector('#avviso-aggiornamento', { timeout: 15000 })
      .then(e => e.textContent(), () => '');
    registro.controlla('all\'apertura compare la barra di avviso', Boolean(barra),
      barra.replace(/\s+/g, ' ').trim());

    registro.titolo('Il payload porta la versione in esecuzione');
    await pagina.goto(app.indirizzo + '/index.html#/foto');
    await pagina.waitForSelector('#commessa');
    await pagina.selectOption('#commessa', 'MAR');
    // Una foto CON l'ora dello scatto: dalla 0.36.0 una copia senza EXIF
    // viene fermata con un avviso, e qui si sta provando la versione nel
    // payload, non quello.
    await pagina.setInputFiles('#input-galleria', [materiale('foto-cantiere.jpg')]);
    await aiuto.attendi(pagina, () => document.querySelectorAll('.foto-anteprima').length === 1, 'anteprima', 60000);
    // Dalla 0.37.9 la fase non è più preselezionata: si sceglie, come fa
    // l'operatore, altrimenti Invia resta spento.
    await aiuto.scegliFase(pagina);
    await pagina.click('#invia');
    await aiuto.attendi(pagina,
      () => document.querySelector('#foto-contatori .foto-chip:nth-child(2) .valore').textContent === '1',
      'foto inviata', 60000);
    const inviato = flow.stato.ricevuti[0] || {};
    registro.dice('versioneApp nel payload', inviato.versioneApp);
    registro.controlla('è la versione in esecuzione, non la 9.9.9 installata',
      inviato.versioneApp === versioni.codice);

    registro.controllaConsole(errori);
    await contesto.close();
  },
};
