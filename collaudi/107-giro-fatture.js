// Collaudo 107 — Giro fatture e «Da pagare» (0.71.0). Decisioni di Francesco
// del 17/12/2026 22:1x: la decisione nasce nell'app e la registra il giro delle
// Fatture; autorizza solo chi supervisiona; la contabilità vede solo «Da pagare».
//
// Banco: creaBanco({ giroFatture: true }) con l'archivio finto del giro
// (funzioni/collaudi/archivio-giro-fatture-finto.js): 60 fatture INVENTATE su
// tre società. Mario Rossi autorizza, Anna Galli codifica, Paola Riva vede
// «Da pagare», Giorgio Bianchi niente.
//
// DALLA 0.73.0 (Francesco, 22/12/2026) il giro si lavora in due conferme separate: prima la
// codifica, poi l'autorizzazione; una codifica data nell'app si autorizza solo dopo che il giro
// l'ha registrata, e fino ad allora la fattura «aspetta il giro». PREVISIONE della 0.73.0, scritta
// prima di girarlo; dove è diversa da quella sotto, vale questa:
//   2  55 da fare (38 da codificare e 17 da autorizzare); la prima è la 102/2026, la prima
//      dell'elenco «Codifica proposta»;
//   3  C sulla 102/2026: 3 codifiche confermate e nessuna autorizzazione, numerino 54, con
//      «Annulla» torna 55; si apre la 105/2026; riaperta la 102/2026 «Autorizza» è spento, il
//      tasto A non manda niente e la funzione risponde codifica_non_registrata; A sulla 101/2026
//      (già codificata): un evento solo, si apre la 103/2026; N la 103/2026; autorizzate 6 (erano 5),
//      non autorizzate 1;
//   4  tre blocchi: 24 codifiche, 12 pronte e 2 già codificate (queste partono spente); restano 13 da
//      codificare e 1 da autorizzare, 21 aspettano il giro, 24 autorizzate, 1 non autorizzata;
//   6  registrato il giro, 24 da pagare (erano 43: le 19 di differenza sono le codifiche confermate che
//      prima si autorizzavano insieme e ora aspettano);
//   8  dopo il giro nessuna aspetta più, 23 da autorizzare (1, le 21 e la 106/2026 di Anna): la 102/2026
//      si autorizza con A, un evento solo, la codifica non si rimanda.
//
// AGGIORNATO il 23/12/2026 (Francesco, alla domanda se togliere l'attesa del giro fra codifica e
// autorizzazione: «Sì, toglila»). PREVISIONE, scritta prima di girarlo; dove è diversa, vale questa:
//   3  C sulla 102/2026: 37 da codificare e 18 da autorizzare, il numerino resta 55; con «Annulla»
//      38 e 17; riaperta, «Autorizza» è acceso con la nota «In registrazione»; A manda un evento solo,
//      il quarto della 102/2026; autorizzate 7, non autorizzate 1;
//   4  24 codifiche, poi 32 pronte (le 12 di prima e le 20 appena codificate) tutte accese, e 2 già
//      codificate; restano 13 da codificare e 1 da autorizzare; 45 autorizzate, 1 non autorizzata;
//   6  registrato il giro, 45 da pagare;
//   7  al telefono niente numero di chi aspetta il giro;
//   8  2 da autorizzare: la 106/2026 di Anna e quella rimasta; la 106/2026 si autorizza con un evento.
//
// Previsioni delle versioni di prima:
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
//   7  correzioni del Designer (ritorno del 18/12/2026 09:04), sul ramo 0.71.0
//      prima rosse tutte: etichette Commessa/Fase/Attività/Lavorazione, la
//      commessa è un menù, niente codici fra parentesi nelle lavorazioni,
//      campi su due righe con lo stile dell'app (bordo 2 px, anche «Mostra» e
//      il motivo); la barra delle scelte fissa in fondo, su una riga; dopo A la
//      riga «Autorizzata: …, 101/2026.» con «Annulla», che la riporta da fare
//      senza mandare niente; col motivo aperto solo «Non autorizzare» e
//      «Annulla»; importi col punto delle migliaia; conferma in blocco con la
//      barra fissa, caselle da 24, totale per gruppo e «Conferma in blocco»
//      spento in testa; «Da pagare»: «43 fatture» in «Tutte» e «—» senza PDF;
//      al telefono il giro è un riepilogo con «Il giro si fa da PC: qui vedi a
//      che punto è.» e «Da pagare» una scheda per fattura col PDF alto 56;
//   8  condizioni del sì del Designer e decisione del Responsabile (18/12/2026
//      09:22): il numerino «Giro fatture» passa a 50 insieme al riepilogo dopo
//      A e torna a 51 con «Annulla»; un codice a mano fuori elenco («ZZZ9»)
//      dice «Commessa non trovata: controlla il codice.» e non salva; la
//      scelta in attesa parte subito cambiando pagina e chiudendo la pagina.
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
// Un importo a quattro o più cifre senza il punto delle migliaia (es. «2002,02 €»).
const SENZA_MIGLIAIA = /(^|[^\d.])\d{4,},\d{2}\s?€/m;
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const bordo = (p, sel) => p.$eval(sel, x => getComputedStyle(x).borderTopWidth).catch(() => '');
const posizione = (p, sel) => p.$eval(sel, x => getComputedStyle(x).position).catch(() => '');

module.exports = {
  nome: 'Giro fatture e «Da pagare»: codifica, autorizzazione, blocco, chiusura, contabilità (0.71.0)',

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
      const dispositivo = async (nome, telefono = false) => {
        const t = await aiuto.nuovoTelefono(browser, telefono ? TELEFONO : PC);
        aperti.push(t);
        await t.pagina.goto(`${base}/banco?persona=${encodeURIComponent(nome)}${telefono ? '' : '&tipo=pc'}`);
        await t.pagina.waitForURL(/index\.html/, { timeout: 20000 });
        await t.pagina.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
        return t;
      };
      const vai = async (t, hash, sel) => {
        await t.pagina.goto(`${base}/index.html${hash}`);
        if (sel) await t.pagina.waitForSelector(sel, { timeout: 20000 }).catch(() => {});
      };
      const numeroVoce = (t, id) => t.pagina.$eval(`#barra-moduli .voce-moduli[data-modulo="${id}"]`, e => e.innerText).catch(() => null);
      // Dal 30/12/2026 uno zero non si scrive: una voce che c'è di solito e manca, coi numeri a video, vale zero.
      const VOCI = ['da-codificare', 'da-autorizzare', 'autorizzate', 'non-autorizzate', 'rinviate', 'in-registrazione'];
      const numeroGiro = (t, id) => t.pagina.evaluate(([k, voci]) => { const x = document.querySelector(`[data-numero="${k}"] strong`); return x ? Number(x.textContent) : document.querySelector('.gf-numeri') && voci.includes(k) ? 0 : null; }, [id, VOCI]).catch(() => null);
      const eventi = () => banco.archivioGiro.stato.decisioni;
      // Dalla 0.73.0 «Da fare» non c'è più: è Da codificare + Da autorizzare (Designer, n. 53).
      const daFareGiro = async t => (await numeroGiro(t, 'da-codificare')) + (await numeroGiro(t, 'da-autorizzare'));
      const chiaveDi = numero => banco.archivioGiro.stato.coda.find(c => c.Numero === numero).Chiave;
      const apriFattura = async (t, k) => {
        await aiuto.riapriElenco(t.pagina);
        await t.pagina.click(`.gf-riga[data-chiave="${k.replace(/"/g, '\\"')}"]`).catch(() => {});
        await t.pagina.waitForFunction(kk => document.querySelector('.gf-fattura')?.dataset.chiave === kk, k, { timeout: 10000 }).catch(() => {});
        await t.pagina.click('.gf-testa', { position: { x: 5, y: 5 } }).catch(() => {});
      };

      registro.titolo('2 Chi autorizza: la pagina');
      const M = await dispositivo('Mario Rossi');
      await vai(M, '#/home', '#barra-moduli');
      let voceGiro = '';
      for (let i = 0; i < 20 && !/55/.test(voceGiro || ''); i += 1) { await attesa(500); voceGiro = await numeroVoce(M, 'giro-fatture'); }
      const vocePagare = await numeroVoce(M, 'da-pagare');
      registro.controlla('voce «Giro fatture» col numero 55', /Giro\s+fatture/.test(voceGiro || '') && /55/.test(voceGiro || ''), String(voceGiro));
      registro.controlla('voce «Da pagare» col numero 9', /Da pagare/.test(vocePagare || '') && /\b9\b/.test(vocePagare || ''), String(vocePagare));
      await vai(M, '#/giro-fatture', '.gf-riga');
      await M.pagina.waitForSelector('.gf-fattura', { timeout: 20000 }).catch(() => {});
      const righe = await M.pagina.$$eval('.gf-riga', x => x.length);
      registro.controlla('55 fatture da fare nell\'elenco: 38 da codificare e 17 da autorizzare', righe === 55 && await numeroGiro(M, 'da-codificare') === 38 && await numeroGiro(M, 'da-autorizzare') === 17, String(righe));
      // Dal 30/12/2026 il numero sta nel suggerimento della riga, e nella scheda sotto il fornitore.
      const prima = await M.pagina.$eval('.gf-riga', x => `${x.dataset.numeroFattura} ${x.dataset.stato}`).catch(() => '');
      registro.controlla('la prima è la 102/2026, la prima con la codifica proposta', prima === '102/2026 da-codificare', prima);
      await M.pagina.waitForSelector('.gf-pdf-cornice', { timeout: 15000 }).catch(() => {});
      registro.controlla('la copia leggibile nella terza colonna', await M.pagina.$('[data-colonna="pdf"] .gf-pdf-cornice') !== null);
      // Fattura piena (Francesco, 21/12/2026): senza la colonna delle miniature e adattata alla larghezza.
      const srcPdf = await M.pagina.$eval('[data-colonna="pdf"] .gf-pdf-cornice', x => x.getAttribute('src')).catch(() => '');
      registro.controlla('la fattura piena: senza miniature, a tutta larghezza (#navpanes=0&view=FitH)', srcPdf.endsWith('#navpanes=0&view=FitH'), srcPdf.replace(/^blob:[^#]*/, 'blob:…'));

      registro.titolo('2b Correzioni del Designer: la scheda');
      const etichette = await M.pagina.$$eval('.gf-fattura .gf-etichetta', x => x.map(y => y.textContent.trim())).catch(() => []);
      registro.controlla('etichette Commessa, Fase, Attività, Lavorazione', ['Commessa', 'Fase', 'Attività', 'Lavorazione'].every(x => etichette.map(y => y.replace(/ · proposta$/, '')).includes(x)), etichette.join(', '));
      registro.controlla('la commessa è un menù', await M.pagina.$eval('.gf-fattura [data-campo="commessa"]', x => x.tagName).catch(() => '') === 'SELECT');
      const codici = await M.pagina.$$eval('.gf-fattura select option', x => x.map(y => y.textContent).filter(s => /\([A-Z]{2,}\d+\)/.test(s))).catch(() => ['?']);
      registro.controlla('nessun codice fra parentesi nelle lavorazioni', codici.length === 0, codici.slice(0, 3).join(', '));
      const righeCampi = await M.pagina.$eval('.gf-fattura .gf-codifica', x => ['commessa', 'fase', 'attivita', 'lavorazione'].map(c => Math.round(x.querySelector(`[data-campo="${c}"]`).getBoundingClientRect().top))).catch(() => []);
      registro.controlla('campi su due righe: commessa e fase sopra, attività e lavorazione sotto',
        righeCampi.length === 4 && righeCampi[0] === righeCampi[1] && righeCampi[2] === righeCampi[3] && righeCampi[2] > righeCampi[0], righeCampi.join(' '));
      registro.controlla('campi e «Mostra» con lo stile dell\'app (bordo 2 px)', await bordo(M.pagina, '.gf-fattura [data-campo="fase"]') === '2px' && await bordo(M.pagina, '#gf-filtro') === '2px',
        `${await bordo(M.pagina, '.gf-fattura [data-campo="fase"]')} e ${await bordo(M.pagina, '#gf-filtro')}`);
      const barra = await M.pagina.$$eval('.gf-scelte .btn', x => x.map(y => Math.round(y.getBoundingClientRect().top))).catch(() => []);
      registro.controlla('la barra delle scelte è fissa in fondo, su una riga', await posizione(M.pagina, '.gf-scelte') === 'sticky' && barra.length === 3 && new Set(barra).size === 1, `${await posizione(M.pagina, '.gf-scelte')} · ${barra.join(' ')}`);
      const dentro = await M.pagina.$eval('[data-colonna="scheda"]', c => { const d = c.getBoundingClientRect().right; return [...c.querySelectorAll('.gf-scelte .btn')].every(b => b.getBoundingClientRect().right <= d + 0.5); }).catch(() => false);
      registro.controlla('i pulsanti della barra stanno dentro la colonna a 1536', dentro);
      const importi = `${await testo(M.pagina, '[data-colonna="elenco"]')}\n${await testo(M.pagina, '.gf-fattura')}`;
      registro.controlla('importi col punto delle migliaia nell\'elenco e nella scheda', !SENZA_MIGLIAIA.test(importi), (SENZA_MIGLIAIA.exec(importi) || [''])[0]);

      registro.titolo('3 Tastiera: C, A e N, due conferme separate');
      const k101 = chiaveDi('101/2026');
      const k102 = chiaveDi('102/2026');
      await M.pagina.click('.gf-testa', { position: { x: 5, y: 5 } }).catch(() => {});
      await M.pagina.keyboard.press('c');
      await M.pagina.waitForSelector('.gf-fatto', { timeout: 5000 }).catch(() => {});
      let voceSubito = '';
      for (let i = 0; i < 8 && await numeroGiro(M, 'da-codificare') !== 37; i += 1) await attesa(150);
      voceSubito = await numeroVoce(M, 'giro-fatture');
      registro.controlla('dopo C la 102/2026 passa fra quelle da autorizzare (37 e 18), il numerino resta 55', /\b55\b/.test(voceSubito || '') && await numeroGiro(M, 'da-codificare') === 37 && await numeroGiro(M, 'da-autorizzare') === 18, `${voceSubito} · riepilogo ${await daFareGiro(M)}`);
      registro.controlla('nessun numero e nessun gruppo di chi aspetta il giro', await numeroGiro(M, 'in-attesa') === null && !/[Aa]spetta(no)? il giro/.test(await testo(M.pagina, '#vista')));
      const fatto = await testo(M.pagina, '.gf-fatto');
      registro.controlla('dopo C la riga «Codifica confermata: …, 102/2026.» con «Annulla»', /Codifica confermata: .+, 102\/2026\./.test(fatto) && await M.pagina.$('#gf-annulla-scelta') !== null, fatto);
      await M.pagina.click('#gf-annulla-scelta').catch(() => {});
      await M.pagina.waitForFunction(() => /102\/2026/.test(document.querySelector('.gf-testa-fattura')?.innerText || ''), null, { timeout: 5000 }).catch(() => {});
      let voceAnnullata = '';
      for (let i = 0; i < 8 && await numeroGiro(M, 'da-codificare') !== 38; i += 1) await attesa(150);
      voceAnnullata = await numeroVoce(M, 'giro-fatture');
      registro.controlla('con «Annulla» torna 38 e 17, il numerino resta 55', /\b55\b/.test(voceAnnullata || '') && await numeroGiro(M, 'da-codificare') === 38 && await numeroGiro(M, 'da-autorizzare') === 17, String(voceAnnullata));
      await attesa(7000);
      const rigaDopo = await M.pagina.$eval(`.gf-riga[data-chiave="${k102}"]`, x => x.getAttribute('aria-label')).catch(() => '');
      registro.controlla('«Annulla»: la 102/2026 torna aperta e da codificare, nessun evento mandato',
        /102\/2026/.test(await testo(M.pagina, '.gf-testa-fattura')) && /Da codificare/.test(rigaDopo) && !eventi().some(x => x.Chiave === k102), `${rigaDopo.replace(/\n/g, ' · ')} · eventi ${eventi().filter(x => x.Chiave === k102).length}`);
      await M.pagina.waitForSelector('#gf-salva:not([disabled])', { timeout: 10000 }).catch(() => {});
      await M.pagina.click('.gf-testa', { position: { x: 5, y: 5 } }).catch(() => {});
      await M.pagina.keyboard.press('c');
      for (let i = 0; i < 48 && eventi().length < 3; i += 1) await attesa(250);
      const ev102 = eventi().filter(x => x.Chiave === k102);
      registro.controlla('C: 3 codifiche confermate della 102/2026 e nessuna autorizzazione',
        ev102.length === 3 && ev102.every(x => x.Tipo === 'Codifica' && x.Origine === 'Confermata'),
        ev102.map(x => `${x.Tipo} ${x.NumeroLinea} ${x.Origine || x.Decisione}`).join('; '));
      await M.pagina.waitForFunction(() => /105\/2026/.test(document.querySelector('.gf-testa-fattura')?.innerText || ''), null, { timeout: 10000 }).catch(() => {});
      registro.controlla('dopo C si apre la 105/2026, la successiva da codificare', /105\/2026/.test(await testo(M.pagina, '.gf-testa-fattura')), await testo(M.pagina, '.gf-testa-fattura'));

      // Codifica data e non ancora registrata: si autorizza subito, con un secondo evento.
      await apriFattura(M, k102);
      await M.pagina.waitForSelector('#gf-autorizza', { timeout: 10000 }).catch(() => {});
      registro.controlla('la 102/2026, codifica non ancora registrata dal giro: «Autorizza» acceso e «In registrazione» come informazione',
        await M.pagina.$('#gf-autorizza:not([disabled])') !== null && /[Ii]n registrazione/.test(await testo(M.pagina, '.gf-fattura')), await testo(M.pagina, '.gf-nota-stato'));
      await M.pagina.keyboard.press('a');
      for (let i = 0; i < 48 && !eventi().some(x => x.Chiave === k102 && x.Tipo === 'Autorizzazione'); i += 1) await attesa(250);
      const poi102 = eventi().filter(x => x.Chiave === k102);
      registro.controlla('A sulla 102/2026: un evento solo in più, l\'autorizzazione, dopo le 3 codifiche ancora da registrare',
        poi102.length === 4 && poi102[3].Tipo === 'Autorizzazione' && poi102[3].Decisione === 'Autorizzata' && poi102.slice(0, 3).every(x => x.Tipo === 'Codifica' && x.Recepimento === 'Nuova'), poi102.map(x => `${x.Tipo} ${x.Recepimento}`).join('; '));

      // La 101/2026 è già codificata e registrata: A l'autorizza, senza rimandare la codifica.
      await apriFattura(M, k101);
      await M.pagina.waitForSelector('#gf-autorizza:not([disabled])', { timeout: 10000 }).catch(() => {});
      await M.pagina.keyboard.press('a');
      for (let i = 0; i < 48 && !eventi().some(x => x.Chiave === k101); i += 1) await attesa(250);
      const ev101 = eventi().filter(x => x.Chiave === k101);
      registro.controlla('A sulla 101/2026, già codificata: solo l\'autorizzazione', ev101.length === 1 && ev101[0].Tipo === 'Autorizzazione' && ev101[0].Decisione === 'Autorizzata',
        ev101.map(x => `${x.Tipo} ${x.NumeroLinea} ${x.Origine || x.Decisione}`).join('; '));
      await M.pagina.waitForFunction(() => /103\/2026/.test(document.querySelector('.gf-testa-fattura')?.innerText || ''), null, { timeout: 10000 }).catch(() => {});
      // L'elenco è raggruppato (n. 57): dopo la 101 del gruppo «Pronte da autorizzare» viene la 103.
      registro.controlla('si apre la 103/2026, la successiva del suo gruppo', /103\/2026/.test(await testo(M.pagina, '.gf-testa-fattura')), await testo(M.pagina, '.gf-testa-fattura'));
      await M.pagina.waitForSelector('#gf-autorizza:not([disabled])', { timeout: 10000 }).catch(() => {});
      await M.pagina.click('.gf-testa', { position: { x: 5, y: 5 } }).catch(() => {});
      await M.pagina.keyboard.press('n');
      await M.pagina.waitForSelector('#gf-testo', { timeout: 5000 }).catch(() => {});
      const conMotivo = await M.pagina.$$eval('.gf-scelte button', x => x.map(y => y.id).sort().join(',')).catch(() => '');
      registro.controlla('col motivo aperto la barra ha solo «Non autorizzare» e «Annulla»', conMotivo === 'gf-annulla-testo,gf-conferma-testo', conMotivo);
      registro.controlla('il campo del motivo con lo stile dell\'app', await bordo(M.pagina, '#gf-testo') === '2px', await bordo(M.pagina, '#gf-testo'));
      await M.pagina.fill('#gf-testo', 'Prezzo non concordato').catch(() => {});
      await M.pagina.click('#gf-conferma-testo').catch(() => {});
      const k103 = chiaveDi('103/2026');
      for (let i = 0; i < 48 && !eventi().some(x => x.Chiave === k103); i += 1) await attesa(250);
      const no = eventi().find(x => x.Chiave === k103 && x.Tipo === 'Autorizzazione');
      registro.controlla('N: la 103/2026 non autorizzata col motivo scritto', Boolean(no) && no.Decisione === 'NonAutorizzata' && no.Motivo === 'Prezzo non concordato', JSON.stringify(no && { d: no.Decisione, m: no.Motivo }));
      await attesa(800);
      registro.controlla('numeri: autorizzate 7, non autorizzate 1', await numeroGiro(M, 'autorizzate') === 7 && await numeroGiro(M, 'non-autorizzate') === 1,
        `${await numeroGiro(M, 'autorizzate')} e ${await numeroGiro(M, 'non-autorizzate')}`);

      registro.titolo('4 Conferma in blocco e chiusura');
      // Un blocco per gruppo (n. 57), e fa una cosa sola: le codifiche proposte, poi le autorizzazioni di quelle già
      // codificate. Le «Già codificate» partono spente: si accendono qui, tutte.
      const scelte = {};
      const accese = {};
      for (const gruppo of ['proposta', 'pronte', 'gia']) {
        await aiuto.riapriElenco(M.pagina);
        await M.pagina.click(`.gf-blocco-gruppo[data-gruppo="${gruppo}"]`).catch(() => {});
        await M.pagina.waitForSelector('#gf-conferma-blocco', { timeout: 5000 }).catch(() => {});
        accese[gruppo] = await M.pagina.$$eval('.gf-in-blocco:checked', x => x.length).catch(() => -1);
        if (gruppo === 'gia') await M.pagina.click('.gf-tutto-blocco').catch(() => {});
        scelte[gruppo] = await M.pagina.$$eval('.gf-in-blocco:checked', x => x.length).catch(() => 0);
        if (gruppo === 'proposta') {
          registro.controlla('blocco: la conferma e «Annulla» in una barra fissa', await posizione(M.pagina, '.gf-pannello-barra') === 'sticky' && await M.pagina.$('.gf-pannello-barra #gf-conferma-blocco') !== null);
          const casella = await M.pagina.$eval('.gf-in-blocco', x => Math.round(x.getBoundingClientRect().width)).catch(() => 0);
          registro.controlla('blocco: caselle da 24 px', casella >= 24, String(casella));
          const legende = await M.pagina.$$eval('#gf-pannello legend', x => x.map(y => y.innerText)).catch(() => []);
          registro.controlla('blocco: il gruppo col suo totale', legende.length === 1 && legende.every(l => /· spuntate \d+ di \d+ · [\d.]+,\d{2}\s?€/.test(l)), legende.join(' | '));
          registro.controlla('blocco: importi col punto delle migliaia', !SENZA_MIGLIAIA.test(await testo(M.pagina, '#gf-pannello')));
          registro.controlla('blocco: i pulsanti dei gruppi sono spenti mentre il pannello è aperto', await M.pagina.$$eval('.gf-blocco-gruppo:not([disabled])', x => x.length).catch(() => -1) === 0);
        }
        await M.pagina.click('#gf-conferma-blocco').catch(() => {});
        await M.pagina.waitForSelector('#gf-pannello', { state: 'detached', timeout: 5000 }).catch(() => {});
      }
      await M.pagina.waitForFunction(() => { const n = k => Number(document.querySelector(`[data-numero="${k}"] strong`)?.textContent ?? 0); return n('da-codificare') + n('da-autorizzare') === 14; }, null, { timeout: 15000 }).catch(() => {});
      for (let i = 0; i < 20 && eventi().filter(x => x.Tipo === 'Autorizzazione').length < 37; i += 1) await attesa(250);
      const autorizzate = eventi().filter(x => x.Tipo === 'Autorizzazione' && x.Decisione === 'Autorizzata').length;
      const codificate = new Set(eventi().filter(x => x.Tipo === 'Codifica').map(x => x.Chiave)).size;
      registro.controlla('in blocco 24 codifiche, 32 pronte (12 e le 20 appena codificate) e 2 già codificate, queste spente in partenza',
        scelte.proposta === 24 && scelte.pronte === 32 && scelte.gia === 2 && accese.proposta === 24 && accese.pronte === 32 && accese.gia === 0, `${JSON.stringify(scelte)}, accese in partenza ${JSON.stringify(accese)}`);
      registro.controlla('sul banco 25 fatture codificate e 36 autorizzate, ogni autorizzazione dopo la sua codifica', codificate === 25 && autorizzate === 36
        && eventi().every((x, i) => x.Tipo !== 'Autorizzazione' || !eventi().slice(i + 1).some(y => y.Tipo === 'Codifica' && y.Chiave === x.Chiave)), `codificate ${codificate}, autorizzate ${autorizzate}`);
      const numeri = {};
      for (const id of ['fatture', 'da-codificare', 'da-autorizzare', 'autorizzate', 'non-autorizzate', 'rinviate']) numeri[id] = await numeroGiro(M, id);
      registro.controlla('60 = 13 da codificare + 1 da autorizzare + 45 autorizzate + 1 non autorizzata + 0 rinviate',
        JSON.stringify(Object.values(numeri)) === '[60,13,1,45,1,0]', JSON.stringify(numeri));
      await M.pagina.click('#gf-chiudi').catch(() => {});
      await M.pagina.waitForSelector('#gf-conferma-chiudi', { timeout: 5000 }).catch(() => {});
      const riepilogo = await M.pagina.$$eval('.gf-riepilogo tbody tr', x => x.length).catch(() => 0);
      const testoChiudi = await testo(M.pagina, '#gf-pannello');
      registro.controlla('chiusura: dice cosa resta, niente «aspettano il giro»', /Restano 13 da codificare e 1 da autorizzare\./.test(testoChiudi) && !/aspetta(no)? il giro/.test(testoChiudi), testoChiudi.slice(-330).replace(/\n/g, ' · '));
      registro.controlla('chiusura: «Chiudi il giro» in testa spento, importi col punto', await M.pagina.$('#gf-chiudi[disabled]') !== null && !SENZA_MIGLIAIA.test(await testo(M.pagina, '#gf-pannello')));
      await M.pagina.click('#gf-conferma-chiudi').catch(() => {});
      for (let i = 0; i < 20 && !banco.archivioGiro.stato.richieste.length; i += 1) await attesa(250);
      const richieste = banco.archivioGiro.stato.richieste.filter(r => r.Tipo === 'ChiudiGiro');
      await M.pagina.waitForSelector('#gf-chiudi[disabled]', { timeout: 5000 }).catch(() => {});
      registro.controlla('chiusura: riepilogo di 3 società, una richiesta, pulsante spento',
        riepilogo === 3 && richieste.length === 1 && await M.pagina.$('#gf-chiudi[disabled]') !== null, `${riepilogo} società, ${richieste.length} richieste`);

      registro.titolo('4b La scelta in attesa parte subito se si lascia la pagina');
      // N col motivo su due fatture rimaste da fare (non la 106/2026, che serve a chi codifica).
      const k106p = banco.archivioGiro.stato.coda[6].Chiave;
      const daFareOra = await M.pagina.$$eval('.gf-riga', x => x.map(y => y.dataset.chiave)).catch(() => []);
      const [kNav, kChiudi] = daFareOra.filter(k => k !== k106p);
      const nonAutorizza = async (t, k) => {
        await aiuto.riapriElenco(t.pagina);
        await t.pagina.click(`.gf-riga[data-chiave="${k.replace(/"/g, '\\"')}"]`).catch(() => {});
        await t.pagina.waitForFunction(kk => document.querySelector('.gf-fattura')?.dataset.chiave === kk, k, { timeout: 10000 }).catch(() => {});
        await t.pagina.click('.gf-testa', { position: { x: 5, y: 5 } }).catch(() => {});
        await t.pagina.keyboard.press('n');
        await t.pagina.waitForSelector('#gf-testo', { timeout: 5000 }).catch(() => {});
        await t.pagina.fill('#gf-testo', 'Fattura doppia').catch(() => {});
        await t.pagina.click('#gf-conferma-testo').catch(() => {});
        await t.pagina.waitForSelector('.gf-fatto', { timeout: 5000 }).catch(() => {});
      };
      await nonAutorizza(M, kNav);
      await M.pagina.evaluate(() => { location.hash = '#/home'; }).catch(() => {});
      for (let i = 0; i < 8 && !eventi().some(x => x.Chiave === kNav); i += 1) await attesa(250);
      registro.controlla('cambiando pagina la scelta in attesa parte subito (entro 2 s, non dopo 6)', eventi().some(x => x.Chiave === kNav && x.Decisione === 'NonAutorizzata'), String(eventi().filter(x => x.Chiave === kNav).length));
      await vai(M, '#/giro-fatture', '.gf-riga');
      await M.pagina.waitForSelector('.gf-fattura', { timeout: 20000 }).catch(() => {});
      await nonAutorizza(M, kChiudi);
      await M.pagina.close({ runBeforeUnload: true }).catch(() => {});
      for (let i = 0; i < 12 && !eventi().some(x => x.Chiave === kChiudi); i += 1) await attesa(250);
      registro.controlla('chiudendo la pagina la scelta in attesa parte subito', eventi().some(x => x.Chiave === kChiudi && x.Decisione === 'NonAutorizzata'), `${eventi().filter(x => x.Chiave === kChiudi).length} · scelta su ${kChiudi} · ultimo evento ${(eventi()[eventi().length - 1] || {}).Chiave}`);

      registro.titolo('5 Chi codifica');
      const A = await dispositivo('Anna Galli');
      await vai(A, '#/giro-fatture', '.gf-riga');
      // Il giro è ancora aperto: la chiusura chiesta la fa il giro delle Fatture, qui nessuno.
      const k106 = banco.archivioGiro.stato.coda[6].Chiave;
      await aiuto.riapriElenco(A.pagina);
      await A.pagina.click(`.gf-riga[data-chiave="${k106.replace(/"/g, '\\"')}"]`).catch(() => {});
      await A.pagina.waitForSelector('.gf-codifica-tutta [data-campo="fase"]', { timeout: 10000 }).catch(() => {});
      registro.controlla('niente «Autorizza» né «Chiudi il giro»', await A.pagina.$('#gf-autorizza') === null && await A.pagina.$('#gf-chiudi') === null);
      const lav = await A.pagina.evaluate(async () => (await import('./modules/giro-fatture/servizio.js')).chiama('scelte')).then(s => s.lavorazioni[0]).catch(() => null);
      const campo = n => `.gf-codifica-tutta [data-campo="${n}"]`;
      // 9 (Francesco, 18/12/2026 12:5x, «Sempre sui cantieri, UFF esclusa»): su UFF il menù
      // delle fasi ha solo gen e tec, attività e lavorazione sono spente, e con la sola fase
      // «Salva» si accende; tornando a un cantiere gen e tec spariscono e la fase si azzera.
      // Qui non si salva: la 106 serve più avanti per la codifica «Scritta».
      // PREVISIONE sul codice di prima (1fdbd8c): rossi tutti e quattro.
      const voci = sel => A.pagina.$$eval(`${sel} option`, x => x.map(o => o.value).filter(Boolean)).catch(() => []);
      await A.pagina.selectOption(campo('commessa'), 'UFF').catch(() => {});
      await attesa(200);
      const fasiUff = await voci(campo('fase'));
      // Dal 18/12/2026 15:18 le fasi di UFF sono quelle di ambito generale del master (anche cespiti).
      // PREVISIONE sul codice di prima (e3ae2a8): rosso (gen,tec).
      registro.controlla('UFF: il menù delle fasi ha le fasi generali gen, tec e cespiti', fasiUff.join(',') === 'gen,tec,cespiti', fasiUff.join(','));
      registro.controlla('UFF: attività e lavorazione spente',
        await A.pagina.$(`${campo('attivita')}[disabled]`) !== null && await A.pagina.$(`${campo('lavorazione')}[disabled]`) !== null);
      // Designer, 18/12/2026 16:17: i menù spenti senza freccia; il perché come descrizione del
      // campo (aria-describedby) per tastiera e lettore di schermo, non a vista.
      // PREVISIONE sul codice di prima (750f809): rosso (freccia disegnata, nessuna descrizione).
      const spenti = await A.pagina.$$eval('.gf-codifica-tutta select[disabled]', x => x.map(s => {
        const d = s.getAttribute('aria-describedby');
        const el = d ? document.getElementById(d) : null;
        return { freccia: getComputedStyle(s).backgroundImage, descrizione: el ? el.textContent : '', aVista: el ? !el.hidden : false };
      })).catch(() => []);
      registro.controlla('UFF: i menù spenti senza freccia, col perché come descrizione nascosta',
        spenti.length === 2 && spenti.every(s => s.freccia === 'none' && /solo la fase/.test(s.descrizione) && !s.aVista), JSON.stringify(spenti));
      await A.pagina.selectOption(campo('fase'), 'gen').catch(() => {});
      await attesa(200);
      registro.controlla('UFF con la sola fase gen: «Salva» acceso', await A.pagina.$('#gf-salva:not([disabled])') !== null);
      const cantiere = (await voci(campo('commessa'))).find(v => v !== 'UFF' && v !== '__altra');
      await A.pagina.selectOption(campo('commessa'), cantiere).catch(() => {});
      await attesa(200);
      const fasiCantiere = await voci(campo('fase'));
      registro.controlla('tornando a un cantiere gen, tec e cespiti spariscono e la fase si azzera',
        fasiCantiere.length > 0 && !fasiCantiere.some(f => ['gen', 'tec', 'cespiti'].includes(f))
          && await A.pagina.$eval(campo('fase'), x => x.value).catch(() => 'x') === '' && await A.pagina.$('#gf-salva[disabled]') !== null,
        `${cantiere}: ${fasiCantiere.join(',')}`);
      // 10 (Francesco, 18/12/2026 13:11, «Solo la fase»): sul cantiere la fase Extra (come
      // Acquisto terreno e Marketing) spegne attività e lavorazione e con la sola fase «Salva» si
      // accende. PREVISIONE sul codice di prima (0401748): rosso.
      await A.pagina.selectOption(campo('fase'), 'Extra').catch(() => {});
      await attesa(200);
      registro.controlla('cantiere, fase Extra: attività e lavorazione spente, «Salva» acceso',
        fasiCantiere.includes('Extra') && await A.pagina.$(`${campo('attivita')}[disabled]`) !== null
          && await A.pagina.$(`${campo('lavorazione')}[disabled]`) !== null && await A.pagina.$('#gf-salva:not([disabled])') !== null,
        fasiCantiere.join(','));
      // CED non è fra i cantieri dell'app né proposta: si sceglie «Altra commessa…» e si scrive.
      await A.pagina.selectOption(campo('commessa'), '__altra').catch(() => {});
      await A.pagina.waitForSelector(`input${campo('commessa').replace('.gf-codifica-tutta ', '.gf-codifica-tutta ')}`, { timeout: 5000 }).catch(() => {});
      await A.pagina.fill(campo('commessa'), 'ZZZ9').catch(() => {});
      await A.pagina.dispatchEvent(campo('commessa'), 'change').catch(() => {});
      await A.pagina.selectOption(campo('fase'), lav.fase).catch(() => {});
      await A.pagina.selectOption(campo('attivita'), lav.attivita).catch(() => {});
      await A.pagina.selectOption(campo('lavorazione'), lav.codice).catch(() => {});
      await attesa(300);
      const nonTrovata = await testo(A.pagina, '.gf-fattura');
      registro.controlla('codice a mano fuori elenco: «Commessa non presente nell\'elenco: avvisa Francesco.» e «Salva» spento',
        // Il banco sostituisce i nomi veri nei file serviti: «Francesco» arriva come «Carlo».
        /Commessa non presente nell'elenco: avvisa (Francesco|Carlo)\./.test(nonTrovata) && await A.pagina.$('#gf-salva[disabled]') !== null);
      await A.pagina.fill(campo('commessa'), 'CED').catch(() => {});
      await A.pagina.dispatchEvent(campo('commessa'), 'change').catch(() => {});
      await A.pagina.selectOption(campo('fase'), lav.fase).catch(() => {});
      await A.pagina.selectOption(campo('attivita'), lav.attivita).catch(() => {});
      await A.pagina.selectOption(campo('lavorazione'), lav.codice).catch(() => {});
      await A.pagina.click('#gf-salva').catch(() => {});
      // Dalla 0.73.0 anche la codifica resta 6 secondi con «Annulla» prima di partire (ANNULLA_MS).
      for (let i = 0; i < 48 && !eventi().some(x => x.Chiave === k106); i += 1) await attesa(250);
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
      // Da PC una riga per fornitore (30/12/2026): le fatture sono le righe con la chiave, anche chiuse.
      const dp = await P.pagina.$$eval('.dp-elenco tbody tr[data-chiave]', x => x.length).catch(() => 0);
      const tessere = await P.pagina.$$eval('.dp-tessera', x => x.length).catch(() => 0);
      registro.controlla('45 fatture da pagare, 3 società più «Tutte»', dp === 45 && tessere === 4, `${dp} righe, ${tessere} tessere`);
      registro.controlla('la sezione «Notifiche» c\'è', await P.pagina.$('#segn-notifiche') !== null);
      registro.controlla('«Tutte» dice «45 fatture»', /45 fatture/.test(await testo(P.pagina, '.dp-tessera[data-societa=""]')), await testo(P.pagina, '.dp-tessera[data-societa=""]'));
      const pdf = await P.pagina.$$eval('.dp-elenco tbody tr[data-chiave]', x => x.map(r => [r.querySelector('.dp-copia') ? 1 : 0, /senza copia/.test(r.textContent) ? 1 : 0])).catch(() => []);
      const senzaPdf = pdf.filter(([, s]) => s).length;
      registro.controlla('ogni fattura ha «PDF ›» o dice «senza copia»', pdf.length === 45 && pdf.every(([c, s]) => c + s === 1) && senzaPdf > 0, `${senzaPdf} senza copia`);
      registro.controlla('«Da pagare»: importi col punto delle migliaia', !SENZA_MIGLIAIA.test(await testo(P.pagina, '.dp-pagina')));
      await vai(P, '#/giro-fatture', '.avviso');
      await attesa(800);
      const spento = await testo(P.pagina, '#vista');
      registro.controlla('su #/giro-fatture la frase del modulo spento', /Questo modulo non è attivo per te\./.test(spento), spento.slice(0, 160));
      const G = await dispositivo('Giorgio Bianchi');
      await vai(G, '#/home');
      await attesa(1500);
      const vociG = await G.pagina.$$eval('[data-modulo="giro-fatture"], [data-modulo="da-pagare"], a[href="#/giro-fatture"], a[href="#/da-pagare"]', x => x.length).catch(() => 0);
      registro.controlla('Giorgio Bianchi: nessuna voce dei due moduli', vociG === 0, String(vociG));

      registro.titolo('7 Al telefono');
      const MT = await dispositivo('Mario Rossi', true);
      await vai(MT, '#/giro-fatture', '.gf-telefono');
      const giroT = await testo(MT.pagina, '#vista');
      registro.controlla('giro: riepilogo coi numeri e «Il giro si fa da PC: qui vedi a che punto è.», senza colonne',
        /Il giro si fa da PC: qui vedi a che punto è\./.test(giroT) && await MT.pagina.$('[data-numero="da-codificare"]') !== null && await MT.pagina.$('[data-numero="in-attesa"]') === null && await MT.pagina.$('.gf-colonne') === null, giroT.slice(0, 200).replace(/\n/g, ' · '));
      const PT = await dispositivo('Paola Riva', true);
      await vai(PT, '#/da-pagare', '.dp-scheda');
      const schede = await PT.pagina.$$eval('.dp-scheda', x => x.length).catch(() => 0);
      const alto = await PT.pagina.$eval('.dp-scheda .dp-copia', x => Math.round(x.getBoundingClientRect().height)).catch(() => 0);
      registro.controlla('«Da pagare»: una scheda per fattura, niente tabella, «PDF» alto 56', schede === 45 && await PT.pagina.$('.dp-elenco') === null && alto >= 56, `${schede} schede, PDF ${alto}`);

      registro.titolo('8 La codifica di chi non autorizza, registrata dal giro, si autorizza dopo');
      const D = await dispositivo('Mario Rossi');
      await vai(D, '#/giro-fatture', '.gf-riga');
      await D.pagina.waitForSelector('.gf-fattura', { timeout: 20000 }).catch(() => {});
      registro.controlla('2 da autorizzare: la 106/2026 e quella rimasta', await numeroGiro(D, 'da-autorizzare') === 2, `da autorizzare ${await numeroGiro(D, 'da-autorizzare')}`);
      const quanti = eventi().length;
      await apriFattura(D, k106);
      await D.pagina.waitForSelector('#gf-autorizza:not([disabled])', { timeout: 10000 }).catch(() => {});
      await D.pagina.keyboard.press('a');
      for (let i = 0; i < 48 && eventi().length === quanti; i += 1) await attesa(250);
      const dopoGiro = eventi().slice(quanti);
      registro.controlla('la 106/2026 si autorizza con A: un evento solo, la codifica non si rimanda',
        dopoGiro.length === 1 && dopoGiro[0].Chiave === k106 && dopoGiro[0].Decisione === 'Autorizzata', dopoGiro.map(x => `${x.Tipo} ${x.Decisione}`).join('; '));
    } finally {
      for (const t of aperti) await t.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
