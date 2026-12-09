// «Ultime foto del cantiere» in Foto cantiere (dalla 0.48.0, specifica 0.48.0 §1).
//
//   - il pulsante sta in Foto cantiere e porta a #/foto/ultime; nelle
//     Segnalazioni non c'è più;
//   - un link vecchio (#/segnalazioni/foto-cantiere?c=…) porta alla pagina
//     nuova, col cantiere, senza errore;
//   - «Solo le mie» filtra per l'operatore del telefono: il filtro lo fa il
//     server (campo `operatore`, ripetuto nella risposta);
//   - funzioni di prima con «Solo le mie»: la frase «non ancora aggiornato»,
//     non le foto di tutti spacciate per tue;
//   - telefono senza segnalazioni configurate: il pulsante dice in una frase
//     che serve quella configurazione.
//
// Il server è quello vero delle funzioni (regole.js) su un archivio in memoria.
//
// PREVISIONE, scritta prima di girarlo: MAR con 32 foto, 12 di Paolo
// Sanzarello (il telefono) e 20 di Rosario Incarbone. Foto: #ultime-foto è un
// link; Segnalazioni › MAR: nessun #ultime-foto; il link vecchio finisce su
// #/foto/ultime?c=MAR con 30 righe e «Mostra altre (2)»; «Solo le mie»: hash
// con mie=1, 12 righe, tutte di Paolo, la frase «12 foto tue arrivate», la
// richiesta porta `operatore`; con le funzioni di prima e «Solo le mie» la
// frase server_vecchio e 0 righe; senza configurazione il pulsante è spento
// con la frase, e la pagina dice non_configurato; nessun errore in console.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0480';
const ORA = Date.now();
const IO = 'Paolo Sanzarello';

async function schermata(pagina, nome) {
  const cartella = path.join(__dirname, 'materiale', 'schermate0480');
  fs.mkdirSync(cartella, { recursive: true });
  await pagina.screenshot({ path: path.join(cartella, `${nome}.png`), fullPage: false });
}

module.exports = {
  nome: '«Ultime foto del cantiere» in Foto cantiere, con «Solo le mie»',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni', 'src');
    const regole = await import(pathToFileURL(path.join(base, 'regole.js')).href);
    const { creaMemoria } = await import(pathToFileURL(path.join(base, 'memoria.js')).href);
    const { codificaJpeg } = await import(pathToFileURL(path.join(base, 'miniature.js')).href);
    const archivio = creaMemoria();

    const immagine = n => {
      const rgb = new Uint8ClampedArray(320 * 240 * 3);
      for (let i = 0; i < rgb.length; i += 3) { rgb[i] = (n * 37) % 255; rgb[i + 1] = 120; rgb[i + 2] = (i / 3) % 255; }
      return codificaJpeg({ larghezza: 320, altezza: 240, rgb }, 80);
    };
    const due = n => String(n).padStart(2, '0');
    for (let k = 32; k >= 1; k--) {
      const t = new Date(ORA - k * 3600000);
      const idClient = `m${String(k).padStart(7, '0')}-0000-4000-8000-000000000000`;
      const byte = immagine(k);
      const riga = {
        IdClient: idClient, Commessa: 'MAR', Fase: 'Strutture', Piano: 'P1', Unita: '', Prospetto: '', Scala: '',
        // Una ogni tre circa è di chi ha il telefono: 12 su 32.
        Operatore: k % 8 < 3 ? IO : 'Rosario Incarbone',
        DataScatto: `${t.getFullYear()}${due(t.getMonth() + 1)}${due(t.getDate())}${due(t.getHours())}${due(t.getMinutes())}`,
        Genere: 'foto', Tipo: 'AVANZAMENTO', Created: t.toISOString(),
        FileRef: `/sites/Prova/FotoCantiere/${idClient}.jpg`, File: { Length: String(byte.length) },
      };
      archivio.invii.foto.push(riga);
      archivio.fileFoto.set(riga.FileRef, byte);
    }
    const mie = archivio.invii.foto.filter(r => r.Operatore === IO).length;
    registro.dice('foto di MAR nell’archivio', `${archivio.invii.foto.length}, di cui ${mie} di ${IO}`);

    let modo = 'vero';
    const richieste = [];
    // Le miniature che il servizio non dà (Designer, 09/12 11:00: segno «!» e un avviso solo).
    const guaste = new Set();
    flow.stato.risposte = async (dati, _n, url) => {
      if (!url.startsWith('/segnalazioni-elenco')) return 200;
      if (dati && dati.formato === 'miniatura' && guaste.has(dati.nome)) return { stato: 502, corpo: 'Bad gateway' };
      if (dati && dati.foto === 'cantiere') richieste.push(dati);
      if (dati && dati.foto !== undefined && modo === 'vecchio') {
        // Le funzioni 0.47.0: `operatore` non lo conoscono e non lo ripetono.
        const r = await regole.leggi({ ...dati, operatore: undefined }, archivio, { token: TOKEN });
        if (r.corpo) delete r.corpo.operatore;
        return r;
      }
      return regole.leggi(dati, archivio, { token: TOKEN });
    };

    const { pagina, contesto, errori } = await nuovoTelefono(browser);
    await pagina.goto(app.indirizzo + '/index.html');
    await pagina.evaluate(([nome, segn]) => {
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: nome }));
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
    }, [IO, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN }]);

    registro.titolo('Il pulsante sta in Foto, non nelle Segnalazioni');
    await pagina.goto(app.indirizzo + '/index.html#/foto');
    await pagina.waitForSelector('#ultime-foto');
    const tag = await pagina.$eval('#ultime-foto', b => `${b.tagName}|${b.getAttribute('href') || ''}|${b.textContent.trim()}`);
    registro.controlla('in Foto: «Ultime foto del cantiere» è un link a #/foto/ultime', tag.startsWith('A|#/foto/ultime|') && /Ultime foto del cantiere/.test(tag), tag);
    await pagina.$eval('#ultime-foto', b => b.scrollIntoView({ block: 'center' }));
    await schermata(pagina, '01-foto-con-ultime-foto');
    await pagina.goto(app.indirizzo + '/index.html#/segnalazioni/cantiere?c=MAR');
    await pagina.waitForSelector('#pc-elenco [data-pc-filtro]');
    await pagina.waitForTimeout(500);
    registro.controlla('in Segnalazioni › MAR il pulsante non c’è più', (await pagina.$('#ultime-foto')) === null);

    registro.titolo('Il link vecchio porta alla pagina nuova');
    await pagina.goto(app.indirizzo + '/index.html#/segnalazioni/foto-cantiere?c=MAR');
    await aiuto.attendi(pagina, () => document.querySelectorAll('.segn-foto-riga').length >= 30
      && document.querySelectorAll('.segn-foto-riga .segn-mini-attesa').length === 0, '30 righe dal link vecchio', 60000);
    const hash = await pagina.evaluate(() => location.hash);
    const scelto = await pagina.$eval('#ultime-cantiere', s => s.value);
    const righe = await pagina.$$eval('.segn-foto-riga', x => x.length);
    const altre = await pagina.$eval('#fc-altre', b => (b.classList.contains('nascosto') ? '' : b.textContent.trim()));
    registro.controlla('l’indirizzo diventa #/foto/ultime?c=MAR, cantiere già scelto', hash === '#/foto/ultime?c=MAR' && scelto === 'MAR', `${hash} · ${scelto}`);
    registro.controlla('foto di tutti: 30 righe e «Mostra altre (2)»', righe === 30 && altre === 'Mostra altre (2)', `${righe} · «${altre}»`);
    const elenchiTutte = richieste.filter(d => !d.formato);
    registro.controlla('senza «Solo le mie» la richiesta dell’elenco non porta `operatore`', elenchiTutte.length === 1 && elenchiTutte[0].operatore === undefined, JSON.stringify(elenchiTutte.map(d => d.operatore)));

    registro.titolo('«Solo le mie»');
    richieste.length = 0;
    await pagina.check('#ultime-mie');
    await aiuto.attendi(pagina, () => /tue/.test((document.querySelector('#fc-esito') || {}).textContent || '')
      && document.querySelectorAll('.segn-foto-riga .segn-mini-attesa').length === 0, 'solo le mie', 60000);
    const hashMie = await pagina.evaluate(() => location.hash);
    const operatori = await pagina.$$eval('.segn-foto-riga', x => x.map(li => li.innerText));
    const esito = await pagina.textContent('#fc-esito');
    registro.controlla('l’indirizzo porta mie=1 e l’interruttore resta acceso', hashMie === '#/foto/ultime?c=MAR&mie=1' && await pagina.isChecked('#ultime-mie'), hashMie);
    registro.controlla(`12 righe, tutte di ${IO}`, operatori.length === 12 && operatori.every(t => t.includes(IO)), `${operatori.length} righe`);
    registro.controlla('la frase dice «12 foto tue arrivate»', /^12 foto tue arrivate/.test(esito), esito);
    // Le richieste dell'elenco (senza `formato`); le miniature si chiedono per
    // nome, una per foto, e il filtro non le riguarda.
    const elenchi = richieste.filter(d => !d.formato);
    registro.controlla('la richiesta dell’elenco porta `operatore` = chi ha il telefono', elenchi.length === 1 && elenchi[0].operatore === IO, JSON.stringify(elenchi.map(d => d.operatore)));
    await pagina.evaluate(() => window.scrollTo(0, 0));
    await schermata(pagina, '02-ultime-foto-solo-le-mie');

    registro.titolo('Miniature che non arrivano: il segno «!» e un avviso solo, con «Riprova» (Designer, 09/12 11:00)');
    for (const k of [2, 3, 5]) guaste.add(`m${String(k).padStart(7, '0')}-0000-4000-8000-000000000000`);
    await pagina.goto(app.indirizzo + '/index.html#/foto/ultime?c=MAR&g=1');
    await aiuto.attendi(pagina, () => document.querySelectorAll('.segn-foto-riga').length >= 30
      && document.querySelectorAll('.segn-foto-riga .segn-mini-attesa').length === 0 && document.querySelector('.segn-foto-avviso'), 'miniature guaste', 60000);
    const guasto = await pagina.evaluate(() => ({
      avvisi: document.querySelectorAll('.segn-foto-avviso').length,
      frase: (document.querySelector('.segn-foto-avviso span') || {}).textContent || '',
      segni: document.querySelectorAll('.segn-mini-errore svg').length,
      testo: [...document.querySelectorAll('.segn-mini-errore')].map(c => c.textContent.trim()).join(''),
      title: (document.querySelector('.segn-mini-errore') || { getAttribute: () => '' }).getAttribute('title') || '',
      buone: document.querySelectorAll('.segn-foto-riga img').length,
    }));
    registro.controlla('3 foto su 30 non arrivano: 3 segni senza testo, 27 foto, un avviso solo con la frase del servizio',
      guasto.avvisi === 1 && guasto.segni === 3 && guasto.testo === '' && guasto.buone === 27
      && guasto.frase === 'Le foto non si sono caricate per un errore del servizio. Riprova tra poco.' && /502/.test(guasto.title), JSON.stringify(guasto));
    for (const [tema, schema] of [['chiaro', 'light'], ['scuro', 'dark']]) {
      await pagina.emulateMedia({ colorScheme: schema });
      await pagina.evaluate(t => { localStorage.setItem('llitalia.tema', t); document.documentElement.dataset.tema = t; }, tema === 'scuro' ? 'scuro' : 'chiaro');
      await pagina.evaluate(() => window.scrollTo(0, 0));
      await pagina.waitForTimeout(200);
      await schermata(pagina, `designer-c19-foto-miniatura-${tema}`);
    }
    await pagina.emulateMedia({ colorScheme: 'light' });
    guaste.clear();
    await pagina.click('.segn-foto-riprova');
    await aiuto.attendi(pagina, () => !document.querySelector('.segn-foto-avviso') && document.querySelectorAll('.segn-mini-errore').length === 0
      && document.querySelectorAll('.segn-foto-riga .segn-mini-attesa').length === 0, 'riprova', 30000);
    registro.controlla('«Riprova» richiede solo le 3 che mancano: arrivano, segni e avviso spariscono', (await pagina.$$('.segn-foto-riga img')).length === 30);

    registro.titolo('Funzioni di prima con «Solo le mie»');
    modo = 'vecchio';
    await pagina.goto(app.indirizzo + '/index.html#/foto/ultime?c=MAR&mie=1&v=2');
    await aiuto.attendi(pagina, () => (document.querySelector('#fc-esito') || {}).dataset?.caso === 'server_vecchio', 'server vecchio', 30000);
    const fraseVecchio = await pagina.textContent('#fc-esito');
    registro.controlla('la frase «non si vedono ancora» (Designer, C19), nessuna riga (non le foto di tutti come tue)',
      /Le foto non si vedono ancora: riprova nei prossimi giorni\./.test(fraseVecchio) && (await pagina.$$('.segn-foto-riga')).length === 0, fraseVecchio);
    modo = 'vero';

    registro.titolo('Telefono senza segnalazioni configurate');
    await pagina.evaluate(() => localStorage.removeItem('llitalia.segnalazioni'));
    await pagina.goto(app.indirizzo + '/index.html#/foto');
    await pagina.reload();
    await pagina.waitForSelector('#ultime-foto');
    const spento = await pagina.$eval('#ultime-foto', b => `${b.tagName}|${b.disabled}`);
    const spiega = await pagina.textContent('#ultime-foto-spiega');
    registro.controlla('il pulsante è spento e la frase dice che serve la configurazione delle segnalazioni',
      spento === 'BUTTON|true' && /configurazione delle segnalazioni/.test(spiega), `${spento} · ${spiega}`);
    await pagina.goto(app.indirizzo + '/index.html#/foto/ultime?c=MAR');
    await aiuto.attendi(pagina, () => (document.querySelector('#fc-esito') || {}).dataset?.caso === 'non_configurato', 'non configurato', 10000);
    const comando = await pagina.$eval('#fc-esito + a.comando-caso', a => `${a.textContent}|${a.getAttribute('href')}`).catch(() => '');
    registro.controlla('la pagina, aperta da un link, dice «Segnalazioni non è collegato» con «Apri le impostazioni» (Designer, C19)',
      (await pagina.textContent('#fc-esito')) === 'Segnalazioni non è collegato: le foto non si vedono.' && comando === 'Apri le impostazioni|#/segnalazioni/impostazioni', comando);

    const veri = errori.filter(e => !/Failed to load resource|net::/.test(e));
    registro.controlla('nessun errore in console', veri.length === 0, veri.join(' | '));
    await contesto.close();
  },
};
