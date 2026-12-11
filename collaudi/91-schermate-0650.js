// Collaudo 91 — le schermate della 0.65.0 per il Designer (10/12/2026).
// Funzioni VERE (identità, accesso, SAL, giri) su liste finte con DATI INVENTATI
// (funzioni/collaudi/liste-sal-finte.js, lista-giri-finta.js), più i conteggi
// del collaudo 90 (ogni stato del giro), un conteggio «Lambda» in «Serve una tua
// verifica» con le lavorazioni e le fonti del prezzo, l'invio acceso (63) e un
// SAL nuovo da mandare (Gamma).
//
// Schermate in collaudi/materiale/schermate0650/, nome
// `[larghezza]-[chiaro|scuro]-[pagina].png`: a 1536 e 1920 in chiaro e scuro,
// a 360 (telefono) solo in chiaro. Pagine: home, sal (riepilogo da PC
// all'ingresso, tutti chiusi; elenco al telefono), sal-aperto (Lambda aperto,
// solo da PC), conteggi, conteggi-superati, scheda-verifica, verifica,
// emessi, emesso-storia.
//
// PREVISIONE:
//   1  ogni schermata è scritta (file non vuoto);
//   2  in nessuna di queste pagine un testo visibile contiene «sospes»
//      (innerText del body, maiuscole o minuscole);
//   3  i contenuti attesi ci sono: Home con l'area Giri da PC; riepilogo con le
//      celle, «Da fare per te» con Lambda aperto e i «Documenti»; superati con
//      «Superato da uno più nuovo»; scheda di Lambda «Serve una tua verifica»
//      con «Contributo magazzino», «confronto con lo storico dei SAL», «listino
//      di riferimento MNG»; «Dal conteggio» e «Dal registro»; «Pronti da
//      inviare» ed «Emessi»; Alfa 1 «Inviato, data non registrata» senza
//      pulsante;
//   4  correzioni del Designer (10/12/2026 19:15) e decisioni di Francesco:
//      all'ingresso del riepilogo tutti i SAL chiusi; a destra «Pronti da
//      inviare · 2» con Gamma («Invia al fornitore») e Beta 1 («Manca
//      l'indirizzo»), niente inviati (Alfa 1, Alfa 2), in
//      fondo «Vedi tutti i SAL emessi»; la fascia «Giro dei conteggi · tutti i
//      fornitori» con «N per te» (15 px, app-testo-2) solo dove il numero della
//      persona è diverso; «Da verificare · 2» nel SAL aperto e nella scheda,
//      «N da verificare» accanto alle righe; «Lavorazione non trovata
//      (LAV99999)»; «Inviato …» col testo in app-testo-2 a 15 px e la spunta
//      in app-ok; al telefono i titoli «Pronti da inviare» ed «Emessi» allineati
//      al nome del fornitore, 16 semibold, filo sotto da bordo a bordo, numero in
//      app-testo-2; in nessuna pagina del SAL (e nell'area SAL della Home)
//      «da guardare», «da decidere», «da validare»;
//   5  nessun errore in console.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0650-schermate';
const CARTELLA = path.join(__dirname, 'materiale', 'schermate0650');
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true };
const ALTEZZE = { 1536: 864, 1920: 1080, 360: 780 };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];

const CHIAVE_ARRIVATO = 'FornitoreProvaDelta/202612100700ConteggioProva4.xlsx|MAR';
const CHIAVE_BOZZA = 'FornitoreProvaEpsilon/202612080900ConteggioProva5.xlsx|TN1';
const CHIAVE_ZETA = 'FornitoreProvaZeta/202612010900ConteggioProva6.xlsx|MAR';
const CHIAVE_ETA = 'FornitoreProvaEta/202612090800ConteggioProva7.xlsx|SNZ2.1';
const CHIAVE_THETA = 'FornitoreProvaTheta/202612090830ConteggioProva8.xlsx|BRU';
const CHIAVE_IOTA = 'FornitoreProvaIota/202612090900ConteggioProva9.xlsx|SNU';
const CHIAVE_KAPPA = 'FornitoreProvaKappa/202612090930ConteggioProva10.xlsx|TN1';
const CHIAVE_LAMBDA = 'FornitoreProvaLambda/202612091000ConteggioProva11.xlsx|MNG';
const ALFA1 = '202610151200SalProvaAlfa1';
const GAMMA1 = '202612051200SalProvaGamma1';
const BETA1 = '202612011200SalProvaBeta1';

module.exports = {
  nome: 'Schermate della 0.65.0 per il Designer (Home, SAL: riepilogo, conteggi, scheda, verifica, emessi)',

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

    // --- I dati: quelli del collaudo 90 ------------------------------------------------------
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
    // Lambda: «Serve una tua verifica» (gialle 3 e 5 da decidere) con le lavorazioni
    // e le fonti del prezzo di Theta, per la scheda da fotografare.
    aggiungi(CHIAVE_LAMBDA, CHIAVE_A, { Fornitore: 'Fornitore Prova Lambda', Commessa: 'MNG', Stato: 'Verificato', NumeroSal: 8 }, lavorazioni);

    // L'invio acceso (collaudo 63). Alfa 1 resta com'è: nato prima del primo invio
    // (Alfa 2, 21/11) è della storia, «Inviato, data non registrata». Gamma 1 nasce
    // dopo, con l'indirizzo: è il SAL nuovo da mandare.
    finte.stato.invio = true;
    finte.dati.SalEmessiSalProva.push({
      ID: id++, Title: GAMMA1, Fornitore: 'Fornitore Prova Gamma', Commessa: 'MAR', SerieSal: 'Serie di prova', Genere: 'Lavori', NumeroSal: 1,
      DataSal: '2026-12-05T12:00:00Z', PeriodoDa: '', PeriodoA: '', ImportoSal: 1250, Credito: 1187.5, Ritenuta: 62.5,
      PercorsoPdf: `Archivio/SL/${GAMMA1}.pdf`, EmessoIl: '2026-12-05T15:00:00Z', ChiaveConteggio: '', UltimoGiro: '2026-12-09T19:00:00Z',
      InvioNome: 'Gamma Prova srl', InvioA: 'A: ufficio@gamma-prova.invalid',
    });

    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const valida = (chiave, n, esito) => finte.dati.ValidazioniSalProva.push({
      ID: id++, Title: `evento-prova-${id}`, ChiaveRiga: `${chiave}|${n}`, IdPersona: idDi('Amministratore di prova'), Persona: 'Amministratore di prova',
      Esito: esito, Nota: esito === 'Da rivedere' ? 'misura da chiedere' : '', Quando: '2026-12-10T09:00:00Z', GiratoDa: '', GiratoIl: '', Dispositivo: 'collaudo',
    });
    valida(CHIAVE_THETA, 3, 'Va bene');
    valida(CHIAVE_THETA, 5, 'Va bene');
    valida(CHIAVE_ETA, 3, 'Da rivedere');
    // 0.65.1: Eta («Girato») è girato a un'altra persona, così una cella ha «N per te»
    // diverso dal totale (prima lo faceva la regola di «per te», che contava Eta fuori).
    finte.dati.ValidazioniSalProva.push({
      ID: id++, Title: `evento-prova-${id}`, ChiaveRiga: CHIAVE_ETA, IdPersona: 'persona-prova-altra', Persona: 'Validatore di prova',
      Esito: '', Nota: '', Quando: '2026-12-10T08:00:00Z', GiratoDa: 'Amministratore di prova', GiratoIl: '2026-12-10T08:00:00Z', Dispositivo: 'collaudo',
    });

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
      // Chi amministra vede il riquadro dei Giri (collaudo 86).
      identita.scorta.add(impronta);
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      await t.pagina.reload();
      return t;
    }
    const scheda = chiave => `#/sal/scheda?chiave=${encodeURIComponent(chiave)}`;
    // «Da verificare» ovunque (Francesco, 10/12/2026 alle 19:2x). In Home conta
    // solo l'area SAL: le altre aree hanno parole loro (Fatture «da validare»,
    // il riassunto scritto dai giri).
    const paroleVietate = (p, nome) => p.evaluate(home => {
      const dove = home ? document.querySelector('.area-scheda[data-area="sal"]') : document.querySelector('#vista');
      const t = dove ? dove.innerText : '';
      return (t.match(/[^\n]*\b(da guardare|da decidere|da validare)\b[^\n]*/gi) || []).map(x => x.trim().slice(0, 80));
    }, nome === 'home');
    const sospesoAVideo = p => p.evaluate(() => (document.body.innerText.match(/[^\n]*sospes[^\n]*/gi) || []).map(r => r.trim().slice(0, 80)));

    // Una pagina: tema, indirizzo, attesa, preparazione (clic), poi la schermata
    // intera. La vista da PC scorre dentro sé (collaudo 88): per la pagina intera
    // si allunga la finestra fino al fondo di #vista.
    const scritte = [];
    async function fotografa(t, { larghezza, tema, nome, hash, attesa, prepara, verifica }) {
      const p = t.pagina;
      const altezza = ALTEZZE[larghezza];
      await p.setViewportSize({ width: larghezza, height: altezza });
      await p.evaluate(x => window.temaApp.imposta(x), tema);
      await p.goto(`${app.indirizzo}/index.html${hash}`);
      await p.reload();
      await p.waitForSelector(attesa, { timeout: 20000 });
      await p.waitForTimeout(800);
      if (prepara) await prepara(p);
      const dove = `${nome} a ${larghezza}, ${tema}`;
      const temaInUso = await p.evaluate(() => document.documentElement.dataset.tema);
      registro.controlla(`${dove}: tema in uso «${tema}»`, temaInUso === tema, temaInUso);
      if (verifica) await verifica(p, dove);
      const vietate = await paroleVietate(p, nome);
      registro.controlla(`${dove}: niente «da guardare», «da decidere», «da validare» a video`, vietate.length === 0, vietate.join(' | '));
      const vSos = await sospesoAVideo(p);
      // Anche in Home: il riassunto SAL dice «N righe da decidere» (core/home.js, 0.65.0).
      registro.controlla(`${dove}: «sospes» non compare a video`, vSos.length === 0, vSos.join(' | '));
      const fondo = await p.evaluate(() => {
        const v = document.querySelector('#vista');
        return v ? Math.ceil(v.getBoundingClientRect().top + v.scrollHeight + 24) : 0;
      });
      if (fondo > altezza) {
        await p.setViewportSize({ width: larghezza, height: Math.min(fondo, 12000) });
        await p.waitForTimeout(400);
      }
      fs.mkdirSync(CARTELLA, { recursive: true });
      const file = path.join(CARTELLA, `${larghezza}-${tema}-${nome}.png`);
      if (fs.existsSync(file)) fs.writeFileSync(file, Buffer.alloc(0));
      await p.screenshot({ path: file, fullPage: true });
      const scritto = fs.existsSync(file) && fs.statSync(file).size > 5000;
      registro.controlla(`${dove}: schermata scritta (${path.basename(file)})`, scritto, scritto ? `${fs.statSync(file).size} byte` : 'mancante o vuota');
      scritte.push(file);
      await p.setViewportSize({ width: larghezza, height: altezza });
    }

    // --- Le pagine -------------------------------------------------------------------------------
    const contiene = (sel, parole) => async (p, dove) => {
      const tx = await testo(p, sel);
      for (const w of parole) registro.controlla(`${dove}: «${w}»`, tx.includes(w), tx.replace(/\s+/g, ' ').slice(0, 160));
    };
    const apriRiga = n => async p => {
      const s = `#sal-compatte [data-compatta="${n}"] > summary`;
      if (await p.$(s)) { await p.click(s); await p.waitForTimeout(200); }
    };
    const PAGINE_PC = [
      {
        nome: 'home', hash: '#/home', attesa: '#riquadro-giri',
        verifica: async (p, dove) => {
          const aree = await p.$$eval('.area-scheda:not([hidden])', x => x.map(a => a.dataset.area));
          registro.controlla(`${dove}: aree a video con SAL e Giri`, aree.includes('giri') && aree.includes('sal'), aree.join(','));
        },
      },
      {
        // L'ingresso: tutti chiusi (Designer, 10/12/2026 19:15, punto 2).
        nome: 'sal', hash: '#/sal', attesa: '#sal-emessi-recenti',
        verifica: async (p, dove) => {
          const celle = await p.$$eval('[data-cella]', x => x.map(c => c.dataset.cella));
          registro.controlla(`${dove}: le celle del riepilogo`, celle.length >= 4, celle.join(','));
          await contiene('#vista', ['Nuovo', 'Serve una tua verifica', 'Da approvare', 'Approvato', 'Da fare per te', 'Documenti'])(p, dove);
          const chiusi = await p.$$eval('[data-linguetta]', x => x.map(b => b.getAttribute('aria-expanded')));
          registro.controlla(`${dove}: all'ingresso tutti i SAL chiusi`, chiusi.length >= 1 && chiusi.every(x => x === 'false') && (await p.$$('.sal-aperto')).length === 0, chiusi.join(','));
          registro.controlla(`${dove}: «Giro dei conteggi · tutti i fornitori»`, (await testo(p, '#sal-giro-titolo')).trim() === 'Giro dei conteggi · tutti i fornitori', await testo(p, '#sal-giro-titolo'));
          const perTe = await p.$$eval('.sal-cella', x => x.map(c => {
            const s = c.querySelector('.sal-per-te');
            const cs = s ? getComputedStyle(s) : null;
            return { cella: c.dataset.cella, n: Number(c.querySelector('.sal-cifra').innerText), t: s ? s.innerText.trim() : '', px: cs ? cs.fontSize : '', colore: cs ? cs.color : '' };
          }));
          const testo2 = await p.evaluate(() => { const d = document.createElement('span'); d.style.color = 'var(--app-testo-2)'; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; });
          const conPerTe = perTe.filter(x => x.t);
          registro.controlla(`${dove}: «N per te» dove il numero della persona è diverso, 15 px in app-testo-2`, conPerTe.length >= 1
            && conPerTe.every(x => /^\d+ per te$/.test(x.t) && parseInt(x.t, 10) !== x.n && x.px === '15px' && x.colore === testo2), JSON.stringify(perTe));
          // Lo stesso nome nella stessa pagina dà lo stesso numero (Designer, 20:09);
          // «0 per te» non si scrive.
          const cellaVer = perTe.find(x => x.cella === 'verifica') || {};
          const gruppoVer = (await testo(p, '#sal-centro-verifica')).trim();
          const mieVer = cellaVer.t ? parseInt(cellaVer.t, 10) : cellaVer.n;
          registro.controlla(`${dove}: «Serve una tua verifica» per te uguale al gruppo di «Da fare per te»`, gruppoVer === `Serve una tua verifica · ${mieVer}`, `${JSON.stringify(cellaVer)} | ${gruppoVer}`);
          registro.controlla(`${dove}: nessun «0 per te»`, perTe.every(x => x.t !== '0 per te'), JSON.stringify(perTe));
          registro.controlla(`${dove}: a destra «Pronti da inviare · 2»`, (await testo(p, '#sal-emessi-titolo')).trim() === 'Pronti da inviare · 2', await testo(p, '#sal-emessi-titolo'));
          const pronti = await p.$$eval('#sal-emessi-recenti [data-emesso]', x => x.map(d => d.dataset.emesso));
          registro.controlla(`${dove}: dentro Gamma, con «Invia al fornitore», e Beta 1; niente «Inviato»`, pronti.slice().sort().join(',') === [GAMMA1, BETA1].sort().join(',')
            && /Invia al fornitore/.test(await testo(p, `#sal-emessi-recenti [data-emesso="${GAMMA1}"]`)) && !/Inviato/.test(await testo(p, '#sal-emessi-recenti')), pronti.join(','));
          registro.controlla(`${dove}: in fondo «Vedi tutti i SAL emessi»`, (await testo(p, '#sal-vedi-emessi')).trim() === 'Vedi tutti i SAL emessi');
        },
      },
      {
        nome: 'sal-aperto', hash: `#/sal?aperto=${encodeURIComponent(CHIAVE_LAMBDA)}`, attesa: '#sal-documenti [data-documento="pdf"]',
        verifica: async (p, dove) => {
          registro.controlla(`${dove}: Lambda aperto in «Da fare per te»`, Boolean(await p.$(`.sal-sal-aperto[data-sal="${CHIAVE_LAMBDA}"]`)));
          const titolo = (await testo(p, '.sal-aperto [id^="sal-centro-da-rivedere-"]')).trim();
          registro.controlla(`${dove}: «Da verificare · 2»`, titolo === 'Da verificare · 2', titolo);
          const altre = (await testo(p, '.sal-altre-centro')).replace(/\s+/g, ' ');
          registro.controlla(`${dove}: «Tutte le altre righe · 4 · … · 4 non ancora validate» (0.65.1: «da verificare» solo per le righe da decidere)`, /Tutte le altre righe · 4/.test(altre) && /4 non ancora validate/.test(altre) && !/da verificare/.test(altre), altre);
          registro.controlla(`${dove}: «! 2 da verificare» nel riassunto e la pillola «Da verificare»`, /2 da verificare/.test(await testo(p, `[data-sal="${CHIAVE_LAMBDA}"] .sal-sal-esiti`))
            && /Da verificare/.test(await testo(p, '.sal-riga-centro .sal-pillola')));
          registro.controlla(`${dove}: «Lavorazione non trovata (LAV99999)»`, /Lavorazione non trovata \(LAV99999\)/.test(await testo(p, '.sal-aperto')) || !(await p.$('.sal-riga-centro[data-riga="2"]')));
          registro.controlla(`${dove}: «Da rivedere» solo come esito della persona, nei pulsanti`, await p.evaluate(() => [...document.querySelectorAll('#sal-da-fare *')]
            .filter(x => [...x.childNodes].some(n => n.nodeType === 3 && /da rivedere/i.test(n.textContent)))
            .every(x => x.closest('.sal-azioni-esito') || x.closest('[data-validazione]'))));
        },
      },
      { nome: 'conteggi', hash: '#/sal/conteggi', attesa: '#sal-tabella tbody tr', verifica: contiene('#vista', ['Serve una tua verifica', 'Da approvare', 'Nuovo', 'Approvato']) },
      { nome: 'conteggi-superati', hash: '#/sal/conteggi?superati=1', attesa: '#sal-tabella tbody tr',
        prepara: async p => {
          if (!(await p.$eval('#sal-filtro-superati', c => c.checked).catch(() => true))) {
            await p.check('#sal-filtro-superati');
            await p.waitForTimeout(500);
          }
        },
        verifica: contiene('#vista', ['Superato da uno più nuovo']) },
      { nome: 'scheda-verifica', hash: scheda(CHIAVE_LAMBDA), attesa: '#sal-compatte',
        prepara: async p => { await apriRiga(1)(p); await apriRiga(2)(p); },
        verifica: async (p, dove) => {
          const pill = await p.$eval('[data-stato]', x => x.innerText.trim()).catch(() => '');
          registro.controlla(`${dove}: pillola «Serve una tua verifica»`, pill === 'Serve una tua verifica', pill);
          await contiene('#vista', ['Contributo magazzino', 'confronto con lo storico dei SAL', 'listino di riferimento MNG', 'Lavorazione non trovata (LAV99999)'])(p, dove);
          registro.controlla(`${dove}: «Da verificare · 2»`, (await testo(p, '#sal-da-rivedere')).trim() === 'Da verificare · 2', await testo(p, '#sal-da-rivedere'));
        } },
      { nome: 'verifica', hash: '#/sal/sospese', attesa: '.sal-voce-sospesa', verifica: contiene('#vista', ['Serve una tua verifica', 'Dal conteggio', 'Dal registro']) },
      { nome: 'emessi', hash: '#/sal/emessi', attesa: '#sal-pronti-da-inviare',
        verifica: async (p, dove) => { await contiene('#vista', ['Pronti da inviare', 'Emessi', 'Inviato, data non registrata'])(p, dove); await inviatoGrigio(p, dove); } },
      { nome: 'emesso-storia', hash: `#/sal/emesso?id=${ALFA1}`, attesa: '#sal-meta-emesso',
        verifica: async (p, dove) => {
          await contiene('#vista', ['data non registrata'])(p, dove);
          registro.controlla(`${dove}: nessun pulsante d'invio`, (await p.$$('#sal-manda, .sal-manda-riga')).length === 0);
        } },
    ];
    // Al telefono: la Home senza Giri (sono per PC), l'elenco al posto del riepilogo.
    // «Inviato …»: il testo in app-testo-2 a 15 px, la spunta in app-ok (punto 3).
    const inviatoGrigio = async (p, dove) => {
      const m = await p.evaluate(() => {
        const col = v => { const d = document.createElement('span'); d.style.color = `var(${v})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; };
        return { testo2: col('--app-testo-2'), ok: col('--app-ok'), righe: [...document.querySelectorAll('.sal-invio-ok')].map(s => ({ c: getComputedStyle(s).color, px: getComputedStyle(s).fontSize, segno: getComputedStyle(s.querySelector('.sal-invio-segno')).color })) };
      });
      registro.controlla(`${dove}: «Inviato …» in app-testo-2 a 15 px, la spunta in app-ok`, m.righe.length >= 1 && m.righe.every(x => x.c === m.testo2 && x.px === '15px' && x.segno === m.ok), JSON.stringify(m).slice(0, 240));
    };
    // Al telefono i titoli delle parti allineati al nome del fornitore, col filo
    // da bordo a bordo, 16 semibold, il numero in app-testo-2 (punto 4).
    const titoliParti = async (p, dove) => {
      const m = await p.evaluate(() => {
        const col = v => { const d = document.createElement('span'); d.style.color = `var(${v})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; };
        const nome = document.querySelector('#sal-lista-emessi .sal-voce .sal-tit');
        const xNome = nome ? Math.round(nome.getBoundingClientRect().left) : -1;
        return { testo2: col('--app-testo-2'), xNome, titoli: [...document.querySelectorAll('#sal-lista-emessi h2.sal-parte-emessi')].map(h => {
          const r = document.createRange(); r.selectNodeContents(h); const xt = Math.round(r.getBoundingClientRect().left);
          const scheda = h.closest('.sal-scheda').getBoundingClientRect(); const b = h.getBoundingClientRect(); const cs = getComputedStyle(h);
          const conta = h.querySelector('.sal-parte-conta');
          return { t: h.innerText.trim(), xt, sinistra: Math.round(b.left - scheda.left), destra: Math.round(scheda.right - b.right), filo: cs.borderBottomWidth, px: cs.fontSize, peso: cs.fontWeight, conta: conta ? getComputedStyle(conta).color : '' };
        }) };
      });
      registro.controlla(`${dove}: «Pronti da inviare» ed «Emessi» allineati al nome del fornitore, filo da bordo a bordo, 16 semibold, numero in app-testo-2`,
        m.titoli.length === 2 && /^Pronti da inviare · \d+$/.test(m.titoli[0].t) && /^Emessi · \d+$/.test(m.titoli[1].t)
        && m.titoli.every(x => Math.abs(x.xt - m.xNome) <= 1 && x.sinistra <= 1 && x.destra <= 1 && x.filo === '1px' && x.px === '16px' && Number(x.peso) >= 600 && x.conta === m.testo2), JSON.stringify(m));
    };
    const PAGINE_TELEFONO = PAGINE_PC.filter(x => x.nome !== 'sal-aperto').map(x => {
      if (x.nome === 'home') return { ...x, attesa: '.home-aree', verifica: null };
      if (x.nome === 'sal') return { nome: 'sal-elenco', hash: '#/sal', attesa: '#sal-corpo :is(.sal-voce, #sal-vuoto, #sal-lista)', verifica: null };
      if (x.nome === 'conteggi' || x.nome === 'conteggi-superati') return { ...x, attesa: '#sal-corpo :is(.sal-voce, #sal-tabella tbody tr, #sal-vuoto)', prepara: x.nome === 'conteggi-superati' ? x.prepara : null };
      if (x.nome === 'emessi') {
        return { ...x, attesa: '#sal-corpo :is(#sal-lista-emessi .sal-voce, #sal-pronti-da-inviare)',
          verifica: async (p, dove) => { await contiene('#vista', ['Inviato, data non registrata'])(p, dove); await inviatoGrigio(p, dove); await titoliParti(p, dove); } };
      }
      return x;
    });

    registro.titolo('Da PC: 1536 e 1920, chiaro e scuro');
    const F = await dispositivo('F', 'Amministratore di prova', PC);
    for (const larghezza of [1536, 1920]) {
      for (const tema of ['chiaro', 'scuro']) {
        for (const pg of PAGINE_PC) await fotografa(F, { larghezza, tema, ...pg });
      }
    }

    registro.titolo('Telefono: 360, chiaro');
    const T = await dispositivo('T', 'Amministratore di prova', TELEFONO);
    for (const pg of PAGINE_TELEFONO) await fotografa(T, { larghezza: 360, tema: 'chiaro', ...pg });

    registro.dice('schermate', `${scritte.length} in ${CARTELLA}`);
    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
