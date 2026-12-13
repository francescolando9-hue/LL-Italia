// Le tavole prima/dopo della 0.66.2 per il Designer: «Ultime foto del
// cantiere» (foto di tutti) e la riga del telefono nel gestionale, a 360 px di
// telefono e a PC. Non è un collaudo (non comincia con un numero): si lancia
// a mano, una volta sul codice di prima e una su questo.
//
//   node collaudi/schermate-0662.js --uscita <cartella> --nome dopo
//   node collaudi/schermate-0662.js --radice <copia del codice di prima> --uscita <cartella> --nome prima
//
// `--radice` è la radice di una copia del repository (coi suoi node_modules nei
// collaudi): app, funzioni e aiuto.js si prendono da lì. Funzioni vere su
// tabelle e archivio in memoria; persone, foto e cantieri inventati. Le
// porte sono 8723 e 8724, per non pestare un banco che gira.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const arg = nome => { const i = process.argv.indexOf(`--${nome}`); return i > 0 ? process.argv[i + 1] : ''; };
const RADICE = path.resolve(arg('radice') || path.join(__dirname, '..'));
const USCITA = path.resolve(arg('uscita') || path.join(__dirname, 'materiale', 'schermate0662'));
const NOME = arg('nome') || 'dopo';
process.env.COLLAUDI_PORTA = process.env.COLLAUDI_PORTA || '8723';
// eslint-disable-next-line import/no-dynamic-require
const aiuto = require(path.join(RADICE, 'collaudi', 'aiuto.js'));

const TOKEN = 'LLI-SEGN-tavole-0662';
const TELEFONO = { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true };
const PC = { viewport: { width: 1280, height: 860 }, isMobile: false, hasTouch: false };

async function principale() {
  fs.mkdirSync(USCITA, { recursive: true });
  const imp = f => import(pathToFileURL(path.join(RADICE, 'funzioni', f)).href);
  const idMod = await imp('src/identita.js');
  const { creaAccesso } = await imp('src/accesso.js');
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
  const regole = await imp('src/regole.js');
  const { creaMemoria } = await imp('src/memoria.js');
  const { codificaJpeg } = await imp('src/miniature.js');
  const archivio = creaMemoria();
  const identita = idMod.creaIdentita({
    personeIniziali: [], dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
  });
  const accesso = creaAccesso({ identita, token: TOKEN, collegamento: { chiave: 'chiave-tavole-0662' } });
  await identita.salvaPersona({ id: 'anna-prova', nome: 'Anna Prova', ufficio: '', tipo: 'persona', moduli: ['foto', 'segnalazioni'], ruoli: ['firma', 'riceve', 'amministra'], attiva: true });

  const immagine = n => {
    const rgb = new Uint8ClampedArray(320 * 240 * 3);
    for (let i = 0; i < rgb.length; i += 3) { rgb[i] = (n * 71) % 255; rgb[i + 1] = 110 + n * 20; rgb[i + 2] = (i / 3) % 255; }
    return codificaJpeg({ larghezza: 320, altezza: 240, rgb }, 80);
  };
  const due = n => String(n).padStart(2, '0');
  ['Anna Prova', 'Bruno Prova', 'Carla Prova', 'Bruno Prova'].forEach((op, k) => {
    const t = new Date(Date.now() - (k + 1) * 3600000);
    const idClient = `t${String(k + 1).padStart(7, '0')}-0000-4000-8000-000000000662`;
    const byte = immagine(k + 1);
    const riga = {
      IdClient: idClient, Commessa: 'MNG', Fase: 'Strutture', Piano: 'P1', Unita: '', Prospetto: '', Scala: '', Operatore: op,
      DataScatto: `${t.getFullYear()}${due(t.getMonth() + 1)}${due(t.getDate())}${due(t.getHours())}${due(t.getMinutes())}`,
      Genere: 'foto', Tipo: 'AVANZAMENTO', Created: t.toISOString(), FileRef: `/sites/Prova/FotoCantiere/${idClient}.jpg`, File: { Length: String(byte.length) },
    };
    archivio.invii.foto.push(riga);
    archivio.fileFoto.set(riga.FileRef, byte);
  });

  const statico = await aiuto.avviaStatico();
  const flow = await aiuto.avviaFlow();
  flow.stato.risposte = async (dati, _n, url) => {
    if (url.startsWith('/accesso')) return accesso.gestisci(dati);
    return regole.leggi(dati, archivio, { token: TOKEN, identita });
  };
  const browser = await aiuto.apriBrowser();
  const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
  const prodotte = [];
  try {
    for (const [dove, opzioni] of [['telefono360', TELEFONO], ['pc', PC]]) {
      const { pagina, contesto } = await aiuto.nuovoTelefono(browser, opzioni);
      await pagina.goto(`${statico.indirizzo}/index.html`);
      await pagina.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Anna Prova' }));
        localStorage.setItem('llitalia.tema', 'chiaro');
      }, segn);
      const impronta = await pagina.evaluate(async tipo => {
        const a = await import('./core/accesso.js');
        await a.chiediRegistrazione(tipo === 'pc' ? 'PC di Anna' : 'Telefono di Anna', tipo);
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, opzioni.isMobile ? 'telefono' : 'pc');
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: 'anna-prova', UltimoUso: new Date().toISOString() });
      // I dati tecnici come li manda un telefono (sul codice di prima la funzione non li legge).
      await identita.dispositivi.aggiorna('abilitati', impronta, opzioni.isMobile
        ? { Sistema: 'Android 14', Browser: 'Chrome 131', DallaHome: true }
        : { Sistema: 'Windows 11', Browser: 'Edge 131', DallaHome: false });
      await pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());

      // Ultime foto del cantiere.
      await pagina.goto(`${statico.indirizzo}/index.html#/foto/ultime?c=MNG`);
      await pagina.waitForFunction(() => /arrivat/.test((document.querySelector('#fc-esito') || {}).textContent || '')
        && document.querySelectorAll('.segn-foto-riga .segn-mini-attesa').length === 0, null, { timeout: 60000 });
      await pagina.waitForTimeout(400);
      const f1 = path.join(USCITA, `0662-${NOME}-ultime-foto-${dove}.png`);
      await pagina.screenshot({ path: f1, fullPage: true });
      prodotte.push(f1);

      // Gestionale: la persona aperta, con la riga del dispositivo.
      await pagina.goto(`${statico.indirizzo}/index.html#/gestione`);
      await pagina.waitForSelector('[data-apri="anna-prova"]', { timeout: 20000 });
      if (opzioni.isMobile) await pagina.click('details[data-apri="anna-prova"] summary');
      else await pagina.click('button[data-apri="anna-prova"]');
      await pagina.waitForSelector('.g-dispositivo', { timeout: 20000 });
      await pagina.$eval('.g-dispositivo', e => e.scrollIntoView({ block: 'center' }));
      await pagina.waitForTimeout(400);
      const f2 = path.join(USCITA, `0662-${NOME}-gestione-dispositivo-${dove}.png`);
      await pagina.screenshot({ path: f2 });
      prodotte.push(f2);
      await contesto.close();
    }
  } finally {
    await browser.close();
    await flow.chiudi();
    await statico.chiudi();
  }
  for (const f of prodotte) console.log(f);
}

principale().catch(e => { console.error(e && e.stack ? e.stack : e); process.exit(1); });
