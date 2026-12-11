// Collaudo 92 — la logica del SAL della 0.65.1, prima parte (consegna del
// 10/12/2026 23:43, punti 1–8; §2bis della revisione dell'usabilità del SAL).
// Funzioni VERE (identità, accesso, SAL, giri) su liste finte con DATI
// INVENTATI: i conteggi del collaudo 91 (prova d'uso) più due nuovi, «Mu»
// (tutte le righe validate, una «Da rivedere») ed «Epsilon» con la bozza vera
// (tutte le righe validate «Va bene»), e un SAL «Gamma 2» con l'invio già
// programmato.
//
// Per i punti 1, 2, 3 e 7 il collaudo FALLISCE sulla 0.65.0 (055949e) e passa
// sulla 0.65.1: è scritto per questo (il ritorno dello Sviluppo riporta i due
// esiti).
//
// PREVISIONE:
//   1  «Approvato» solo se nessuna riga ferma la bozza: Mu (6 validate, la 5
//      «Da rivedere») nell'elenco è «Da approvare», non «Approvato»; dopo
//      «Va bene» sulla riga 5 diventa «Approvato»;
//   2  bozza pronta solo dopo l'approvazione: Iota (BozzaPronta del giro, 0
//      righe validate su 6) NON è fra le «Bozze pronte da emettere», è in
//      «Serve una tua verifica», e la sua scheda dice che la bozza non è pronta;
//      Epsilon (BozzaPronta, tutte «Va bene») sì;
//   3  un SAL non sta in due stati: nel gruppo «Da approvare» nessun «da
//      verificare»; Theta (righe gialle 3 e 5 decise) dice «0 da verificare»
//      nella testata della scheda, non «3»;
//   4  importi: la scheda di Lambda (testata 1.000 / 980 €, righe 3.535 /
//      3.455 €) ha l'avviso rosso «La testata e le righe non coincidono»; Mu
//      (testata uguale alle righe) no; in «Serve una tua verifica» la riga 3 di
//      Lambda vale 435,00 € (ricalcolato), come in «Il nostro SAL»;
//   5  «Va bene» dice quanto si paga: «Va bene · si paga 435,00 €» (riga 3);
//   6  «Va bene per le N righe che tornano» non prende la riga 2 di Lambda
//      («Lavorazione non trovata»): 3 righe, non 4; la riga 2 è «Da
//      verificare»; dopo il clic la riga 2 resta senza validazione;
//   7  un numero solo «per te»: Home («SAL che toccano a te · N»), menu,
//      «Da fare per te · N» e la somma dei «per te» delle celle sono lo stesso
//      N; l'avviso dei Conteggi «N conteggi: serve una tua verifica.» è il
//      «per te» della cella «Serve una tua verifica»;
//   8  stato dell'invio: Gamma 2 (programmato) non è in «Pronti da inviare» né
//      nel riepilogo né nei SAL emessi, dove sta fra gli «Emessi» con «Parte
//      …»; mandando Gamma il testo è «Parte … · Annulla», senza numeri;
//   9  nessun errore in console, registro delle funzioni vuoto.
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0651-logica';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const spazi = t => String(t || '').replace(/\s+/g, ' ').trim();
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];

const CHIAVE_ARRIVATO = 'FornitoreProvaDelta/202612100700ConteggioProva4.xlsx|MAR';
const CHIAVE_BOZZA = 'FornitoreProvaEpsilon/202612080900ConteggioProva5.xlsx|TN1';
const CHIAVE_ZETA = 'FornitoreProvaZeta/202612010900ConteggioProva6.xlsx|MAR';
const CHIAVE_ETA = 'FornitoreProvaEta/202612090800ConteggioProva7.xlsx|SNZ2.1';
const CHIAVE_THETA = 'FornitoreProvaTheta/202612090830ConteggioProva8.xlsx|BRU';
const CHIAVE_IOTA = 'FornitoreProvaIota/202612090900ConteggioProva9.xlsx|SNU';
const CHIAVE_KAPPA = 'FornitoreProvaKappa/202612090930ConteggioProva10.xlsx|TN1';
const CHIAVE_LAMBDA = 'FornitoreProvaLambda/202612091000ConteggioProva11.xlsx|MNG';
const CHIAVE_MU = 'FornitoreProvaMu/202612091030ConteggioProva12.xlsx|MAR';
const GAMMA1 = '202612051200SalProvaGamma1';
const GAMMA2 = '202612061200SalProvaGamma2';

module.exports = {
  nome: 'Logica del SAL della 0.65.1 (stati, bozza, importi, «Va bene», numero per te, invio)',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeSal } = await imp('src/liste-sal.js');
    const { creaSal } = await imp('src/sal.js');
    const finteMod = await imp('collaudi/liste-sal-finte.js');
    const { creaListeGiri } = await imp('src/liste-giri.js');
    const { creaGiri } = await imp('src/giri.js');
    const { creaListaGiriFinta, corseDiProva, ORA_COLLAUDO } = await imp('collaudi/lista-giri-finta.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const sito = 'https://esempio.sharepoint.invalid/sites/prova';

    // --- I dati: quelli del collaudo 91, più Mu, Epsilon validato e Gamma 2 ------------------
    const finte = finteMod.creaListeSalFinte();
    const { CHIAVE_A, CHIAVE_B } = finteMod;
    const conteggi = finte.dati.ConteggiSalProva;
    const righe = finte.dati.RigheConteggiSalProva;
    const modelloA = conteggi.find(x => x.Title === CHIAVE_A);
    const modelloB = conteggi.find(x => x.Title === CHIAVE_B);
    let id = 9000;
    const aggiungi = (chiave, da, campi, extraRighe = () => ({})) => {
      const modello = da === CHIAVE_A ? modelloA : modelloB;
      conteggi.push({ ...modello, ID: id++, Title: chiave, ...campi });
      for (const r of righe.filter(x => x.ChiaveConteggio === da)) {
        const n = Number(String(r.Title).split('|').pop());
        righe.push({ ...r, ID: id++, Title: `${chiave}|${n}`, ChiaveConteggio: chiave, ...extraRighe(n) });
      }
    };
    const lavorazioni = n => (n === 1 ? { Lavorazione: 'LAV01240', MotivoEsito: 'Prezzo da scheda senza listino: confrontato col SAL precedente.' }
      : n === 2 ? { Lavorazione: 'LAV99999', FontePrezzo: 'Contratto', DocumentoPrezzo: 'ListiniConcordati L1-0099 — listino di riferimento MNG' } : {});
    aggiungi(CHIAVE_ARRIVATO, CHIAVE_B, { Fornitore: 'Fornitore Prova Delta', Commessa: 'MAR', Stato: 'Arrivato', RigheVerdi: 0, RigheGialle: 0, RigheRosse: 0 });
    aggiungi(CHIAVE_BOZZA, CHIAVE_B, { Fornitore: 'Fornitore Prova Epsilon', Commessa: 'TN1', Stato: 'BozzaPronta', NumeroSal: 2, BozzaSal: 'Archivio/Bozze/BozzaProvaEpsilon2.xlsx' });
    aggiungi(CHIAVE_ZETA, CHIAVE_B, { Fornitore: 'Fornitore Prova Zeta', Commessa: 'MAR', Stato: 'Sostituito' });
    aggiungi(CHIAVE_ETA, CHIAVE_A, { Fornitore: 'Fornitore Prova Eta', Commessa: 'SNZ2.1', Stato: 'Girato', NumeroSal: 4 });
    aggiungi(CHIAVE_THETA, CHIAVE_A, { Fornitore: 'Fornitore Prova Theta', Commessa: 'BRU', Stato: 'Verificato', NumeroSal: 5, RigheGialle: 3 }, lavorazioni);
    righe.push({ ...righe.find(x => x.Title === `${CHIAVE_THETA}|5`), ID: id++, Title: `${CHIAVE_THETA}|7`, VoceFornitore: 'Voce di prova numero 7', RigaSospesa: 'RS-PROVA-009' });
    aggiungi(CHIAVE_IOTA, CHIAVE_A, { Fornitore: 'Fornitore Prova Iota', Commessa: 'SNU', Stato: 'BozzaPronta', NumeroSal: 6, BozzaSal: 'Archivio/Bozze/BozzaProvaIota6.xlsx' });
    aggiungi(CHIAVE_KAPPA, CHIAVE_B, { Fornitore: 'Fornitore Prova Kappa', Commessa: 'TN1', Stato: 'Validato', NumeroSal: 7 });
    aggiungi(CHIAVE_LAMBDA, CHIAVE_A, { Fornitore: 'Fornitore Prova Lambda', Commessa: 'MNG', Stato: 'Verificato', NumeroSal: 8 }, lavorazioni);
    // Mu: le righe di A con la testata uguale alle righe (3.535 dichiarato, 3.455 ricalcolato).
    aggiungi(CHIAVE_MU, CHIAVE_A, { Fornitore: 'Fornitore Prova Mu', Commessa: 'MAR', Stato: 'Verificato', NumeroSal: 9, TotaleDichiarato: 3535, TotaleRicalcolato: 3455 });

    // L'invio acceso (collaudo 63). Gamma 1 da mandare; Gamma 2 con l'invio già
    // programmato (richiesta InviaSal «Nuova»).
    finte.stato.invio = true;
    const salGamma = (titolo, numero, giorno) => ({
      ID: id++, Title: titolo, Fornitore: 'Fornitore Prova Gamma', Commessa: 'MAR', SerieSal: 'Serie di prova', Genere: 'Lavori', NumeroSal: numero,
      DataSal: `2026-12-0${giorno}T12:00:00Z`, PeriodoDa: '', PeriodoA: '', ImportoSal: 1250, Credito: 1187.5, Ritenuta: 62.5,
      PercorsoPdf: `Archivio/SL/${titolo}.pdf`, EmessoIl: `2026-12-0${giorno}T15:00:00Z`, ChiaveConteggio: '', UltimoGiro: '2026-12-09T19:00:00Z',
      InvioNome: 'Gamma Prova srl', InvioA: 'A: ufficio@gamma-prova.invalid',
    });
    finte.dati.SalEmessiSalProva.push(salGamma(GAMMA1, 1, 5), salGamma(GAMMA2, 2, 6));
    finte.dati.RichiesteGiroSalProva.push({
      ID: id++, Title: GAMMA2, Tipo: 'InviaSal', RichiestaDa: 'Amministratore di prova', Richiesta: '2026-12-10T20:00:00Z', Stato: 'Nuova', Esito: '',
    });

    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const valida = (chiave, n, esito, quando = '2026-12-10T09:00:00Z') => finte.dati.ValidazioniSalProva.push({
      ID: id++, Title: `evento-prova-${id}`, ChiaveRiga: `${chiave}|${n}`, IdPersona: idDi('Amministratore di prova'), Persona: 'Amministratore di prova',
      Esito: esito, Nota: esito === 'Da rivedere' ? 'misura da chiedere' : '', Quando: quando, GiratoDa: '', GiratoIl: '', Dispositivo: 'collaudo',
    });
    valida(CHIAVE_THETA, 3, 'Va bene');
    valida(CHIAVE_THETA, 5, 'Va bene');
    valida(CHIAVE_ETA, 3, 'Da rivedere');
    for (const n of [1, 2, 3, 4, 6]) valida(CHIAVE_MU, n, 'Va bene');
    valida(CHIAVE_MU, 5, 'Da rivedere');
    for (const n of [1, 2, 3]) valida(CHIAVE_BOZZA, n, 'Va bene');

    const liste = creaListeSal({ sito, chiama: finte.chiama, ora: () => Date.now() });
    const sal = creaSal({ identita, liste, token: TOKEN });
    const giri = creaGiri({
      identita, token: TOKEN, ora: () => ORA_COLLAUDO,
      liste: creaListeGiri({ sito, chiama: (...a) => creaListaGiriFinta({ righe: corseDiProva() }).chiama(...a) }),
    });
    const registroFunzioni = [];
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/sal')) return sal.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      if (url.startsWith('/giri')) return giri.gestisci(dati);
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, persona, opzioni) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Amministratore di prova' }));
      }, segn);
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
    const scheda = chiave => `#/sal/scheda?chiave=${encodeURIComponent(chiave)}`;
    const vai = async (p, hash, sel) => {
      await p.goto(`${app.indirizzo}/index.html${hash}`);
      await p.reload();
      await p.waitForSelector(sel, { timeout: 20000 });
      await p.waitForTimeout(500);
    };
    const statoInElenco = (p, chiave) => p.$eval(`#sal-tabella tr[data-chiave="${chiave}"] [data-stato-app]`, x => ({ id: x.dataset.statoApp, t: x.innerText.trim() })).catch(() => ({ id: '', t: '' }));

    const F = await dispositivo('F', 'Amministratore di prova', PC);
    const f = F.pagina;

    // --- 7 Un numero solo «per te» ---------------------------------------------------------
    registro.titolo('7 Un numero solo «per te»: Home, menu, «Da fare per te», celle, Conteggi');
    await vai(f, '#/home', '#sal-tocca .rie-conta');
    await f.waitForFunction(() => Boolean(document.querySelector('#barra-moduli .voce-moduli[data-modulo="sal"] .voce-numero')), null, { timeout: 15000 }).catch(() => {});
    const nHome = parseInt(await testo(f, '#sal-tocca .rie-conta'), 10);
    const nMenu = parseInt(await testo(f, '#barra-moduli .voce-moduli[data-modulo="sal"] .voce-numero'), 10);
    await vai(f, '#/sal', '#sal-da-fare-titolo');
    const daFare = spazi(await testo(f, '#sal-da-fare-titolo'));
    const nDaFare = parseInt((/· (\d+)$/.exec(daFare) || [])[1], 10);
    const celle = await f.$$eval('[data-cella]', x => x.map(c => ({ cella: c.dataset.cella, perTe: c.dataset.perTe === undefined ? null : Number(c.dataset.perTe) })));
    const sommaCelle = celle.reduce((s, c) => s + (Number.isFinite(c.perTe) ? c.perTe : NaN), 0);
    const perTeVerifica = (celle.find(c => c.cella === 'verifica') || {}).perTe;
    registro.dice('numeri per te', JSON.stringify({ nHome, nMenu, nDaFare, celle }));
    registro.controlla('Home «SAL che toccano a te», menu e «Da fare per te» danno lo stesso numero',
      Number.isFinite(nHome) && nHome === nMenu && nMenu === nDaFare, `Home ${nHome}, menu ${nMenu}, Da fare ${nDaFare}`);
    registro.controlla('la somma dei «per te» delle celle è lo stesso numero', sommaCelle === nDaFare, `${sommaCelle} contro ${nDaFare}: ${JSON.stringify(celle)}`);
    await vai(f, '#/sal/conteggi', '#sal-tabella tbody tr');
    const avvisoConteggi = spazi(await testo(f, '#sal-avviso-da-guardare'));
    const nAvviso = parseInt((/(\d+) conteggi?: serve una tua verifica/.exec(avvisoConteggi) || [])[1], 10);
    registro.controlla('l\'avviso dei Conteggi conta i tuoi, come la cella «Serve una tua verifica»', nAvviso === perTeVerifica, `${avvisoConteggi} | cella per te ${perTeVerifica}`);

    // --- 1 «Approvato» solo senza righe «Da rivedere» ----------------------------------------
    registro.titolo('1 «Approvato» solo se nessuna riga ferma la bozza');
    const mu = await statoInElenco(f, CHIAVE_MU);
    registro.controlla('Mu (6 validate, la 5 «Da rivedere») nell\'elenco è «Da approvare», non «Approvato»', mu.id === 'da-approvare' && mu.t === 'Da approvare', JSON.stringify(mu));
    await vai(f, scheda(CHIAVE_MU), '#sal-righe-parole');
    const pillMu = spazi(await testo(f, '[data-stato-app]'));
    registro.controlla('e nella scheda la stessa pillola «Da approvare»', pillMu === 'Da approvare', pillMu);
    const motivoBozzaMu = spazi(await testo(f, '#sal-bozza-motivo'));
    registro.controlla('la bozza dice perché è ferma: la riga «Da rivedere»', /1 riga «Da rivedere»/.test(motivoBozzaMu), motivoBozzaMu);

    // --- 4 Importi: testata e righe ---------------------------------------------------------
    registro.titolo('4 Importi: un totale solo e l\'avviso quando testata e righe non coincidono');
    registro.controlla('Mu (testata uguale alle righe): nessun avviso', !(await f.$('#sal-testata-diversa')));
    await vai(f, scheda(CHIAVE_LAMBDA), '#sal-righe-parole');
    const avvisoLambda = spazi(await testo(f, '#sal-testata-diversa'));
    registro.controlla('Lambda (testata 1.000 / 980 €, righe 3.535 / 3.455 €): avviso rosso con i quattro numeri',
      /La testata e le righe non coincidono/.test(avvisoLambda) && /1\.000,00/.test(avvisoLambda) && /3\.535,00/.test(avvisoLambda) && /980,00/.test(avvisoLambda) && /3\.455,00/.test(avvisoLambda)
      && await f.$eval('#sal-testata-diversa', x => x.classList.contains('avviso-errore') && x.getAttribute('role') === 'alert'), avvisoLambda);

    // --- 5 «Va bene» dice quanto si paga ------------------------------------------------------
    registro.titolo('5 «Va bene · si paga …»');
    const vaBene3 = spazi(await testo(f, '#sal-riga-3 .sal-scelta[data-esito="Va bene"]'));
    registro.controlla('riga 3 (465,00 dichiarati, 435,00 ricalcolati): «Va bene · si paga 435,00 €»', vaBene3 === 'Va bene · si paga 435,00 €', vaBene3);

    // --- 6 La lavorazione non trovata non «torna» --------------------------------------------
    registro.titolo('6 «Va bene per le N righe» senza la «Lavorazione non trovata»');
    const pill2 = spazi(await testo(f, '#sal-compatte [data-compatta="2"] > summary .sal-pillola'));
    registro.controlla('la riga 2 (LAV99999) non è «Torna»: è «Da verificare»', pill2 === 'Da verificare', pill2);
    const tutteVerdi = spazi(await testo(f, '#sal-tutte-verdi'));
    registro.controlla('«Va bene per le 3 righe che tornano» (1, 4, 6), non 4', tutteVerdi === 'Va bene per le 3 righe che tornano', tutteVerdi);

    // --- 3 Un SAL in un solo stato ------------------------------------------------------------
    registro.titolo('3 Un SAL non sta in due stati');
    await vai(f, scheda(CHIAVE_THETA), '#sal-righe-parole');
    const righeTheta = spazi(await testo(f, '#sal-righe-parole'));
    registro.controlla('Theta (gialle 3 e 5 decise): la testata non dice «3 da verificare»', !/3 da verificare/.test(righeTheta), righeTheta);
    await vai(f, '#/sal', '#sal-da-fare-titolo');
    const gruppoApprovare = spazi(await testo(f, '#sal-gruppo-da-approvare'));
    registro.controlla('nel gruppo «Da approvare» nessun «da verificare»', gruppoApprovare !== '' && !/da verificare/i.test(gruppoApprovare), gruppoApprovare.slice(0, 300));
    const inApprovare = await f.$$eval('#sal-gruppo-da-approvare [data-sal]', x => x.map(a => a.dataset.sal));
    registro.controlla('Theta e Mu stanno in «Da approvare»', inApprovare.includes(CHIAVE_THETA) && inApprovare.includes(CHIAVE_MU), inApprovare.join(' | '));
    const muBreve = spazi(await testo(f, `#sal-gruppo-da-approvare [data-sal="${CHIAVE_MU}"] .sal-sal-esiti`));
    registro.controlla('Mu dice «1 da rivedere»', /1 da rivedere/.test(muBreve), muBreve);
    const inVerifica = await f.$$eval('#sal-gruppo-verifica [data-sal]', x => x.map(a => a.dataset.sal));
    const tuttiVer = await f.$$eval('#sal-gruppo-verifica [data-sal] .sal-sal-esiti', x => x.map(a => a.innerText));
    registro.controlla('in «Serve una tua verifica» ogni SAL ha righe «da verificare»', inVerifica.length > 0 && tuttiVer.every(t => /da verificare/.test(t)), tuttiVer.join(' | '));

    // --- 2 Bozza pronta solo dopo l'approvazione ----------------------------------------------
    registro.titolo('2 Bozza pronta solo dopo l\'approvazione');
    const bozze = await f.$$eval('#sal-gruppo-bozze [data-bozza]', x => x.map(a => a.dataset.bozza));
    registro.controlla('Iota (0 righe validate su 6) non è fra le «Bozze pronte da emettere»', !bozze.includes(CHIAVE_IOTA), bozze.join(' | '));
    registro.controlla('Epsilon (tutte «Va bene») sì', bozze.includes(CHIAVE_BOZZA), bozze.join(' | '));
    registro.controlla('Iota è in «Serve una tua verifica»', inVerifica.includes(CHIAVE_IOTA), inVerifica.join(' | '));
    await vai(f, scheda(CHIAVE_IOTA), '#sal-bozza');
    const bozzaIota = spazi(await testo(f, '#sal-bozza'));
    registro.controlla('la scheda di Iota dice che la bozza non è pronta', /non è approvato/.test(bozzaIota) && Boolean(await f.$('#sal-bozza-non-approvata')), bozzaIota);

    // --- 8 Stato dell'invio ---------------------------------------------------------------------
    registro.titolo('8 Un SAL programmato non resta in «Pronti da inviare»');
    await vai(f, '#/sal', '#sal-emessi-recenti');
    const pronti = await f.$$eval('#sal-emessi-recenti [data-emesso]', x => x.map(d => d.dataset.emesso));
    registro.controlla('riepilogo: Gamma 2 (programmato) non è in «Pronti da inviare», Gamma 1 sì', !pronti.includes(GAMMA2) && pronti.includes(GAMMA1), pronti.join(', '));
    await vai(f, '#/sal/emessi', '#sal-tabella-emessi');
    const inPronti = await f.$$eval('#sal-pronti-da-inviare tr[data-id]', x => x.map(t => t.dataset.id));
    const inEmessi = await f.$$eval('#sal-emessi-inviati tr[data-id]', x => x.map(t => t.dataset.id));
    const rigaG2 = spazi(await testo(f, `#sal-emessi-inviati tr[data-id="${GAMMA2}"] [data-invio]`));
    registro.controlla('SAL emessi: Gamma 2 fra gli «Emessi» con «Parte …», non fra i «Pronti da inviare»',
      !inPronti.includes(GAMMA2) && inEmessi.includes(GAMMA2) && /^(◷ )?Parte (domani alle 7|alle 7|entro un quarto d'ora)$/.test(rigaG2), `${inPronti.join(',')} | ${inEmessi.join(',')} | ${rigaG2}`);
    await vai(f, `#/sal/emesso?id=${GAMMA1}&manda=1`, '#sal-ant-manda');
    await f.click('#sal-ant-manda');
    await f.waitForSelector('#sal-invio-annullabile', { timeout: 10000 });
    const annullabile = spazi(await testo(f, '#sal-invio-annullabile'));
    registro.controlla('mandando Gamma 1: «Parte … · Annulla», senza il numero dei secondi',
      /^Parte (domani alle 7|alle 7|entro un quarto d'ora) · Annulla$/.test(annullabile), annullabile);
    await f.click('#sal-invio-annulla');
    await f.waitForSelector('#sal-invio-avviso', { timeout: 5000 }).catch(() => {});
    registro.controlla('«Annulla»: niente è scritto', !finte.dati.RichiesteGiroSalProva.some(r => r.Title === GAMMA1), spazi(await testo(f, '#sal-invio-avviso')));

    // --- 4 bis L'importo della riga in «Serve una tua verifica» --------------------------------
    registro.titolo('4 bis L\'importo che si paga anche in «Serve una tua verifica»');
    await vai(f, '#/sal/sospese', '.sal-voce-sospesa');
    const rigaLambda3 = spazi(await testo(f, `[data-riga-conteggio="${CHIAVE_LAMBDA}|3"] .sal-importo`));
    registro.controlla('riga 3 di Lambda: 435,00 € (ricalcolato, come «Va bene» e «Il nostro SAL»), non 465,00', rigaLambda3 === '435,00 €', rigaLambda3);

    // --- 6 bis e 1 bis: le scritture -------------------------------------------------------------
    registro.titolo('6 bis «Va bene per le 3 righe» lascia la riga 2; 1 bis Mu approvato dopo la decisione');
    await vai(f, scheda(CHIAVE_LAMBDA), '#sal-tutte-verdi');
    await f.click('#sal-tutte-verdi');
    await f.waitForFunction(() => /segnate «Va bene»/.test((document.querySelector('#sal-esito') || {}).innerText || ''), null, { timeout: 15000 }).catch(() => {});
    const validateLambda = finte.dati.ValidazioniSalProva.filter(v => String(v.ChiaveRiga).startsWith(`${CHIAVE_LAMBDA}|`)).map(v => Number(String(v.ChiaveRiga).split('|').pop())).sort();
    registro.controlla('validate le righe 1, 4 e 6; la riga 2 no', validateLambda.join(',') === '1,4,6', validateLambda.join(','));
    await vai(f, scheda(CHIAVE_MU), '#sal-riga-5');
    await f.click('#sal-riga-5 .sal-scelta[data-esito="Va bene"]');
    await f.waitForFunction(() => /Riga 5 segnata «Va bene»/.test((document.querySelector('#sal-esito') || {}).innerText || ''), null, { timeout: 15000 }).catch(() => {});
    await vai(f, '#/sal/conteggi', '#sal-tabella tbody tr');
    const muDopo = await statoInElenco(f, CHIAVE_MU);
    registro.controlla('dopo «Va bene» sulla riga 5 Mu è «Approvato»', muDopo.id === 'approvato', JSON.stringify(muDopo));

    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
