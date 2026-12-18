// Collaudo 111 — Funzioni trasferite (0.70.0, disegno «Funzioni su Flex» §4):
// il telefono che riceve `410 { esito: 'trasferito', funzioni }` dalle SUE
// funzioni riscrive da solo l'origine degli indirizzi salvati e ripete la
// chiamata una volta verso l'app nuova.
//
// Lato app con le funzioni VERE (identita.js, accesso.js, regole.js) su tabelle
// e archivio in memoria; dispositivi = browser veri. L'app
// vecchia è il flow finto (http://127.0.0.1, come negli altri collaudi); l'app
// nuova e le altre sono indirizzi `https://…` presi dal browser di prova
// (`contesto.route`), che rispondono con la stessa logica. Persone INVENTATE.
//
// PREVISIONE, scritta prima di girarlo:
//  1  A registrata sull'app vecchia; la vecchia risponde 410 verso la nuova:
//     lo storico delle bolle di A riesce (2 righe); vecchia 1 richiesta (410),
//     nuova 1 (200), corpo uguale; salvati: origine nuova nei due indirizzi,
//     percorso, `api-version` e `code` uguali, codice uguale;
//  2  la lettura dopo va diretta alla nuova: vecchia 0, nuova 1;
//  3  rifiuti, con gli indirizzi salvati rimessi sulla vecchia: `http://`,
//     host `.example.com`, percorso non `/api/`, host con `.azurewebsites.net`
//     in mezzo, credenziali nell'indirizzo, 410 senza `trasferito`: la lettura
//     fallisce, salvati invariati, 0 richieste altrove;
//  4  410 «trasferito» da un'ALTRA origine (non quella salvata): la risposta
//     torna 410 a chi chiama, salvati invariati, nuova 0;
//  5  catena: vecchia → nuova, e la nuova risponde 410 verso una terza: la
//     lettura fallisce, salvati sulla nuova (spostati una volta), terza 0;
//  6  410 e poi 401 (chiave diversa sulla nuova): vecchia 410 → nuova elenco
//     401 → nuova accesso-invito 200 → nuova elenco 200; salvati con origine
//     nuova e chiave nuova;
//  7  tre letture insieme dopo il 410: tutte riescono, vecchia 3, nuova 3,
//     salvati coerenti;
//  8  la ripetizione porta lo stesso corpo (firma compresa) della prima;
//  9  in console una riga «Funzioni spostate…» senza indirizzi; nessuna chiave,
//     codice o host nuovo in console;
// 10  la chiave delle impostazioni in core/ripresa.js è quella di
//     modules/segnalazioni/impostazioni.js;
// 11  0 errori in console (tolti quelli delle risorse rifiutate, attesi).
//  Sul codice di prima (senza il blocco del 410): 1, 2, 6, 7, 8 e 9 rossi.
//  VISTO il 18/12/2026 sul codice di prima: 13 rossi — 1 (3), 8, 2, 5 (2:
//  previsione sbagliata, sul codice di prima la nuova non è mai chiamata), 6 (3),
//  7, 9, 10 (la costante non c'era ancora); 3, 4 e 11 verdi. Poi tutti verdi.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const NUOVA = 'https://nuova-collaudo-0700.azurewebsites.net';
const TERZA = 'https://terza-collaudo-0700.azurewebsites.net';
const ALTRA = 'https://altra-collaudo-0700.example.com';
const CHIAVI = ['chiave-funzioni-collaudo-0700-uno', 'chiave-funzioni-collaudo-0700-due'];
const CODICE = 'LLI-SEGN-collaudo-0700-codice-uno';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' };

module.exports = {
  nome: 'Funzioni trasferite 0.70.0: il telefono segue il 410 «trasferito» verso l’app nuova, una volta e solo dalle sue funzioni',

  async esegui({ browser, app, flow, registro }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const identita = idMod.creaIdentita({
      personeIniziali: [], dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    });
    const codeDi = url => new URL(url, 'http://127.0.0.1').searchParams.get('code');

    // Un'app di funzioni: la sua chiave, e in `trasferita` il 410 da dare.
    const creaFunzioni = nome => {
      const f = { nome, chiave: CHIAVI[0], trasferita: null };
      f.accesso = creaAccesso({ identita, token: CODICE, collegamento: { chiave: f.chiave } });
      f.cambiaChiave = chiave => { f.chiave = chiave; f.accesso = creaAccesso({ identita, token: CODICE, collegamento: { chiave } }); };
      return f;
    };
    const vecchia = creaFunzioni('vecchia');
    const nuova = creaFunzioni('nuova');
    const terza = creaFunzioni('terza');
    const richieste = [];
    async function rispondi(f, dati, url) {
      const percorso = url.split('?')[0];
      const testo = JSON.stringify(dati); // prima: le regole possono toccare il corpo
      let r;
      if (f.trasferita) r = f.trasferita;
      else if (percorso === '/accesso-invito') r = await f.accesso.riscatta(dati, {});
      else if (codeDi(url) !== f.chiave) r = { stato: 401, corpo: '' };
      else if (percorso === '/accesso') r = await f.accesso.gestisci(dati);
      else if (percorso.startsWith('/segnalazioni-ricevitore')) r = await regole.riceviPasso(dati, archivio, { token: CODICE, identita });
      else r = await regole.leggi(dati, archivio, { token: CODICE, identita });
      richieste.push({ app: f.nome, percorso, stato: r.stato, esito: (r.corpo && typeof r.corpo === 'object' && r.corpo.esito) || '', corpo: testo });
      return r;
    }
    flow.stato.risposte = (dati, _n, url) => rispondi(vecchia, dati, url);
    const sequenza = () => richieste.map(x => `${x.app} ${x.percorso} ${x.stato}${x.esito ? ` ${x.esito}` : ''}`);
    const contaDi = nome => richieste.filter(x => x.app === nome).length;
    const altrove = { terza: 0, altra: 0 };

    // Le app «https» le serve il browser di prova.
    async function instrada(contesto) {
      const servi = f => async route => {
        const req = route.request();
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
        const u = new URL(req.url());
        if (u.pathname.startsWith('/decisioni')) return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify({ esito: 'ok', daPrendere: 0, vede: false, lista: true }) });
        if (f === terza) altrove.terza += 1;
        let dati = null;
        try { dati = JSON.parse(req.postData() || 'null'); } catch { dati = null; }
        const r = await rispondi(f, dati, u.pathname + u.search);
        return route.fulfill({ status: r.stato, headers: CORS, contentType: 'application/json', body: typeof r.corpo === 'string' ? r.corpo : JSON.stringify(r.corpo || {}) });
      };
      await contesto.route(`${NUOVA}/**`, servi(nuova));
      await contesto.route(`${TERZA}/**`, servi(terza));
      await contesto.route(`${ALTRA}/**`, route => {
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
        altrove.altra += 1;
        return route.fulfill({ status: 410, headers: CORS, contentType: 'application/json', body: JSON.stringify({ esito: 'trasferito', funzioni: `${NUOVA}/api/` }) });
      });
    }

    const vecchiaOrigine = new URL(flow.endpoint('x')).origin;
    const salvatiSullaVecchia = () => ({
      endpoint: `${flow.endpoint('segnalazioni-ricevitore')}&code=${vecchia.chiave}`, endpointElenco: `${flow.endpoint('segnalazioni-elenco')}&code=${vecchia.chiave}`, token: CODICE,
    });
    await identita.salvaPersona({ id: 'anna-collaudo', nome: 'Anna Collaudo', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto', 'segnalazioni'], ruoli: ['firma', 'riceve'], attiva: true });

    const t = await nuovoTelefono(browser);
    await instrada(t.contesto);
    t.console = [];
    t.pagina.on('console', m => t.console.push(m.text()));
    await t.pagina.goto(app.indirizzo + '/index.html');
    await t.pagina.evaluate(s => {
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Anna Collaudo' }));
    }, salvatiSullaVecchia());
    const { impronta, id } = await t.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      await a.chiediRegistrazione('Telefono di Anna', 'telefono');
      return { impronta: (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta, id: await (await import('./core/dispositivo.js')).idDispositivo() };
    });
    await identita.dispositivi.sposta(await identita.dispositivo(impronta), 'abilitati', { Abilitato: new Date().toISOString(), Persona: 'anna-collaudo' });
    await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
    const ieri = new Date(Date.now() - 86400000);
    archivio.invii.bolle.push({ IdDispositivo: id, IdClient: 'bolla-a-1', Commessa: 'MNG', Created: ieri }, { IdDispositivo: id, IdClient: 'bolla-a-2', Commessa: 'MNG', Created: ieri });

    const salvati = () => t.pagina.evaluate(() => JSON.parse(localStorage.getItem('llitalia.segnalazioni')));
    const rimetti = () => t.pagina.evaluate(s => localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s)), salvatiSullaVecchia());
    const storico = () => t.pagina.evaluate(async () => {
      try {
        const s = await import('./core/storico-server.js');
        return { righe: (await s.leggiInviiDalServer('bolle')).righe.length };
      } catch (e) {
        return { errore: e.message, caso: e.caso || '' };
      }
    });
    const azzera = () => t.pagina.evaluate(async () => (await import('./core/ripresa.js')).azzeraRipresa());
    const origine = u => new URL(u).origin;
    const resto = u => { const x = new URL(u); return x.pathname + x.search; };
    const prima = salvatiSullaVecchia();

    // --- 1 Il primo 410 ----------------------------------------------------------------
    registro.titolo('1 L’app vecchia risponde «trasferito»: A rilegge dalla nuova e salva l’origine nuova');
    vecchia.trasferita = { stato: 410, corpo: { esito: 'trasferito', funzioni: `${NUOVA}/api/` } };
    richieste.length = 0;
    const s1 = await storico();
    registro.controlla('storico delle bolle di A: 2 righe', s1.righe === 2, JSON.stringify(s1));
    registro.controlla('vecchia elenco 410 trasferito → nuova elenco 200',
      JSON.stringify(sequenza()) === JSON.stringify(['vecchia /segnalazioni-elenco 410 trasferito', 'nuova /segnalazioni-elenco 200 ok']), JSON.stringify(sequenza()));
    const v1 = await salvati();
    registro.controlla('salvati: origine nuova nei due indirizzi', origine(v1.endpoint) === NUOVA && origine(v1.endpointElenco) === NUOVA, `${origine(v1.endpoint) === NUOVA} ${origine(v1.endpointElenco) === NUOVA}`);
    registro.controlla('salvati: percorso, api-version e chiave uguali; codice uguale',
      resto(v1.endpoint) === resto(prima.endpoint) && resto(v1.endpointElenco) === resto(prima.endpointElenco) && v1.token === CODICE);
    // --- 8 Lo stesso corpo ---------------------------------------------------------------
    registro.controlla('8 la ripetizione porta lo stesso corpo, firma compresa',
      richieste.length === 2 && richieste[0].corpo === richieste[1].corpo && Boolean(JSON.parse(richieste[1].corpo).firmaDispositivo), JSON.stringify(richieste.map(x => (x.corpo || '').length)));

    // --- 2 Diretta -------------------------------------------------------------------------
    registro.titolo('2 La lettura dopo va diretta all’app nuova');
    richieste.length = 0;
    const s2 = await storico();
    registro.controlla('2 righe, vecchia 0, nuova 1', s2.righe === 2 && contaDi('vecchia') === 0 && contaDi('nuova') === 1, JSON.stringify([s2, sequenza()]));

    // --- 3 Rifiuti --------------------------------------------------------------------------
    registro.titolo('3 Indirizzi nuovi non accettati: niente si sposta');
    const rifiuti = [
      ['http', { esito: 'trasferito', funzioni: 'http://nuova-collaudo-0700.azurewebsites.net/api/' }],
      ['altro dominio', { esito: 'trasferito', funzioni: 'https://nuova-collaudo-0700.example.com/api/' }],
      ['percorso non /api/', { esito: 'trasferito', funzioni: `${NUOVA}/altro/` }],
      ['suffisso in mezzo', { esito: 'trasferito', funzioni: 'https://nuova-collaudo-0700.azurewebsites.net.example.com/api/' }],
      ['credenziali', { esito: 'trasferito', funzioni: 'https://utente:segreto@nuova-collaudo-0700.azurewebsites.net/api/' }],
      ['senza trasferito', { esito: 'altro', funzioni: `${NUOVA}/api/` }],
    ];
    for (const [nome, corpo] of rifiuti) {
      await rimetti();
      vecchia.trasferita = { stato: 410, corpo };
      richieste.length = 0;
      const r = await storico();
      const v = await salvati();
      registro.controlla(`${nome}: la lettura fallisce, salvati invariati, nessuna richiesta altrove`,
        Boolean(r.errore) && JSON.stringify(v) === JSON.stringify(prima) && contaDi('nuova') === 0 && contaDi('vecchia') === 1, JSON.stringify([r, sequenza()]));
    }

    // --- 4 Un'altra origine -----------------------------------------------------------------
    registro.titolo('4 Un 410 «trasferito» da un’altra origine non si segue');
    await rimetti();
    vecchia.trasferita = null;
    richieste.length = 0;
    const s4 = await t.pagina.evaluate(async a => {
      const { fetchConScadenza } = await import('./core/coda-invio.js');
      const r = await fetchConScadenza(`${a}/workflows/prova`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prova: 1 }) });
      return r.status;
    }, ALTRA);
    const v4 = await salvati();
    registro.controlla('risposta 410 a chi chiama, salvati invariati, nuova 0', s4 === 410 && altrove.altra === 1 && JSON.stringify(v4) === JSON.stringify(prima) && contaDi('nuova') === 0, JSON.stringify([s4, altrove.altra, sequenza()]));

    // --- 5 Catena ---------------------------------------------------------------------------
    registro.titolo('5 Catena: un secondo 410 sulla ripetizione non si segue');
    vecchia.trasferita = { stato: 410, corpo: { esito: 'trasferito', funzioni: `${NUOVA}/api/` } };
    nuova.trasferita = { stato: 410, corpo: { esito: 'trasferito', funzioni: `${TERZA}/api/` } };
    richieste.length = 0;
    const s5 = await storico();
    const v5 = await salvati();
    registro.controlla('la lettura fallisce; vecchia 410 → nuova 410; terza 0',
      Boolean(s5.errore) && JSON.stringify(sequenza()) === JSON.stringify(['vecchia /segnalazioni-elenco 410 trasferito', 'nuova /segnalazioni-elenco 410 trasferito']) && altrove.terza === 0, JSON.stringify([s5, sequenza(), altrove.terza]));
    registro.controlla('salvati sulla nuova, spostati una volta', origine(v5.endpointElenco) === NUOVA && origine(v5.endpoint) === NUOVA);
    nuova.trasferita = null;

    // --- 6 410 e poi 401 --------------------------------------------------------------------
    registro.titolo('6 Sulla nuova la chiave è diversa: dopo il 410 la ripresa delle chiavi fa il suo lavoro');
    await rimetti();
    nuova.cambiaChiave(CHIAVI[1]);
    await azzera();
    richieste.length = 0;
    const s6 = await storico();
    registro.controlla('storico: 2 righe', s6.righe === 2, JSON.stringify(s6));
    registro.controlla('vecchia 410 → nuova elenco 401 → nuova accesso-invito 200 → nuova elenco 200',
      JSON.stringify(sequenza()) === JSON.stringify(['vecchia /segnalazioni-elenco 410 trasferito', 'nuova /segnalazioni-elenco 401', 'nuova /accesso-invito 200 ok', 'nuova /segnalazioni-elenco 200 ok']), JSON.stringify(sequenza()));
    const v6 = await salvati();
    registro.controlla('salvati: origine nuova e chiave nuova nei due indirizzi',
      origine(v6.endpoint) === NUOVA && origine(v6.endpointElenco) === NUOVA && new URL(v6.endpoint).searchParams.get('code') === CHIAVI[1] && new URL(v6.endpointElenco).searchParams.get('code') === CHIAVI[1]);

    // --- 7 Tre letture insieme -------------------------------------------------------------
    registro.titolo('7 Tre letture insieme dopo il 410: tutte riescono');
    nuova.cambiaChiave(CHIAVI[0]);
    await rimetti();
    richieste.length = 0;
    const s7 = await t.pagina.evaluate(async () => {
      const s = await import('./core/storico-server.js');
      try {
        const r = await Promise.all([s.leggiInviiDalServer('bolle'), s.leggiInviiDalServer('foto'), s.leggiInviiDalServer('bolle')]);
        return r.map(x => x.righe.length);
      } catch (e) {
        return e.message;
      }
    });
    const v7 = await salvati();
    registro.controlla('[2, 0, 2]; vecchia 3, nuova 3; salvati sulla nuova',
      JSON.stringify(s7) === JSON.stringify([2, 0, 2]) && contaDi('vecchia') === 3 && contaDi('nuova') === 3 && origine(v7.endpointElenco) === NUOVA && origine(v7.endpoint) === NUOVA,
      JSON.stringify([s7, sequenza()]));

    // --- 9 Console ---------------------------------------------------------------------------
    registro.titolo('9 Una riga tecnica in console, senza indirizzi né segreti');
    const righe = t.console.filter(l => l.includes('Funzioni spostate'));
    registro.controlla('almeno una riga «Funzioni spostate…»', righe.length >= 1, String(righe.length));
    const vietati = [...CHIAVI, CODICE, 'nuova-collaudo-0700', vecchiaOrigine];
    registro.controlla('console senza chiavi, codice né indirizzi', t.console.every(l => vietati.every(s => !l.includes(s))), t.console.filter(l => vietati.some(s => l.includes(s))).slice(0, 2).join(' | '));

    // --- 10 Coerenza della chiave delle impostazioni ------------------------------------------
    registro.titolo('10 La chiave delle impostazioni è la stessa nei due file');
    const chiaveDi = (file, re) => (fs.readFileSync(path.join(__dirname, '..', file), 'utf8').match(re) || [])[1];
    const kRipresa = chiaveDi('core/ripresa.js', /const CHIAVE_SEGNALAZIONI = '([^']+)'/);
    const kImpostazioni = chiaveDi('modules/segnalazioni/impostazioni.js', /const CHIAVE = '([^']+)'/);
    registro.controlla('core/ripresa.js e modules/segnalazioni/impostazioni.js: llitalia.segnalazioni', Boolean(kRipresa) && kRipresa === kImpostazioni && kRipresa === 'llitalia.segnalazioni', `${kRipresa} · ${kImpostazioni}`);

    registro.titolo('11 Console');
    const errori = t.errori.filter(e => !/Failed to load resource|net::ERR/.test(e));
    registro.controlla('0 errori in console', errori.length === 0, errori.slice(0, 3).join(' | '));
    await t.contesto.close().catch(() => {});
  },
};
