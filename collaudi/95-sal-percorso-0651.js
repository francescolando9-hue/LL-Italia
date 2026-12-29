// Collaudo 95 — il percorso unico del SAL, giro intero (0.65.1, seconda parte;
// consegna dell'11/12/2026 e schizzi del Designer «AppPercorsoSal0651»).
// Funzioni VERE (identità, accesso, SAL) su liste finte con DATI INVENTATI:
// A (Fornitore Prova Alfa, 6 righe: 4 che tornano, 3 e 5 da verificare), B (3
// righe che tornano), il Sospeso di Gamma, un conteggio di «Fornitore Prova
// Lambda» con una lavorazione che il master non ha (LAV99999, riga 2) e uno di
// «Fornitore Prova Delta» con la bozza pronta e il SAL emesso senza indirizzo.
// L'impostazione SAL_DECISIONI_IMPORTO è spenta, come oggi.
//
// PREVISIONE:
//   1  Da fare da PC (1536): «✓ Tocca a te · 3» acceso, lo stesso numero del
//      menu; A e B al passo 1, Delta al passo 4 con «▲ 4 · Invia: manca
//      l'indirizzo» e «Controlla e invia»; sotto, «Conteggi da sistemare» col Sospeso e
//      Lambda («Lavorazione da scegliere: riga 2», «Fatture»); «Tutti · 3»;
//      linguette Da fare / Storico;
//   2  pagina di A, passo 1: briciole, titolo, fascia col passo 1 «adesso»,
//      filtro «✓ Solo da verificare · 2» con le righe 3 e 5 aperte; «Pago il
//      riferimento» e «Non la pago in questo SAL» spenti con la frase; decise 3 e
//      5 col dichiarato, «Va bene per le 4 righe che tornano · 2.195,00 €», poi la
//      barra «Righe tutte decise» e «Approva · 3.535,00 €»;
//   3  Approva: una richiesta PreparaBozza «Nuova» per A; fascia al passo 3;
//      nella barra l'ora della bozza (quandoBozza); in Da fare A al passo 3;
//   4  bozza pronta (simulata come la scrive il giro): passo 4 col riquadro
//      Invio (A, Allegati, Parte, «Invia al fornitore»), «La bozza che parte»,
//      «Documenti del SAL n. 3» col percorso intero, senza «Apri il PDF»;
//      «Invia al fornitore»: «Annulla» per 5 secondi, poi una richiesta InviaSal;
//      in Da fare «4 · Invia: programmato» con «Parte …»;
//   5  partito (simulato): A fuori da Da fare; in Storico › Emessi «✓ Inviato il
//      GG/MM/AAAA alle hh:mm»; nella pagina di A «Apri il PDF» apre il PDF nella
//      colonna di destra («Il PDF come è partito al fornitore.»);
//   6  al telefono (360): Da fare e la pagina di B senza scorrimento di lato,
//      l'avviso di Delta, i pulsanti della decisione alti almeno 44;
//   7  nessun errore in console né nel registro delle funzioni.
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');
const { nuovoTelefono } = require('./aiuto');

// Tavole per il Designer dei ritocchi della terza prova (leva SCHERMATE, solo con schermate-0770-sal.js).
const tavola = async (p, nome, sel) => {
  if (!process.env.SCHERMATE) return;
  fs.mkdirSync(process.env.SCHERMATE, { recursive: true });
  for (const [tema, T] of [['light', 'Chiaro'], ['dark', 'Scuro']]) {
    await p.emulateMedia({ colorScheme: tema });
    await p.waitForTimeout(200);
    const el = sel ? await p.$(sel) : null;
    await (el || p).screenshot({ path: path.join(process.env.SCHERMATE, `AppRitocchiSal${nome}1536${T}${process.env.TIMBRO || ''}Claude.png`), ...(el ? {} : { fullPage: true }) });
  }
  await p.emulateMedia({ colorScheme: 'light' });
};

const TOKEN = 'LLI-SEGN-collaudo-0651-percorso';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const spazi = t => String(t || '').replace(/\s+/g, ' ').trim();
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];

// Percorsi di prova su un'unità inventata (X:), composti qui (collaudo 22).
const percorsoProva = (...parti) => ['X:', 'Archivio di prova', ...parti].join('\\');
const ALFA3 = '202612111200SalProvaAlfa3';
const DELTA1 = '202612101200SalProvaDelta1';
const PDF_ALFA3 = percorsoProva('Cantiere di prova Uno', 'SAL emessi dei fornitori', 'Fornitore Prova Alfa', '2026', `${ALFA3}.pdf`);
const BOZZA_A = percorsoProva('Cantiere di prova Uno', 'Bozze dei nostri SAL', '202612111200BozzaProvaAlfa3.xlsx');
const CHIAVE_DELTA = 'FornitoreProvaDelta/202612091955ConteggioProva4.xlsx|PRV1';
const CHIAVE_LAMBDA = 'FornitoreProvaLambda/202612091958ConteggioProva5.xlsx|PRV2';
const PREFISSO = '20261211120000';

module.exports = {
  nome: 'SAL: il percorso unico, giro intero (0.65.1)',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeSal } = await imp('src/liste-sal.js');
    const { creaSal, rispostaHttpSal } = await imp('src/sal.js');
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
    finte.stato.invio = true;
    const { CHIAVE_A, CHIAVE_B } = finteMod;
    const d = finte.dati;
    let id = 9500;
    // Un conteggio in più con le righe copiate da B (3 che tornano).
    const aggiungi = (chiave, campi, extraRighe = () => ({})) => {
      d.ConteggiSalProva.push({ ...d.ConteggiSalProva.find(x => x.Title === CHIAVE_B), ID: id++, Title: chiave, ...campi });
      for (const r of d.RigheConteggiSalProva.filter(x => x.ChiaveConteggio === CHIAVE_B)) {
        const n = Number(String(r.Title).split('|').pop());
        d.RigheConteggiSalProva.push({ ...r, ID: id++, Title: `${chiave}|${n}`, ChiaveConteggio: chiave, ...extraRighe(n) });
      }
    };
    aggiungi(CHIAVE_DELTA, { Fornitore: 'Fornitore Prova Delta', Commessa: 'PRV1', Stato: 'BozzaPronta', NumeroSal: 1, BozzaSal: 'Archivio/Bozze/BozzaProvaDelta1.xlsx' });
    aggiungi(CHIAVE_LAMBDA, { Fornitore: 'Fornitore Prova Lambda', Commessa: 'PRV2', Stato: 'Verificato', NumeroSal: 2 }, n => (n === 2 ? { Lavorazione: 'LAV99999' } : {}));
    // Il SAL emesso di Delta, nato dopo il primo invio dell'app, senza indirizzo.
    d.SalEmessiSalProva.push({
      ID: id++, Title: DELTA1, Fornitore: 'Fornitore Prova Delta', Commessa: 'PRV1', SerieSal: 'Serie di prova', Genere: 'Lavori', NumeroSal: 1,
      DataSal: '2026-12-10T12:00:00Z', PeriodoDa: '', PeriodoA: '', ImportoSal: 500, Credito: 475, Ritenuta: 25, PercorsoPdf: `Archivio/SL/${DELTA1}.pdf`,
      EmessoIl: '2026-12-10T15:00:00Z', ChiaveConteggio: CHIAVE_DELTA, UltimoGiro: '2026-12-10T15:00:00Z', InvioNome: 'Fornitore Prova Delta', InvioA: '',
    });

    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    // Le righe di Delta già decise (la bozza è pronta).
    for (const n of [1, 2, 3]) {
      d.ValidazioniSalProva.push({
        ID: id++, Title: `evento-prova-${id}`, ChiaveRiga: `${CHIAVE_DELTA}|${n}`, IdPersona: idDi('Amministratore di prova'), Persona: 'Amministratore di prova',
        Esito: 'Va bene', Nota: '', Quando: '2026-12-10T09:00:00Z', GiratoDa: '', GiratoIl: '', Dispositivo: 'collaudo',
      });
    }

    const liste = creaListeSal({ sito, chiama: finte.chiama, leggiBinario: finte.leggiFile, ora: () => Date.now() });
    const sal = creaSal({ identita, liste, token: TOKEN });
    const giri = creaGiri({
      identita, token: TOKEN, ora: () => ORA_COLLAUDO,
      liste: creaListeGiri({ sito, chiama: (...a) => creaListaGiriFinta({ righe: corseDiProva() }).chiama(...a) }),
    });
    const registroFunzioni = [];
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/sal')) {
        const r = await sal.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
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
    const vai = async (p, hash, sel) => {
      await p.goto(`${app.indirizzo}/index.html${hash}`);
      await p.reload();
      await p.waitForSelector(sel, { timeout: 20000 });
      await p.waitForTimeout(400);
    };
    const scheda = chiave => `#/sal/scheda?chiave=${encodeURIComponent(chiave)}`;
    const attendi = (p, f, arg) => p.waitForFunction(f, arg, { timeout: 15000 }).catch(() => {});
    const richieste = tipo => d.RichiesteGiroSalProva.filter(r => r.Tipo === tipo);
    const rigaDf = (p, chiave) => p.$eval(`#sal-da-fare [data-sal="${chiave}"]`, x => x.innerText.replace(/\s+/g, ' ').trim()).catch(() => '');
    const dalModulo = (p, nome, ...argomenti) => p.evaluate(async ([n, a]) => (await import('./modules/sal/passi.js'))[n](...a), [nome, argomenti]);

    // --- 1 Da fare --------------------------------------------------------------------------
    registro.titolo('1 Da fare da PC: una tabella, «Tocca a te», i conteggi da sistemare');
    const F = await dispositivo('F', 'Amministratore di prova', PC);
    const f = F.pagina;
    await vai(f, '#/sal', '#sal-da-fare');
    await attendi(f, () => Boolean(document.querySelector('#barra-moduli .voce-moduli[data-modulo="sal"] .voce-numero')));
    const menu = spazi(await testo(f, '#barra-moduli .voce-moduli[data-modulo="sal"] .voce-numero'));
    const filtroTe = spazi(await testo(f, '[data-filtro="te"]'));
    const acceso = await f.$eval('[data-filtro="te"]', b => b.getAttribute('aria-pressed')).catch(() => '');
    registro.controlla('«✓ Tocca a te · 3» acceso, lo stesso numero del menu', acceso === 'true' && filtroTe === '✓ Tocca a te · 3' && menu === '3', `${acceso} | ${filtroTe} | menu ${menu}`);
    const chiavi = await f.$$eval('#sal-df-tabella tr[data-sal]', x => x.map(r => `${r.dataset.sal}#${r.dataset.passo}`));
    registro.controlla('A e B al passo 1, Delta al passo 4', chiavi.length === 3 && chiavi.includes(`${CHIAVE_A}#1`) && chiavi.includes(`${CHIAVE_B}#1`) && chiavi.includes(`${CHIAVE_DELTA}#4`), chiavi.join(' | '));
    const rigaA = await rigaDf(f, CHIAVE_A);
    registro.controlla('A: «1 · Verifica righe: 2 da verificare», tocca a te, «Verifica le righe»', /1 · Verifica righe: 2 da verificare/.test(rigaA) && /Te/.test(rigaA) && /Verifica le righe/.test(rigaA), rigaA);
    const rigaDelta = await rigaDf(f, CHIAVE_DELTA);
    await tavola(f, 'Tavola5DaFareSenzaIndirizzo', null);
    // Designer, 11/12/2026 12:15, punto 5: niente «Aggiungi l'indirizzo» (nell'app
    // non c'è dove aggiungerlo); la frase lunga sta solo nella pagina.
    registro.controlla('Delta: «▲ 4 · Invia: manca l\'indirizzo» e «Apri il SAL» (non «Controlla e invia»), niente «Aggiungi l\'indirizzo» né frase lunga',
      rigaDelta.includes('▲ 4 · Invia: manca l\'indirizzo') && rigaDelta.includes('Apri il SAL') && !rigaDelta.includes('Controlla e invia') && !rigaDelta.includes('Aggiungi l\'indirizzo') && !rigaDelta.includes('Si aggiunge'), rigaDelta);
    const sistemare = await f.$$eval('#sal-da-sistemare [data-sistemare]', x => x.map(r => ({ chiave: r.dataset.sistemare, testo: r.innerText.replace(/\s+/g, ' ').trim() })));
    const lambda = sistemare.find(x => x.chiave === CHIAVE_LAMBDA) || { testo: '' };
    registro.controlla('«Conteggi da sistemare»: il Sospeso e Lambda', sistemare.length === 2 && sistemare.some(x => x.chiave === finteMod.CHIAVE_SOSPESO), sistemare.map(x => x.chiave).join(' | '));
    registro.controlla('Lambda: «Lavorazione da scegliere: riga 2», tocca alle Fatture', /Lavorazione da scegliere: riga 2/.test(lambda.testo) && /Fatture/.test(lambda.testo), lambda.testo);
    const sotto = await f.evaluate(() => {
      const a = document.querySelector('#sal-da-fare');
      const b = document.querySelector('#sal-da-sistemare');
      return Boolean(a && b) && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) > 0;
    });
    registro.controlla('i conteggi da sistemare stanno sotto la tabella', sotto);
    await f.click('[data-filtro="tutti"]');
    await f.waitForTimeout(200);
    const filtroTutti = spazi(await testo(f, '[data-filtro="tutti"]'));
    registro.controlla('«Tutti · 3» si accende', filtroTutti === '✓ Tutti · 3', filtroTutti);
    const linguette = await f.$$eval('.sal-schede a, .sal-schede [role="tab"], nav a[href^="#/sal"]', x => x.map(a => a.innerText.trim()).filter(Boolean));
    registro.controlla('linguette «Da fare» e «Storico»', linguette.includes('Da fare') && linguette.includes('Storico'), linguette.join(' | '));

    // --- 2 La pagina di A, passo 1 ----------------------------------------------------------
    registro.titolo('2 La pagina di A: le righe da verificare, una decisione per riga');
    await f.click(`#sal-da-fare [data-sal="${CHIAVE_A}"] .sal-df-azione`);
    await f.waitForSelector('#sal-fascia', { timeout: 20000 });
    await f.waitForTimeout(300);
    const briciole = spazi(await testo(f, '.sal-briciole'));
    const titolo = spazi(await testo(f, '#sal-titolo'));
    registro.controlla('briciole «SAL › Da fare › Fornitore Prova Alfa» e titolo col fornitore e il SAL n. 3',
      /SAL › Da fare › Fornitore Prova Alfa/.test(briciole) && /Fornitore Prova Alfa/.test(titolo) && /SAL n\. 3/.test(titolo), `${briciole} | ${titolo}`);
    const passi = await f.$$eval('#sal-fascia [data-passo]', x => x.map(l => l.dataset.stato).join(','));
    registro.controlla('fascia: passo 1 adesso, gli altri dopo', passi === 'adesso,dopo,dopo,dopo', passi);
    const filtroRighe = spazi(await testo(f, '[data-filtro-righe="verifica"]'));
    const righeViste = await f.$$eval('#sal-righe-elenco .sal-rt-riga', x => x.map(r => r.dataset.riga).join(','));
    registro.controlla('«✓ Solo da verificare · 2»: le righe 3 e 5', filtroRighe === '✓ Solo da verificare · 2' && righeViste === '3,5', `${filtroRighe} | ${righeViste}`);
    // Decisione 4 del Designer (11/12/2026 12:15): con l'impostazione spenta
    // solo «Pago il dichiarato · importo», niente pulsanti spenti né frase.
    const comandi3 = await f.$$eval('#sal-riga-3 .sal-paga', x => x.map(b => `${b.dataset.pagamento}:${b.disabled}`));
    const spenta = await f.$('#sal-riga-3 [data-decisione-spenta], #sal-riga-3 .sal-paga[disabled]');
    registro.controlla('impostazione spenta: solo «Pago il dichiarato», nessun pulsante spento né frase', comandi3.join(',') === 'dichiarato:false' && !spenta, comandi3.join(' | '));
    const nonDecisa = await f.$eval('#sal-riga-3', r => (r.innerText.match(/non ancora decisa/gi) || []).length).catch(() => -1);
    registro.controlla('«Non ancora decisa» una volta sola, nella riga (punto D)', nonDecisa === 1, String(nonDecisa));
    const testaPagina = await f.evaluate(() => {
      const v = document.querySelector('#vista');
      const titoli = [...v.querySelectorAll('.titolo-pagina')].map(h => h.innerText.trim());
      const ind = v.querySelector('#indietro');
      const bri = v.querySelector('.sal-briciole');
      const ri = ind && ind.getBoundingClientRect(); const rb = bri && bri.getBoundingClientRect();
      return { titoli, stessaRiga: Boolean(ri && rb) && Math.abs((ri.top + ri.bottom) / 2 - (rb.top + rb.bottom) / 2) < 12 && rb.left > ri.right, piede: /Con «Tutte» si vedono/.test(v.innerText) };
    });
    registro.controlla('niente titolo «SAL» della shell; «Indietro» e le briciole sulla stessa riga; niente frase sotto i filtri (decisione 1, punto C)',
      testaPagina.titoli.length === 1 && testaPagina.titoli[0] !== 'SAL' && testaPagina.stessaRiga && !testaPagina.piede, JSON.stringify(testaPagina));
    registro.controlla('«Girato a» al passo 1', Boolean(await f.$('#sal-giri')));
    for (const n of [3, 5]) {
      await f.click(`#sal-riga-${n} .sal-paga[data-pagamento="dichiarato"]`);
      await attendi(f, k => /Riga \d/.test((document.querySelector('#sal-esito') || {}).innerText || '') && !document.querySelector(`#sal-riga-${k} .sal-paga[data-pagamento="dichiarato"][disabled]`), n);
      await f.waitForTimeout(400);
    }
    const esito = spazi(await testo(f, '#sal-esito'));
    registro.controlla('l\'esito della decisione: «Riga 5: pago il dichiarato.»', esito.includes('Riga 5: pago il dichiarato.'), esito);
    const scritte = d.ValidazioniSalProva.filter(v => v.Esito && [`${CHIAVE_A}|3`, `${CHIAVE_A}|5`].includes(v.ChiaveRiga));
    registro.controlla('due validazioni «Va bene» scritte, senza la colonna Pagamento (impostazione spenta)', scritte.length === 2 && scritte.every(v => v.Esito === 'Va bene' && !('Pagamento' in v)), JSON.stringify(scritte.map(v => [v.ChiaveRiga, v.Esito])));
    const vaBene = spazi(await testo(f, '#sal-tutte-verdi'));
    registro.controlla('«Va bene per le 4 righe che tornano · 2.195,00 €»', vaBene === 'Va bene per le 4 righe che tornano · 2.195,00 €', vaBene);
    const barra1 = spazi(await testo(f, '#sal-barra'));
    registro.controlla('barra: «Decise 2 di 6» e «Dopo: 2 · Approva»', /Decise 2 di 6/.test(barra1) && /Dopo: 2 · Approva/.test(barra1), barra1);
    await f.click('#sal-tutte-verdi');
    await f.waitForSelector('#sal-approva', { timeout: 15000 }).catch(() => {});
    await f.waitForTimeout(300);
    const approva = spazi(await testo(f, '#sal-approva'));
    const barra2 = spazi(await testo(f, '#sal-barra-decise'));
    registro.controlla('barra: «Righe tutte decise» e «Approva · 3.535,00 €»', barra2 === 'Righe tutte decise' && approva === 'Approva · 3.535,00 €', `${barra2} | ${approva}`);
    const fascia2 = await f.$$eval('#sal-fascia [data-passo]', x => x.map(l => l.dataset.stato).join(','));
    const sotto1 = spazi(await testo(f, '#sal-fascia [data-passo="1"] .sal-fascia-sotto'));
    registro.controlla('fascia: passo 1 fatto (tu, con la data), passo 2 adesso', fascia2 === 'fatto,adesso,dopo,dopo' && /^tu, \d\d\/\d\d\/\d{4}$/.test(sotto1), `${fascia2} | ${sotto1}`);

    // --- 3 Approva --------------------------------------------------------------------------
    registro.titolo('3 Approva: la richiesta della bozza e l\'ora');
    await f.click('#sal-approva');
    await f.waitForSelector('#sal-barra-quando', { timeout: 15000 }).catch(() => {});
    await f.waitForTimeout(300);
    const bozze = richieste('PreparaBozza');
    registro.controlla('una richiesta PreparaBozza «Nuova» per A', bozze.length === 1 && bozze[0].Title === CHIAVE_A && bozze[0].Stato === 'Nuova', JSON.stringify(bozze.map(r => [r.Title, r.Stato])));
    const quando = spazi(await testo(f, '#sal-barra-quando'));
    const quandoAtteso = await dalModulo(f, 'quandoBozza');
    registro.controlla('nella barra solo l\'ora: quandoBozza', quando === quandoAtteso, `${quando} | atteso ${quandoAtteso}`);
    const fascia3 = await f.$$eval('#sal-fascia [data-passo]', x => x.map(l => l.dataset.stato).join(','));
    registro.controlla('fascia al passo 3', fascia3 === 'fatto,fatto,adesso,dopo', fascia3);
    await f.click('[data-filtro-righe="tutte"]').catch(() => {});
    await f.waitForTimeout(200);
    if (!(await f.$('#sal-riga-1 .sal-rt-dettaglio'))) await f.click('#sal-riga-1 .sal-rt-sommario').catch(() => {});
    await f.waitForTimeout(200);
    const ferme = spazi(await testo(f, '#sal-riga-1 [data-decisioni-ferme]'));
    const pagaDopo = await f.$$('.sal-paga');
    registro.controlla('dal passo 3 le decisioni non si cambiano più da qui', ferme.startsWith('Approvato') && pagaDopo.length === 0, `${ferme} | ${pagaDopo.length}`);
    await vai(f, '#/sal', '#sal-da-fare');
    await f.click('[data-filtro="tutti"]').catch(() => {});
    await f.waitForTimeout(200);
    const rigaA3 = await rigaDf(f, CHIAVE_A);
    registro.controlla('in Da fare A al passo 3, col giro e l\'ora', /3 · Bozza: in preparazione/.test(rigaA3) && rigaA3.includes(quandoAtteso), rigaA3);

    // --- 4 Bozza pronta e invio -------------------------------------------------------------
    registro.titolo('4 Bozza pronta: il passo 4, «Invia al fornitore»');
    // Come lo scrive il giro: la richiesta fatta, la bozza e il SAL emesso.
    Object.assign(bozze[0], { Stato: 'Fatta' });
    Object.assign(d.ConteggiSalProva.find(x => x.Title === CHIAVE_A), { Stato: 'BozzaPronta', BozzaSal: BOZZA_A });
    const emessoIl = new Date().toISOString();
    d.SalEmessiSalProva.push({
      ID: id++, Title: ALFA3, Fornitore: 'Fornitore Prova Alfa', Commessa: 'SNZ2.2', SerieSal: 'Serie di prova', Genere: 'Lavori', NumeroSal: 3,
      DataSal: emessoIl, PeriodoDa: '', PeriodoA: '', ImportoSal: 3535, Credito: 3358.25, Ritenuta: 176.75, PercorsoPdf: PDF_ALFA3,
      EmessoIl: emessoIl, ChiaveConteggio: CHIAVE_A, UltimoGiro: emessoIl, InvioNome: 'Alfa Prova srl', InvioA: 'A: ufficio@alfa-prova.invalid',
    });
    await vai(f, scheda(CHIAVE_A), '#sal-fascia');
    await f.waitForSelector('#sal-invio-riassunto', { timeout: 15000 }).catch(() => {});
    const fascia4 = await f.$$eval('#sal-fascia [data-passo]', x => x.map(l => l.dataset.stato).join(','));
    registro.controlla('fascia al passo 4', fascia4 === 'fatto,fatto,fatto,adesso', fascia4);
    const riassunto = spazi(await testo(f, '#sal-invio-riassunto'));
    const manda = await f.$eval('#sal-manda-subito', b => ({ testo: b.innerText.trim(), verde: b.classList.contains('btn-successo') })).catch(() => ({}));
    registro.controlla('riquadro Invio: A, l\'allegato, quando parte e «Invia al fornitore» verde pieno',
      /^A ufficio@alfa-prova\.invalid/.test(riassunto) && /Allegato PDF del SAL n\. 3/.test(riassunto) && /Parte entro|Parte domani|Parte alle/.test(riassunto)
        && manda.testo === 'Invia al fornitore' && manda.verde, `${riassunto} | ${JSON.stringify(manda)}`);
    registro.controlla('«La bozza che parte» c\'è, senza barra in fondo', Boolean(await f.$('#sal-bozza-che-parte')) && !(await f.$('#sal-barra')));
    // Punto B e decisioni 2 e 3 del Designer (11/12/2026 12:15).
    const testa4 = `${spazi(await testo(f, '#sal-totale-nome'))} | ${spazi(await testo(f, '#sal-da-pagare'))} | ${spazi(await testo(f, '#sal-totale-sotto'))}`;
    registro.controlla('col PDF: «Importo del SAL 3.535,00 €», sotto «ritenuta 176,75 € · da pagare 3.358,25 €»',
      testa4.replace(/\s/g, ' ') === 'Importo del SAL | 3.535,00 € | ritenuta 176,75 € · da pagare 3.358,25 €', testa4);
    const senzaAnteprima = spazi(await testo(f, '#sal-bozza-senza-anteprima'));
    registro.controlla('sotto la bozza «Per ora si apre da Esplora file: qui si vede dopo l\'invio.»', senzaAnteprima === 'Per ora si apre da Esplora file: qui si vede dopo l\'invio.', senzaAnteprima);
    registro.controlla('al passo 4 niente «Girato a» né «Emesso: SAL n. …»', !(await f.$('#sal-giri')) && !(await f.$('#sal-collegati [data-emesso]')));
    const docTitolo = spazi(await testo(f, '#sal-documenti h2'));
    const comandiPdf = await f.$$eval('#sal-documenti [data-documento="pdf"] .btn', x => x.map(b => b.innerText.trim()));
    const percorsoPdf = await f.$eval('#sal-documenti [data-documento="pdf"] [data-percorso-intero]', p => p.textContent).catch(() => '');
    registro.controlla('«Documenti del SAL n. 3»: il PDF col percorso intero e solo «Copia il percorso» (non ancora mandato)',
      /Documenti del SAL n\. 3/.test(docTitolo) && comandiPdf.join(' | ') === 'Copia il percorso' && percorsoPdf === PDF_ALFA3, `${docTitolo} | ${comandiPdf.join(' | ')} | ${percorsoPdf}`);
    // Al telefono «Copia il percorso» non c'è in nessun riquadro (Designer,
    // 11/12/2026 16:00): in «La bozza che parte» il percorso intero e la frase del telefono.
    const T4 = await dispositivo('T4', 'Amministratore di prova', TELEFONO);
    await vai(T4.pagina, scheda(CHIAVE_A), '#sal-bozza-che-parte');
    const bozzaTel = await T4.pagina.$eval('#sal-bozza-che-parte', s => ({
      copia: s.querySelectorAll('.sal-copia-percorso, .sal-file').length,
      intero: (s.querySelector('[data-percorso-intero]') || {}).textContent || '',
      frase: ((s.querySelector('#sal-bozza-senza-anteprima') || {}).textContent || '').trim(),
    })).catch(() => ({}));
    const copieTel = await T4.pagina.$$eval('#vista .sal-copia-percorso', x => x.length);
    registro.controlla('al telefono «La bozza che parte»: percorso intero, «Dal telefono questo file non si apre: aprilo dal PC.», nessun «Copia il percorso» in pagina',
      bozzaTel.copia === 0 && copieTel === 0 && bozzaTel.intero === PDF_ALFA3 && bozzaTel.frase === 'Dal telefono questo file non si apre: aprilo dal PC.', `${JSON.stringify(bozzaTel)} | ${copieTel}`);
    await f.click('#sal-manda-subito');
    await attendi(f, () => /Annulla/.test((document.querySelector('#sal-invio') || {}).innerText || ''));
    const conAnnulla = spazi(await testo(f, '#sal-invio'));
    registro.controlla('«Annulla» per 5 secondi, nessuna richiesta ancora', /Annulla/.test(conAnnulla) && richieste('InviaSal').length === 0, conAnnulla);
    await f.waitForTimeout(6500);
    const invii = richieste('InviaSal');
    registro.controlla('dopo 5 secondi una richiesta InviaSal per il SAL di A', invii.length === 1 && invii[0].Title === ALFA3 && invii[0].Stato === 'Nuova', JSON.stringify(invii.map(r => [r.Title, r.Stato])));
    await vai(f, '#/sal', '#sal-da-fare');
    await f.click('[data-filtro="tutti"]').catch(() => {});
    await f.waitForTimeout(200);
    const rigaA4 = await rigaDf(f, CHIAVE_A);
    const parte = `Parte ${await dalModulo(f, 'quandoParte')}`;
    registro.controlla('in Da fare «4 · Invia: programmato» con «Parte …»', /4 · Invia: programmato/.test(rigaA4) && rigaA4.includes(parte), `${rigaA4} | atteso ${parte}`);

    // --- 5 Partito --------------------------------------------------------------------------
    registro.titolo('5 Partito: lo Storico e «Apri il PDF» nella colonna');
    // Ritocchi della terza prova (n. 62): la pagina di A, aperta mentre la mail è programmata, si aggiorna da sola
    // quando il giro l'ha presa (ogni 30 secondi), senza ricaricarla.
    await vai(f, scheda(CHIAVE_A), '#sal-fascia');
    const prima = spazi(await testo(f, '#sal-invio'));
    registro.controlla('pagina di A aperta al passo 4: la mail è programmata, non partita', /Parte/.test(prima) && !(await f.$('#sal-inviato')), prima);
    const inviatoIl = new Date().toISOString();
    Object.assign(invii[0], { Stato: 'Fatta' });
    Object.assign(d.SalEmessiSalProva.find(x => x.Title === ALFA3), { EsitoInvio: 'Inviato', InviatoIl: inviatoIl, InviatoA: 'ufficio@alfa-prova.invalid' });
    Object.assign(d.ConteggiSalProva.find(x => x.Title === CHIAVE_A), { Stato: 'Emesso' });
    finteMod.aggiungiEmissione(d, PREFISSO, [ALFA3], { Inviata: inviatoIl, A: 'ufficio@alfa-prova.invalid', Cc: null, Oggetto: 'SAL di prova', IdMessaggio: '<prova95@posta.invalid>' });
    await f.waitForSelector('#sal-inviato', { timeout: 40000 }).catch(() => {});
    const daSola = spazi(await testo(f, '#sal-inviato'));
    registro.controlla('entro 30 secondi, senza ricaricare, al posto della frase c\'è «✓ Inviato il …»', /^✓ Inviato il \d\d\/\d\d\/\d{4} alle \d\d:\d\d$/.test(daSola), daSola);
    await vai(f, '#/sal', '#sal-da-fare');
    await f.click('[data-filtro="tutti"]').catch(() => {});
    await f.waitForTimeout(200);
    registro.controlla('A non è più in Da fare', !(await f.$(`#sal-da-fare [data-sal="${CHIAVE_A}"]`)));
    await vai(f, '#/sal/emessi', '.sal-vista');
    await f.waitForTimeout(500);
    const emessiTesto = spazi(await f.evaluate(() => document.querySelector('#app, main, body').innerText));
    const g = new Date(inviatoIl);
    const due = n => String(n).padStart(2, '0');
    const atteso = `✓ Inviato il ${due(g.getDate())}/${due(g.getMonth() + 1)}/${g.getFullYear()} alle ${due(g.getHours())}:${due(g.getMinutes())}`;
    // Nella tabella dello Storico il mandato è il caso normale: stesse parole,
    // senza la spunta (Designer, 28/12/2026, «Mercury»).
    const inTabella = atteso.replace('✓ ', '');
    registro.controlla(`Storico › Emessi: «${inTabella}», senza spunta`, emessiTesto.includes(inTabella) && !emessiTesto.includes(atteso), emessiTesto.slice(0, 300));
    // Punto A (Designer, 11/12/2026 12:15): lo Storico si legge e basta; Delta
    // (non partito, col conteggio) sta in «Da fare»; Beta noleggio, senza
    // conteggio e non partito, resta qui senza pulsante.
    const storico = await f.evaluate(() => ({
      pulsanti: document.querySelectorAll('#sal-tabella-emessi .btn, #sal-tabella-emessi button').length,
      delta: Boolean(document.querySelector('#sal-tabella-emessi tr[data-id="202612101200SalProvaDelta1"]')),
      daInviare: [...document.querySelectorAll('#sal-pronti-da-inviare tr[data-id]')].map(r => r.dataset.id),
    }));
    registro.controlla('Storico › Emessi: nessun pulsante, Delta non c\'è, in «Da inviare» solo Beta (senza conteggio)',
      storico.pulsanti === 0 && !storico.delta && storico.daInviare.join(',') === '202612011200SalProvaBeta1', JSON.stringify(storico));
    await vai(f, scheda(CHIAVE_A), '#sal-fascia');
    const inviato = spazi(await testo(f, '#sal-inviato'));
    await tavola(f, 'Tavola6PaginaInviato', null);
    registro.controlla('pagina di A: «✓ Inviato il …»', inviato.includes(atteso), inviato);
    const fascia5 = await f.$$eval('#sal-fascia [data-passo]', x => x.map(l => l.dataset.stato).join(','));
    registro.controlla('fascia coi quattro passi fatti', fascia5 === 'fatto,fatto,fatto,fatto', fascia5);
    await f.waitForSelector('#sal-documenti [data-documento="pdf"] .sal-apri-pdf', { timeout: 15000 }).catch(() => {});
    const comandi5 = await f.$$eval('#sal-documenti [data-documento="pdf"] .btn', x => x.map(b => b.innerText.trim()));
    registro.controlla('il PDF mandato: «Apri il PDF» e accanto «Copia il percorso»', comandi5.join(' | ') === 'Apri il PDF | Copia il percorso', comandi5.join(' | '));
    registro.controlla('da partito niente riquadro «Invio» (né «Invia di nuovo») nella pagina; «Emesso: SAL n. 3» sì (punto G, decisione 2)',
      !(await f.$('#sal-invio')) && !(await f.$('#sal-manda')) && Boolean(await f.$('#sal-collegati [data-emesso]')));
    await f.click('#sal-documenti [data-documento="pdf"] .sal-apri-pdf');
    await attendi(f, () => /^blob:/.test((document.querySelector('#sal-pdf-colonna iframe, #sal-pdf-colonna embed, #sal-pdf-colonna object') || {}).src || (document.querySelector('#sal-pdf-colonna object') || {}).data || ''));
    const colonna = await f.evaluate(() => {
      const c = document.querySelector('#sal-pdf-colonna');
      const x = c && c.querySelector('iframe, embed, object');
      return c ? { testo: c.innerText.replace(/\s+/g, ' ').trim(), src: x ? (x.src || x.data || '') : '', visibile: c.getBoundingClientRect().width > 200 } : null;
    });
    registro.controlla('da PC il PDF si apre nella colonna di destra, da un blob:, con «Il PDF come è partito al fornitore.»',
      Boolean(colonna) && /^blob:/.test(colonna.src) && colonna.visibile && colonna.testo.includes('Il PDF come è partito al fornitore.'), JSON.stringify(colonna && { ...colonna, src: colonna.src.slice(0, 5) }));

    // --- 6 Al telefono ----------------------------------------------------------------------
    registro.titolo('6 Al telefono (360)');
    const T = await dispositivo('T', 'Amministratore di prova', TELEFONO);
    const t = T.pagina;
    await vai(t, '#/sal', '#sal-da-fare');
    const largo = () => t.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const l1 = await largo();
    const voci = await t.$$eval('#sal-df-lista [data-sal]', x => x.length);
    const avvisoTel = spazi(await testo(t, `#sal-df-lista [data-sal="${CHIAVE_DELTA}"] .sal-df-attenzione`));
    registro.controlla('Da fare: le voci in lista, niente scorrimento di lato', voci === 2 && l1 <= 0, `${voci} voci | ${l1} px`);
    registro.controlla('Delta anche al telefono: «▲ 4 · Invia: manca l\'indirizzo»', avvisoTel === '▲ 4 · Invia: manca l\'indirizzo', avvisoTel);
    // Punto E (Designer, 11/12/2026 12:15): «Tocca a te», «Da pagare N €», il filtro su una riga.
    const voceB = spazi(await testo(t, `#sal-df-lista [data-sal="${CHIAVE_B}"]`));
    const lambdaTel = spazi(await testo(t, `#sal-da-sistemare [data-sistemare="${CHIAVE_LAMBDA}"]`));
    const filtroAlto = await t.$eval('[data-filtro="te"]', b => ({ h: Math.round(b.getBoundingClientRect().height), riga: parseFloat(getComputedStyle(b).lineHeight) || 24 })).catch(() => ({ h: 0, riga: 0 }));
    registro.controlla('al telefono «Tocca a te», «Da pagare N €», «Tocca alle Fatture» e «✓ Tocca a te · N» su una riga',
      /Tocca a te/.test(voceB) && /Da pagare \d[\d.]*,\d\d\s€/.test(voceB) && /Tocca alle Fatture/.test(lambdaTel) && (lambdaTel.match(/Tocca alle Fatture/g) || []).length === 1 && filtroAlto.h <= 60,
      `${voceB} | ${lambdaTel} | ${JSON.stringify(filtroAlto)}`);
    await vai(t, scheda(CHIAVE_B), '#sal-fascia');
    const l2 = await largo();
    await t.click('[data-filtro-righe="tutte"]').catch(() => {});
    await t.click('#sal-riga-1 .sal-rt-sommario').catch(() => {});
    await t.waitForTimeout(300);
    const alti = await t.$$eval('#sal-riga-1 .sal-paga', x => x.map(b => Math.round(b.getBoundingClientRect().height)));
    registro.controlla('pagina di B: niente scorrimento di lato, pulsanti della decisione alti almeno 44', l2 <= 0 && (await largo()) <= 0 && alti.length > 0 && alti.every(h => h >= 44), `${l2} px | ${alti.join(',')}`);

    registro.titolo('Console');
    registro.controlla('nel registro delle funzioni niente', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
