// Collaudo 126 — «Apri dal server»: lo sportello dei file nell'app.
// Funzioni VERE (identità, accesso, SAL, sportello) su liste finte con DATI
// INVENTATI e un RELAY FINTO (la funzione `chiama` che risponde con un PDF o un
// Excel di prova, o con 502): nessuna rete vera, nessun file del server.
//
// PREVISIONE:
//   1  da PC, persona abilitata, pagina di A: tre pulsanti «Apri dal server»,
//      uno per documento (pdf, conteggio, bozza);
//   2  il tocco su quello del PDF manda alla funzione SOLO `tipo` e `chiave` (mai
//      percorso né riferimento), il relay finto riceve 1 richiesta con un
//      riferimento senza lettera d'unità, e il PDF si apre nella colonna di
//      destra (blob con «%PDF-», byte uguali a quelli del relay);
//   3  il tocco su quello del conteggio scarica «ConteggioSal.xlsx» con i byte
//      del relay («PK»), senza pagine nuove;
//   4  col relay che non risponde (502): «Il server ora non risponde: …» accanto
//      al pulsante, nessuna colonna aperta;
//   5  una persona NON abilitata: nessun pulsante; la chiamata diretta alla
//      funzione dà `sportello_non_abilitato` e il relay non riceve niente;
//   6  con lo sportello spento (SPORTELLO_ATTIVO vuoto) neanche la persona
//      abilitata vede i pulsanti;
//   7  al telefono (360), aperto il riquadro «Documenti», i pulsanti sono tre come
//      da PC (anche dove non c'è «Apri il PDF»), alti almeno 44, niente
//      scorrimento di lato, e nessuna riga dice che il file non si apre da qui;
//      Il PDF apre la pagina nuova al tocco, prima della risposta (1 pagina);
//   8  in tutto il relay finto riceve 4 richieste (pdf, conteggio, 502 del caso
//      4, pdf dal telefono), solo verso il suo indirizzo; nessuna scrittura sulle liste; nessun
//      errore in console tranne i 503 voluti.
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-sportello';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const spazi = t => String(t || '').replace(/\s+/g, ' ').trim();
const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] },
  { nome: 'Collega di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] },
];
const percorsoProva = (...parti) => ['X:', 'Archivio di prova', ...parti].join('\\');
const PDF_ALFA3 = percorsoProva('Cantiere di prova Uno', 'SAL emessi dei fornitori', 'Fornitore Prova Alfa', '2026', '202612051200SalProvaAlfa3.pdf');
const FILE_A = percorsoProva('Cantiere di prova Uno', 'Conteggi dei fornitori in arrivo', 'Fornitore Prova Alfa', '202612091948ConteggioProva1.xlsx');
const BOZZA_A = percorsoProva('Cantiere di prova Uno', 'Bozze dei nostri SAL', '202612101200BozzaProvaAlfa3.xlsx');
const ALFA3 = '202612051200SalProvaAlfa3';
const PREFISSO = '20261205160000';
const BYTE_PDF = Buffer.concat([Buffer.from('%PDF-1.4\n% pdf di prova dello sportello\n'), Buffer.alloc(300, 0x41), Buffer.from('\n%%EOF\n')]);
const BYTE_XLSX = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('excel di prova dello sportello'), Buffer.alloc(300, 0x42)]);

module.exports = {
  nome: '«Apri dal server»: lo sportello dei file',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeSal } = await imp('src/liste-sal.js');
    const { creaSal, rispostaHttpSal } = await imp('src/sal.js');
    const { creaSportello, firmaRitorno } = await imp('src/sportello.js');
    const finteMod = await imp('collaudi/liste-sal-finte.js');
    const { creaListeGiri } = await imp('src/liste-giri.js');
    const { creaGiri } = await imp('src/giri.js');
    const { creaListaGiriFinta, corseDiProva, ORA_COLLAUDO } = await imp('collaudi/lista-giri-finta.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const sito = 'https://esempio.sharepoint.invalid/sites/prova';

    // --- I dati -------------------------------------------------------------------------------
    const finte = finteMod.creaListeSalFinte();
    const { CHIAVE_A } = finteMod;
    const d = finte.dati;
    Object.assign(d.ConteggiSalProva.find(x => x.Title === CHIAVE_A), { FileConteggio: FILE_A, BozzaSal: BOZZA_A });
    d.SalEmessiSalProva.push({
      ID: 9900, Title: ALFA3, Fornitore: 'Fornitore Prova Alfa', Commessa: 'PRV1', SerieSal: 'Serie di prova', Genere: 'Lavori', NumeroSal: 3,
      DataSal: '2026-12-05T12:00:00Z', PeriodoDa: '', PeriodoA: '', ImportoSal: 980, Credito: 931, Ritenuta: 49, PercorsoPdf: PDF_ALFA3,
      EmessoIl: '2026-12-05T15:00:00Z', ChiaveConteggio: CHIAVE_A, UltimoGiro: '2026-12-09T19:00:00Z',
    });
    finteMod.aggiungiEmissione(d, PREFISSO, [ALFA3], { Inviata: '2026-12-05T15:00:00+00:00', A: 'ufficio@alfa-prova.invalid', Cc: null, Oggetto: 'SAL di prova', IdMessaggio: '<prova@posta.invalid>' });

    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;

    // Il relay finto: registra ogni richiesta e risponde come dice `relay.modo`.
    const relay = { richieste: [], modo: 'ok' };
    const ambiente = {
      SPORTELLO_ATTIVO: 'si',
      SPORTELLO_PERSONE: idDi('Amministratore di prova'),
      SPORTELLO_RELAY_SPAZIO: 'spazio-finto-di-prova',
      SPORTELLO_RELAY_CONNESSIONE: 'sportello-finto',
      SPORTELLO_RELAY_REGOLA: 'chiedi',
      SPORTELLO_RELAY_CHIAVE: 'chiave-finta-del-relay',
      SPORTELLO_SIGILLO: Buffer.alloc(32, 7).toString('base64url'),
    };
    const sportello = creaSportello({
      ambiente,
      chiama: async (url, init) => {
        relay.richieste.push({ url: String(url), corpo: JSON.parse(init.body) });
        if (relay.attesa) await new Promise(r => setTimeout(r, relay.attesa));
        if (relay.modo === 'giu') return new Response(null, { status: 502 });
        const corpo = relay.richieste[relay.richieste.length - 1].corpo;
        const xlsx = corpo.tipo !== 'pdf';
        const byte = xlsx ? BYTE_XLSX : BYTE_PDF;
        const mime = xlsx ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf';
        // Il PC vero firma la risposta (sigillo di ritorno): il relay finto fa lo stesso.
        return new Response(byte, {
          status: 200,
          headers: { 'content-type': mime, 'x-sportello-sigillo': firmaRitorno(Buffer.from(ambiente.SPORTELLO_SIGILLO, 'base64url'), { nonce: corpo.nonce, byte, tipo: mime }) },
        });
      },
    });

    const liste = creaListeSal({ sito, chiama: finte.chiama, leggiBinario: finte.leggiFile, ora: () => Date.now() });
    const sal = creaSal({ identita, liste, token: TOKEN, sportello });
    const giri = creaGiri({
      identita, token: TOKEN, ora: () => ORA_COLLAUDO,
      liste: creaListeGiri({ sito, chiama: (...a) => creaListaGiriFinta({ righe: corseDiProva() }).chiama(...a) }),
    });
    const acc = creaAccesso({ identita, token: TOKEN });
    const corpiAlSal = [];
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/sal')) {
        corpiAlSal.push(dati);
        const r = await sal.gestisci(dati, { registra: () => {} });
        return r.binario ? { ...r, intestazioni: rispostaHttpSal(r).headers } : r;
      }
      if (url.startsWith('/giri')) return giri.gestisci(dati);
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];
    const copiaListe = JSON.stringify(Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'FilePdf')));

    async function dispositivo(nome, persona, opzioni) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      t.nuove = 0;
      t.pagina.on('popup', () => { t.nuove += 1; });
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
      }, segn);
      await t.pagina.evaluate(a => localStorage.setItem('llitalia.app', JSON.stringify({ autore: a })), persona);
      const impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di prova ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(persona) });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      await t.pagina.reload();
      return t;
    }
    const vai = async (p, hash, sel) => {
      await p.goto(`${app.indirizzo}/index.html${hash}`);
      await p.reload();
      await p.waitForSelector(sel, { timeout: 20000 });
      await p.waitForTimeout(500);
    };
    const scheda = chiave => `#/sal/scheda?chiave=${encodeURIComponent(chiave)}`;
    const leggiBlob = (pagina, u) => pagina.evaluate(async x => {
      const b = new Uint8Array(await (await fetch(x)).arrayBuffer());
      let s = '';
      for (const c of b) s += String.fromCharCode(c);
      return s;
    }, u).catch(e => `errore: ${e.message}`);
    const SEL = tipo => `#sal-documenti [data-documento="${tipo}"] .sal-apri-server`;

    // --- 1 Persona abilitata, da PC ----------------------------------------------------------
    registro.titolo('1 Da PC, persona abilitata: tre pulsanti «Apri dal server»');
    const F = await dispositivo('F', 'Amministratore di prova', PC);
    const f = F.pagina;
    await vai(f, scheda(CHIAVE_A), SEL('pdf'));
    const quali = await f.$$eval('#sal-documenti .sal-apri-server', x => x.map(b => b.dataset.tipo).sort().join(','));
    registro.controlla('tre pulsanti: bozza, conteggio, pdf', quali === 'bozza,conteggio,pdf', quali);
    const testoPulsante = spazi(await testo(f, SEL('pdf')));
    registro.controlla('il pulsante dice «Apri dal server»', testoPulsante === 'Apri dal server', testoPulsante);

    // --- 2 Il PDF ----------------------------------------------------------------------------
    registro.titolo('2 Il PDF si apre nella colonna di destra, la richiesta porta solo tipo e chiave');
    await f.click(SEL('pdf'));
    await f.waitForFunction(() => { const c = document.getElementById('sal-pdf-colonna'); return c && !c.hidden; }, null, { timeout: 15000 }).catch(() => {});
    const colonnaAperta = await f.$eval('#sal-pdf-colonna', c => !c.hidden).catch(() => false);
    const src = await f.$eval('#sal-pdf-cornice', c => c.getAttribute('src') || '').catch(() => '');
    const contenuto = /^blob:/.test(src) ? await leggiBlob(f, src.split('#')[0]) : '';
    registro.controlla('la colonna è aperta su un blob: coi byte del PDF del relay', colonnaAperta && /^blob:/.test(src) && contenuto === BYTE_PDF.toString('latin1'), src.slice(0, 12));
    const ultimo = corpiAlSal.filter(c => c.azione === 'documento').pop() || {};
    const chiaviParametri = Object.keys(ultimo.parametri || {}).sort().join(',');
    registro.controlla('al server vanno solo `tipo` e `chiave`', chiaviParametri === 'chiave,tipo' && ultimo.parametri.tipo === 'pdf' && ultimo.parametri.chiave === CHIAVE_A, chiaveParametriTesto(ultimo));
    registro.controlla('il relay ha ricevuto 1 richiesta, di tipo pdf, senza lettera d\'unità nel riferimento',
      relay.richieste.length === 1 && relay.richieste[0].corpo.tipo === 'pdf' && !/^[A-Za-z]:/.test(relay.richieste[0].corpo.riferimento) && !relay.richieste[0].corpo.riferimento.includes('\\'),
      relay.richieste.map(r => r.corpo.riferimento).join(' | '));
    registro.controlla('nessuna pagina nuova da PC', F.nuove === 0, String(F.nuove));

    // --- 3 L'Excel ---------------------------------------------------------------------------
    registro.titolo('3 L\'Excel si scarica sul dispositivo');
    const [scaricato] = await Promise.all([f.waitForEvent('download', { timeout: 15000 }), f.click(SEL('conteggio'))]);
    const nomeFile = scaricato.suggestedFilename();
    const perCorso = await scaricato.path();
    const byteScaricati = perCorso ? require('fs').readFileSync(perCorso) : Buffer.alloc(0);
    registro.controlla('scarica «ConteggioSal.xlsx» con i byte del relay', nomeFile === 'ConteggioSal.xlsx' && byteScaricati.equals(BYTE_XLSX), nomeFile);
    registro.controlla('il relay ha 2 richieste, la seconda di tipo conteggio', relay.richieste.length === 2 && relay.richieste[1].corpo.tipo === 'conteggio', String(relay.richieste.length));

    // --- 4 Il relay non risponde -------------------------------------------------------------
    registro.titolo('4 Relay che non risponde: la frase accanto al pulsante');
    relay.modo = 'giu';
    await f.click(SEL('bozza'));
    await f.waitForFunction(() => /non risponde/.test(((document.querySelector('[data-documento="bozza"] .sal-pdf-esito') || {}).innerText || '')), null, { timeout: 15000 }).catch(() => {});
    const frase = spazi(await testo(f, '#sal-documenti [data-documento="bozza"] .sal-pdf-esito'));
    registro.controlla('«Il server ora non risponde: …»', /^Il server ora non risponde: riprova fra poco o apri il file dal PC\./.test(frase), frase);
    relay.modo = 'ok';

    // --- 5 Persona non abilitata -------------------------------------------------------------
    registro.titolo('5 Persona non abilitata: niente pulsanti, e la funzione rifiuta');
    const prima = relay.richieste.length;
    const G = await dispositivo('G', 'Collega di prova', PC);
    await vai(G.pagina, scheda(CHIAVE_A), '#sal-documenti [data-documento="pdf"]');
    registro.controlla('nessun pulsante «Apri dal server»', (await G.pagina.$$('.sal-apri-server')).length === 0);
    const diretta = await G.pagina.evaluate(async k => {
      const s = await import('./modules/sal/servizio.js');
      try { await s.chiama('documento', { tipo: 'pdf', chiave: k }, { binario: true }); return 'ok'; } catch (e) { return e.caso; }
    }, CHIAVE_A);
    registro.controlla('chiamata diretta: `sportello_non_abilitato`, e il relay non riceve niente', diretta === 'sportello_non_abilitato' && relay.richieste.length === prima, `${diretta} | ${relay.richieste.length - prima}`);

    // --- 6 Sportello spento ------------------------------------------------------------------
    registro.titolo('6 Sportello spento: neanche chi è abilitato vede i pulsanti');
    ambiente.SPORTELLO_ATTIVO = '';
    await vai(f, scheda(CHIAVE_A), '#sal-documenti [data-documento="pdf"]');
    registro.controlla('nessun pulsante a sportello spento', (await f.$$('.sal-apri-server')).length === 0);
    ambiente.SPORTELLO_ATTIVO = 'si';

    // --- 7 Telefono ---------------------------------------------------------------------------
    registro.titolo('7 Al telefono');
    const T = await dispositivo('T', 'Amministratore di prova', TELEFONO);
    await vai(T.pagina, scheda(CHIAVE_A), '#sal-documenti');
    // Al telefono «Documenti del SAL» è un riquadro chiuso: si apre come fa la persona.
    const chiuso = await T.pagina.$eval('#sal-documenti', x => x.tagName === 'DETAILS' && !x.open);
    if (chiuso) await T.pagina.click('#sal-documenti > summary');
    await T.pagina.waitForSelector('.sal-apri-server', { state: 'visible', timeout: 15000 });
    const qualiT = await T.pagina.$$eval('#sal-documenti .sal-apri-server', x => x.map(b => b.dataset.tipo).sort().join(','));
    registro.controlla('tre pulsanti anche al telefono: bozza, conteggio, pdf', qualiT === 'bozza,conteggio,pdf', qualiT);
    const testoT = spazi(await testo(T.pagina, '#sal-documenti'));
    registro.controlla('nessuna riga dice che il file non si apre da qui', !/non si apre/.test(testoT), testoT.slice(0, 200));
    const alt = await T.pagina.$$eval('#sal-documenti .sal-apri-server', x => Math.min(...x.map(b => b.getBoundingClientRect().height)));
    const largo = await T.pagina.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    registro.controlla('i pulsanti ci sono, alti almeno 44, niente scorrimento di lato', alt >= 44 && !largo, `${alt} | ${largo}`);

    // Il PDF: la pagina nuova si apre al tocco, non dopo l'attesa (se no il telefono la blocca).
    relay.attesa = 1500;
    await T.pagina.click(SEL('pdf'));
    await T.pagina.waitForTimeout(500);
    registro.controlla('la pagina del PDF si apre subito, prima che il server risponda', T.nuove === 1, String(T.nuove));
    await T.pagina.waitForFunction(() => { const x = document.querySelector('[data-documento="pdf"] .sal-apri-server'); return x && x.getAttribute('aria-busy') !== 'true'; }, null, { timeout: 15000 }).catch(() => {});
    const esitoT = spazi(await testo(T.pagina, '#sal-documenti [data-documento="pdf"] .sal-pdf-esito'));
    registro.controlla('nessun errore accanto al pulsante, e resta una pagina sola', esitoT === '' && T.nuove === 1, `${esitoT} | ${T.nuove}`);
    relay.attesa = 0;

    // --- 8 Conti -----------------------------------------------------------------------------
    registro.titolo('8 Conti e console');
    registro.controlla('il relay finto ha ricevuto 4 richieste, tutte verso il suo indirizzo',
      relay.richieste.length === 4 && relay.richieste.every(r => r.url.startsWith('https://spazio-finto-di-prova.servicebus.windows.net/')), String(relay.richieste.length));
    const dopo = JSON.stringify(Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'FilePdf')));
    registro.controlla('nessuna scrittura sulle liste', dopo === copiaListe);
    const errori = tutti.flatMap(x => x.errori);
    registro.controllaConsole(errori, ['status of 503', 'status of 403']);
    for (const x of tutti) await x.contesto.close();
  },
};

function chiaveParametriTesto(c) {
  return JSON.stringify(Object.keys((c && c.parametri) || {}));
}
