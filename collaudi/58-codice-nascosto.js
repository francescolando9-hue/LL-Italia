// Collaudo 58 — C19: frase per caso, codice nascosto (0.62.0).
//
// Decisione di Francesco del 09/12/2026, poco dopo mezzanotte («Frase per
// caso, codice nascosto»): a video la frase del caso, mai una frase unica per
// cause diverse; il codice tecnico non va a video ma nell'attributo `title` e
// in console. Dati inventati.
//
// PREVISIONE, scritta prima di girarlo (sul codice di prima falliscono tutti i
// casi «nessun codice»: le frasi portavano « (caso, HTTP n)»):
//  - accesso, gestionale, Stato fatture, Magazzino, scadenza del to do,
//    notifiche, «Annulla», HEIC, foto dal server: la frase senza parentesi né
//    «HTTP»; `tecnicoDi(frase)` restituisce il codice;
//  - gestionale, elenco che non si legge per un guasto (G9, 502
//    `lista_non_raggiungibile`): «Elenco non aggiornato. Riprova tra poco.» con
//    «Riprova»; un caso con frase propria (token_non_valido) la tiene;
//  - Segnalazioni, elenco con il server che risponde 502: a video «Elenco non
//    aggiornato. Riprova tra poco.», senza «Errore del server» né «502»; il
//    codice nel `title` di quella riga e in console;
//  - nessun errore in console.
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0620';
// Un codice a video: un caso col trattino basso, «HTTP» con lo stato, o fra
// parentesi un caso di una parola sola com'era per i motivi HEIC («(decodifica»).
const CODICE = /\b[a-z]+_[a-z_]+\b|HTTP\s*\d{3}|\((?:HTTP|decodifica|libreria|avvio|lettura|troppo-grande)\b/;

module.exports = {
  nome: 'C19: frase per caso a video, codice nel title e in console (0.62.0)',

  async esegui({ browser, app, flow, registro }) {
    const t = await nuovoTelefono(browser);
    const p = t.pagina;
    const informazioni = [];
    p.on('console', m => { if (m.type() === 'info') informazioni.push(m.text()); });
    await p.goto(app.indirizzo + '/index.html');
    await p.evaluate(segn => {
      localStorage.clear();
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Paolo Sanzarello' }));
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
    }, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN });
    await p.reload();
    await p.waitForSelector('#vista > *', { state: 'attached' });

    registro.titolo('Le frasi dei messaggi d\'errore: niente codice a video, il codice da tecnicoDi');
    const frasi = await p.evaluate(async () => {
      const tec = await import('./core/tecnico.js');
      const accesso = await import('./core/accesso.js');
      const gestione = await import('./core/gestione.js');
      const sf = await import('./modules/stato-fatture/servizio.js');
      const mag = await import('./modules/magazzino/servizio.js');
      const ann = await import('./modules/segnalazioni/annulla.js');
      const heic = await import('./core/heic.js');
      const vista = await import('./core/foto-vista.js');
      const caso = (nome, frase) => ({ nome, frase: String(frase), tecnico: tec.tecnicoDi(String(frase)) });
      const cella = document.createElement('div');
      cella.innerHTML = vista.cellaMiniatura({ errore: 'errore_server', motivo: 'HTTP 503, errore_lista' });
      const span = cella.firstElementChild;
      return [
        caso('accesso', accesso.fraseAccesso({ caso: 'errore_identita', stato: 500 })),
        caso('gestionale, salvataggio', gestione.fraseGestione({ caso: 'errore_gestione', stato: 500 })),
        caso('Stato fatture', sf.fraseDi({ caso: 'errore_lista', stato: 502 })),
        caso('Magazzino', mag.fraseDi({ caso: 'errore_lista', stato: 502, lista: 'ordini' })),
        caso('Annulla', ann.FRASI_ANNULLA.errore({ motivo: 'QuotaExceededError' })),
        caso('HEIC', new heic.ErroreHeic('decodifica', 'formato sconosciuto').message),
        { nome: 'foto dal server', frase: span ? (await import('./core/foto-server.js')).FRASI_FOTO[span.dataset.caso] : '', tecnico: span ? span.getAttribute('title') || '' : '' },
      ];
    });
    for (const f of frasi) {
      registro.controlla(`${f.nome}: la frase senza codice, il codice a parte`, f.frase && !CODICE.test(f.frase) && Boolean(f.tecnico), `«${f.frase}» · title «${f.tecnico}»`);
    }
    // Revisore 0.62.0, bloccante 2: il to do con 500 dice la frase del 5xx, il resto nel tecnico.
    const todo = await p.evaluate(async () => {
      const inv = await import('./modules/segnalazioni/invio.js');
      const tec = await import('./core/tecnico.js');
      const f = inv.fraseRispostaNonOk(500, 'errore_scrittura_task');
      const g = inv.fraseRispostaNonOk(400, 'errore_scrittura_taskrif');
      return { f, tf: tec.tecnicoDi(f), g };
    });
    registro.controlla('to do con 500: «Il servizio non risponde: riparte da sola.», la riga del to do nel tecnico',
      todo.f === 'Il servizio non risponde: riparte da sola.' && /errore_scrittura_task/.test(todo.tf) && /500/.test(todo.tf), JSON.stringify(todo));
    registro.controlla('to do con 400: «Non accettata: avvisa Francesco.»', todo.g === 'Non accettata: avvisa Francesco.', todo.g);
    // Designer, 09/12 11:00: nella miniatura in errore solo il segno «!»; la
    // frase una volta sola sopra l'elenco, con «Riprova»; due foto su tre che
    // mancano: un avviso solo e due segni.
    const mini = await p.evaluate(async () => {
      const vista = await import('./core/foto-vista.js');
      const ul = document.createElement('ul');
      const box = document.createElement('div');
      box.append(ul);
      document.body.append(box);
      ul.innerHTML = [
        vista.cellaMiniatura({ nome: 'a', errore: 'errore_server', motivo: 'HTTP 502' }, 1),
        vista.cellaMiniatura({ nome: 'b', src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }, 2),
        vista.cellaMiniatura({ nome: 'c', errore: 'errore_server', motivo: 'HTTP 502' }, 3),
      ].map(c => `<li>${c}</li>`).join('');
      vista.avvisaFotoNonCaricate(ul, { foto: 'cantiere', commessa: 'MNG' });
      vista.avvisaFotoNonCaricate(ul, { foto: 'cantiere', commessa: 'MNG' });
      const celle = [...ul.querySelectorAll('.segn-mini-errore')];
      const avvisi = [...box.querySelectorAll('.segn-foto-avviso')];
      const r = {
        testiCelle: celle.map(c => c.textContent.trim()), segni: celle.filter(c => c.querySelector('svg')).length,
        avvisi: avvisi.length, frase: avvisi[0] ? avvisi[0].querySelector('span').textContent : '',
        riprova: avvisi[0] ? avvisi[0].querySelectorAll('button').length : 0,
      };
      box.remove();
      return r;
    });
    registro.controlla('miniatura in errore: niente testo, solo il segno; un avviso solo sopra l\'elenco con «Riprova»',
      mini.testiCelle.length === 2 && mini.testiCelle.every(t => t === '') && mini.segni === 2 && mini.avvisi === 1
      && mini.frase === '2 foto non si sono caricate per un errore del servizio. Riprova tra poco.' && mini.riprova === 1, JSON.stringify(mini));
    // Designer 11:20: quante ne mancano («1 foto non si è caricata…»); «Le foto…» solo se non ne arriva nessuna.
    // Revisione 2, D1: «Riprova» solo per i casi che si riprovano (non con «chiedi a Francesco»).
    const conti = await p.evaluate(async () => {
      const vista = await import('./core/foto-vista.js');
      const prova = celle => {
        const box = document.createElement('div'); const ul = document.createElement('ul'); box.append(ul); document.body.append(box);
        ul.innerHTML = celle.map((c, i) => `<li>${c.ok ? vista.cellaMiniatura({ nome: `n${i}`, src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }, i + 1) : vista.cellaMiniatura({ nome: `n${i}`, errore: c.caso }, i + 1)}</li>`).join('');
        vista.avvisaFotoNonCaricate(ul, { foto: 'cantiere', commessa: 'MNG' });
        const a = box.querySelector('.segn-foto-avviso');
        const r = { frase: a ? a.querySelector('span').textContent : '', riprova: a ? a.querySelectorAll('button').length : 0 };
        box.remove();
        return r;
      };
      return {
        una: prova([{ ok: true }, { caso: 'errore_server' }]),
        tutte: prova([{ caso: 'errore_server' }, { caso: 'errore_server' }]),
        token: prova([{ caso: 'token_non_valido' }]),
      };
    });
    registro.controlla('una sola che manca: «1 foto non si è caricata per un errore del servizio. Riprova tra poco.»', conti.una.frase === '1 foto non si è caricata per un errore del servizio. Riprova tra poco.' && conti.una.riprova === 1, JSON.stringify(conti.una));
    registro.controlla('nessuna arrivata: «Le foto non si sono caricate…»', conti.tutte.frase === 'Le foto non si sono caricate per un errore del servizio. Riprova tra poco.', JSON.stringify(conti.tutte));
    registro.controlla('«chiedi a Francesco» (token_non_valido): niente «Riprova»', conti.token.riprova === 0 && /chiedi a Francesco/.test(conti.token.frase), JSON.stringify(conti.token));
    // Collaudo mobile 0.62.0: niente «server» nell'aiuto delle impostazioni di Bolle.
    const impBolle = await (await fetch(`${app.indirizzo}/modules/bolle/vista-impostazioni.js`)).text();
    registro.controlla('impostazioni di Bolle: l\'aiuto delle foto da conservare senza «server»', !/confermate dal server/.test(impBolle), '');
    // Revisore 0.62.0, bloccante 3: «ad» anche in «Già girata».
    const giaGirata = await p.evaluate(async () => (await import('./modules/stato-fatture/servizio.js')).fraseCorta({ caso: 'gia_girata', persona: 'Andrea Inventato', giratoIl: '2026-12-01' }));
    registro.controlla('«Già girata ad Andrea Inventato il 01/12/2026.»', String(giaGirata).startsWith('Già girata ad Andrea Inventato il 01/12/2026'), String(giaGirata));

    registro.titolo('Gestionale, elenco che non si legge (G9)');
    const g9 = await p.evaluate(async () => {
      const g = await import('./core/gestione.js');
      const tec = await import('./core/tecnico.js');
      const guasto = g.fraseElencoGestione({ caso: 'lista_non_raggiungibile', stato: 502 });
      const proprio = g.fraseElencoGestione({ caso: 'token_non_valido', stato: 401 });
      return { guasto, tecnico: tec.tecnicoDi(guasto.frase), proprio };
    });
    registro.controlla('502 lista_non_raggiungibile: «Elenco non aggiornato. Riprova tra poco.», con «Riprova», codice a parte',
      g9.guasto.guasto && g9.guasto.frase === 'Elenco non aggiornato. Riprova tra poco.' && /lista_non_raggiungibile/.test(g9.tecnico) && /502/.test(g9.tecnico), JSON.stringify(g9.guasto) + ' · ' + g9.tecnico);
    registro.controlla('un caso con la sua frase (token_non_valido) la tiene, senza codice', !g9.proprio.guasto && g9.proprio.frase && g9.proprio.frase !== 'Elenco non aggiornato. Riprova tra poco.' && !CODICE.test(g9.proprio.frase), JSON.stringify(g9.proprio));

    registro.titolo('Segnalazioni, elenco col server che risponde 502');
    await p.addInitScript(() => {
      const vero = window.fetch.bind(window);
      window.fetch = (url, opz) => (String(url).includes('segnalazioni-elenco')
        ? Promise.resolve(new Response(JSON.stringify({ esito: 'errore_lista' }), { status: 502, headers: { 'Content-Type': 'application/json' } }))
        : vero(url, opz));
    });
    await p.goto(app.indirizzo + '/index.html#/segnalazioni');
    await p.reload();
    await p.waitForSelector('#segn-lettura', { timeout: 15000 }).catch(() => {});
    await p.waitForFunction(() => /Elenco|Errore|riletto/.test((document.querySelector('#segn-lettura') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(300);
    const segn = await p.evaluate(() => {
      const a = document.querySelector('#segn-lettura');
      return a ? { testo: a.textContent.trim(), title: a.getAttribute('title') || '' } : null;
    });
    registro.controlla('a video «Elenco non aggiornato. Riprova tra poco.», senza «Errore del server» né «502»',
      Boolean(segn) && segn.testo.includes('Elenco non aggiornato. Riprova tra poco.') && !/Errore del server|502/.test(segn.testo), JSON.stringify(segn));
    registro.controlla('il codice nel title della riga', Boolean(segn) && /502/.test(segn.title), JSON.stringify(segn));
    registro.controlla('e in console', informazioni.some(m => m.includes('Elenco non aggiornato') && m.includes('502')), informazioni.slice(-3).join(' | '));
    // Punto 16 (Designer, 09/12 10:09): una frase sola. Mai letto: la frase
    // senza ora; letto alle HH:MM: «Elenco non aggiornato: è quello delle HH:MM.»
    registro.controlla('16: mai letto, una frase sola: «Elenco non aggiornato. Riprova tra poco.»',
      Boolean(segn) && segn.testo === 'Elenco non aggiornato. Riprova tra poco.', JSON.stringify(segn));
    const ora = await p.evaluate(async () => {
      const imp = await import('./modules/segnalazioni/impostazioni.js');
      const d = new Date(); d.setHours(7, 5, 0, 0);
      imp.salvaElenco([], d.getTime());
      return '07:05';
    });
    await p.reload();
    await p.waitForFunction(() => /non aggiornato/.test((document.querySelector('#segn-lettura') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
    const segn2 = await p.evaluate(() => (document.querySelector('#segn-lettura') || {}).textContent || '');
    registro.controlla(`16: letto alle ${ora}, «Elenco non aggiornato: è quello delle ${ora}. Riprova tra poco.», senza «aggiornato alle»`,
      segn2.trim() === `Elenco non aggiornato: è quello delle ${ora}. Riprova tra poco.`, segn2);
    // Revisione 2, B1: senza risposta (rete, DNS) la stessa frase, non «non riletto: Failed to fetch».
    await p.addInitScript(() => {
      const prima = window.fetch.bind(window);
      window.fetch = (url, opz) => (String(url).includes('segnalazioni-elenco') ? Promise.reject(new TypeError('Failed to fetch')) : prima(url, opz));
    });
    await p.reload();
    await p.waitForFunction(() => /non aggiornato|non riletto/.test((document.querySelector('#segn-lettura') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
    const segn3 = await p.evaluate(() => { const a = document.querySelector('#segn-lettura'); return a ? { testo: a.textContent.trim(), title: a.getAttribute('title') || '' } : {}; });
    registro.controlla('B1: nessuna risposta: «Elenco non aggiornato: è quello delle 07:05. Riprova tra poco.», il motivo nel title',
      segn3.testo === 'Elenco non aggiornato: è quello delle 07:05. Riprova tra poco.' && /Failed to fetch/.test(segn3.title), JSON.stringify(segn3));
    // Revisione 2, D3–D6, sul sorgente servito.
    const sorg = await p.evaluate(async () => Object.fromEntries(await Promise.all(['modules/segnalazioni/invio.js', 'modules/segnalazioni/index.js', 'modules/segnalazioni/da-pc.js', 'core/foto-vista.js'].map(async f => [f, await (await fetch(`./${f}`)).text()]))));
    const aVideo = t => t.split('\n').filter(r => !/^\s*\/\//.test(r)).join('\n');
    registro.controlla('D3: «nessuna risposta» con la sua frase (A2), non quella del 5xx', /FRASI_RIGA\.nessunaRisposta\(\)/.test(sorg['modules/segnalazioni/invio.js']), '');
    registro.controlla('D4: niente «Riprova» accanto a «Non accettata: avvisa Francesco.»', /FRASE_NON_ACCETTATA/.test(sorg['modules/segnalazioni/index.js']), '');
    registro.controlla('D5: niente «senza anteprima» nella riga sotto le foto (lo dice l\'avviso)', !/senza anteprima/.test(aVideo(sorg['modules/segnalazioni/index.js'])), '');
    registro.controlla('D6: niente «server» nei testi a video di Segnalazioni e foto',
      !['modules/segnalazioni/index.js', 'modules/segnalazioni/da-pc.js', 'core/foto-vista.js'].some(f => /(dal|sul|Sul) server/.test(aVideo(sorg[f]).replace(/\/\/[^\n]*/g, ''))), '');
    registro.controlla('R1: da PC niente «Si apre qui, accanto all\'elenco.»', !sorg['modules/segnalazioni/da-pc.js'].includes('Si apre qui, accanto'), '');
    // Punto 6 del revisore: ogni frase comune scritta in un posto solo.
    const copie = await p.evaluate(async () => {
      const file = ['core/tecnico.js', 'core/gestione.js', 'core/riga-errore.js', 'modules/segnalazioni/invio.js', 'modules/segnalazioni/index.js', 'modules/magazzino/servizio.js', 'modules/stato-fatture/servizio.js'];
      const testi = await Promise.all(file.map(async f => [f, await (await fetch(`./${f}`)).text()]));
      const frasi = ['Elenco non aggiornato. Riprova tra poco.', 'Il servizio non risponde: riparte da sola.', 'Non accettata: avvisa Francesco.'];
      return frasi.map(fr => [fr, testi.filter(([, t]) => t.split('\n').some(r => r.includes(`'${fr}'`) && !/^\s*\/\//.test(r))).map(([f]) => f)]);
    });
    for (const [fr, dove] of copie) registro.controlla(`6: «${fr}» scritta in un file solo`, dove.length === 1, dove.join(', '));
    const sorgPc = await p.evaluate(async () => (await (await fetch('./modules/segnalazioni/da-pc.js')).text()));
    // Dalla 0.63.1 (S4) «Non accettati · N» è una riga che si apre, non più un titolo h2.
    registro.controlla('5: da PC i passi respinti sotto «Non accettati»', /class="segn-rifiutati-titolo">\$\{esterno\(\) \? 'Non inviati' : 'Non accettati'\} · /.test(sorgPc) && !sorgPc.includes('Non registrati'), '');

    registro.titolo('Console');
    registro.controllaConsole(t.errori);
    await t.contesto.close();
  },
};
