// Collaudo 66 — SAL, lo stato dei conteggi in parole. Dalla 0.65.0 quattro nomi
// (Francesco, 10/12/2026: «Nuovo, Serve una tua verifica, Da approvare,
// Approvato»), modules/sal/stati.js. Solo testo: dati e regole restano.
// Funzione vera del SAL su liste finte con DATI INVENTATI.
//
// PREVISIONE (0.65.0):
//   1  elenco da PC: Alfa (Verificato, 2 gialle) «Serve una tua verifica» in
//      giallo; Beta (Verificato, tutte verdi) «Da approvare» nel blu dell'azione;
//      l'Arrivato «Nuovo»; la bozza pronta (verdi) «Da approvare»; l'Emesso
//      «Approvato» in verde; il Sospeso «Serve una tua verifica» col motivo in
//      parole («Il foglio non dice il cantiere.») e il testo del giro nel title;
//      il superato non c'è, e con «Mostra anche i superati · 1» compare
//      «Superato da uno più nuovo» in grigio, con ?superati=1 nell'indirizzo;
//   2  il filtro «Stato» ha esattamente Tutti, Nuovo, Serve una tua verifica, Da
//      approvare, Approvato; «Serve una tua verifica» tiene ?stato=verifica e
//      lascia Alfa e il Sospeso; ?stato=fermi (di prima) porta a «Tutti» coi
//      superati visibili;
//   3  dopo «Va bene» su tutte le righe di Beta, nella scheda «Prepara la bozza»
//      è acceso e lo stato dice «Approvato»; nell'elenco anche; ?stato=pronti
//      (di prima) porta a «Da approvare», che mostra solo la bozza pronta;
//   4  le pillole nella lista del telefono seguono le stesse parole;
//   5  schermate 1536 chiaro e scuro; nessun errore in console.
//
// COSA CAMBIA DALLA 0.65.1, SECONDA PARTE (percorso unico del SAL):
//   1-2  l'elenco dei conteggi coi quattro nomi è lo Storico (#/sal/storico,
//      sola lettura): #/sal/conteggi porta lì e i filtri si scrivono sotto
//      #/sal/storico (?superati=1, ?stato=verifica); parole e colori uguali;
//   3  nella pagina del SAL non c'è più la pillola dello stato né «Prepara la
//      bozza»: dopo «Va bene per le 3 righe che tornano» («3 righe che tornano:
//      pago il dichiarato.») la fascia ha il passo 1 fatto e il 2 «adesso», la
//      barra dice «Righe tutte decise» con «Approva · …» acceso; lo Storico dice
//      «Approvato» per Beta come prima;
//   4  al telefono #/sal è «Da fare»: le pillole coi quattro nomi si leggono
//      nella lista dello Storico (#/sal/storico).
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0641-stati';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const ALFA2 = '202611201200SalProvaAlfa2';
const BETA1 = '202612011200SalProvaBeta1';
const CHIAVE_ARRIVATO = 'FornitoreProvaDelta/202612100700ConteggioProva4.xlsx|MAR';
const CHIAVE_BOZZA = 'FornitoreProvaEpsilon/202612080900ConteggioProva5.xlsx|TN1';

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] },
  { nome: 'Validatore Uno', ufficio: '', tipo: 'persona', moduli: ['sal'], ruoli: [] },
];

module.exports = {
  nome: 'SAL: lo stato dei conteggi in parole',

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

    const finte = finteMod.creaListeSalFinte();
    const { CHIAVE_A, CHIAVE_B, CHIAVE_SOSPESO } = finteMod;
    // Due conteggi in più: uno appena arrivato e uno con la bozza pronta.
    const giroOggi = new Date(); giroOggi.setHours(7, 42, 0, 0);
    const conteggiFinti = finte.dati.ConteggiSalProva;
    const modello = conteggiFinti.find(x => x.Title === CHIAVE_B);
    conteggiFinti.push({
      ...modello, ID: 901, Title: CHIAVE_ARRIVATO, Fornitore: 'Fornitore Prova Delta', Commessa: 'MAR', Stato: 'Arrivato', NumeroSal: 1,
      RigheVerdi: 0, RigheGialle: 0, RigheRosse: 0, UltimoGiro: giroOggi.toISOString(),
    });
    conteggiFinti.push({
      ...modello, ID: 902, Title: CHIAVE_BOZZA, Fornitore: 'Fornitore Prova Epsilon', Commessa: 'TN1', Stato: 'BozzaPronta', NumeroSal: 2,
      TotaleDichiarato: 2000, TotaleRicalcolato: 2000, BozzaSal: 'Archivio/Bozze/BozzaProvaEpsilon2.xlsx',
    });
    // Le righe della bozza: quelle di Beta, col nuovo conteggio.
    for (const r of finte.dati.RigheConteggiSalProva.filter(x => x.ChiaveConteggio === CHIAVE_B)) {
      finte.dati.RigheConteggiSalProva.push({ ...r, ID: r.ID + 1000, Title: r.Title.replace(CHIAVE_B, CHIAVE_BOZZA), ChiaveConteggio: CHIAVE_BOZZA });
    }
    // Un conteggio superato da uno più nuovo.
    conteggiFinti.push({ ...modello, ID: 903, Title: 'FornitoreProvaZeta/202612010900ConteggioProva6.xlsx|MAR', Fornitore: 'Fornitore Prova Zeta', Commessa: 'MAR', Stato: 'Sostituito' });
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    let avanti = 0;
    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, ora: () => Date.now() + avanti });
    const sal = creaSal({ identita, liste, token: TOKEN });
    const registroFunzioni = [];
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/sal')) return sal.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, persona, { opzioni = PC } = {}) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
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
      return t;
    }
    const vai = async (t, hash, sel) => {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(150);
    };
    const conta = (p, sel) => p.$$eval(sel, x => x.length).catch(() => 0);
    const aspetta = (p, fn, arg, timeout = 15000) => p.waitForFunction(fn, arg, { timeout }).then(() => true).catch(() => false);
    const validazioni = () => finte.dati.ValidazioniSalProva.filter(x => x.Esito);
    const CARTELLA = path.join(__dirname, 'materiale', 'schermate0641-stati');
    const foto = async (t, nome) => {
      fs.mkdirSync(CARTELLA, { recursive: true });
      await t.pagina.screenshot({ path: path.join(CARTELLA, `${nome}.png`), fullPage: true });
    };

    // La vista scorre dentro: la finestra si allunga fino in fondo al contenuto.
    const fotoIntera = async (t, nome, larghezza) => {
      const alto = await t.pagina.evaluate(() => Math.ceil(document.querySelector('#sal-corpo').getBoundingClientRect().bottom + 40));
      await t.pagina.setViewportSize({ width: larghezza, height: Math.max(864, alto) });
      await t.pagina.waitForTimeout(150);
      await foto(t, nome);
      await t.pagina.setViewportSize({ width: larghezza, height: 864 });
    };
    const F = await dispositivo('F', 'Amministratore di prova');
    const f = F.pagina;

    registro.titolo('1 Le parole nell\'elenco');
    const CHIAVE_ZETA = 'FornitoreProvaZeta/202612010900ConteggioProva6.xlsx|MAR';
    const pillolaApp = async chiave => f.$eval(`tr[data-chiave="${chiave}"] [data-stato]`, x => ({ t: x.innerText.trim(), app: x.dataset.statoApp, c: x.className })).catch(() => null);
    await vai(F, '#/sal/conteggi', '#sal-tabella tbody tr');
    const a = await pillolaApp(CHIAVE_A);
    registro.controlla('Alfa (2 gialle da decidere): «Serve una tua verifica», in giallo', a && a.t === 'Serve una tua verifica' && a.app === 'verifica' && /sal-c-giallo/.test(a.c), JSON.stringify(a));
    const b = await pillolaApp(CHIAVE_B);
    registro.controlla('Beta (tutte verdi, nessuna validazione): «Da approvare», nel blu dell\'azione', b && b.t === 'Da approvare' && b.app === 'da-approvare' && /sal-c-azione/.test(b.c), JSON.stringify(b));
    const ar = await pillolaApp(CHIAVE_ARRIVATO);
    registro.controlla('l\'Arrivato: «Nuovo»', ar && ar.t === 'Nuovo' && ar.app === 'nuovo', JSON.stringify(ar));
    const bz = await pillolaApp(CHIAVE_BOZZA);
    registro.controlla('la bozza pronta, tutte verdi: «Da approvare»', bz && bz.t === 'Da approvare' && bz.app === 'da-approvare', JSON.stringify(bz));
    const em = await pillolaApp(finteMod.CHIAVE_EMESSO);
    registro.controlla('l\'Emesso: «✓ Emesso» (un nome solo, n. 62 dei ritocchi), in verde', em && em.t.replace(/\s+/g, ' ') === '✓ Emesso' && em.app === 'approvato' && /sal-c-verde/.test(em.c), JSON.stringify(em));
    const s = await pillolaApp(CHIAVE_SOSPESO);
    const m = await f.$eval(`tr[data-chiave="${CHIAVE_SOSPESO}"] [data-motivo]`, x => ({ t: x.innerText.trim(), title: x.title })).catch(() => null);
    registro.controlla('il Sospeso: «Serve una tua verifica», col motivo in parole e il testo del giro nel title',
      s && s.t === 'Serve una tua verifica' && s.app === 'verifica' && m && m.t === 'Il foglio non dice il cantiere.' && /commessa/.test(m.title), JSON.stringify({ s, m }));
    registro.controlla('nessuna pillola «Validato», nessun «Sospeso» a video', (await conta(f, '[data-pillola="validato"]')) === 0 && !/sospes/i.test(await testo(f, '#sal-corpo')));
    registro.controlla('il superato non si vede; «Mostra anche i superati · 1» c\'è, spento',
      (await pillolaApp(CHIAVE_ZETA)) === null && (await f.$eval('#sal-filtro-superati', c => !c.checked && c.closest('label').innerText.trim() === 'Mostra anche i superati · 1').catch(() => false)));
    await f.check('#sal-filtro-superati');
    await aspetta(f, () => Boolean(document.querySelector('tr[data-chiave^="FornitoreProvaZeta"]')));
    const z = await pillolaApp(CHIAVE_ZETA);
    registro.controlla('con la spunta il superato: «Superato da uno più nuovo», in grigio, e ?superati=1', z && z.t === 'Superato da uno più nuovo' && z.app === 'superato' && /sal-c-neutro/.test(z.c)
      && (await f.evaluate(() => location.hash)) === '#/sal/storico?superati=1', `${JSON.stringify(z)} ${await f.evaluate(() => location.hash)}`);

    registro.titolo('2 Il filtro «Stato»');
    await vai(F, '#/sal/conteggi', '#sal-tabella tbody tr');
    const scelte = await f.$$eval('#sal-filtro-stato option', x => x.map(o => `${o.value}=${o.textContent.trim()}`));
    registro.controlla('esattamente Tutti, Nuovo, Serve una tua verifica, Da approvare, Approvato',
      scelte.join(', ') === '=Tutti, nuovo=Nuovo, verifica=Serve una tua verifica, da-approvare=Da approvare, approvato=Approvato', scelte.join(', '));
    await f.selectOption('#sal-filtro-stato', 'verifica');
    await aspetta(f, () => document.querySelectorAll('#sal-tabella tbody tr').length === 2);
    const verifica = await f.$$eval('#sal-tabella tbody tr', x => x.map(r => r.dataset.chiave).sort());
    registro.controlla('«Serve una tua verifica» tiene ?stato=verifica e lascia Alfa e il Sospeso', (await f.evaluate(() => location.hash)) === '#/sal/storico?stato=verifica'
      && verifica.join('|') === [CHIAVE_A, CHIAVE_SOSPESO].sort().join('|'), `${await f.evaluate(() => location.hash)} ${verifica.join(' | ')}`);
    await vai(F, '#/sal/conteggi?stato=fermi', '#sal-tabella tbody tr');
    const fermi = { stato: await f.$eval('#sal-filtro-stato', x => x.value), spunta: await f.$eval('#sal-filtro-superati', c => c.checked).catch(() => null), righe: await conta(f, '#sal-tabella tbody tr'), zeta: Boolean(await pillolaApp(CHIAVE_ZETA)) };
    registro.controlla('?stato=fermi (di prima): «Tutti», 7 righe coi superati visibili', fermi.stato === '' && fermi.spunta === true && fermi.righe === 7 && fermi.zeta, JSON.stringify(fermi));

    registro.titolo('3 «Approvato» dopo la validazione');
    await vai(F, `#/sal/scheda?chiave=${encodeURIComponent(CHIAVE_B)}`, '#sal-tutte-verdi');
    await f.click('#sal-tutte-verdi');
    await aspetta(f, () => /righe che tornano: pago il dichiarato/.test((document.querySelector('#sal-esito') || {}).innerText || ''));
    // Dalla 0.65.1 (seconda parte) la pagina non ha la pillola dello stato né
    // «Prepara la bozza»: lo dicono la fascia (passo 2 «adesso») e la barra con
    // «Approva · …» acceso.
    await f.waitForSelector('#sal-approva', { timeout: 15000 }).catch(() => {});
    await aspetta(f, () => { const b = document.querySelector('#sal-approva'); return b && !b.disabled; });
    const esitoB = (await testo(f, '#sal-esito')).trim();
    const acceso = await f.$eval('#sal-approva', x => !x.disabled && /^Approva · /.test(x.innerText.trim())).catch(() => false);
    const fasciaB = await f.$$eval('#sal-fascia [data-passo]', x => x.map(l => l.dataset.stato).join(','));
    const barraB = (await testo(f, '#sal-barra-decise')).trim();
    registro.controlla('nella pagina: «3 righe che tornano: pago il dichiarato.», fascia al passo 2, «Righe tutte decise» e «Approva · …» acceso',
      esitoB === '3 righe che tornano: pago il dichiarato.' && acceso && fasciaB === 'fatto,adesso,dopo,dopo' && barraB === 'Righe tutte decise', `${esitoB} | ${acceso} | ${fasciaB} | ${barraB}`);
    await vai(F, '#/sal/storico', '#sal-tabella tbody tr');
    const b2 = await pillolaApp(CHIAVE_B);
    registro.controlla('nell\'elenco Beta «Approvato», in verde', b2 && b2.t === 'Approvato' && b2.app === 'approvato' && /sal-c-verde/.test(b2.c), JSON.stringify(b2));
    const ep = await pillolaApp(CHIAVE_BOZZA);
    registro.controlla('la bozza pronta resta «Da approvare» nel blu dell\'azione', ep && ep.t === 'Da approvare' && /sal-c-azione/.test(ep.c), JSON.stringify(ep));
    await foto(F, 'pc-1536-chiaro-elenco');
    await f.evaluate(() => window.temaApp && window.temaApp.imposta('scuro'));
    await f.waitForTimeout(150);
    await foto(F, 'pc-1536-scuro-elenco');
    await f.evaluate(() => window.temaApp && window.temaApp.imposta('chiaro'));
    await vai(F, '#/sal/conteggi?stato=pronti', '#sal-tabella tbody tr');
    const pronti = await f.$$eval('#sal-tabella tbody tr', x => x.map(t => t.dataset.chiave));
    registro.controlla('?stato=pronti (di prima) porta a «Da approvare»: solo la bozza pronta', (await f.$eval('#sal-filtro-stato', x => x.value)) === 'da-approvare'
      && pronti.length === 1 && pronti[0] === CHIAVE_BOZZA, pronti.join(' | '));

    registro.titolo('4 Al telefono le stesse parole');
    const T = await dispositivo('T', 'Amministratore di prova', { opzioni: TELEFONO });
    // Dalla 0.65.1 (seconda parte) #/sal è «Da fare»: le pillole stanno nello Storico.
    await vai(T, '#/sal/storico', '#sal-lista .sal-voce');
    const parole = await T.pagina.$$eval('#sal-lista [data-stato]', x => x.map(p => p.innerText.replace(/\s+/g, ' ').trim()));
    registro.controlla('«Nuovo», «Serve una tua verifica», «Da approvare», «Approvato», «✓ Emesso»; il superato no',
      ['Nuovo', 'Serve una tua verifica', 'Da approvare', 'Approvato'].every(p => parole.includes(p)) && !parole.includes('Superato da uno più nuovo')
      && parole.every(p => ['Nuovo', 'Serve una tua verifica', 'Da approvare', 'Approvato', '✓ Emesso'].includes(p)), parole.join(' | '));

    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
