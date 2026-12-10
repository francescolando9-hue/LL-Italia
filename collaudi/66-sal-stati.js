// Collaudo 66 — SAL, lo stato dei conteggi in parole (0.64.1; Francesco,
// 10/12/2026: «Ok bene, approvo»). Solo testo: dati e regole restano. Funzione
// vera del SAL su liste finte con DATI INVENTATI.
//
// PREVISIONE:
//   1  elenco da PC: Alfa (Verificato, 2 gialle) «Da validare · 2» in giallo;
//      Beta (Verificato, nessuna validazione) «Verificato»; il superato «Superato
//      da uno più nuovo» in grigio; il Sospeso «Sospeso» col motivo in parole
//      («Il foglio non dice il cantiere.») e il testo del giro nel title;
//   2  il filtro «Stato» ha «Pronti per la bozza» e «Sospesi o superati», coi
//      valori di prima nell'indirizzo (?stato=fermi);
//   3  dopo «Va bene» su tutte le righe di Beta, nella scheda «Prepara la bozza»
//      è acceso e lo stato dice «Pronto per la bozza»; nell'elenco anche, e il
//      filtro «Pronti per la bozza» mostra solo Beta;
//   4  le pillole nella lista del telefono seguono le stesse parole;
//   5  schermate 1536 chiaro e scuro; nessun errore in console.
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
    const pillola = async chiave => f.$eval(`tr[data-chiave="${chiave}"] [data-stato]`, x => ({ t: x.innerText.trim(), c: x.className })).catch(() => null);

    registro.titolo('1 Le parole nell\'elenco');
    await vai(F, '#/sal/conteggi', '#sal-tabella tbody tr');
    const a = await pillola(CHIAVE_A);
    registro.controlla('Alfa: «Da validare · 2», in giallo', a && a.t === 'Da validare · 2' && /sal-c-giallo/.test(a.c), JSON.stringify(a));
    const b = await pillola(CHIAVE_B);
    registro.controlla('Beta senza validazioni: «Verificato»', b && b.t === 'Verificato', JSON.stringify(b));
    const z = await pillola('FornitoreProvaZeta/202612010900ConteggioProva6.xlsx|MAR');
    registro.controlla('il superato: «Superato da uno più nuovo», in grigio', z && z.t === 'Superato da uno più nuovo' && /sal-c-neutro/.test(z.c), JSON.stringify(z));
    const s = await pillola(CHIAVE_SOSPESO);
    const m = await f.$eval(`tr[data-chiave="${CHIAVE_SOSPESO}"] [data-motivo]`, x => ({ t: x.innerText.trim(), title: x.title })).catch(() => null);
    registro.controlla('il Sospeso resta «Sospeso», col motivo in parole e il testo del giro nel title',
      s && s.t === 'Sospeso' && m && m.t === 'Il foglio non dice il cantiere.' && /commessa/.test(m.title), JSON.stringify({ s, m }));

    registro.titolo('2 Il filtro «Stato»');
    const scelte = await f.$$eval('#sal-filtro-stato option', x => x.map(o => `${o.value}=${o.textContent.trim()}`));
    registro.controlla('«Pronti per la bozza» e «Sospesi o superati», coi valori di prima', scelte.includes('pronti=Pronti per la bozza') && scelte.includes('fermi=Sospesi o superati'), scelte.join(', '));
    await f.selectOption('#sal-filtro-stato', 'fermi');
    registro.controlla('«Sospesi o superati» tiene ?stato=fermi', (await f.evaluate(() => location.hash)) === '#/sal/conteggi?stato=fermi', await f.evaluate(() => location.hash));

    registro.titolo('3 «Pronto per la bozza» con la condizione del pulsante');
    await vai(F, `#/sal/scheda?chiave=${encodeURIComponent(CHIAVE_B)}`, '#sal-tutte-verdi');
    await f.click('#sal-tutte-verdi');
    await aspetta(f, () => /segnat/.test((document.querySelector('#sal-esito') || {}).innerText || ''));
    await f.waitForSelector('#sal-prepara-bozza', { timeout: 15000 });
    const acceso = await f.$eval('#sal-prepara-bozza', x => !x.disabled);
    const pS = await f.$eval('[data-stato]', x => x.innerText.trim());
    registro.controlla('nella scheda «Prepara la bozza» acceso e lo stato «Pronto per la bozza»', acceso && pS === 'Pronto per la bozza', `${acceso} ${pS}`);
    await vai(F, '#/sal/conteggi', '#sal-tabella tbody tr');
    const b2 = await pillola(CHIAVE_B);
    // Aspetta qualcuno: il blu dell'azione (Designer, 10/12/2026); verde solo «Emesso».
    registro.controlla('nell\'elenco Beta «Pronto per la bozza», nel blu dell\'azione', b2 && b2.t === 'Pronto per la bozza' && /sal-c-azione/.test(b2.c), JSON.stringify(b2));
    const ep = await pillola(CHIAVE_BOZZA);
    registro.controlla('«Bozza pronta» nel blu dell\'azione, non più verde', ep && ep.t === 'Bozza pronta' && /sal-c-azione/.test(ep.c), JSON.stringify(ep));
    await foto(F, 'pc-1536-chiaro-elenco');
    await f.evaluate(() => window.temaApp && window.temaApp.imposta('scuro'));
    await f.waitForTimeout(150);
    await foto(F, 'pc-1536-scuro-elenco');
    await f.evaluate(() => window.temaApp && window.temaApp.imposta('chiaro'));
    await vai(F, '#/sal/conteggi?stato=pronti', '#sal-tabella tbody tr');
    const pronti = await f.$$eval('#sal-tabella tbody tr', x => x.map(t => t.dataset.chiave));
    registro.controlla('il filtro «Pronti per la bozza» mostra solo Beta', pronti.length === 1 && pronti[0] === CHIAVE_B, pronti.join(' | '));

    registro.titolo('4 Al telefono le stesse parole');
    const T = await dispositivo('T', 'Amministratore di prova', { opzioni: TELEFONO });
    await vai(T, '#/sal', '#sal-lista .sal-voce');
    const parole = await T.pagina.$$eval('#sal-lista [data-stato]', x => x.map(p => p.innerText.trim()));
    registro.controlla('«Da validare · 2», «Pronto per la bozza», «Superato da uno più nuovo»',
      ['Da validare · 2', 'Pronto per la bozza', 'Superato da uno più nuovo'].every(p => parole.includes(p)), parole.join(' | '));

    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
