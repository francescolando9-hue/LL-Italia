// Collaudo 52 — La validazione delle fatture (dalla 0.60.0, specifica del
// pannello di validazione §3, fase 1).
//
// Le funzioni vere (funzioni/src/stato-fatture.js, validazione.js, accesso.js,
// identita.js) su tabelle in memoria, la lista dello Stato fatture finta (6.000
// righe inventate) e la lista delle validazioni finta; i dispositivi sono
// browser veri con le chiavi di WebCrypto. Persone inventate: «Amministratore
// di prova» (amministra), «Validatore Gamma», «Validatore Delta».
//
// PREVISIONE, scritta prima di girarlo:
//  1  G (valida soltanto) ha la tessera «Stato fatture» in home; il modulo gli
//     apre «Da validare», senza schede «Ricerca» e senza ricerca;
//     «Nessuna fattura da validare.»; `cerca` dal suo browser → non_abilitato;
//  2  F (amministra) ha le schede «Ricerca | Da validare»; cerca un fornitore,
//     ogni riga ha «Scheda»; dalla scheda gira a G con una nota → «Girata a
//     Validatore Gamma.» e «Girata a» elenca G con «Da fare»; girarla di nuovo
//     a G → «Già girata a Validatore Gamma il 08/12/2026.» (o la data del
//     giorno); nell'indirizzo non c'è mai la chiave della fattura;
//  3  G: «Da validare» ha 1 riga; «Apri» → scheda con la nota di F, le
//     precedenti dello stesso fornitore (fra 1 e 20), niente «Gira a»;
//     «Valida» senza scelta → «Scegli Va bene, Da rivedere o Non va bene.»;
//     «Da rivedere» + nota → «Validazione salvata. Conta l'ultima.», storico 1;
//     poi «Va bene» → storico 2, conta l'ultima; in «Da validare» il filtro «Da
//     fare» ne mostra 0, «Tutte» 1 con «Va bene»;
//  4  D: «Da validare» vuoto; la scheda di quella fattura dal suo browser →
//     non_girata 403 e la frase «Questa fattura non è girata a te.»;
//  5  F: «Da validare» ha la riga con «Validatore Gamma» e «Va bene»;
//  6  G al telefono (390): elenco a schede e scheda in una colonna, «Valida»
//     raggiungibile; F al telefono: niente «Gira a» nella scheda;
//  7  niente copie: 0 «Fornitore di prova» in localStorage e IndexedDB, 0
//     risposte nelle cache; nessuna chiave di fattura negli indirizzi;
//  8  gestionale: l'interruttore «Validazione fatture» c'è;
//  9  schermate a 1536 e a 390, temi chiaro e scuro, con le misure del 44
//     (contrasti, testi ≥ 14 px, zone ≥ 56 px, 8 px fra due tocchi, niente
//     scorrimento orizzontale); 0 errori in console.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');
const { SCANSIONE_TESTI, SCANSIONE_ZONE, SCANSIONE_DISTANZE } = require('./scansioni');

const TOKEN = 'LLI-SEGN-collaudo-0600';
const CARTELLA = path.join(__dirname, 'materiale', 'schermate0600');
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };

const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'validazione-fatture'], ruoli: ['amministra'] },
  { nome: 'Validatore Gamma', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto', 'segnalazioni', 'validazione-fatture'], ruoli: ['firma'] },
  { nome: 'Validatore Delta', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto', 'segnalazioni', 'validazione-fatture'], ruoli: ['firma'] },
];

module.exports = {
  nome: 'Validazione delle fatture: giro alla persona, Da validare, scheda con le precedenti, validazione firmata, filtro sul server',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const sfMod = await imp('src/stato-fatture.js');
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListaStatoFatture } = await imp('src/lista-stato-fatture.js');
    const { creaListaValidazioni } = await imp('src/lista-validazioni.js');
    const { creaListaFinta } = await imp('collaudi/lista-finta.js');
    const { creaListaValidazioniFinta } = await imp('collaudi/lista-validazioni-finta.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();

    const finta = creaListaFinta();
    finta.stato.descrizione = 'Estratto di prova; lista aggiornata il 08/12/2026 21:00.';
    const vfinta = creaListaValidazioniFinta();
    const sito = 'https://esempio.sharepoint.invalid/sites/prova';
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const registroFunzioni = [];
    const sf = sfMod.creaStatoFatture({
      identita, lista: creaListaStatoFatture({ sito, chiama: finta.chiama }), validazioni: creaListaValidazioni({ sito, chiama: vfinta.chiama }), token: TOKEN,
      registra: (passo, e) => registroFunzioni.push(`${passo}: ${e && e.message}`),
    });
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/stato-fatture')) return sf.gestisci(dati);
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    // Un dispositivo registrato a una persona: la richiesta parte dal browser
    // (la chiave nasce lì), l'abilitazione la fa il collaudo sulla tabella.
    async function dispositivo(nome, persona, { opzioni = PC, amministra = false } = {}) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      t.indirizzi = [];
      t.pagina.on('framenavigated', f => { if (f === t.pagina.mainFrame()) t.indirizzi.push(f.url()); });
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s)), segn);
      const impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di prova ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(persona) });
      if (amministra) identita.scorta.add(impronta);
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      return t;
    }
    const vai = async (t, hash, sel) => {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(200);
    };
    // Da PC la home non ha tessere: i moduli sono le voci della barra a sinistra (collaudo 46).
    const tessere = async t => {
      await vai(t, '#/home', '.home-pc');
      await t.pagina.waitForSelector('.voce-moduli', { timeout: 20000 });
      return t.pagina.$$eval('.voce-moduli', x => x.map(a => a.getAttribute('href')));
    };
    // Le misure del 44 e la schermata, nei due temi.
    async function guarda(t, nome, larghezza, altezza) {
      for (const tema of ['chiaro', 'scuro']) {
        await t.pagina.evaluate(x => window.temaApp.imposta(x), tema);
        await t.pagina.waitForTimeout(200);
        const tx = await t.pagina.evaluate(SCANSIONE_TESTI);
        const zn = await t.pagina.evaluate(SCANSIONE_ZONE);
        const di = await t.pagina.evaluate(SCANSIONE_DISTANZE);
        const largo = await t.pagina.evaluate(l => Math.max(document.documentElement.scrollWidth, window.innerWidth) - l, larghezza);
        const dove = `${nome} a ${larghezza}, tema ${tema}`;
        registro.controlla(`${dove}: ogni testo (${tx.misurati}) ≥ 4,5:1 (3:1 se grande)`, tx.misurati > 0 && tx.guasti.length === 0, tx.guasti.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.rapporto}`).join(' | '));
        registro.controlla(`${dove}: nessun testo sotto i 14 px`, tx.piccoli.length === 0, tx.piccoli.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.px}`).join(' | '));
        registro.controlla(`${dove}: ogni comando (${zn.contati}) ha la zona da toccare ≥ 56 px`, zn.contati > 0 && zn.piccoli.length === 0, zn.piccoli.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.w}×${g.h}`).join(' | '));
        registro.controlla(`${dove}: due cose da toccare vicine stanno a ≥ 8 px (${di.coppie} coppie)`, di.strette.length === 0, di.strette.slice(0, 5).map(s => `${s.a} e ${s.b} a ${s.px} px`).join(' | '));
        registro.controlla(`${dove}: nessuno scorrimento orizzontale`, largo <= 0, `${largo} px in più`);
        const cartella = path.join(CARTELLA, `${larghezza}x${altezza}`);
        fs.mkdirSync(cartella, { recursive: true });
        await t.pagina.evaluate(() => window.scrollTo(0, 0));
        await t.pagina.screenshot({ path: path.join(cartella, `${nome}-${tema}.png`), fullPage: true });
      }
      await t.pagina.evaluate(() => window.temaApp.imposta('chiaro'));
    }

    const F = await dispositivo('F', 'Amministratore di prova', { amministra: true });
    const G = await dispositivo('G', 'Validatore Gamma');
    const D = await dispositivo('D', 'Validatore Delta');

    // --- 1 G valida soltanto ---------------------------------------------------------
    registro.titolo('1 Chi valida soltanto: tessera, «Da validare» vuoto, niente ricerca');
    const tG = await tessere(G);
    registro.controlla('G ha la voce «Stato fatture» nella barra', tG.includes('#/stato-fatture'), tG.join(' '));
    await vai(G, '#/stato-fatture', '#sf-da-validare #sf-conta:not(:empty)');
    registro.controlla('G: il modulo apre «Da validare», senza schede né ricerca', !(await G.pagina.$('.sf-schede')) && !(await G.pagina.$('#sf-cerca')), await testo(G.pagina, '#vista'));
    registro.controlla('G: «Nessuna fattura da validare.»', (await testo(G.pagina, '#sf-conta')) === 'Nessuna fattura da validare.');
    const cercaG = await G.pagina.evaluate(async () => {
      const s = await import('./modules/stato-fatture/servizio.js');
      try { await s.chiama('cerca', { cantiere: 'MNG' }); return 'risposta'; } catch (e) { return `${e.caso} ${e.stato}`; }
    });
    registro.controlla('G: `cerca` → non_abilitato 403', cercaG === 'non_abilitato 403', cercaG);
    await guarda(G, 'da-validare-vuoto', 1536, 864);

    // --- 2 F gira ---------------------------------------------------------------------
    registro.titolo('2 Francesco cerca, apre la scheda e gira a Validatore Gamma');
    await vai(F, '#/stato-fatture', '#sf-cerca');
    registro.controlla('F: schede «Ricerca | Da validare»', /Ricerca\s*Da validare/.test(await testo(F.pagina, '.sf-schede')), await testo(F.pagina, '.sf-schede'));
    const fornitore = finta.righe[3000].Title;
    await F.pagina.fill('#sf-fornitore', fornitore);
    await F.pagina.click('#sf-cerca');
    await F.pagina.waitForSelector('#sf-elenco .sf-apri-scheda', { timeout: 20000 });
    const righeF = await F.pagina.$$eval('#sf-elenco tr', x => x.length);
    const schedeF = await F.pagina.$$eval('#sf-elenco .sf-apri-scheda', x => x.length);
    registro.controlla(`F: ogni riga (${righeF}) ha «Scheda»`, righeF > 0 && schedeF === righeF, `${schedeF}/${righeF}`);
    await guarda(F, 'ricerca-con-scheda', 1536, 864);
    await F.pagina.click('#sf-elenco .sf-apri-scheda');
    await F.pagina.waitForSelector('#sf-gira-persona:not([disabled])', { timeout: 20000 });
    const scelte = await F.pagina.$$eval('#sf-gira-persona option', x => x.map(o => o.textContent));
    registro.controlla('«Gira a»: chi ha la validazione accesa', ['Amministratore di prova', 'Validatore Delta', 'Validatore Gamma'].every(n => scelte.includes(n)), scelte.join(', '));
    const chiave = await F.pagina.evaluate(() => document.querySelector('#sf-scheda-fornitore') && document.querySelector('#sf-scheda-fornitore').textContent);
    registro.controlla('la scheda è del fornitore cercato', chiave === fornitore, chiave);
    await F.pagina.selectOption('#sf-gira-persona', idDi('Validatore Gamma'));
    await F.pagina.fill('#sf-gira-nota', 'Controlla il trasporto, per favore.');
    await F.pagina.click('#sf-gira-invia');
    await F.pagina.waitForFunction(() => /Girata a Validatore Gamma\./.test((document.querySelector('#sf-esito') || {}).innerText || ''), null, { timeout: 20000 });
    registro.controlla('«Girata a Validatore Gamma.»; «Girata a» lo elenca con «Da fare»', /Validatore Gamma[\s\S]*Da fare/.test(await testo(F.pagina, '#sf-girate')), await testo(F.pagina, '#sf-girate'));
    const chiaveGirata = vfinta.stato.righe[0] && vfinta.stato.righe[0].Chiave;
    registro.controlla('una riga di giro scritta nella lista delle validazioni, esito vuoto', vfinta.stato.righe.length === 1 && !vfinta.stato.righe[0].Esito && vfinta.stato.righe[0].Persona === 'Validatore Gamma', JSON.stringify(vfinta.stato.righe[0]));
    await guarda(F, 'scheda-francesco', 1536, 864);
    await F.pagina.selectOption('#sf-gira-persona', idDi('Validatore Gamma'));
    await F.pagina.click('#sf-gira-invia');
    await F.pagina.waitForFunction(() => /Già girata a Validatore Gamma il \d\d\/\d\d\/\d{4}\./.test((document.querySelector('#sf-gira-esito') || {}).innerText || ''), null, { timeout: 20000 })
      .then(() => true).catch(() => false);
    registro.controlla('girarla di nuovo: «Già girata a Validatore Gamma il GG/MM/AAAA.»', /Già girata a Validatore Gamma il \d\d\/\d\d\/\d{4}\./.test(await testo(F.pagina, '#sf-gira-esito')), await testo(F.pagina, '#sf-gira-esito'));
    registro.controlla('ancora 1 riga di giro', vfinta.stato.righe.length === 1);

    // --- 3 G valida -------------------------------------------------------------------
    registro.titolo('3 Validatore Gamma apre la fattura girata e la valida due volte');
    await vai(G, '#/stato-fatture/da-validare', '#sf-da-validare #sf-conta:not(:empty)');
    registro.controlla('G: 1 fattura da validare', (await testo(G.pagina, '#sf-conta')) === '1 fattura', await testo(G.pagina, '#sf-conta'));
    await guarda(G, 'da-validare', 1536, 864);
    await G.pagina.click('.sf-apri-scheda');
    await G.pagina.waitForSelector('#sf-valida', { timeout: 20000 });
    const schedaG = await testo(G.pagina, '#sf-scheda-corpo');
    const precedenti = await G.pagina.$$eval('.sf-precedenti li', x => x.length);
    registro.controlla(`G: nota di chi ha girato, ${precedenti} precedenti dello stesso fornitore (1–20), niente «Gira a»`,
      /Controlla il trasporto, per favore\./.test(schedaG) && precedenti >= 1 && precedenti <= 20 && !(await G.pagina.$('#sf-gira')), schedaG.slice(0, 200));
    await G.pagina.click('#sf-valida-invia');
    await G.pagina.waitForSelector('#sf-valida-esito .avviso');
    registro.controlla('«Valida» senza scelta: la frase del caso', /Scegli Va bene, Da rivedere o Non va bene\./.test(await testo(G.pagina, '#sf-valida-esito')));
    await G.pagina.check('input[name="sf-esito"][value="Da rivedere"]');
    await G.pagina.fill('#sf-valida-nota', 'Il trasporto non era nel preventivo.');
    await G.pagina.click('#sf-valida-invia');
    await G.pagina.waitForFunction(() => /Validazione salvata\. Conta l'ultima\./.test((document.querySelector('#sf-esito') || {}).innerText || ''), null, { timeout: 20000 });
    registro.controlla('«Validazione salvata. Conta l\'ultima.»; storico 1', (await G.pagina.$$eval('#sf-storico li', x => x.length)) === 1);
    await guarda(G, 'scheda-validata', 1536, 864);
    await G.pagina.check('input[name="sf-esito"][value="Va bene"]');
    await G.pagina.click('#sf-valida-invia');
    await G.pagina.waitForFunction(() => document.querySelectorAll('#sf-storico li').length === 2, null, { timeout: 20000 });
    const primo = await testo(G.pagina, '#sf-storico li');
    registro.controlla('seconda validazione: storico 2, la prima in cima è «Va bene»', /^Va bene/.test(primo.trim()), primo);
    registro.controlla('lista delle validazioni: 3 righe (giro + 2), nessuna cancellata', vfinta.stato.righe.length === 3 && vfinta.stato.righe.filter(r => r.Esito).length === 2);
    await vai(G, '#/stato-fatture/da-validare', '#sf-da-validare #sf-conta:not(:empty)');
    registro.controlla('«Da fare»: nessuna', (await testo(G.pagina, '#sf-conta')) === 'Nessuna fattura da validare.');
    await G.pagina.click('[data-solo="tutte"]');
    registro.controlla('«Tutte»: 1, con «Va bene»', (await testo(G.pagina, '#sf-conta')) === '1 fattura' && /Va bene/.test(await testo(G.pagina, '#sf-elenco')));

    // --- 4 D non vede -----------------------------------------------------------------
    registro.titolo('4 Validatore Delta non vede la fattura girata a Gamma (filtro sul server)');
    await vai(D, '#/stato-fatture/da-validare', '#sf-da-validare #sf-conta:not(:empty)');
    registro.controlla('D: nessuna fattura', (await testo(D.pagina, '#sf-conta')) === 'Nessuna fattura da validare.');
    const schedaD = await D.pagina.evaluate(async k => {
      const s = await import('./modules/stato-fatture/servizio.js');
      try { await s.chiama('scheda', { chiave: k }); return ['risposta', '']; } catch (e) { return [`${e.caso} ${e.stato}`, s.fraseDi(e)]; }
    }, chiaveGirata);
    registro.controlla('D: `scheda` di quella fattura → non_girata 403, «Questa fattura non è girata a te.»', schedaD[0] === 'non_girata 403' && schedaD[1].startsWith('Questa fattura non è girata a te.'), schedaD.join(' | '));

    // --- 5 F vede l'esito --------------------------------------------------------------
    registro.titolo('5 Francesco vede l\'esito di Gamma');
    await vai(F, '#/stato-fatture/da-validare', '#sf-da-validare #sf-conta:not(:empty)');
    await F.pagina.click('[data-solo="tutte"]');
    const elencoF = await testo(F.pagina, '#sf-elenco');
    registro.controlla('F «Tutte»: Validatore Gamma, «Va bene»', /Validatore Gamma[\s\S]*Va bene/.test(elencoF), elencoF.replace(/\s+/g, ' ').slice(0, 200));
    await guarda(F, 'da-validare-francesco', 1536, 864);

    // --- 6 Al telefono ----------------------------------------------------------------
    registro.titolo('6 Al telefono: chi valida sì, «Gira a» no');
    const Gt = await dispositivo('Gt', 'Validatore Gamma', { opzioni: {} });
    await vai(Gt, '#/stato-fatture/da-validare', '#sf-da-validare #sf-conta:not(:empty)');
    await Gt.pagina.click('[data-solo="tutte"]');
    registro.controlla('G al telefono: elenco a schede (niente tabella)', !(await Gt.pagina.$('#sf-tabella-giro')) && (await Gt.pagina.$$('.sf-riga')).length === 1);
    await guarda(Gt, 'da-validare-telefono', 390, 844);
    await Gt.pagina.click('.sf-apri-scheda');
    await Gt.pagina.waitForSelector('#sf-valida', { timeout: 20000 });
    await guarda(Gt, 'scheda-telefono', 390, 844);
    const Ft = await dispositivo('Ft', 'Amministratore di prova', { opzioni: {}, amministra: true });
    await vai(Ft, '#/stato-fatture/da-validare', '#sf-da-validare #sf-conta:not(:empty)');
    await Ft.pagina.click('[data-solo="tutte"]');
    await Ft.pagina.click('.sf-apri-scheda');
    await Ft.pagina.waitForSelector('#sf-girate', { timeout: 20000 });
    registro.controlla('F al telefono: niente «Gira a», la frase «Le fatture si girano dal PC.»', !(await Ft.pagina.$('#sf-gira')) && /Le fatture si girano dal PC\./.test(await testo(Ft.pagina, '#sf-girate')));

    // --- 7 Niente copie -----------------------------------------------------------------
    registro.titolo('7 Niente copie, nessuna chiave negli indirizzi');
    for (const [nome, t] of [['F', F], ['G', G], ['D', D], ['Gt', Gt], ['Ft', Ft]]) {
      const copie = await t.pagina.evaluate(async () => {
        const ls = JSON.stringify({ ...localStorage });
        // Le risposte della funzione, non i file del modulo che il service worker tiene (come il 42).
        const cache = [];
        for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) {
          const u = new URL(r.url);
          if (/\/stato-fatture(\?|$)/.test(u.pathname + u.search.slice(0, 1))) cache.push(r.url);
        }
        let idb = false;
        for (const d of await indexedDB.databases()) {
          const db = await new Promise(r => { const q = indexedDB.open(d.name); q.onsuccess = () => r(q.result); q.onerror = () => r(null); });
          if (!db) continue;
          for (const s of db.objectStoreNames) {
            const tutto = await new Promise(r => { const g = db.transaction(s).objectStore(s).getAll(); g.onsuccess = () => r(g.result); g.onerror = () => r([]); });
            if (/Fornitore di prova|ZZPROVA/.test(JSON.stringify(tutto, (k, v) => (v instanceof Blob ? '' : v)))) idb = true;
          }
          db.close();
        }
        return { ls: /Fornitore di prova|ZZPROVA/.test(ls), idb, cache: cache.length };
      });
      registro.controlla(`${nome}: 0 dati di fatture in localStorage e IndexedDB, 0 risposte in cache`, !copie.ls && !copie.idb && copie.cache === 0, JSON.stringify(copie));
      registro.controlla(`${nome}: nessuna chiave di fattura negli indirizzi (${t.indirizzi.length} visti)`, t.indirizzi.every(u => !/ZZPROVA|TD01/.test(decodeURIComponent(u))), t.indirizzi.filter(u => /ZZPROVA/.test(u)).join(' '));
    }

    // --- 8 Gestionale -------------------------------------------------------------------
    registro.titolo('8 Il gestionale ha l\'interruttore «Validazione fatture»');
    await vai(F, '#/gestione', '#gestione');
    // Da PC l'elenco è a pulsanti e la persona si apre a destra (.g-persona).
    const idG = idDi('Validatore Gamma');
    await F.pagina.click(`button[data-apri="${idG}"]`);
    const box = `.g-persona[data-persona="${idG}"]`;
    await F.pagina.waitForSelector(box, { timeout: 20000 });
    const testoBox = await testo(F.pagina, box);
    const acceso = await F.pagina.$eval(`${box} input[data-gruppo="moduli"][data-chiave="validazione-fatture"]`, i => i.checked).catch(() => null);
    registro.controlla('nella persona: «Validazione fatture», acceso', /Validazione fatture/.test(testoBox) && acceso === true, `${acceso} — ${testoBox.slice(0, 160)}`);

    // --- 9 Console ----------------------------------------------------------------------
    registro.controlla('registro delle funzioni senza guasti', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    // Attesi: il 409 di «Già girata» (caso 2) e i 403 di Delta bloccato (caso 4); nient'altro.
    registro.controllaConsole(tutti.flatMap(t => t.errori), ['status of 409 (Conflict)', 'status of 403 (Forbidden)']);
  },
};
