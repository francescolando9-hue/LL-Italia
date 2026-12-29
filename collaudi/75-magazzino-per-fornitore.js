// Collaudo 75 — Magazzino per fornitore (0.63.0, consegna §7). SOLA LETTURA.
//
// Banco: le funzioni vere (src/magazzino.js, src/liste-magazzino.js,
// src/identita.js, src/accesso.js) su tabelle in memoria e sulle liste finte
// del Magazzino (funzioni/collaudi/liste-magazzino-finte.js). DATI INVENTATI:
// fornitori, materiali, persone e numeri non vengono da nessun archivio. Per MNG
// i dati di sempre (tre ordini aperti di Alfa, Beta e Gamma, con consegna
// prevista il 10/12, non indicata e il 15/12; sei carichi di Alfa, Beta, Gamma,
// Delta, Alfa, Beta) più due carichi messi qui: Alfa, «Blocchi cellulari 30 cm»
// 7 m² l'08/12 sulla bolla n. 100 (da sommare ai 5 del 02/12), e un carico
// senza fornitore, «Sabbia lavata» 3 m³, su una bolla che il cantiere non ha
// mandato.
//
// PREVISIONE, scritta prima di girarlo (sul codice di 52fccc6 la vista non c'è:
// tutti i casi falliscono):
//   1  il cantiere si apre su «Per fornitore», primo dei quattro segmenti; la
//      scelta del cantiere porta lì; la vista fa le tre letture di sempre
//      (ordini, arrivato, bolle), nient'altro;
//   2  cinque blocchi chiusi, in ordine di nome: Alfa, Beta, Delta, Gamma e
//      «Fornitore non indicato» in fondo; le righe di testa dicono, per Alfa,
//      «2 materiali arrivati · 1 ordine aperto · ultimo arrivo 08/12/2026»;
//   3  Alfa aperto: «Blocchi cellulari 30 cm» 12 m², ultimo arrivo 08/12/2026,
//      «da confermare»; «Cavo unipolare» 25; un ordine nella «Settimana dal 07/12
//      al 13/12», consegna prevista il 10/12/2026, Manca 0, 10, 30; due bolle,
//      chiuse;
//   4  Beta: l'ordine sta in «Senza data prevista»; Delta: «Nessun ordine aperto
//      con questo fornitore.»; Gamma: «Settimana dal 14/12 al 20/12»; il blocco
//      senza fornitore ha la bolla n. 999 senza collegamento;
//   5  cerca «malta»: due blocchi, aperti (Alfa col solo ordine, Beta col
//      materiale e l'ordine); «GAMMA»: il blocco intero; «zzz»: «Nessun
//      fornitore corrisponde alla ricerca.»; settimana del 14/12: solo Gamma;
//   6  dalla bolla n. 100 di Alfa si arriva alla vista «Bolle» con quella bolla
//      in evidenza;
//   7  con le liste di prima (senza `ConsegnaPrevista` e `IdClient`) la vista
//      regge: tutti gli ordini «Senza data prevista», bolle senza collegamento;
//   8  il lunedì delle settimane: domenica 13/12 → 07/12, lunedì 14/12 → 14/12,
//      31/12 → 28/12;
//   9  al telefono, a 390 e a 360: niente scorrimento di lato con un blocco e le
//      sue bolle aperti, comandi di almeno 44 × 44; nessun errore in console.
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0620';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const STRETTO = { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['magazzino'], ruoli: ['amministra'] },
  { nome: 'Lettore Magazzino', ufficio: '', tipo: 'persona', moduli: ['bolle', 'magazzino'], ruoli: ['firma'] },
];

module.exports = {
  nome: 'Magazzino per fornitore: blocchi, materiale arrivato, ordini per settimana, bolle',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeMagazzino } = await imp('src/liste-magazzino.js');
    const { creaMagazzino } = await imp('src/magazzino.js');
    const { creaListeMagazzinoFinte, datiInventati, COLONNE } = await imp('collaudi/liste-magazzino-finte.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();

    const dati = datiInventati();
    let id = 9000;
    dati.Carichi.push(
      {
        ID: id++, Title: 'Blocchi cellulari 30 cm', DataConsegna: '2026-12-08T11:00:00Z', FornitoreRif: { Title: 'Alfa Laterizi srl' }, NumeroBolla: '100',
        Quantita: 7, UnitaMisura: 'm²', Commessa: 'MNG', Fase: { Title: 'Bonifica' }, StatoAttribuzione: 'Automatico', IdClient: 'bolla-MNG-0',
      },
      {
        ID: id++, Title: 'Sabbia lavata', DataConsegna: '2026-12-08T11:00:00Z', FornitoreRif: null, NumeroBolla: '999',
        Quantita: 3, UnitaMisura: 'm³', Commessa: 'MNG', Fase: { Title: 'Bonifica' }, StatoAttribuzione: 'Automatico', IdClient: 'bolla-mai-mandata',
      },
    );
    const sito = 'https://esempio.sharepoint.invalid/sites/prova';
    const finte = creaListeMagazzinoFinte({ dati });
    // Le liste di prima della 0.63.0: senza le due colonne facoltative.
    const vecchieColonne = { ...COLONNE, Ordini: COLONNE.Ordini.filter(c => c !== 'ConsegnaPrevista'), Carichi: COLONNE.Carichi.filter(c => c !== 'IdClient') };
    const vecchie = creaListeMagazzinoFinte({ dati, colonne: vecchieColonne });
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const mag = creaMagazzino({ identita, liste: creaListeMagazzino({ sito, chiama: finte.chiama, attendi: async () => {} }), token: TOKEN });
    const magVecchio = creaMagazzino({ identita, liste: creaListeMagazzino({ sito, chiama: vecchie.chiama, attendi: async () => {} }), token: TOKEN });
    let usaVecchie = false;
    const azioni = [];
    const registroFunzioni = [];
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (d, _n, url) => {
      if (url.startsWith('/magazzino')) {
        azioni.push(d && d.azione);
        return (usaVecchie ? magVecchio : mag).gestisci(d, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      }
      if (url.startsWith('/accesso')) return acc.gestisci(d);
      return regole.leggi(d, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, persona, { opzioni = PC, amministra = false } = {}) {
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
      if (amministra) identita.scorta.add(impronta);
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      return t;
    }
    const vai = async (t, hash, sel) => {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(150);
    };
    const parole = (p, sel) => p.$$eval(sel, x => x.map(e => e.innerText.trim())).catch(() => []);
    const blocco = nome => `.mg-pf-blocco[data-fornitore="${nome}"]`;
    const apri = async (p, nome) => {
      await p.click(`${blocco(nome)} > summary`);
      await p.waitForTimeout(100);
    };

    const F = await dispositivo('F', 'Amministratore di prova', { amministra: true });
    const f = F.pagina;

    // --- 8 Il lunedì delle settimane (prima: non tocca il server) ------------------------------
    registro.titolo('8 Il lunedì delle settimane');
    await vai(F, '#/home', '#barra-moduli');
    const lunedi = await f.evaluate(async () => {
      const m = await import('./modules/magazzino/fornitori.js');
      return [m.lunediDi('2026-12-13'), m.lunediDi('2026-12-14'), m.lunediDi('2026-12-31'), m.lunediDi(''), m.etichettaSettimana('2026-12-28')];
    });
    registro.controlla('13/12 → 07/12, 14/12 → 14/12, 31/12 → 28/12, vuoto → \'\'; «Settimana dal 28/12 al 03/01»',
      JSON.stringify(lunedi) === JSON.stringify(['2026-12-07', '2026-12-14', '2026-12-28', '', 'Settimana dal 28/12 al 03/01']), JSON.stringify(lunedi));

    // --- 1 Il cantiere si apre per fornitore ---------------------------------------------------
    registro.titolo('1 Il cantiere si apre su «Per fornitore»');
    await vai(F, '#/magazzino', '.mg-riga[data-commessa="MNG"]');
    const href = await f.$eval('.mg-riga[data-commessa="MNG"]', a => a.getAttribute('href'));
    registro.controlla('la scelta del cantiere porta a #/magazzino/MNG/fornitori', href === '#/magazzino/MNG/fornitori', href);
    azioni.length = 0;
    await vai(F, '#/magazzino/MNG', '.mg-pf-blocco');
    const hash = await f.evaluate(() => location.hash);
    registro.controlla('#/magazzino/MNG si apre su /fornitori', hash === '#/magazzino/MNG/fornitori', hash);
    const segmenti = await parole(f, '.mg-segmento');
    const corrente = (await testo(f, '.mg-segmento[aria-current="page"]')).trim();
    registro.controlla('quattro segmenti, «Per fornitore» primo e corrente', segmenti.join('|') === 'Per fornitore|Bolle|Ordini aperti|Arrivato' && corrente === 'Per fornitore', `${segmenti.join('|')} · ${corrente}`);
    // `vai` apre e ricarica: la prima apertura può essere interrotta; contano le azioni.
    registro.controlla('solo le tre letture di sempre: ordini, arrivato, bolle', JSON.stringify([...new Set(azioni)].sort()) === JSON.stringify(['arrivato', 'bolle', 'ordini']), azioni.join(','));

    // --- 2 I blocchi -----------------------------------------------------------------------------
    registro.titolo('2 Cinque blocchi chiusi, in ordine di nome');
    const nomi = await f.$$eval('.mg-pf-blocco', x => x.map(d => d.dataset.fornitore));
    registro.controlla('Alfa, Beta, Delta, Gamma, «Fornitore non indicato» in fondo',
      nomi.join('|') === 'Alfa Laterizi srl|Beta Edilizia srl|Delta Elettroforniture spa|Gamma Idraulica srl|Fornitore non indicato', nomi.join('|'));
    const chiusi = await f.$$eval('.mg-pf-blocco', x => x.every(d => !d.open));
    registro.controlla('tutti chiusi all\'apertura', chiusi);
    const testaAlfa = (await testo(f, `${blocco('Alfa Laterizi srl')} > summary`)).replace(/\s+/g, ' ');
    registro.controlla('testa di Alfa: «2 materiali arrivati · 1 ordine aperto · ultimo arrivo 08/12/2026»', testaAlfa.includes('2 materiali arrivati · 1 ordine aperto · ultimo arrivo 08/12/2026'), testaAlfa);

    // --- 3 Dentro Alfa ---------------------------------------------------------------------------
    registro.titolo('3 Alfa: materiale sommato, ordine per settimana, bolle chiuse');
    await apri(f, 'Alfa Laterizi srl');
    const materiali = await f.$$eval(`${blocco('Alfa Laterizi srl')} tr[data-materiale]`, x => x.map(r => [...r.cells].map(c => c.innerText.trim()).join(' | ')));
    registro.dice('materiali di Alfa', materiali.join(' / '));
    registro.controlla('«Blocchi cellulari 30 cm» 12 m², ultimo arrivo 08/12/2026, 5 con fase da confermare (0.73.0, n. 35)', /^Blocchi cellulari 30 cm\s*5 con fase da confermare \| 12 \| m² \| 08\/12\/2026$/.test(materiali[0] || ''), materiali[0]);
    registro.controlla('«Cavo unipolare 2,5 mm²» 25 m', /^Cavo unipolare 2,5 mm² \| 25 \| m \| /.test(materiali[1] || '') && materiali.length === 2, materiali.join(' / '));
    const settimaneAlfa = await parole(f, `${blocco('Alfa Laterizi srl')} .mg-pf-settimana`);
    registro.controlla('l\'ordine sta nella «Settimana dal 07/12 al 13/12»', settimaneAlfa.join('|') === 'Settimana dal 07/12 al 13/12', settimaneAlfa.join('|'));
    const ordineAlfa = (await testo(f, `${blocco('Alfa Laterizi srl')} .mg-pf-ordine`)).replace(/\s+/g, ' ');
    registro.controlla('«consegna prevista il 10/12/2026»', ordineAlfa.includes('consegna prevista il 10/12/2026'), ordineAlfa.slice(0, 160));
    const manca = await f.$$eval(`${blocco('Alfa Laterizi srl')} .mg-pf-ordine tbody tr`, x => x.map(r => r.cells[3].innerText.trim()));
    registro.controlla('Manca 0, 10, 30', manca.join(',') === '0,10,30', manca.join(','));
    const bolleAlfa = await f.$eval(`${blocco('Alfa Laterizi srl')} .mg-pf-bolle`, d => ({ aperte: d.open, testa: d.querySelector('summary').innerText.trim(), quante: d.querySelectorAll('a.mg-pf-bolla').length }));
    registro.controlla('«2 bolle», chiuse, tutte e due col collegamento', !bolleAlfa.aperte && /^2 bolle/.test(bolleAlfa.testa) && bolleAlfa.quante === 2, JSON.stringify(bolleAlfa));

    // --- 4 Gli altri blocchi ---------------------------------------------------------------------
    registro.titolo('4 Beta, Delta, Gamma, senza fornitore');
    for (const n of ['Beta Edilizia srl', 'Delta Elettroforniture spa', 'Gamma Idraulica srl', 'Fornitore non indicato']) await apri(f, n);
    const sBeta = await parole(f, `${blocco('Beta Edilizia srl')} .mg-pf-settimana`);
    registro.controlla('Beta: «Senza data prevista»', sBeta.join('|') === 'Senza data prevista', sBeta.join('|'));
    const delta = (await testo(f, blocco('Delta Elettroforniture spa'))).replace(/\s+/g, ' ');
    registro.controlla('Delta: «Nessun ordine aperto con questo fornitore.»', delta.includes('Nessun ordine aperto con questo fornitore.'), delta.slice(0, 200));
    const sGamma = await parole(f, `${blocco('Gamma Idraulica srl')} .mg-pf-settimana`);
    registro.controlla('Gamma: «Settimana dal 14/12 al 20/12»', sGamma.join('|') === 'Settimana dal 14/12 al 20/12', sGamma.join('|'));
    const senza = await f.$eval(blocco('Fornitore non indicato'), d => ({
      materiale: d.querySelector('tr[data-materiale]') && d.querySelector('tr[data-materiale]').innerText.replace(/\s+/g, ' ').trim(),
      collegate: d.querySelectorAll('a.mg-pf-bolla').length,
      bolla: (d.querySelector('.mg-pf-bolla') || {}).textContent || '',
    }));
    registro.controlla('senza fornitore: «Sabbia lavata» 3 m³ e la bolla n. 999 senza collegamento',
      /^Sabbia lavata 3 m³ 08\/12\/2026$/.test(senza.materiale || '') && senza.collegate === 0 && /Bolla n\.\u00a0999/.test(senza.bolla), JSON.stringify(senza));

    // --- 5 Cerca e settimana ---------------------------------------------------------------------
    registro.titolo('5 Cerca nel fornitore e nel materiale; la settimana filtra gli ordini');
    const cerca = async q => {
      await f.fill('#mg-pf-cerca', q);
      await f.waitForTimeout(100);
      return f.$$eval('.mg-pf-blocco', x => x.map(d => ({ n: d.dataset.fornitore, aperto: d.open, mat: d.querySelectorAll('[data-materiale]').length, ord: d.querySelectorAll('.mg-pf-ordine').length })));
    };
    const malta = await cerca('malta');
    registro.controlla('«malta»: Alfa (solo l\'ordine) e Beta (materiale e ordine), aperti',
      JSON.stringify(malta) === JSON.stringify([{ n: 'Alfa Laterizi srl', aperto: true, mat: 0, ord: 1 }, { n: 'Beta Edilizia srl', aperto: true, mat: 1, ord: 1 }]), JSON.stringify(malta));
    const gamma = await cerca('GAMMA');
    registro.controlla('«GAMMA»: il blocco intero', gamma.length === 1 && gamma[0].n === 'Gamma Idraulica srl' && gamma[0].mat === 1 && gamma[0].ord === 1, JSON.stringify(gamma));
    await cerca('zzz');
    const nessuno = (await testo(f, '.mg-pf-nessuno')).trim();
    registro.controlla('«zzz»: «Nessun fornitore o materiale con «zzz».»', nessuno === 'Nessun fornitore o materiale con «zzz».', nessuno);
    await cerca('');
    const opzioni = await f.$$eval('#mg-pf-settimana option', x => x.map(o => o.textContent.trim()));
    registro.controlla('settimane: tutte, 07/12, 14/12, senza data', opzioni.join('|') === 'Tutte le settimane|Settimana dal 07/12 al 13/12|Settimana dal 14/12 al 20/12|Senza data', opzioni.join('|'));
    await f.selectOption('#mg-pf-settimana', '2026-12-14');
    await f.waitForTimeout(100);
    const sett = await f.$$eval('.mg-pf-blocco', x => x.map(d => d.dataset.fornitore));
    registro.controlla('settimana del 14/12: solo Gamma', sett.join('|') === 'Gamma Idraulica srl', sett.join('|'));
    await f.selectOption('#mg-pf-settimana', '');
    await f.waitForTimeout(100);
    const tornati = await f.$$eval('.mg-pf-blocco', x => x.map(d => `${d.dataset.fornitore}:${d.open}`));
    registro.controlla('tolto il filtro tornano i cinque blocchi, aperti come li si era lasciati', tornati.length === 5 && tornati.every(x => x.endsWith(':true')), tornati.join('|'));

    // --- 6 Dalla bolla del blocco alla vista Bolle --------------------------------------------------
    registro.titolo('6 Dalla bolla n. 100 di Alfa alla vista «Bolle»');
    await f.click(`${blocco('Alfa Laterizi srl')} .mg-pf-bolle > summary`);
    const idBolla = await f.$eval(`${blocco('Alfa Laterizi srl')} a.mg-pf-bolla`, a => a.dataset.bolla);
    const testoBolla = (await testo(f, `${blocco('Alfa Laterizi srl')} a.mg-pf-bolla`)).replace(/\s+/g, ' ');
    registro.controlla('la prima è «Bolla n. 100 · 08/12/2026», con lo stato', /^Bolla n\. 100 · 08\/12\/2026 Arrivata/.test(testoBolla), testoBolla);
    await f.click(`${blocco('Alfa Laterizi srl')} a.mg-pf-bolla`);
    await f.waitForSelector('.mg-tabella tr.mg-evidenza', { timeout: 20000 });
    const dopo = await f.evaluate(() => ({ hash: location.hash, evid: [...document.querySelectorAll('.mg-evidenza')].map(r => r.dataset.bolla), seg: document.querySelector('.mg-segmento[aria-current="page"]').innerText.trim() }));
    registro.controlla('vista «Bolle» con la sola bolla scelta in evidenza', dopo.hash === `#/magazzino/MNG/bolle?bolla=${idBolla}` && dopo.evid.join() === idBolla && dopo.seg === 'Bolle', JSON.stringify(dopo));

    // --- 7 Liste di prima -----------------------------------------------------------------------------
    registro.titolo('7 Con le liste senza le due colonne nuove la vista regge');
    usaVecchie = true;
    await vai(F, '#/magazzino/MNG/fornitori', '.mg-pf-blocco');
    await apri(f, 'Alfa Laterizi srl');
    const vecchio = await f.evaluate(() => ({
      settimane: [...new Set([...document.querySelectorAll('.mg-pf-settimana')].map(x => x.textContent.trim()))],
      opzioni: [...document.querySelectorAll('#mg-pf-settimana option')].map(o => o.textContent.trim()),
      collegate: document.querySelectorAll('a.mg-pf-bolla').length,
      blocchi: document.querySelectorAll('.mg-pf-blocco').length,
    }));
    registro.controlla('cinque blocchi, ordini tutti «Senza data prevista», nessuna bolla collegata',
      vecchio.blocchi === 5 && vecchio.settimane.join() === 'Senza data prevista' && vecchio.collegate === 0, JSON.stringify(vecchio));
    usaVecchie = false;

    // --- 9 Telefono --------------------------------------------------------------------------------------
    registro.titolo('9 A 390 e a 360: niente di lato, comandi di almeno 44 × 44');
    const L = await dispositivo('L', 'Lettore Magazzino', { opzioni: TELEFONO });
    const T = await dispositivo('T', 'Lettore Magazzino', { opzioni: STRETTO });
    for (const [t, larghezza] of [[L, 390], [T, 360]]) {
      await vai(t, '#/magazzino/MNG/fornitori', '.mg-pf-blocco');
      const p = t.pagina;
      await p.click(`${blocco('Alfa Laterizi srl')} > summary`);
      await p.click(`${blocco('Alfa Laterizi srl')} .mg-pf-bolle > summary`);
      await p.click(`${blocco('Beta Edilizia srl')} > summary`);
      await p.waitForTimeout(150);
      const m = await p.evaluate(() => {
        const largo = document.documentElement.scrollWidth > window.innerWidth + 1;
        const piccoli = [...document.querySelectorAll('#vista a, #vista button, #vista select, #vista input, #vista summary')]
          .filter(x => x.offsetParent !== null)
          .map(x => { const r = x.getBoundingClientRect(); return { n: (x.innerText || x.getAttribute('aria-label') || x.tagName).trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) }; })
          .filter(r => r.w < 44 || r.h < 44);
        const righe = document.querySelectorAll('.mg-pf-blocco[open] .mg-pf-riga').length;
        return { largo, piccoli, righe };
      });
      registro.controlla(`${larghezza}: niente di lato, nessun comando sotto 44, materiali in righe`, !m.largo && m.piccoli.length === 0 && m.righe === 4, JSON.stringify(m).slice(0, 240));
    }

    // --- Console ---------------------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
