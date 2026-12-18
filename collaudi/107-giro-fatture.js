// Collaudo 107 — Giro fatture e «Da pagare» (0.70.0). Decisioni di Francesco
// del 17/12/2026 22:1x: la decisione nasce nell'app e la registra il giro delle
// Fatture; autorizza solo chi supervisiona; la contabilità vede solo «Da pagare».
//
// Banco: creaBanco({ giroFatture: true }) con l'archivio finto del giro
// (funzioni/collaudi/archivio-giro-fatture-finto.js): 60 fatture INVENTATE su
// tre società, 9 autorizzate in automatico, 51 da fare. Mario Rossi autorizza,
// Anna Galli codifica, Paola Riva vede «Da pagare», Giorgio Bianchi niente.
//
// PREVISIONE, scritta prima di girarlo (sulla 0.68.0 manca tutto: rossi 1–6):
//   1  frasi e file: ogni esito della funzione ha la sua frase; i quattro file
//      del modulo sono nel precache; la notifica può aprire «#/da-pagare»;
//   2  Mario Rossi (PC): voci «Giro fatture» col numero 51 e «Da pagare» con 9;
//      51 righe da fare, la prima è 101/2026 (ferramenta), la copia leggibile
//      nella terza colonna;
//   3  il tasto A autorizza la 101/2026 (3 eventi: 2 codifiche confermate e
//      l'autorizzazione) e apre la 102/2026; N col motivo non autorizza la
//      102/2026 col motivo scritto; numeri: autorizzate 10, non autorizzate 1;
//   4  «Conferma in blocco» con tutte le proposte: 33 fatture, da fare 16;
//      «Chiudi il giro»: una richiesta ChiudiGiro, il pulsante si spegne;
//   5  Anna Galli (Lavora): la pagina si apre senza «Autorizza» né «Chiudi il
//      giro»; codifica la 106/2026 (senza proposta) per tutta la fattura: un
//      evento Codifica «Scritta» su NumeroLinea 0, nessuna decisione;
//   6  Paola Riva: niente voce «Giro fatture», «Da pagare» sì; registrato il
//      giro, 43 righe su 3 società con la sezione «Notifiche»; su
//      #/giro-fatture la frase del modulo spento; Giorgio Bianchi nessuna voce.
// Corretto dopo il primo giro (i due rossi erano del collaudo, non dell'app):
// il modulo spento lo dice la shell con la frase comune «Questo modulo non è
// attivo per te.» (come le Decisioni, collaudo 104), e le frasi di accesso
// stanno nell'elenco DA_ACCESSO.
const fs = require('fs');
const path = require('path');
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const PORTA = aiuto.PORTA_APP + 30; // +30 app, +31 funzioni
const RADICE = path.resolve(__dirname, '..');
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const attesa = ms => new Promise(r => setTimeout(r, ms));

module.exports = {
  nome: 'Giro fatture e «Da pagare»: codifica, autorizzazione, blocco, chiusura, contabilità (0.70.0)',

  async esegui({ browser, registro }) {
    registro.titolo('1 Frasi e file');
    const funzione = fs.readFileSync(path.join(RADICE, 'funzioni', 'src', 'giro-fatture.js'), 'utf8');
    const esiti = [...new Set([...funzione.matchAll(/esito: '([a-z_]+)'/g)].map(m => m[1]))].filter(x => x !== 'ok');
    const servizio = fs.readFileSync(path.join(RADICE, 'modules', 'giro-fatture', 'servizio.js'), 'utf8');
    const casiDb = ['dato_non_disponibile', 'lettura_negata', 'scrittura_negata', 'tabella_non_trovata', 'database_non_configurato', 'scrittura_rifiutata', 'occupato',
      'copia_assente', 'copia_non_trovata', 'copia_troppo_grande', 'copia_non_pdf', 'copia_accesso_negato', 'errore_copia'];
    // Le frasi dell'accesso arrivano dall'elenco comune DA_ACCESSO (FRASI_ACCESSO di core/accesso.js).
    const daAccesso = (/const DA_ACCESSO = \[([^\]]*)\]/.exec(servizio) || ['', ''])[1];
    const senza = [...esiti, ...casiDb].filter(c => !new RegExp(`(^|[^a-z_])${c}:`).test(servizio) && !daAccesso.includes(`'${c}'`));
    registro.controlla('ogni esito della funzione ha la sua frase', senza.length === 0 && esiti.length > 15, senza.length ? `senza frase: ${senza.join(', ')}` : `${esiti.length} esiti più ${casiDb.length} del database e della copia`);
    const sw = fs.readFileSync(path.join(RADICE, 'sw.js'), 'utf8');
    const file = ['index.js', 'da-pagare.js', 'servizio.js', 'giro-fatture.css'];
    const fuori = file.filter(f => !sw.includes(`'./modules/giro-fatture/${f}'`) || !fs.existsSync(path.join(RADICE, 'modules', 'giro-fatture', f)));
    registro.controlla('i quattro file del modulo ci sono e sono nel precache', fuori.length === 0, fuori.join(', '));
    const ammesso = new Function(`${/const URL_AMMESSO = [^\n]+/.exec(sw)[0]}; return URL_AMMESSO;`)();
    registro.controlla('la notifica può aprire #/da-pagare e non altro', ammesso.test('#/da-pagare') && !ammesso.test('#/da-pagare?x=1') && ammesso.test('#/segnalazioni/scheda?id=abcd1234'));
    registro.controlla('l\'API del giro non passa dalla cache', sw.includes("endsWith('/api/giro-fatture')"));

    // Il giro delle Fatture lo fa il collaudo (registra e chiude quando serve), non il banco.
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
    const base = banco.app.indirizzo;
    const aperti = [];
    try {
      const dispositivo = async nome => {
        const t = await aiuto.nuovoTelefono(browser, PC);
        aperti.push(t);
        await t.pagina.goto(`${base}/banco?persona=${encodeURIComponent(nome)}&tipo=pc`);
        await t.pagina.waitForURL(/index\.html/, { timeout: 20000 });
        await t.pagina.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
        return t;
      };
      const vai = async (t, hash, sel) => {
        await t.pagina.goto(`${base}/index.html${hash}`);
        if (sel) await t.pagina.waitForSelector(sel, { timeout: 20000 }).catch(() => {});
      };
      const numeroVoce = (t, id) => t.pagina.$eval(`#barra-moduli .voce-moduli[data-modulo="${id}"]`, e => e.innerText).catch(() => null);
      const numeroGiro = (t, id) => t.pagina.$eval(`[data-numero="${id}"] strong`, e => Number(e.textContent)).catch(() => null);
      const eventi = () => banco.archivioGiro.stato.decisioni;

      registro.titolo('2 Chi autorizza: la pagina');
      const M = await dispositivo('Mario Rossi');
      await vai(M, '#/home', '#barra-moduli');
      let voceGiro = '';
      for (let i = 0; i < 20 && !/51/.test(voceGiro || ''); i += 1) { await attesa(500); voceGiro = await numeroVoce(M, 'giro-fatture'); }
      const vocePagare = await numeroVoce(M, 'da-pagare');
      registro.controlla('voce «Giro fatture» col numero 51', /Giro fatture/.test(voceGiro || '') && /51/.test(voceGiro || ''), String(voceGiro));
      registro.controlla('voce «Da pagare» col numero 9', /Da pagare/.test(vocePagare || '') && /\b9\b/.test(vocePagare || ''), String(vocePagare));
      await vai(M, '#/giro-fatture', '.gf-riga');
      await M.pagina.waitForSelector('.gf-fattura', { timeout: 20000 }).catch(() => {});
      const righe = await M.pagina.$$eval('.gf-riga', x => x.length);
      registro.controlla('51 fatture da fare nell\'elenco', righe === 51, String(righe));
      const prima = await testo(M.pagina, '.gf-riga');
      registro.controlla('la prima in ordine di arrivo è la 101/2026', /101\/2026/.test(prima), prima.replace(/\n/g, ' · '));
      await M.pagina.waitForSelector('.gf-pdf-cornice', { timeout: 15000 }).catch(() => {});
      registro.controlla('la copia leggibile nella terza colonna', await M.pagina.$('[data-colonna="pdf"] .gf-pdf-cornice') !== null);

      registro.titolo('3 Tastiera: A e N');
      await M.pagina.click('.gf-testa', { position: { x: 5, y: 5 } }).catch(() => {});
      await M.pagina.keyboard.press('a');
      for (let i = 0; i < 20 && eventi().length < 3; i += 1) await attesa(250);
      const k101 = banco.archivioGiro.stato.coda[1].Chiave;
      const ev101 = eventi().filter(x => x.Chiave === k101);
      registro.controlla('A: 2 codifiche confermate e l\'autorizzazione della 101/2026',
        ev101.length === 3 && ev101.filter(x => x.Tipo === 'Codifica' && x.Origine === 'Confermata').length === 2 && ev101.some(x => x.Decisione === 'Autorizzata'),
        ev101.map(x => `${x.Tipo} ${x.NumeroLinea} ${x.Origine || x.Decisione}`).join('; '));
      await M.pagina.waitForFunction(() => /102\/2026/.test(document.querySelector('.gf-fattura h2')?.innerText || ''), null, { timeout: 10000 }).catch(() => {});
      registro.controlla('si apre la 102/2026', /102\/2026/.test(await testo(M.pagina, '.gf-fattura h2')), await testo(M.pagina, '.gf-fattura h2'));
      await M.pagina.waitForSelector('#gf-autorizza:not([disabled])', { timeout: 10000 }).catch(() => {});
      await M.pagina.click('.gf-testa', { position: { x: 5, y: 5 } }).catch(() => {});
      await M.pagina.keyboard.press('n');
      await M.pagina.waitForSelector('#gf-testo', { timeout: 5000 }).catch(() => {});
      await M.pagina.fill('#gf-testo', 'Prezzo non concordato').catch(() => {});
      await M.pagina.click('#gf-conferma-testo').catch(() => {});
      const k102 = banco.archivioGiro.stato.coda[2].Chiave;
      for (let i = 0; i < 20 && !eventi().some(x => x.Chiave === k102); i += 1) await attesa(250);
      const no = eventi().find(x => x.Chiave === k102 && x.Tipo === 'Autorizzazione');
      registro.controlla('N: la 102/2026 non autorizzata col motivo scritto', Boolean(no) && no.Decisione === 'NonAutorizzata' && no.Motivo === 'Prezzo non concordato', JSON.stringify(no && { d: no.Decisione, m: no.Motivo }));
      await attesa(800);
      registro.controlla('numeri: autorizzate 10, non autorizzate 1', await numeroGiro(M, 'autorizzate') === 10 && await numeroGiro(M, 'non-autorizzate') === 1,
        `${await numeroGiro(M, 'autorizzate')} e ${await numeroGiro(M, 'non-autorizzate')}`);

      registro.titolo('4 Conferma in blocco e chiusura');
      await M.pagina.click('#gf-blocco').catch(() => {});
      await M.pagina.waitForSelector('#gf-conferma-blocco', { timeout: 5000 }).catch(() => {});
      const scelte = await M.pagina.$$eval('.gf-in-blocco:checked', x => x.length).catch(() => 0);
      await M.pagina.click('#gf-conferma-blocco').catch(() => {});
      await M.pagina.waitForFunction(() => Number(document.querySelector('[data-numero="da-fare"] strong')?.textContent) === 16, null, { timeout: 15000 }).catch(() => {});
      for (let i = 0; i < 20 && eventi().filter(x => x.Tipo === 'Autorizzazione').length < 35; i += 1) await attesa(250);
      const autorizzate = eventi().filter(x => x.Tipo === 'Autorizzazione' && x.Decisione === 'Autorizzata').length;
      registro.controlla('in blocco 33 fatture, da fare 16', scelte === 33 && autorizzate === 34 && await numeroGiro(M, 'da-fare') === 16, `scelte ${scelte}, autorizzate sul banco ${autorizzate}, da fare ${await numeroGiro(M, 'da-fare')}`);
      await M.pagina.click('#gf-chiudi').catch(() => {});
      await M.pagina.waitForSelector('#gf-conferma-chiudi', { timeout: 5000 }).catch(() => {});
      const riepilogo = await M.pagina.$$eval('.gf-riepilogo tbody tr', x => x.length).catch(() => 0);
      await M.pagina.click('#gf-conferma-chiudi').catch(() => {});
      for (let i = 0; i < 20 && !banco.archivioGiro.stato.richieste.length; i += 1) await attesa(250);
      const richieste = banco.archivioGiro.stato.richieste.filter(r => r.Tipo === 'ChiudiGiro');
      await M.pagina.waitForSelector('#gf-chiudi[disabled]', { timeout: 5000 }).catch(() => {});
      registro.controlla('chiusura: riepilogo di 3 società, una richiesta, pulsante spento',
        riepilogo === 3 && richieste.length === 1 && await M.pagina.$('#gf-chiudi[disabled]') !== null, `${riepilogo} società, ${richieste.length} richieste`);

      registro.titolo('5 Chi codifica');
      const A = await dispositivo('Anna Galli');
      await vai(A, '#/giro-fatture', '.gf-riga');
      // Il giro è ancora aperto: la chiusura chiesta la fa il giro delle Fatture, qui nessuno.
      const k106 = banco.archivioGiro.stato.coda[6].Chiave;
      await A.pagina.click(`.gf-riga[data-chiave="${k106.replace(/"/g, '\\"')}"]`).catch(() => {});
      await A.pagina.waitForSelector('.gf-codifica-tutta [data-campo="fase"]', { timeout: 10000 }).catch(() => {});
      registro.controlla('niente «Autorizza» né «Chiudi il giro»', await A.pagina.$('#gf-autorizza') === null && await A.pagina.$('#gf-chiudi') === null);
      const lav = await A.pagina.evaluate(async () => (await import('./modules/giro-fatture/servizio.js')).chiama('scelte')).then(s => s.lavorazioni[0]).catch(() => null);
      const campo = n => `.gf-codifica-tutta [data-campo="${n}"]`;
      await A.pagina.fill(campo('commessa'), 'CED').catch(() => {});
      await A.pagina.dispatchEvent(campo('commessa'), 'change').catch(() => {});
      await A.pagina.selectOption(campo('fase'), lav.fase).catch(() => {});
      await A.pagina.selectOption(campo('attivita'), lav.attivita).catch(() => {});
      await A.pagina.selectOption(campo('lavorazione'), lav.codice).catch(() => {});
      await A.pagina.click('#gf-salva').catch(() => {});
      for (let i = 0; i < 20 && !eventi().some(x => x.Chiave === k106); i += 1) await attesa(250);
      const ev106 = eventi().filter(x => x.Chiave === k106);
      registro.controlla('la 106/2026 codificata «Scritta» su tutta la fattura, nessuna decisione',
        ev106.length === 1 && ev106[0].Tipo === 'Codifica' && ev106[0].NumeroLinea === 0 && ev106[0].Origine === 'Scritta' && ev106[0].Commessa === 'CED',
        ev106.map(x => `${x.Tipo} ${x.NumeroLinea} ${x.Origine} ${x.Commessa}`).join('; '));

      registro.titolo('6 La contabilità');
      banco.archivioGiro.registra();
      const P = await dispositivo('Paola Riva');
      await vai(P, '#/home', '#barra-moduli');
      await attesa(2500);
      await vai(P, '#/home', '#barra-moduli');
      registro.controlla('niente voce «Giro fatture», «Da pagare» sì', await numeroVoce(P, 'giro-fatture') === null && /Da pagare/.test(await numeroVoce(P, 'da-pagare') || ''));
      await vai(P, '#/da-pagare', '.dp-elenco');
      const dp = await P.pagina.$$eval('.dp-elenco tbody tr', x => x.length).catch(() => 0);
      const tessere = await P.pagina.$$eval('.dp-tessera', x => x.length).catch(() => 0);
      registro.controlla('43 fatture da pagare, 3 società più «Tutte»', dp === 43 && tessere === 4, `${dp} righe, ${tessere} tessere`);
      registro.controlla('la sezione «Notifiche» c\'è', await P.pagina.$('#segn-notifiche') !== null);
      await vai(P, '#/giro-fatture', '.avviso');
      await attesa(800);
      const spento = await testo(P.pagina, '#vista');
      registro.controlla('su #/giro-fatture la frase del modulo spento', /Questo modulo non è attivo per te\./.test(spento), spento.slice(0, 160));
      const G = await dispositivo('Giorgio Bianchi');
      await vai(G, '#/home');
      await attesa(1500);
      const vociG = await G.pagina.$$eval('[data-modulo="giro-fatture"], [data-modulo="da-pagare"], a[href="#/giro-fatture"], a[href="#/da-pagare"]', x => x.length).catch(() => 0);
      registro.controlla('Giorgio Bianchi: nessuna voce dei due moduli', vociG === 0, String(vociG));
    } finally {
      for (const t of aperti) await t.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
