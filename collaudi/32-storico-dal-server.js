// Storico che non si perde (dalla 0.46.0, specifica 0.46.0 §1 e §7-bis).
//
// Il caso di Paolo del 01/12/2026: un telefono che ha perso i dati dell'app
// perde anche la lista delle foto e delle bolle inviate. Dalla 0.46.0:
//   - l'app chiede al browser la memoria persistente, e «Informazioni» dice
//     se l'ha avuta («Dati protetti»);
//   - foto e bolle confermate degli ultimi 60 giorni si rileggono dal server,
//     con l'indirizzo e il codice delle segnalazioni GIÀ configurati: nessuna
//     chiave nuova, niente da rifare sul telefono;
//   - le righe rilette non hanno l'immagine e non si correggono da qui.
//
// Il server qui è quello vero delle funzioni (funzioni/src/regole.js) su un
// archivio in memoria: lo storico lo filtrano le regole, per dispositivo e per
// 60 giorni, non il collaudo.
//
// PREVISIONE, scritta prima di girarlo: foto 3 righe rilette su 5 sul server
// (una di 70 giorni fa e una di un altro telefono restano fuori); seconda
// lettura nessuna aggiunta; bolle 2 righe; i quattro guasti (errore del
// server, server vecchio, senza rete, segnalazioni non configurate) danno
// ciascuno la sua frase e nessuna riga in più; nessun «Correggi» sulle righe
// rilette; «Dati protetti» sì o no, mai vuoto.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono, configura } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0460';
const GIORNO = 86400000;

async function schermata(pagina, nome) {
  const cartella = path.join(__dirname, 'materiale', 'schermate0460');
  fs.mkdirSync(cartella, { recursive: true });
  await pagina.screenshot({ path: path.join(cartella, `${nome}.png`), fullPage: true });
}

module.exports = {
  nome: 'Storico dal server: foto e bolle confermate tornano sul telefono, con i guasti',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni', 'src');
    const regole = await import(pathToFileURL(path.join(base, 'regole.js')).href);
    const { creaMemoria } = await import(pathToFileURL(path.join(base, 'memoria.js')).href);
    const archivio = creaMemoria();
    let modo = 'vero';
    const letture = [];
    flow.stato.risposte = (dati, _n, url) => {
      if (!url.startsWith('/segnalazioni-elenco')) return 200;
      letture.push(dati);
      if (modo === 'errore') return { stato: 500, corpo: { esito: 'errore_lettura_storico' } };
      // Le funzioni di prima della 0.46.0 non conoscono `storico`: rispondono con l'elenco.
      if (modo === 'vecchio') return regole.leggi({ ...dati, storico: undefined }, archivio, { token: TOKEN });
      return regole.leggi(dati, archivio, { token: TOKEN });
    };

    const { pagina, errori, contesto } = await nuovoTelefono(browser);
    await configura(pagina, app.indirizzo, {
      bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
      foto: { endpoint: flow.endpoint('foto'), token: 'PROVA', conservaUltime: 10, limiteMB: 20 },
    });
    await pagina.evaluate(segn => localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn)), {
      endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN,
    });
    await pagina.reload();
    const dispositivo = await pagina.evaluate(async () => (await import('./core/dispositivo.js')).idDispositivo());
    registro.dice('identificativo del telefono', dispositivo);

    const fa = giorni => new Date(Date.now() - giorni * GIORNO).toISOString();
    const foto = (n, giorni, disp = dispositivo) => ({
      IdClient: `00000000-0000-4000-8000-00000000000${n}`, IdDispositivo: disp, Commessa: 'MNG', Fase: 'Strutture',
      Operatore: 'Paolo Sanzarello', DataScatto: `2026112${n}1000`, Progressivo: n, Created: fa(giorni),
      Piano: 'P1', Unita: null, Prospetto: null, Scala: null, Genere: 'foto', Nota: `foto ${n}`,
    });
    archivio.invii.foto.push(foto(1, 1), foto(2, 5), foto(3, 59), foto(4, 70), foto(5, 2, '99999999-9999-4999-8999-999999999999'));
    archivio.invii.bolle.push(
      { IdClient: '10000000-0000-4000-8000-000000000001', IdDispositivo: dispositivo, Commessa: 'MAR', Fase: 'Murature', Operatore: 'Paolo Sanzarello', DataScatto: '202611301000', Progressivo: 7, Created: fa(1) },
      { IdClient: '10000000-0000-4000-8000-000000000002', IdDispositivo: dispositivo, Commessa: 'MAR', Fase: 'Murature', Operatore: 'Paolo Sanzarello', DataScatto: '202611301000', Progressivo: 8, Created: fa(1) },
    );

    registro.titolo('Foto: lo storico vuoto si rilegge da solo all’apertura');
    await pagina.goto(app.indirizzo + '/index.html#/foto');
    await aiuto.attendi(pagina, () => document.querySelectorAll('.foto-dal-server').length > 0, 'righe rilette dal server', 30000);
    await pagina.waitForTimeout(500);
    const righe = await pagina.$$eval('.foto-dal-server', r => r.map(x => x.innerText.replace(/\s+/g, ' ')));
    registro.dice('righe rilette', righe.length);
    registro.controlla('3 righe: quelle di questo telefono negli ultimi 60 giorni', righe.length === 3, righe.join(' | '));
    registro.controlla('la richiesta usa indirizzo e codice delle segnalazioni, con l’id del dispositivo',
      letture.length >= 1 && letture[0].token === TOKEN && letture[0].storico === 'foto' && letture[0].idDispositivo === dispositivo,
      JSON.stringify(letture[0] || {}));
    registro.controlla('la frase sta una volta sola in testa a «Oggi» e non sulle righe (0.73.0, n. 40)', (await pagina.$eval('#frase-dal-server', e => e.textContent)) === 'Foto arrivate in ufficio: da qui non si correggono.' && righe.every(t => !/riletta dal server|arrivate in ufficio/i.test(t)), righe.join(' | '));
    registro.controlla('e non hanno «Correggi»: senza l’immagine non si corregge da qui',
      (await pagina.$$('.foto-dal-server .foto-rimanda')).length === 0);
    // F6 (0.62.0): nella scheda «Oggi» di Foto non ci sono più il pulsante e
    // la riga d'esito; la rilettura automatica resta (le 3 righe qui sopra).
    registro.controlla('Foto: nella scheda «Oggi» niente «Ricarica dal server» né riga d’esito',
      !(await pagina.$('#ricarica-server')) && !(await pagina.$('#esito-server')));
    await schermata(pagina, '06-storico-ricostruito-dal-server');

    registro.titolo('Foto: riaprire non raddoppia');
    await pagina.reload();
    await aiuto.attendi(pagina, () => document.querySelectorAll('.foto-dal-server').length > 0, 'righe dopo la riapertura', 30000);
    await pagina.waitForTimeout(1500);
    registro.controlla('ancora 3 righe', (await pagina.$$('.foto-dal-server')).length === 3);

    registro.titolo('Bolle: lo storico vuoto si rilegge da solo');
    await pagina.goto(app.indirizzo + '/index.html#/bolle/storico');
    await aiuto.attendi(pagina, () => /aggiunt/.test((document.querySelector('#esito-server') || {}).textContent || ''), 'bolle rilette', 30000);
    const esitoBolle = await pagina.textContent('#esito-server');
    registro.controlla('2 bolle di questo telefono, aggiunte allo storico', /2 bolle .* 2 aggiunte/.test(esitoBolle), esitoBolle);

    registro.titolo('Bolle: ricaricare non raddoppia');
    const righeBolle = () => pagina.evaluate(async () => (await (await import('./modules/bolle/coda.js')).elencaStorico()).length);
    const bolleUna = await righeBolle();
    await pagina.click('#ricarica-server');
    await aiuto.attendi(pagina, () => /c'erano già/.test(document.querySelector('#esito-server').textContent), 'seconda lettura', 20000);
    registro.controlla('le stesse righe, e lo dice', (await righeBolle()) === bolleUna && bolleUna > 0, `${bolleUna} · ${await pagina.textContent('#esito-server')}`);

    // Dalla 0.62.0 il comando a mano sta solo in «Bolle inviate»: i guasti si
    // provano lì (la lettura dal server è la stessa, core/storico-server.js).
    registro.titolo('Guasti provati apposta: ognuno la sua frase, nessuna riga in più');
    const frasi = await pagina.evaluate(async () => (await import('./core/storico-server.js')).FRASI_STORICO);
    const provaGuasto = async (nome, prepara, attesa, ripristina) => {
      await pagina.goto(app.indirizzo + '/index.html#/bolle/storico');
      await pagina.waitForSelector('#ricarica-server');
      await pagina.waitForTimeout(500);
      const prima = await righeBolle();
      await prepara();
      await pagina.click('#ricarica-server');
      await aiuto.attendi(pagina, f => (document.querySelector('#esito-server').textContent || '').includes(f), `frase del caso ${nome}`, 70000, attesa);
      registro.controlla(`${nome}: la frase del caso, e le righe restano ${prima}`,
        (await righeBolle()) === prima, await pagina.textContent('#esito-server'));
      await ripristina();
    };
    await provaGuasto('errore del server', async () => { modo = 'errore'; }, frasi.errore_server, async () => { modo = 'vero'; });
    await provaGuasto('funzioni di prima della 0.46.0', async () => { modo = 'vecchio'; }, frasi.server_vecchio, async () => { modo = 'vero'; });
    await provaGuasto('senza rete', async () => { await flow.sospendi(); }, frasi.senza_rete, async () => { await flow.riprendi(); });
    await provaGuasto('segnalazioni non configurate',
      async () => { await pagina.evaluate(() => localStorage.removeItem('llitalia.segnalazioni')); await pagina.reload(); await pagina.waitForSelector('#ricarica-server'); },
      frasi.non_configurato, async () => {});

    registro.titolo('«Dati protetti» in Informazioni');
    await pagina.goto(app.indirizzo + '/index.html#/informazioni');
    await aiuto.attendi(pagina, () => /^(sì|no)$/.test((document.querySelector('#dati-protetti') || {}).textContent || ''), 'riga Dati protetti', 20000);
    const protetti = await pagina.textContent('#dati-protetti');
    registro.dice('dati protetti', protetti);
    registro.controlla('la riga c’è e dice sì o no', /^(sì|no)$/.test(protetti), protetti);
    await schermata(pagina, '07-informazioni-dati-protetti');

    registro.controllaConsole(errori, ['Failed to load resource', 'ERR_CONNECTION_REFUSED', 'status of 500']);
    // Le pagine si chiudono: aperte, continuano a chiamare il server e finiscono nei conti dei collaudi dopo (59).
    await contesto.close();
  },
};
