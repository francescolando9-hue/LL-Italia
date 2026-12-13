// Collaudo 97 — Accessi 0.66.2 (decisioni di Francesco del 13/12/2026): la
// ripresa firmata del collegamento dopo un cambio di chiave o di codice, le
// ultime foto del cantiere di tutti per chi ha Foto, il telefono nel registro.
// Lato app, con le funzioni VERE (identita.js, accesso.js, regole.js) su
// tabelle e archivio in memoria; dispositivi = browser veri. Il flow finto fa
// anche da Azure: una chiamata con la chiave (`?code=`) diversa da quella in
// vigore riceve 401 VUOTO, come da Azure; `accesso-invito` non vuole chiave.
// Persone INVENTATE.
//
// PREVISIONE, scritta prima di girarlo:
//  1  A (Anna, Foto e Segnalazioni) si registra con `chiedi`: la sua riga ha
//     Sistema, Browser, DallaHome (false: non è aperta dalla Home) e AmbienteIl,
//     validi;
//  2  cambia la CHIAVE: lo storico delle bolle di A riesce lo stesso; al server
//     elenco 401 vuoto → accesso-invito 200 → elenco 200; i due indirizzi
//     salvati hanno la chiave nuova, il codice resta; la richiesta ad
//     accesso-invito non ha `code`; la riga ha Rinnovato;
//  3  cambia il CODICE: le ultime foto di MNG di A riescono (3, di tre
//     persone: correzione del punto 2); elenco 401 token_non_valido →
//     accesso-invito → elenco 200; il codice salvato è quello nuovo;
//  4  cambiano tutti e due: il ricontrollo (`stato`, funzione accesso) riesce,
//     A resta registrata; accesso 401 → accesso-invito → accesso 200;
//  5  cambiano di nuovo, tre letture insieme: tutte e tre riescono, UNA sola
//     richiesta ad accesso-invito;
//  6  R, registrato e poi revocato, dopo un cambio: lo storico dice «Lettura
//     dello storico non autorizzata: chiedi a Francesco.» come prima; una
//     richiesta ad accesso-invito, 403 rinnovo_rifiutato; impostazioni di R
//     invariate; una seconda lettura subito dopo non richiede di nuovo (tetto
//     di un minuto): sempre 1;
//  7  P, collegato e non registrato, col codice vecchio: l'elenco fallisce e
//     NESSUNA richiesta ad accesso-invito;
//  8  pagina «Ultime foto del cantiere» di A (MNG): «3 foto arrivate…», 3 righe,
//     e la richiesta dell'elenco senza `operatore`;
//  9  gestionale da PC: la riga del dispositivo di A dice «Android 14 · Chrome
//     131 · app installata», con ogni parte che non va a capo e `data-dato`; una
//     richiesta in attesa coi dati di un iPhone dice «iOS 17.4 · Safari 17 · dal
//     browser»; un dispositivo senza dati non ha la riga;
// 10  sistemaDa e browserDa: 8 user agent → 8 risposte attese;
// 11  nessuna chiave né codice nel registro della funzione, nella console di A
//     e di R, né in un indirizzo ad accesso-invito;
// 12  0 errori in console (tolti quelli delle risorse rifiutate, attesi).
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const CHIAVI = ['chiave-funzioni-collaudo-0662-uno', 'chiave-funzioni-collaudo-0662-due', 'chiave-funzioni-collaudo-0662-tre', 'chiave-funzioni-collaudo-0662-quattro', 'chiave-funzioni-collaudo-0662-cinque'];
const CODICI = ['LLI-SEGN-collaudo-0662-codice-uno', 'LLI-SEGN-collaudo-0662-codice-due', 'LLI-SEGN-collaudo-0662-codice-tre', 'LLI-SEGN-collaudo-0662-codice-quattro'];
const PC = { viewport: { width: 1280, height: 860 }, isMobile: false, hasTouch: false };

module.exports = {
  nome: 'Accessi 0.66.2: ripresa del collegamento dopo il cambio di chiave e codice, ultime foto di tutti, telefono nel registro',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso, AMBIENTE_TESTO } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const identita = idMod.creaIdentita({
      personeIniziali: [], dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    });
    const logFunzione = [];
    const attuale = {};
    const cambia = (chiave, token) => Object.assign(attuale, { chiave, token, accesso: creaAccesso({ identita, token, collegamento: { chiave } }) });
    cambia(CHIAVI[0], CODICI[0]);
    const richieste = [];
    const codeDi = url => new URL(url, 'http://127.0.0.1').searchParams.get('code');
    flow.stato.risposte = async (dati, _n, url) => {
      const percorso = url.split('?')[0];
      let r;
      if (percorso === '/accesso-invito') r = await attuale.accesso.riscatta(dati, { accesso: t => logFunzione.push(t) });
      else if (codeDi(url) !== attuale.chiave) r = { stato: 401, corpo: '' };
      else if (percorso === '/accesso') r = await attuale.accesso.gestisci(dati);
      else if (percorso.startsWith('/segnalazioni-ricevitore')) r = await regole.riceviPasso(dati, archivio, { token: attuale.token, identita });
      else r = await regole.leggi(dati, archivio, { token: attuale.token, identita });
      richieste.push({
        percorso, stato: r.stato, esito: (r.corpo && typeof r.corpo === 'object' && r.corpo.esito) || '', conCode: codeDi(url) !== null, url, azione: dati && dati.azione, operatore: dati && dati.operatore, foto: dati && dati.foto, formato: dati && dati.formato,
      });
      return r;
    };
    const sequenza = () => richieste.filter(x => !x.formato).map(x => `${x.percorso} ${x.stato}${x.esito ? ` ${x.esito}` : ''}`);
    const invito = () => richieste.filter(x => x.percorso === '/accesso-invito');
    const segnCon = chiave => ({
      endpoint: `${flow.endpoint('segnalazioni-ricevitore')}&code=${chiave}`, endpointElenco: `${flow.endpoint('segnalazioni-elenco')}&code=${chiave}`, token: attuale.token,
    });
    await identita.salvaPersona({ id: 'anna-collaudo', nome: 'Anna Collaudo', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto', 'segnalazioni'], ruoli: ['firma', 'riceve'], attiva: true });
    await identita.salvaPersona({ id: 'rino-collaudo', nome: 'Rino Collaudo', ufficio: '', tipo: 'persona', moduli: ['bolle'], ruoli: ['firma'], attiva: true });
    await identita.salvaPersona({ id: 'capo-collaudo', nome: 'Capo Collaudo', ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['riceve', 'amministra'], attiva: true });
    const tutti = [];

    async function dispositivo(nome, persona, opzioni) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      t.console = [];
      t.pagina.on('console', m => t.console.push(m.text()));
      await t.pagina.goto(app.indirizzo + '/index.html');
      await t.pagina.evaluate(({ s, n }) => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: n }));
      }, { s: segnCon(attuale.chiave), n: nome });
      if (!persona) return t;
      const { impronta, id } = await t.pagina.evaluate(async ({ n, tipo }) => {
        const a = await import('./core/accesso.js');
        await a.chiediRegistrazione(n, tipo);
        return { impronta: (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta, id: await (await import('./core/dispositivo.js')).idDispositivo() };
      }, { n: `Telefono di ${nome}`, tipo: opzioni && opzioni.isMobile === false ? 'pc' : 'telefono' });
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: persona });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      t.impronta = impronta;
      t.id = id;
      return t;
    }
    const azzera = t => t.pagina.evaluate(async () => (await import('./core/ripresa.js')).azzeraRipresa());
    const salvati = t => t.pagina.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('llitalia.segnalazioni'));
      const c = u => new URL(u).searchParams.get('code');
      return { endpoint: c(s.endpoint), elenco: c(s.endpointElenco), token: s.token };
    });
    const fuori = (t, corpo) => t.pagina.evaluate(async c => {
      // eslint-disable-next-line no-new-func
      const f = new Function(`return (async () => { ${c} })()`);
      try { return { ok: await f() }; } catch (e) { return { errore: e.message.replace(/\s*\(.*\)$/, ''), caso: e.caso || '' }; }
    }, corpo);

    // Le foto di MNG: 1 di Anna, 1 di Rino, 1 di una terza persona.
    const { codificaJpeg } = await imp('src/miniature.js');
    const immagine = n => {
      const rgb = new Uint8ClampedArray(320 * 240 * 3);
      for (let i = 0; i < rgb.length; i += 3) { rgb[i] = (n * 67) % 255; rgb[i + 1] = 140; rgb[i + 2] = (i / 3) % 255; }
      return codificaJpeg({ larghezza: 320, altezza: 240, rgb }, 80);
    };
    const due = n => String(n).padStart(2, '0');
    ['Anna Collaudo', 'Rino Collaudo', 'Terza Collaudo'].forEach((op, k) => {
      const t = new Date(Date.now() - (k + 1) * 3600000);
      const idClient = `f${String(k + 1).padStart(7, '0')}-0000-4000-8000-000000000662`;
      const byte = immagine(k + 1);
      const riga = {
        IdClient: idClient, Commessa: 'MNG', Fase: 'Strutture', Piano: 'P1', Unita: '', Prospetto: '', Scala: '', Operatore: op,
        DataScatto: `${t.getFullYear()}${due(t.getMonth() + 1)}${due(t.getDate())}${due(t.getHours())}${due(t.getMinutes())}`,
        Genere: 'foto', Tipo: 'AVANZAMENTO', Created: t.toISOString(), FileRef: `/sites/Prova/FotoCantiere/${idClient}.jpg`, File: { Length: String(byte.length) },
      };
      archivio.invii.foto.push(riga);
      archivio.fileFoto.set(riga.FileRef, byte);
    });

    // --- 1 Registrazione coi dati tecnici --------------------------------------------
    registro.titolo('1 A si registra: sistema, browser e «app installata» nella riga del dispositivo');
    const A = await dispositivo('Anna Collaudo', 'anna-collaudo');
    const rigaA = await identita.dispositivo(A.impronta);
    registro.dice('riga di A', { Sistema: rigaA.Sistema, Browser: rigaA.Browser, DallaHome: rigaA.DallaHome });
    registro.controlla('Sistema e Browser presenti e validi, DallaHome false, AmbienteIl scritto',
      AMBIENTE_TESTO.test(String(rigaA.Sistema || '')) && AMBIENTE_TESTO.test(String(rigaA.Browser || '')) && rigaA.DallaHome === false && Boolean(rigaA.AmbienteIl),
      JSON.stringify([rigaA.Sistema, rigaA.Browser, rigaA.DallaHome, rigaA.AmbienteIl]));
    const ieri = new Date(Date.now() - 86400000);
    archivio.invii.bolle.push({ IdDispositivo: A.id, IdClient: 'bolla-a-1', Commessa: 'MNG', Created: ieri }, { IdDispositivo: A.id, IdClient: 'bolla-a-2', Commessa: 'MNG', Created: ieri });

    // --- 2 Cambio della chiave --------------------------------------------------------
    registro.titolo('2 Cambia la chiave delle funzioni: A riprende il collegamento e rilegge');
    cambia(CHIAVI[1], CODICI[0]);
    richieste.length = 0;
    const s2 = await fuori(A, "const s = await import('./core/storico-server.js'); return (await s.leggiInviiDalServer('bolle')).righe.length;");
    registro.controlla('storico delle bolle di A: 2 righe', s2.ok === 2, JSON.stringify(s2));
    registro.controlla('al server: elenco 401 vuoto → accesso-invito 200 ok → elenco 200',
      JSON.stringify(sequenza()) === JSON.stringify(['/segnalazioni-elenco 401', '/accesso-invito 200 ok', '/segnalazioni-elenco 200 ok']), JSON.stringify(sequenza()));
    const v2 = await salvati(A);
    registro.controlla('salvati: chiave nuova nei due indirizzi, codice di prima', v2.endpoint === CHIAVI[1] && v2.elenco === CHIAVI[1] && v2.token === CODICI[0], JSON.stringify(v2 === null ? '' : Object.keys(v2)));
    registro.controlla('la richiesta ad accesso-invito non ha la chiave nell’indirizzo', invito().length === 1 && !invito()[0].conCode && invito()[0].azione === 'rinnova');
    registro.controlla('la riga di A ha Rinnovato', Boolean((await identita.dispositivo(A.impronta)).Rinnovato));

    // --- 3 Cambio del codice ----------------------------------------------------------
    registro.titolo('3 Cambia il codice di accesso: A riprende e vede le ultime foto di tutti');
    cambia(CHIAVI[1], CODICI[1]);
    await azzera(A); // il tetto di un minuto fra due riprese: qui si salta, il 6 lo prova
    richieste.length = 0;
    const s3 = await fuori(A, "const f = await import('./core/foto-server.js'); const r = await f.ultimeFotoCantiere('MNG'); return { totale: r.totale, operatori: r.righe.map(x => x.operatore).sort() };");
    registro.controlla('ultime foto di MNG: 3, di tre persone', s3.ok && s3.ok.totale === 3 && s3.ok.operatori.join('|') === 'Anna Collaudo|Rino Collaudo|Terza Collaudo', JSON.stringify(s3));
    registro.controlla('al server: elenco 401 token_non_valido → accesso-invito 200 ok → elenco 200',
      JSON.stringify(sequenza()) === JSON.stringify(['/segnalazioni-elenco 401 token_non_valido', '/accesso-invito 200 ok', '/segnalazioni-elenco 200 ok']), JSON.stringify(sequenza()));
    const v3 = await salvati(A);
    registro.controlla('salvato il codice nuovo', v3.token === CODICI[1] && v3.elenco === CHIAVI[1]);

    // --- 4 Il ricontrollo ---------------------------------------------------------------
    registro.titolo('4 Cambiano tutti e due: il ricontrollo (stato) riprende da solo');
    cambia(CHIAVI[2], CODICI[2]);
    await azzera(A);
    richieste.length = 0;
    const s4 = await fuori(A, "const a = await import('./core/accesso.js'); const s = await a.aggiornaAccesso(); return s.registrato;");
    registro.controlla('A ricontrollata e ancora registrata', s4.ok === true, JSON.stringify(s4));
    registro.controlla('al server: accesso 401 → accesso-invito 200 → accesso 200',
      JSON.stringify(sequenza()) === JSON.stringify(['/accesso 401', '/accesso-invito 200 ok', '/accesso 200 ok']), JSON.stringify(sequenza()));

    // --- 5 Tre letture insieme -----------------------------------------------------------
    registro.titolo('5 Cambiano di nuovo, tre letture insieme: una ripresa sola');
    cambia(CHIAVI[3], CODICI[3]);
    await azzera(A);
    richieste.length = 0;
    const s5 = await fuori(A, `const s = await import('./core/storico-server.js'); const f = await import('./core/foto-server.js');
      const r = await Promise.all([s.leggiInviiDalServer('bolle'), s.leggiInviiDalServer('foto'), f.ultimeFotoCantiere('MNG')]);
      return [r[0].righe.length, r[1].righe.length, r[2].totale];`);
    registro.controlla('le tre letture riescono (2 bolle, 0 foto sue, 3 ultime foto)', JSON.stringify(s5.ok) === JSON.stringify([2, 0, 3]), JSON.stringify(s5));
    registro.controlla('una sola richiesta ad accesso-invito', invito().length === 1, String(invito().length));

    // --- 6 Revocato ------------------------------------------------------------------------
    registro.titolo('6 R revocato: la ripresa è rifiutata e l’app fa come prima');
    const R = await dispositivo('Rino Collaudo', 'rino-collaudo');
    await identita.dispositivi.sposta(await identita.dispositivo(R.impronta), 'revocati', { Revocato: new Date().toISOString() });
    cambia(CHIAVI[4], CODICI[3]);
    richieste.length = 0;
    const r6 = await fuori(R, "const s = await import('./core/storico-server.js'); return (await s.leggiInviiDalServer('bolle')).righe.length;");
    registro.controlla('storico di R: «Lettura dello storico non autorizzata: chiedi a Francesco.»', r6.errore === 'Lettura dello storico non autorizzata: chiedi a Francesco.' && r6.caso === 'rifiutato', JSON.stringify(r6));
    registro.controlla('una richiesta ad accesso-invito, 403 rinnovo_rifiutato', invito().length === 1 && invito()[0].stato === 403 && invito()[0].esito === 'rinnovo_rifiutato', JSON.stringify(invito().map(x => [x.stato, x.esito])));
    const vR = await salvati(R);
    registro.controlla('impostazioni di R invariate', vR.elenco === CHIAVI[3] && vR.token === CODICI[3]);
    await fuori(R, "const s = await import('./core/storico-server.js'); return (await s.leggiInviiDalServer('bolle')).righe.length;");
    registro.controlla('una seconda lettura subito dopo non richiede di nuovo: sempre 1', invito().length === 1, String(invito().length));

    // --- 7 Non registrato -----------------------------------------------------------------
    registro.titolo('7 P collegato e non registrato, codice vecchio: nessuna ripresa');
    cambia(CHIAVI[4], CODICI[3]);
    const P = await dispositivo('Piero Collaudo', null);
    await P.pagina.evaluate(s => localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s)), { ...segnCon(CHIAVI[0]), token: CODICI[0] });
    richieste.length = 0;
    const p7 = await fuori(P, "const el = await import('./modules/segnalazioni/invio.js'); return (await el.leggiElenco()).segnalazioni.length;");
    registro.controlla('l’elenco di P non si legge', Boolean(p7.errore), JSON.stringify(p7));
    registro.controlla('nessuna richiesta ad accesso-invito da P', invito().length === 0 && richieste.length >= 1, JSON.stringify(sequenza()));

    // --- 8 La pagina delle ultime foto ----------------------------------------------------
    registro.titolo('8 «Ultime foto del cantiere» di A: le foto di tutti');
    await azzera(A);
    richieste.length = 0;
    await A.pagina.goto(app.indirizzo + '/index.html#/foto/ultime?c=MNG');
    await aiuto.attendi(A.pagina, () => /arrivate/.test((document.querySelector('#fc-esito') || {}).textContent || '')
      && document.querySelectorAll('.segn-foto-riga .segn-mini-attesa').length === 0, 'ultime foto di A', 60000);
    const esito8 = await A.pagina.textContent('#fc-esito');
    const righe8 = await A.pagina.$$eval('.segn-foto-riga', x => x.length);
    registro.controlla('«3 foto arrivate negli ultimi 7 giorni…», 3 righe', /^3 foto arrivate/.test(esito8) && righe8 === 3, `${esito8} · ${righe8}`);
    const elenchi8 = richieste.filter(x => x.foto === 'cantiere' && !x.formato);
    registro.controlla('la richiesta dell’elenco non porta `operatore`', elenchi8.length >= 1 && elenchi8.every(x => x.operatore === undefined), JSON.stringify(elenchi8.map(x => x.operatore)));

    // --- 9 Il gestionale -------------------------------------------------------------------
    registro.titolo('9 Gestionale: il telefono nella riga del dispositivo');
    await identita.dispositivi.aggiorna('abilitati', A.impronta, { Sistema: 'Android 14', Browser: 'Chrome 131', DallaHome: true });
    const C = await dispositivo('Capo Collaudo', 'capo-collaudo', PC);
    // Una richiesta in attesa coi dati di un iPhone, e una senza dati.
    const I = await dispositivo('Ignoto', null);
    await I.pagina.evaluate(async () => (await import('./core/accesso.js')).chiediRegistrazione('iPhone in attesa', 'telefono'));
    const rigaI = (await identita.dispositivi.elenca()).find(x => x.Nome === 'iPhone in attesa');
    await identita.dispositivi.aggiorna('in-attesa', rigaI.impronta, { Sistema: 'iOS 17.4', Browser: 'Safari 17', DallaHome: false });
    await C.pagina.goto(`${app.indirizzo}/index.html#/gestione`);
    await C.pagina.waitForSelector('[data-apri="anna-collaudo"]', { timeout: 15000 });
    await C.pagina.click('button[data-apri="anna-collaudo"]');
    await C.pagina.waitForSelector('.g-dispositivo .g-ambiente', { timeout: 15000 }).catch(() => {});
    const ambA = await C.pagina.$$eval('.g-dispositivo .g-ambiente', x => x.map(e => e.textContent.trim()));
    registro.controlla('dispositivo di A: «Android 14 · Chrome 131 · app installata»', ambA.length === 1 && ambA[0] === 'Android 14 · Chrome 131 · app installata', JSON.stringify(ambA));
    // Correzioni del Designer (13/12/2026): ogni parte fra due «·» non si spezza, sia
    // nella riga del telefono sia in quella di sopra; la riga del telefono è un dato.
    const spezzabili = await C.pagina.$$eval('.g-dispositivo .g-riga-sotto', righe => righe.flatMap(r => [...r.querySelectorAll('.g-parte')].filter(p => getComputedStyle(p).whiteSpace !== 'nowrap').map(p => p.textContent)).concat(righe.filter(r => !r.querySelector('.g-parte')).map(r => `senza parti: ${r.textContent}`)));
    registro.controlla('righe del dispositivo: ogni parte fra due «·» in uno span che non va a capo', spezzabili.length === 0, JSON.stringify(spezzabili));
    const iniziConPunto = await C.pagina.$$eval('.g-dispositivo .g-parte', x => x.filter(p => p.textContent.trim().startsWith('·')).map(p => p.textContent));
    registro.controlla('nessuna parte comincia con «·» (la riga nuova non parte dal punto mediano)', iniziConPunto.length === 0, JSON.stringify(iniziConPunto));
    const comeDato = await C.pagina.$$eval('.g-dispositivo .g-ambiente', x => x.every(e => e.hasAttribute('data-dato')));
    registro.controlla('riga del telefono marcata come dato (data-dato)', comeDato, String(comeDato));
    const ambI = await C.pagina.$$eval(`[data-richiesta="${rigaI.impronta}"] .g-ambiente`, x => x.map(e => e.textContent.trim()));
    registro.controlla('richiesta in attesa: «iOS 17.4 · Safari 17 · dal browser»', ambI.length === 1 && ambI[0] === 'iOS 17.4 · Safari 17 · dal browser', JSON.stringify(ambI));
    await identita.dispositivi.aggiorna('abilitati', C.impronta, { Sistema: '', Browser: '', DallaHome: null });
    await C.pagina.reload();
    await C.pagina.waitForSelector('[data-apri="capo-collaudo"]', { timeout: 15000 });
    await C.pagina.click('button[data-apri="capo-collaudo"]');
    await C.pagina.waitForSelector('.g-dispositivo', { timeout: 15000 });
    const ambC = await C.pagina.$$eval('.g-dispositivo .g-ambiente', x => x.length);
    registro.controlla('dispositivo senza dati: nessuna riga in più', ambC === 0, String(ambC));

    // --- 10 Sistema e browser dallo user agent ------------------------------------------
    registro.titolo('10 Sistema e browser dallo user agent');
    const casi = await A.pagina.evaluate(async () => {
      const { sistemaDa, browserDa } = await import('./core/ambiente.js');
      const ua = {
        android: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
        iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
        samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
        edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
        firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
        crios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
      };
      return [
        `${sistemaDa(ua.android, 'Android', '14.0.0')} | ${browserDa(ua.android)}`,
        `${sistemaDa(ua.android)} | ${browserDa(ua.android)}`,
        `${sistemaDa(ua.iphone)} | ${browserDa(ua.iphone)}`,
        `${sistemaDa(ua.samsung)} | ${browserDa(ua.samsung)}`,
        `${sistemaDa(ua.edge, 'Windows', '15.0.0')} | ${browserDa(ua.edge)}`,
        `${sistemaDa(ua.edge, 'Windows', '10.0.0')} | ${browserDa(ua.firefox)}`,
        `${sistemaDa(ua.firefox)} | ${browserDa(ua.firefox)}`,
        `${sistemaDa(ua.crios)} | ${browserDa(ua.crios)}`,
      ];
    });
    const attesi = ['Android 14 | Chrome 131', 'Android 10 | Chrome 131', 'iOS 17.4 | Safari 17', 'Android 14 | Samsung Internet 25', 'Windows 11 | Edge 131', 'Windows 10 | Firefox 133', 'Windows | Firefox 133', 'iOS 18.1 | Chrome 131'];
    registro.controlla('8 casi come attesi', JSON.stringify(casi) === JSON.stringify(attesi), JSON.stringify(casi));

    // --- 11 Niente segreti in giro -----------------------------------------------------------
    registro.titolo('11 Nessuna chiave né codice nei registri, in console, negli indirizzi della ripresa');
    const segreti = [...CHIAVI, ...CODICI];
    registro.controlla(`registro della funzione (${logFunzione.length} righe) senza segreti`, logFunzione.length >= 6 && logFunzione.every(l => segreti.every(s => !l.includes(s))), logFunzione.slice(0, 3).join(' | '));
    const consoleAR = [...A.console, ...R.console];
    registro.controlla('console di A e di R senza segreti', consoleAR.every(l => segreti.every(s => !l.includes(s))), String(consoleAR.length));
    const indirizziInvito = richieste.concat().filter(x => x.percorso === '/accesso-invito').map(x => x.url);
    registro.controlla('indirizzi ad accesso-invito senza segreti', indirizziInvito.every(u => segreti.every(s => !u.includes(s))));

    registro.titolo('12 Console');
    const errori = tutti.flatMap(t => t.errori).filter(e => !/Failed to load resource|net::ERR/.test(e));
    registro.controlla('0 errori in console', errori.length === 0, errori.slice(0, 3).join(' | '));
    for (const t of tutti) await t.contesto.close().catch(() => {});
  },
};
