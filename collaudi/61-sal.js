// Collaudo 61 — SAL (0.63.0, consegna §1–6): elenco dei conteggi, «da
// guardare», scheda coi tre confronti, «Gira a…», validazione riga per riga,
// «Va bene per tutte le verdi», «Prepara la bozza».
//
// Banco: le funzioni vere (src/sal.js, src/liste-sal.js, src/identita.js,
// src/accesso.js) su tabelle in memoria e sulle gemelle finte del SAL
// (funzioni/collaudi/liste-sal-finte.js). DATI INVENTATI: conteggio A (SNZ2.2,
// Verificato, 6 righe: 4 verdi e 2 gialle; la 2 con la quantità di progetto,
// la 3 «non nel modello», lavorazione «N/D» su tutte); B (MNG, Verificato, 3
// verdi); un Sospeso senza commessa; un Emesso. Persone inventate:
// «Amministratore di prova» (supervisiona il SAL dalla conversione), «Validatore
// Uno» (SAL a Lavora), «Senza SAL».
//
// PREVISIONE, scritta prima di girarlo (sul codice di 52fccc6 non c'è niente:
// tutti i casi falliscono):
//   1  da PC la barra ha «SAL» subito dopo «Magazzino», col numero 3 (dalla 0.65.1 il numero «per te»: A, B e il
//      Sospeso, come «Da fare per te»); al telefono Validatore Uno ha la tessera, Senza
//      SAL no e su #/sal legge «Questo modulo non è attivo per te.»; un
//      dispositivo non registrato legge che serve la registrazione e la
//      funzione non riceve niente;
//   2  elenco da PC di chi supervisiona: 4 righe; (0.65.0) «2 conteggi: serve una
//      tua verifica.» con «Mostrali», che lascia A e il Sospeso; `?stato=fermi`
//      dall'indirizzo porta a «Tutti» coi superati visibili; il Sospeso si legge
//      «Serve una tua verifica»; chi non ha giri legge «Nessun conteggio girato a te.»;
//   3  scheda di A: 6 righe; la 2 dice 120 da progetto; la 3 «non nel modello»;
//      la 1 cumulata 60; la lavorazione «non certa»; il file del conteggio a
//      video; «Prepara la bozza» spento con «Non ancora: ci sono 6 righe senza
//      validazione.»;
//   4  «Gira a…» → Validatore Uno → «Girato a Validatore Uno.» e la riga in
//      «Girato a»; il numero sulla barra scende a 2 (B e il Sospeso);
//   5  Validatore Uno al telefono: 1 conteggio; nella scheda niente «Gira a…» né
//      bozza; «Non va bene» senza nota non parte; con la nota sì; «Va bene per
//      tutte le verdi (4)» → «4 righe verdi validate «Va bene».»;
//   6  chi supervisiona valida la 5 «Va bene»: «Prepara la bozza» si accende;
//      il tocco → «Bozza chiesta…» e una sola riga Nuova nella lista; nell'elenco
//      A ha «Approvato» (0.65.0; niente più pillola «Validato»);
//   7  ogni esito che la funzione può dare ha la sua frase;
//   8  a 390 e a 360 niente scorrimento di lato e comandi di almeno 44 × 44;
//      nessun errore in console oltre alle risposte d'errore volute.
//
// COSA CAMBIA DALLA 0.65.1, SECONDA PARTE (percorso unico del SAL):
//   1  il numero «per te» è `perTe(...).totale` (passi.js): A e B, 2; il
//      Sospeso non conta più (sta in «Conteggi da sistemare»);
//   2  #/sal è «Da fare»: «✓ Tocca a te · 2» acceso con A e B al passo 1, il
//      Sospeso sotto, in #sal-da-sistemare. L'elenco dei conteggi è lo Storico
//      (#/sal/storico): l'avviso «da guardare» e «Mostrali» non ci sono più, ne
//      fa le veci il collegamento di prima #/sal?stato=verifica, che porta a
//      #/sal/storico?stato=verifica con A e il Sospeso; chi non ha giri legge
//      «Niente che tocchi a te nel SAL.» in Da fare e «Nessun conteggio girato a
//      te.» nello Storico;
//   3  la pagina di A: fascia al passo 1, «✓ Solo da verificare · 2» (3 e 5),
//      con «Tutte» 6 righe; il file del conteggio nei Documenti col percorso
//      intero a schermo (dalla 0.65.1, scelta del Designer) e «Copia il
//      percorso»; al posto di «Prepara la bozza» spento la barra «Decise 0 di
//      6 · mancano le righe …», senza «Approva»;
//   4  girato A a Validatore Uno, il numero scende a 1 (B); in Home «SAL che
//      toccano a te · 1»;
//   5  Validatore Uno: in Da fare 1 SAL; nella pagina niente «Gira a…» né
//      «Approva»; «Non va bene» non si offre più (tre pulsanti «Pago …»):
//      la riga 3 si decide «Pago il dichiarato» con la nota; «Va bene per le 4
//      righe che tornano · 2.195,00 €» → «4 righe che tornano: pago il
//      dichiarato.»;
//   6  chi supervisiona decide la 5: «Approva · …» acceso; il tocco →
//      «Approvato: la bozza la prepara il giro. …», una sola richiesta Nuova,
//      fascia al passo 3 con l'ora nella barra e le decisioni ferme; nello
//      Storico A ha «Approvato» e «Bozza: chiesta».
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0630';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const STRETTO = { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] },
  { nome: 'Validatore Uno', ufficio: '', tipo: 'persona', moduli: ['sal'], ruoli: [] },
  { nome: 'Senza SAL', ufficio: '', tipo: 'persona', moduli: ['bolle'], ruoli: ['firma'] },
];

module.exports = {
  nome: 'SAL: conteggi da guardare, scheda coi confronti, gira, valida, bozza',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeSal } = await imp('src/liste-sal.js');
    const { creaSal } = await imp('src/sal.js');
    const finteMod = await imp('collaudi/liste-sal-finte.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const { CHIAVE_A } = finteMod;

    const finte = finteMod.creaListeSalFinte();
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama });
    const sal = creaSal({ identita, liste, token: TOKEN });
    const registroFunzioni = [];
    let chiamateSal = 0;
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/sal')) {
        chiamateSal += 1;
        return sal.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      }
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      // Il Magazzino non è oggetto di questo collaudo: risponde vuoto.
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, persona, { opzioni = PC, registra = true } = {}) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
      }, segn);
      if (!registra) return t;
      const impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di prova ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(persona) });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      return t;
    }
    const vai = async (t, hash, sel) => {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(150);
    };
    const conta = (p, sel) => p.$$eval(sel, x => x.length).catch(() => 0);
    const aspetta = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 15000 }).then(() => true).catch(() => false);
    // Schermate per Francesco e il Designer, solo dati inventati.
    const CARTELLA = path.join(__dirname, 'materiale', 'schermate0630-sal');
    const foto = async (t, nome) => {
      fs.mkdirSync(CARTELLA, { recursive: true });
      await t.pagina.screenshot({ path: path.join(CARTELLA, `${nome}.png`), fullPage: true });
    };

    const F = await dispositivo('F', 'Amministratore di prova');
    const V = await dispositivo('V', 'Validatore Uno', { opzioni: TELEFONO });
    const S = await dispositivo('S', 'Senza SAL', { opzioni: TELEFONO });
    const f = F.pagina;
    const v = V.pagina;

    // --- 1 Dove si trova -------------------------------------------------------------------
    registro.titolo('1 Barra, tessere, modulo spento, dispositivo non registrato');
    await vai(F, '#/home', '#barra-moduli .voce-moduli');
    await aspetta(f, () => Boolean(document.querySelector('#barra-moduli .voce-moduli[data-modulo="sal"] .voce-numero')));
    const voci = await f.$$eval('#barra-moduli .voce-moduli', x => x.map(e => e.dataset.modulo || ''));
    registro.controlla('da PC «SAL» subito dopo «Magazzino»', voci.indexOf('sal') === voci.indexOf('magazzino') + 1 && voci.indexOf('magazzino') > 0, voci.join(', '));
    const numero = await testo(f, '#barra-moduli .voce-moduli[data-modulo="sal"] .voce-numero');
    // Dalla 0.65.1 (seconda parte) il Sospeso non conta: sta in «Conteggi da sistemare».
    registro.controlla('col numero 2: per te A e B (perTe, il Sospeso non conta)', numero.trim() === '2', numero);
    await vai(V, '#/home', '.tessera');
    const tessereV = await v.$$eval('.tessera', x => x.map(e => e.getAttribute('href')));
    registro.controlla('al telefono Validatore Uno ha la tessera del SAL', tessereV.includes('#/sal'), tessereV.join(', '));
    await vai(S, '#/home', '.tessera');
    const tessereS = await S.pagina.$$eval('.tessera', x => x.map(e => e.getAttribute('href')));
    registro.controlla('chi non ha il SAL non ha la tessera', !tessereS.includes('#/sal'), tessereS.join(', '));
    await vai(S, '#/sal', '#modulo-non-attivo');
    registro.controlla('e su #/sal legge «Questo modulo non è attivo per te.»', /Questo modulo non è attivo per te\./.test(await testo(S.pagina, '#modulo-non-attivo')));
    const N = await dispositivo('N', '', { opzioni: TELEFONO, registra: false });
    const primaN = chiamateSal;
    await vai(N, '#/sal', '.sal-avviso');
    registro.controlla('non registrato: «… da un dispositivo registrato …» e nessuna richiesta alla funzione',
      /dispositivo registrato/.test(await testo(N.pagina, '.sal-avviso')) && chiamateSal === primaN, await testo(N.pagina, '.sal-avviso'));

    // --- 2 Elenco ---------------------------------------------------------------------------
    registro.titolo('2 Da fare e Storico da PC, filtri');
    // Dalla 0.65.1 (seconda parte) #/sal è «Da fare»: ciò che prima diceva
    // l'avviso «da guardare» lo dice il filtro «Tocca a te», acceso.
    await vai(F, '#/sal', '#sal-da-fare');
    await foto(F, 'pc-1536-da-fare');
    const filtroTe = (await testo(f, '[data-filtro="te"]')).replace(/\s+/g, ' ').trim();
    const teAcceso = await f.$eval('[data-filtro="te"]', b => b.getAttribute('aria-pressed')).catch(() => '');
    const righeDf = await f.$$eval('#sal-df-tabella tr[data-sal]', x => x.map(r => `${r.dataset.sal}#${r.dataset.passo}#${r.dataset.toccaATe}`).sort());
    registro.controlla('Da fare: «✓ Tocca a te · 2» acceso, A e B al passo 1, toccano a te',
      teAcceso === 'true' && filtroTe === '✓ Tocca a te · 2' && righeDf.join('|') === [`${CHIAVE_A}#1#true`, `${finteMod.CHIAVE_B}#1#true`].sort().join('|'), `${teAcceso} | ${filtroTe} | ${righeDf.join(' | ')}`);
    const sistemareDf = await f.$$eval('#sal-da-sistemare [data-sistemare]', x => x.map(r => r.dataset.sistemare));
    registro.controlla('il Sospeso sta in «Conteggi da sistemare», non nella tabella',
      sistemareDf.join('|') === finteMod.CHIAVE_SOSPESO && (await conta(f, `#sal-df-tabella [data-sal="${finteMod.CHIAVE_SOSPESO}"]`)) === 0, sistemareDf.join(' | '));
    // L'elenco dei conteggi è lo Storico; #/sal/conteggi porta lì.
    await vai(F, '#/sal/conteggi', '#sal-tabella tbody tr');
    await foto(F, 'pc-1536-elenco');
    registro.controlla('#/sal/conteggi porta allo Storico (#/sal/storico)', (await f.evaluate(() => location.hash)) === '#/sal/storico', await f.evaluate(() => location.hash));
    const cantiereScelto = await f.$eval('#sal-filtro-cantiere', s => s.options[s.selectedIndex].text);
    registro.controlla('il filtro «Cantiere» parte da «Tutti» anche con un conteggio senza commessa', cantiereScelto === 'Tutti', cantiereScelto);
    registro.controlla('4 conteggi', (await conta(f, '#sal-tabella tbody tr')) === 4, String(await conta(f, '#sal-tabella tbody tr')));
    // L'avviso «da guardare» con «Mostrali» non c'è più (0.65.1, seconda
    // parte): ne fa le veci il collegamento di prima ?stato=verifica, che porta
    // allo Storico col filtro «Serve una tua verifica»: A (2 gialle) e il Sospeso.
    registro.controlla('nessun avviso «da guardare»', (await conta(f, '#sal-avviso-da-guardare')) === 0);
    await vai(F, '#/sal?stato=verifica', '#sal-tabella tbody tr');
    const mostrati = await f.$$eval('#sal-tabella tbody tr', x => x.map(t => t.dataset.chiave).sort());
    const dove = { hash: await f.evaluate(() => location.hash), stato: await f.$eval('#sal-filtro-stato', s => s.value).catch(() => '') };
    registro.controlla('#/sal?stato=verifica → Storico, filtro «Serve una tua verifica», 2 righe: A e il Sospeso',
      dove.hash === '#/sal/storico?stato=verifica' && dove.stato === 'verifica' && mostrati.join('|') === [CHIAVE_A, finteMod.CHIAVE_SOSPESO].sort().join('|'), `${JSON.stringify(dove)} ${mostrati.join(' | ')}`);
    await vai(F, '#/sal/storico', '#sal-tabella tbody tr');
    await f.selectOption('#sal-filtro-cantiere', 'senza');
    await aspetta(f, () => document.querySelectorAll('#sal-tabella tbody tr').length === 1);
    registro.controlla('«senza cantiere» lascia 1 riga', (await conta(f, '#sal-tabella tbody tr')) === 1 && /Cantiere non indicato/.test(await testo(f, '#sal-tabella tbody')));
    // Dalla 0.65.0 ?stato=fermi (collegamenti di prima) porta a «Tutti» coi superati visibili.
    await vai(F, '#/sal?stato=fermi', '#sal-tabella tbody tr');
    const fermi = { righe: await conta(f, '#sal-tabella tbody tr'), stato: await f.$eval('#sal-filtro-stato', s => s.value), spunta: await f.$eval('#sal-filtro-superati', c => c.checked).catch(() => null) };
    registro.controlla('dall\'indirizzo ?stato=fermi: «Tutti», 4 righe, «Mostra anche i superati» spuntato', fermi.righe === 4 && fermi.stato === '' && fermi.spunta === true, JSON.stringify(fermi));
    const pSospeso = await f.$eval(`#sal-tabella tr[data-chiave="${finteMod.CHIAVE_SOSPESO}"] [data-stato]`, x => x.innerText.trim()).catch(() => '');
    registro.controlla('il Sospeso a schermo: «Serve una tua verifica», mai «Sospeso»', pSospeso === 'Serve una tua verifica' && !/sospes/i.test(await testo(f, '#sal-tabella tbody')), pSospeso);
    // «Il mini report deve essere visibile in app» (Francesco, 09/12/2026).
    // Dalla 0.64.1 il motivo in parole (Designer, 10/12 11:53); il resoconto del giro nel title.
    const breve = await f.$eval('#sal-tabella [data-motivo]', x => ({ t: x.textContent, title: x.title, una: x.getBoundingClientRect().height < 30 })).catch(() => null);
    registro.controlla('nell\'elenco il Sospeso ha il motivo in parole, su una riga, col resoconto nel title',
      Boolean(breve) && breve.t === 'Il foglio non dice il cantiere.' && breve.una && breve.title.startsWith(finteMod.MOTIVO_SOSPESO.split('\n')[0]), JSON.stringify(breve));
    await vai(F, `#/sal/scheda?chiave=${encodeURIComponent(finteMod.CHIAVE_SOSPESO)}`, '#sal-motivo-stato');
    const chiuso = await f.$eval('#sal-motivo-stato', x => ({ righe: x.innerText.split('\n').filter(r => /^- voce di prova/.test(r)).length, altre: (x.querySelector('#sal-resoconto-altre > summary') || {}).innerText }));
    registro.controlla('il resoconto lungo mostra 5 righe di «Cosa non torna» e «Altre 19 righe»', chiuso.righe === 5 && chiuso.altre === 'Altre 19 righe', JSON.stringify(chiuso));
    await f.click('#sal-resoconto-altre > summary');
    const resoconto = await f.$eval('#sal-motivo-stato', x => ({ t: x.innerText, ws: getComputedStyle(x).whiteSpace, righe: x.innerText.split('\n').length }));
    registro.controlla('nella scheda il resoconto intero (oltre 2000 caratteri), con gli a capo',
      finteMod.MOTIVO_SOSPESO.length > 2000 && resoconto.ws === 'pre-line' && /differenza 120 €/.test(resoconto.t) && !/Da decidere|Scelte possibili|Fine del resoconto/.test(resoconto.t) && resoconto.righe >= 26,
      `${finteMod.MOTIVO_SOSPESO.length} caratteri, ${resoconto.righe} righe, ${resoconto.ws}`);
    await foto(F, 'pc-1536-sospeso');
    await vai(V, '#/sal', '#sal-df-vuoto');
    registro.controlla('chi non ha giri, in Da fare: «Niente che tocchi a te nel SAL.»', (await testo(v, '#sal-df-vuoto')).trim() === 'Niente che tocchi a te nel SAL.', await testo(v, '#sal-df-vuoto'));
    await vai(V, '#/sal/storico', '#sal-vuoto');
    registro.controlla('e nello Storico: «Nessun conteggio girato a te.»', (await testo(v, '#sal-vuoto')).trim() === 'Nessun conteggio girato a te.', await testo(v, '#sal-vuoto'));

    // --- 3 Scheda ---------------------------------------------------------------------------
    registro.titolo('3 Scheda del conteggio: righe, confronti, quantità di progetto mancante');
    const hrefA = `#/sal/scheda?chiave=${encodeURIComponent(CHIAVE_A)}`;
    // Dalla 0.65.1 (seconda parte) la pagina del SAL: le righe da verificare
    // (3 e 5) col filtro acceso, «Tutte» le mostra tutte; ogni riga si apre qui.
    await vai(F, hrefA, '.sal-rt-riga');
    await foto(F, 'pc-1536-scheda');
    const fasciaA = await f.$$eval('#sal-fascia [data-passo]', x => x.map(l => l.dataset.stato).join(','));
    registro.controlla('fascia: passo 1 adesso', fasciaA === 'adesso,dopo,dopo,dopo', fasciaA);
    const daVer = (await testo(f, '[data-filtro-righe="verifica"]')).replace(/\s+/g, ' ').trim();
    registro.controlla('«✓ Solo da verificare · 2»: le righe 3 e 5', daVer === '✓ Solo da verificare · 2'
      && (await f.$$eval('#sal-righe-elenco .sal-rt-riga', x => x.map(r => r.dataset.riga).join(','))) === '3,5', daVer);
    await f.click('[data-filtro-righe="tutte"]');
    await aspetta(f, () => document.querySelectorAll('.sal-rt-riga').length === 6);
    registro.controlla('con «Tutte» 6 righe', (await conta(f, '.sal-rt-riga')) === 6);
    // Le righe che tornano sono chiuse: si aprono tutte per leggerle.
    for (const n of [1, 2, 3, 4, 5, 6]) {
      if (!(await f.$(`#sal-riga-${n} .sal-rt-dettaglio`))) {
        await f.click(`#sal-riga-${n} .sal-rt-sommario`);
        await f.waitForSelector(`#sal-riga-${n} .sal-rt-dettaglio`, { timeout: 5000 }).catch(() => {});
      }
    }
    const q = n => testo(f, `#sal-riga-${n} [data-confronto="quantita"]`);
    registro.controlla('riga 2: 120 da progetto', /Da progetto\s*120/.test(await q(2)), await q(2));
    registro.controlla('riga 3: «non nel modello», nessun numero inventato', /Da progetto\s*non nel modello/.test(await q(3)), await q(3));
    registro.controlla('riga 1: cumulata 60 (10 + 50)', /Cumulata\s*60/.test(await q(1)), await q(1));
    registro.controlla('lavorazione «N/D» detta «da confermare»', /Lavorazione: da confermare/.test(await testo(f, '#sal-riga-1')));
    registro.controlla('tre confronti per riga', (await conta(f, '#sal-riga-1 .sal-confronto')) === 3);
    // Dalla 0.65.1 il file del conteggio sta nei «Documenti» col percorso
    // intero a schermo (scelta del Designer) e «Copia il percorso»: prima il
    // percorso non si scriveva a video.
    const copiaFile = await f.$eval('#sal-documenti [data-documento="conteggio"] .sal-copia-percorso', b => b.dataset.testo).catch(() => '');
    const interoFile = await f.$eval('#sal-documenti [data-documento="conteggio"] [data-percorso-intero]', p => p.textContent).catch(() => '');
    registro.controlla('il file del conteggio nei Documenti: percorso intero e «Copia il percorso»', /ConteggioProva1\.xlsx/.test(copiaFile) && interoFile === copiaFile, `${copiaFile} | ${interoFile}`);
    // Al posto di «Prepara la bozza» spento col motivo: la barra del passo 1,
    // senza «Approva» finché le righe non sono decise.
    const decise = (await testo(f, '#sal-barra-decise')).trim();
    const mancano = (await testo(f, '#sal-barra-mancano')).trim();
    registro.controlla('barra: «Decise 0 di 6 · mancano le righe 1, 2, 3, 4, 5 e 6», niente «Approva»',
      decise === 'Decise 0 di 6' && mancano === 'mancano le righe 1, 2, 3, 4, 5 e 6' && (await conta(f, '#sal-approva')) === 0 && (await conta(f, '#sal-prossima')) === 1, `${decise} | ${mancano}`);

    // --- 4 Gira a… ---------------------------------------------------------------------------
    registro.titolo('4 «Gira a…»');
    await f.click('#sal-apri-gira');
    await f.waitForSelector('#sal-gira input[type="checkbox"]', { timeout: 15000 });
    await f.check(`#sal-gira input[value="${idDi('Validatore Uno')}"]`);
    await f.fill('#sal-nota-gira', 'guarda le gialle');
    await f.click('#sal-gira-conferma');
    await aspetta(f, () => /Girato a Validatore Uno\./.test((document.querySelector('#sal-esito') || {}).innerText || ''));
    registro.controlla('«Girato a Validatore Uno.»', /Girato a Validatore Uno\./.test(await testo(f, '#sal-esito')), await testo(f, '#sal-esito'));
    registro.controlla('e la riga in «Girato a», con la nota', /Validatore Uno[\s\S]*guarda le gialle/.test(await testo(f, '#sal-giri')), await testo(f, '#sal-giri'));
    await aspetta(f, () => ((document.querySelector('#barra-moduli .voce-moduli[data-modulo="sal"] .voce-numero') || {}).innerText || '').trim() === '1');
    registro.controlla('il numero sulla barra scende a 1 (B; il Sospeso non conta)', (await testo(f, '#barra-moduli .voce-moduli[data-modulo="sal"] .voce-numero')).trim() === '1',
      await testo(f, '#barra-moduli .voce-moduli[data-modulo="sal"] .voce-numero'));

    // --- 4b In Home da PC (consegna §11) ------------------------------------------------------
    registro.titolo('4b Home da PC: «da guardare» in «Tocca a te», il girato in «Hai girato tu»; al telefono niente');
    await vai(F, '#/home', '#sal-tocca');
    await aspetta(f, () => Boolean(document.querySelector('#sal-girati')));
    await foto(F, 'pc-1536-home');
    const daGuardareHome = await testo(f, '#sal-tocca');
    // Dalla 0.65.1 lo stesso numero del menu: B (A è girato a Validatore Uno; il Sospeso non conta).
    registro.controlla('«SAL che toccano a te · 1» come il menu (era «Conteggi del SAL da guardare»), nella scheda dell\'area SAL (Home per aree, 0.65.0)',
      /^SAL che toccano a te · 1/.test(daGuardareHome) && (await conta(f, '.area-scheda[data-area="sal"] #sal-tocca .rie-riga')) === 1, daGuardareHome);
    const giratiHome = await testo(f, '#sal-girati');
    registro.controlla('«Conteggi del SAL che hai girato»: Fornitore Prova Alfa, «girato a Validatore Uno», da oggi',
      /Fornitore Prova Alfa[\s\S]*girato a Validatore Uno[\s\S]*da oggi/.test(giratiHome) && (await conta(f, '[data-zona="girato"] #sal-girati')) === 1, giratiHome);
    const hrefGirato = await f.$eval('#sal-girati a.rie-riga', a => a.getAttribute('href')).catch(() => '');
    registro.controlla('la riga apre la scheda del conteggio', hrefGirato === hrefA, hrefGirato);
    await vai(V, '#/home', '.tessera');
    await v.waitForTimeout(500);
    // Dalla 0.65.0 al telefono le stesse aree sopra le tessere: il SAL, se c'è, sta nella sua scheda.
    registro.controlla('al telefono le tessere ci sono e il SAL, se c\'è, sta nella scheda dell\'area SAL',
      (await conta(v, '.tessera')) > 0 && (await conta(v, '#sal-tocca, #sal-girati')) === (await conta(v, '.area-scheda[data-area="sal"] #sal-tocca, .area-scheda[data-area="sal"] #sal-girati')));

    // --- 5 Chi riceve --------------------------------------------------------------------------
    registro.titolo('5 Validatore Uno al telefono: valida riga per riga e le verdi insieme');
    await vai(V, '#/sal', '#sal-df-lista [data-sal]');
    registro.controlla('in Da fare 1 SAL girato, che tocca a lui', (await conta(v, '#sal-df-lista [data-sal]')) === 1
      && (await v.$eval('#sal-df-lista [data-sal]', x => `${x.dataset.sal}#${x.dataset.toccaATe}`)) === `${CHIAVE_A}#true`);
    await v.click('#sal-df-lista [data-sal] .sal-df-azione');
    await v.waitForSelector('.sal-rt-riga', { timeout: 15000 });
    registro.controlla('niente «Gira a…» né «Approva»', (await conta(v, '#sal-apri-gira')) === 0 && (await conta(v, '#sal-approva')) === 0);
    // Dalla 0.65.1 (seconda parte) «Non va bene» non si offre più: la riga ha
    // i tre pulsanti «Pago …» e la nota è facoltativa. Il controllo «senza nota
    // non parte» non ha più oggetto; la nota si scrive con la decisione.
    // Con SAL_DECISIONI_IMPORTO spenta (Designer, 11/12/2026 12:15, decisione
    // 4) c'è solo «Pago il dichiarato»: niente pulsanti spenti.
    const comandi3 = await v.$$eval('#sal-riga-3 .sal-paga', x => x.map(b => b.dataset.pagamento).join(','));
    registro.controlla('riga 3: solo «Pago il dichiarato» (impostazione spenta); niente «Non va bene»',
      comandi3 === 'dichiarato' && !/Non va bene/.test(await testo(v, '#sal-riga-3')), comandi3);
    await v.fill('#sal-nota-3', 'prezzo da verificare col fornitore');
    await v.click('#sal-riga-3 .sal-paga[data-pagamento="dichiarato"]');
    await aspetta(v, () => /Riga 3: pago il dichiarato\./.test((document.querySelector('#sal-esito') || {}).innerText || ''));
    const scritta3 = finte.dati.ValidazioniSalProva.filter(x => x.ChiaveRiga === `${CHIAVE_A}|3` && x.Esito);
    registro.controlla('con la nota: «Riga 3: pago il dichiarato.», una validazione «Va bene» con la nota',
      /Riga 3: pago il dichiarato\./.test(await testo(v, '#sal-esito')) && scritta3.length === 1 && scritta3[0].Esito === 'Va bene' && scritta3[0].Nota === 'prezzo da verificare col fornitore',
      `${await testo(v, '#sal-esito')} | ${JSON.stringify(scritta3.map(x => [x.Esito, x.Nota]))}`);
    await v.waitForSelector('#sal-tutte-verdi', { timeout: 15000 });
    const tutte = (await testo(v, '#sal-tutte-verdi')).replace(/\s+/g, ' ').trim();
    registro.controlla('«Va bene per le 4 righe che tornano · 2.195,00 €»', tutte === 'Va bene per le 4 righe che tornano · 2.195,00 €', tutte);
    await v.click('#sal-tutte-verdi');
    await aspetta(v, () => /4 righe che tornano: pago il dichiarato/.test((document.querySelector('#sal-esito') || {}).innerText || ''));
    registro.controlla('«4 righe che tornano: pago il dichiarato.»', /4 righe che tornano: pago il dichiarato\./.test(await testo(v, '#sal-esito')), await testo(v, '#sal-esito'));
    registro.controlla('nella lista: 1 giro e 5 validazioni', finte.dati.ValidazioniSalProva.length === 6 && finte.dati.ValidazioniSalProva.filter(x => x.Esito).length === 5,
      String(finte.dati.ValidazioniSalProva.length));

    // --- 6 Bozza ------------------------------------------------------------------------------
    registro.titolo('6 La bozza');
    // Dalla 0.65.1 (seconda parte) «Prepara la bozza» è «Approva · …» nella
    // barra del passo 2: la bozza la prepara il giro da solo (PreparaBozza).
    await vai(F, hrefA, '#sal-riga-5 .sal-paga');
    await f.click('#sal-riga-5 .sal-paga[data-pagamento="dichiarato"]');
    await aspetta(f, () => { const b = document.querySelector('#sal-approva'); return b && !b.disabled; });
    const approva = (await testo(f, '#sal-approva')).replace(/\s+/g, ' ').trim();
    registro.controlla('tutte decise: «Righe tutte decise» e «Approva · …» acceso', (await testo(f, '#sal-barra-decise')).trim() === 'Righe tutte decise'
      && /^Approva · [\d.]+,\d\d €$/.test(approva) && await f.$eval('#sal-approva', b => !b.disabled).catch(() => false), approva);
    await f.click('#sal-approva');
    await aspetta(f, () => /Approvato: la bozza la prepara il giro/.test((document.querySelector('#sal-esito') || {}).innerText || '') && document.querySelector('#sal-barra-quando'));
    const quandoAtteso = await f.evaluate(async () => (await import('./modules/sal/passi.js')).quandoBozza());
    registro.controlla('«Approvato: la bozza la prepara il giro. …» e nella barra l\'ora (quandoBozza)',
      /Approvato: la bozza la prepara il giro\./.test(await testo(f, '#sal-esito')) && (await testo(f, '#sal-barra-quando')).trim() === quandoAtteso, `${await testo(f, '#sal-esito')} | ${await testo(f, '#sal-barra-quando')}`);
    const richieste = finte.dati.RichiesteGiroSalProva;
    registro.controlla('una sola riga Nuova PreparaBozza', richieste.length === 1 && richieste[0].Stato === 'Nuova' && richieste[0].Tipo === 'PreparaBozza', JSON.stringify(richieste.map(r => r.Stato)));
    const fascia3 = await f.$$eval('#sal-fascia [data-passo]', x => x.map(l => l.dataset.stato).join(','));
    registro.controlla('e «Approva» non c\'è più (una richiesta aperta): fascia al passo 3', (await conta(f, '#sal-approva')) === 0 && fascia3 === 'fatto,fatto,adesso,dopo', fascia3);
    await vai(F, '#/sal/storico', '#sal-tabella tbody tr');
    const rigaA = await f.$eval(`#sal-tabella tr[data-chiave="${CHIAVE_A}"]`, r => r.innerText).catch(() => '');
    // Dalla 0.65.0 «Approvato» è lo stato; la pillola «Validato» accanto non c'è più.
    const statoA = await f.$eval(`#sal-tabella tr[data-chiave="${CHIAVE_A}"] [data-stato]`, x => ({ t: x.innerText.trim(), app: x.dataset.statoApp, c: x.className })).catch(() => null);
    registro.controlla('nell\'elenco A ha «Approvato» in verde, senza la pillola «Validato», e la bozza chiesta',
      Boolean(statoA) && statoA.t === 'Approvato' && statoA.app === 'approvato' && /sal-c-verde/.test(statoA.c) && !/Validato/.test(rigaA)
      && (await conta(f, `#sal-tabella tr[data-chiave="${CHIAVE_A}"] [data-pillola="validato"]`)) === 0 && /Bozza: chiesta/.test(rigaA), rigaA.replace(/\s+/g, ' '));
    // L'app non ha scritto nei conteggi né nelle righe.
    registro.controlla('nessuna scrittura in ConteggiSal e RigheConteggiSal', finte.stato.richieste.filter(x => x.startsWith('POST') && /(ConteggiSalProva|RigheConteggiSalProva)'/.test(x)).length === 0);

    // --- 7 Frasi ------------------------------------------------------------------------------
    registro.titolo('7 Ogni esito ha la sua frase');
    const sorgente = f2 => fs.readFileSync(path.join(base, 'src', f2), 'utf8');
    const esitiDi = t => [...t.matchAll(/esito: '([a-z_]+)'/g)].map(m => m[1]);
    const salSrc = sorgente('sal.js');
    const lis = sorgente('liste-sal.js');
    const idt = sorgente('identita.js');
    const verifica = idt.slice(idt.indexOf('async function verifica('), idt.indexOf('\n  }\n', idt.indexOf('async function verifica(')));
    const causa = lis.slice(lis.indexOf('export function causaErroreSal'), lis.indexOf('\n}\n', lis.indexOf('export function causaErroreSal')));
    const esiti = [...new Set([...esitiDi(salSrc).filter(x => x !== 'ok'), ...[...causa.matchAll(/return [^;]*?'([a-z_]+)'/g)].map(m => m[1]), ...[...causa.matchAll(/'([a-z_]+)'/g)].map(m => m[1]), ...esitiDi(verifica)])];
    const frasi = await f.evaluate(async () => Object.keys((await import('./modules/sal/servizio.js')).FRASI));
    const senza = esiti.filter(x => !frasi.includes(x));
    registro.dice('esiti della funzione', esiti.length);
    registro.controlla('ogni esito ha la sua frase', esiti.length >= 30 && senza.length === 0, senza.join(', ') || esiti.join(', '));
    // Le righe dei SAL sul database (SAL_ARCHIVIO): il guasto porta la sua lista, e la frase non parla
    // delle correzioni. Senza lista, o con «correzioni», resta quella delle correzioni.
    const sulDatabase = await f.evaluate(async () => {
      const { fraseDi, DA_RIPROVARE } = await import('./modules/sal/servizio.js');
      const di = (caso, lista) => { const d = document.createElement('p'); d.innerHTML = fraseDi({ caso, lista, stato: 503 }); return d.textContent; };
      return {
        frasi: [
          di('dato_non_disponibile', 'conteggi'), di('tabella_non_trovata', 'emessi'), di('scrittura_rifiutata', 'validazioni'), di('scrittura_rifiutata', 'richieste'), di('database_non_configurato', 'righe'),
          di('dato_non_disponibile'), di('dato_non_disponibile', 'correzioni'), di('scrittura_rifiutata'),
          di('archivio_fermo', 'validazioni'), di('archivio_fermo'), di('archivio_non_valido', 'conteggi'),
        ],
        daRiprovare: ['dato_non_disponibile', 'archivio_fermo', 'archivio_non_valido', 'scrittura_rifiutata'].map(c => DA_RIPROVARE.includes(c)),
      };
    });
    const attese = [
      'Elenco non aggiornato. Riprova tra poco.', 'L\'elenco dei SAL emessi non si trova: avvisa Francesco.', 'Il database ha rifiutato la scelta, che non è stata registrata: avvisa Francesco.',
      'Il database ha rifiutato la richiesta, che non è stata registrata: avvisa Francesco.', 'Il SAL non è configurato bene: avvisa Francesco.',
      'Il database delle correzioni non risponde adesso: riprova tra poco.', 'Il database delle correzioni non risponde adesso: riprova tra poco.', 'Il database non ha accettato la correzione: avvisa Francesco.',
      'I SAL sono fermi per un aggiornamento: non è stato salvato niente. Riprova più tardi.', 'I SAL sono fermi per un aggiornamento: non è stato salvato niente. Riprova più tardi.',
      'I SAL non si leggono e non si salvano: avvisa Francesco.',
    ];
    const diverse = attese.map((a, i) => (sulDatabase.frasi[i].startsWith(a) ? '' : `${i}: ${sulDatabase.frasi[i]}`)).filter(Boolean);
    registro.controlla('righe dei SAL sul database: undici frasi, e le correzioni tengono le loro', sulDatabase.frasi.length === attese.length && diverse.length === 0, diverse.join(' | '));
    registro.controlla('da riprovare: database che non risponde e archivio fermo; un valore sbagliato no', JSON.stringify(sulDatabase.daRiprovare) === '[true,true,false,false]', sulDatabase.daRiprovare.join(' '));

    // --- 8 Telefono ----------------------------------------------------------------------------
    registro.titolo('8 A 390 e a 360: niente scorrimento di lato, comandi di almeno 44 × 44');
    const T = await dispositivo('T', 'Validatore Uno', { opzioni: STRETTO });
    for (const [t, larghezza] of [[V, 390], [T, 360]]) {
      // Dalla 0.65.1 (seconda parte) Da fare e la pagina del SAL (A è al passo 3).
      for (const [hash, sel] of [['#/sal', '#sal-da-fare'], [hrefA, '#sal-fascia']]) {
        await vai(t, hash, sel);
        await foto(t, `telefono-${larghezza}-${hash === '#/sal' ? 'elenco' : 'scheda'}`);
        const m = await t.pagina.evaluate(() => {
          const largo = document.documentElement.scrollWidth > window.innerWidth + 1;
          const piccoli = [...document.querySelectorAll('#vista a, #vista button, #vista select, #vista summary')]
            .filter(x => x.offsetParent !== null)
            // Con la zona invisibile che un collegamento nel testo allarga (::after).
            .map(x => { const r = x.getBoundingClientRect(); const z = getComputedStyle(x, '::after'); const piu = (a, b) => (z.position === 'absolute' ? Math.max(0, -(parseFloat(z[a]) || 0) - (parseFloat(z[b]) || 0)) : 0); return { n: (x.innerText || x.getAttribute('aria-label') || x.tagName).trim().slice(0, 30), w: Math.round(r.width + piu('left', 'right')), h: Math.round(r.height + piu('top', 'bottom')) }; })
            .filter(r => r.w < 44 || r.h < 44);
          return { largo, piccoli };
        });
        registro.controlla(`${larghezza} ${hash.slice(0, 18)}: niente di lato, nessun comando sotto 44`, !m.largo && m.piccoli.length === 0, JSON.stringify(m.piccoli).slice(0, 200));
      }
    }

    // --- Console -------------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), ['status of 403 (Forbidden)']);
    for (const x of tutti) await x.contesto.close();
  },
};
