// Collaudo 125 — n. 76 del SAL: i confronti della testata (Designer, 20/12/2026 14:57; risposta del SAL, 19/12/2026 16:34).
// Tre cose: (1) SEMPRE sopra «Da pagare» la riga grigia «Il fornitore chiede X €; con le tue decisioni paghi Y €.»
// (X = somma dei dichiarati delle righe del fornitore, Y = «Da pagare», si rifà a ogni correzione); (2) la fascia gialla
// «La testata non coincide con le righe. Il fornitore scrive A in testata, le sue righe fanno B.» SOLO quando la testata
// non torna con le righe, senza più «Il giro scrive…» né «Si paga quello che decidi riga per riga.»; (3) nel riquadro
// chiuso «Per l'ufficio» (▸) «Il giro scrive R € al riferimento, le righe fanno S €.» solo se il giro non torna.
// DATI INVENTATI: tre righe 10×20,00 / 4×13,50 / 20×40,00 = 200 + 54 + 800 = 1.054,00 €.
//   caso A «Fornitore Prova Confronti A»: testata dichiarata 1.054,00 (torna), totale del giro 1.064,00 (non torna con i
//     riferimenti, che fanno 1.054,00);
//   caso B «Fornitore Prova Confronti B»: testata dichiarata 900,00 (non torna con le righe 1.054,00), totale del giro
//     1.054,00 (torna).
//
// PREVISIONE, scritta prima del codice (21/12/2026):
//   1  caso A, appena aperto (nessuna decisione): riga grigia «Il fornitore chiede 1.054,00 €; con le tue decisioni paghi
//      1.054,00 €.», sopra «Da pagare», testo 15 px nel colore app-testo-2, senza fondo; NESSUNA fascia gialla;
//      «Per l'ufficio» presente, chiuso, con «Il giro scrive 1.064,00 € al riferimento, le righe fanno 1.054,00 €.»;
//   2  caso A, riga 3 tolta (800,00 €): X resta 1.054,00 €, Y scende a 254,00 € (riga grigia rifatta);
//   3  caso A, quantità della riga 1 a 12 (da 10): Y = 12×20 + 54 = 294,00 € (riga 3 sempre tolta), X resta 1.054,00 €;
//      pillola «Corretta» sulla riga 1; «Correzione salvata» compare UNA volta sola nella pagina.
//      SCARTO DELLA PRIMA CORSA (21/12): compare DUE volte (avviso grigio #sal-esito e verde sotto la voce della riga),
//      perché ai passi 1-2 la PR 133 le vuole entrambe (collaudo 110, punto 3) e la volta sola vale al passo 3, già
//      coperto dal 110 (B4). Non è un difetto dei ritocchi: qui si controlla che siano esattamente quelle due;
//   4  caso B: fascia gialla (avviso-attenzione, segno ▲) «La testata non coincide con le righe. Il fornitore scrive
//      900,00 € in testata, le sue righe fanno 1.054,00 €.»; nella fascia NIENTE «Il giro scrive» e NIENTE «Si paga quello
//      che decidi riga per riga»; riga grigia «Il fornitore chiede 1.054,00 €; con le tue decisioni paghi 1.054,00 €.»;
//      NESSUN «Per l'ufficio» (il giro torna);
//   5  caso A, «Per l'ufficio» aperto con un tocco: mostra la frase del giro; il riquadro chiuso ha il ▸ (::after) e
//      l'area da toccare alta almeno 56 px;
//   6  prezzi nei campi «20,00», «13,50», «40,00» e, al telefono (390), nessuno scorrimento di lato.
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');
const { nuovoTelefono, frecciaUfficio } = require('./aiuto');

const SCHERMATE = process.env.SCHERMATE || '';
const TIMBRO = process.env.TIMBRO || '';
const TOKEN = 'LLI-SEGN-collaudo-ritocchi';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TEL = { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true };
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];
const RIGHE = [['Tramezzo di prova', 10, 20], ['Fornitura di prova', 4, 13.5], ['Intonaco di prova', 20, 40]];
const CASI = {
  A: { fornitore: 'Fornitore Prova Confronti A', file: 'FornitoreProvaConfrontiA/202612210900ConteggioConfrontiA.xlsx', id: 7100, dichiarato: 1054, ricalcolato: 1064 },
  B: { fornitore: 'Fornitore Prova Confronti B', file: 'FornitoreProvaConfrontiB/202612210900ConteggioConfrontiB.xlsx', id: 7200, dichiarato: 900, ricalcolato: 1054 },
};
for (const c of Object.values(CASI)) c.chiave = `${c.file}|MAR`;

function aggiungiConteggi(dati) {
  for (const c of Object.values(CASI)) {
    dati.ConteggiSalProva.push({
      ID: c.id, Title: c.chiave, Fornitore: c.fornitore, Commessa: 'MAR', SerieSal: 'Serie di prova', NumeroSal: 1, Stato: 'Verificato', MotivoStato: '',
      PeriodoDa: '2026-11-01T12:00:00Z', PeriodoA: '2026-11-30T12:00:00Z', Arrivato: '2026-12-21T12:00:00Z', FileConteggio: `Archivio/${c.file}`,
      BozzaSal: '', UltimoGiro: '2026-12-21T12:05:00Z', TotaleDichiarato: c.dichiarato, TotaleRicalcolato: c.ricalcolato, RigheVerdi: RIGHE.length, RigheGialle: 0, RigheRosse: 0,
    });
    RIGHE.forEach(([lav, q, p], i) => dati.RigheConteggiSalProva.push({
      ID: c.id + 1 + i, Title: `${c.chiave}|${i + 1}`, ChiaveConteggio: c.chiave, VoceFornitore: `Voce di prova ${i + 1}: ${lav}`, VoceDizionario: lav,
      Fase: 'Murature', Attivita: 'Tramezzi', Lavorazione: lav, Posizione: '', Scala: '1', Piano: 'P1', Unita: `1.0${i + 1}`, UM: 'm²',
      QuantitaDichiarata: q, QuantitaGiaContabilizzata: 0, QuantitaProgetto: null, FonteQuantita: '', PrezzoDichiarato: p, PrezzoRiferimento: p,
      FontePrezzo: 'SchedaFornitore', DocumentoPrezzo: 'Scheda di prova', ImportoDichiarato: q * p, ImportoRicalcolato: q * p, Esito: 'Verde', MotivoEsito: '', RigaSospesa: '',
    }));
  }
}

module.exports = {
  nome: 'n. 76 del SAL: «Il fornitore chiede… paghi…», fascia gialla solo se la testata non torna, «Per l\'ufficio»',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeSal } = await imp('src/liste-sal.js');
    const { creaSal } = await imp('src/sal.js');
    const { creaDatabaseCorrezioni } = await imp('src/correzioni-sal.js');
    const finteMod = await imp('collaudi/liste-sal-finte.js');
    const dbMod = await imp('collaudi/database-sal-finto.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();

    const dati = finteMod.datiSalInventati();
    aggiungiConteggi(dati);
    const finte = finteMod.creaListeSalFinte({ dati });
    finte.stato.pagamento = true;
    const db = dbMod.creaDatabaseSalFinto({ adesso: () => new Date() });
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, decisioniImporto: true });
    const registroFunzioni = [];
    const sal = creaSal({ identita, liste, token: TOKEN, correzioni: creaDatabaseCorrezioni({ interroga: db.interroga }) });
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (d, _n, url) => {
      if (url.startsWith('/sal')) return sal.gestisci(d, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      if (url.startsWith('/accesso')) return acc.gestisci(d);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      return regole.leggi(d, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const abilita = async (t, nome, tipo) => {
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
      }, segn);
      const impronta = await t.pagina.evaluate(async ([n, ti]) => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: ti, idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, [nome, tipo]);
      await identita.dispositivi.sposta(await identita.dispositivo(impronta), 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi('Amministratore di prova') });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
    };
    const t = await nuovoTelefono(browser, PC);
    await abilita(t, 'Dispositivo di prova confronti', 'pc');
    const f = t.pagina;
    const norma = s => String(s || '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
    const testo = async sel => norma(await f.$eval(sel, e => e.innerText).catch(() => ''));
    const scatta = async (pagina, nome, larghezza) => {
      if (!SCHERMATE) return;
      fs.mkdirSync(SCHERMATE, { recursive: true });
      for (const [tema, T] of [['light', 'Chiaro'], ['dark', 'Scuro']]) {
        await pagina.emulateMedia({ colorScheme: tema });
        await pagina.evaluate(x => (window.temaApp ? window.temaApp.imposta(x) : null), tema === 'dark' ? 'scuro' : 'chiaro');
        await pagina.evaluate(() => window.scrollTo(0, 0));
        await pagina.waitForTimeout(250);
        await pagina.screenshot({ path: path.join(SCHERMATE, `AppRitocchiSal${nome}${larghezza}${T}${TIMBRO}Claude.png`) });
      }
      await pagina.emulateMedia({ colorScheme: 'light' });
      await pagina.evaluate(() => (window.temaApp ? window.temaApp.imposta('chiaro') : null));
    };
    const apri = async (pagina, caso) => {
      await pagina.goto(`${app.indirizzo}/index.html#/sal/scheda?chiave=${encodeURIComponent(CASI[caso].chiave)}`);
      await pagina.reload();
      await pagina.waitForSelector('#sal-tabella', { timeout: 20000 });
      await pagina.waitForTimeout(300);
    };
    const chiedePaghi = () => testo('#sal-chiede-paghi');

    registro.titolo('1 Caso A: riga grigia sempre, nessuna fascia gialla, «Per l\'ufficio» chiuso');
    await apri(f, 'A');
    const prezzi = await f.$$eval('input[data-campo="prezzo"]', x => x.map(i => i.value));
    registro.controlla('prezzi nei campi «20,00», «13,50», «40,00»', prezzi.join('|') === '20,00|13,50|40,00', prezzi.join('|'));
    const r1 = await chiedePaghi();
    registro.controlla('«Il fornitore chiede 1.054,00 €; con le tue decisioni paghi 1.054,00 €.»', r1 === 'Il fornitore chiede 1.054,00 €; con le tue decisioni paghi 1.054,00 €.', r1);
    const stile = await f.evaluate(() => {
      const x = document.querySelector('#sal-chiede-paghi'); const tot = document.querySelector('#sal-totale-nome'); if (!x) return null;
      const s = getComputedStyle(x);
      const p = document.createElement('span'); p.style.color = 'var(--app-testo-2)'; document.body.appendChild(p); const atteso = getComputedStyle(p).color; p.remove();
      return { px: parseFloat(s.fontSize), colore: s.color, atteso, fondo: s.backgroundColor, sopra: tot ? x.getBoundingClientRect().bottom <= tot.getBoundingClientRect().top + 1 : null };
    });
    registro.controlla('15 px, colore app-testo-2, senza fondo, sopra «Da pagare»', Boolean(stile) && stile.px === 15 && stile.colore === stile.atteso && /rgba\(0, 0, 0, 0\)|transparent/.test(stile.fondo) && stile.sopra === true, JSON.stringify(stile));
    registro.controlla('nessuna fascia gialla della testata', !(await f.$('#sal-testata-diversa')));
    const pu = await f.evaluate(() => {
      const d = document.querySelector('#sal-per-ufficio'); if (!d) return null;
      const s = d.querySelector('summary');
      return { chiuso: d.tagName === 'DETAILS' && !d.open, voce: s.innerText.trim(), alto: s.getBoundingClientRect().height, freccia: getComputedStyle(s, '::after').content };
    });
    registro.controlla('«Per l\'ufficio» presente, chiuso, summary alta ≥ 56, freccia ▸', Boolean(pu) && pu.chiuso && pu.voce === 'Per l’ufficio' && pu.alto >= 56 && /▸/.test(pu.freccia), JSON.stringify(pu));
    // Designer 21/12/2026: «Per l'ufficio ▸», il segno accanto alle parole (a 1536 era a circa 1.200 px), la zona su tutta la riga.
    const frSal = await frecciaUfficio(f, '#sal-per-ufficio > summary');
    registro.controlla('«Per l\'ufficio ▸»: segno accanto alle parole, riga da toccare larga', frSal && frSal.accanto && frSal.larga >= 600, JSON.stringify(frSal));
    await scatta(f, 'ConfrontiTornano', 1536);
    await f.click('#sal-per-ufficio > summary');
    const frasePu = await testo('#sal-per-ufficio p');
    registro.controlla('aperto: «Il giro scrive 1.064,00 € al riferimento, le righe fanno 1.054,00 €.»', frasePu === 'Il giro scrive 1.064,00 € al riferimento, le righe fanno 1.054,00 €.', frasePu);
    await scatta(f, 'ConfrontiTornanoUfficioAperto', 1536);
    await f.click('#sal-per-ufficio > summary');

    registro.titolo('2 Caso A: riga 3 tolta, la riga grigia si rifà');
    await f.click(`tr[data-chiave-riga="${CASI.A.chiave}|3"] .sal-tc-togli`);
    await f.waitForTimeout(1500);
    const r2 = await chiedePaghi();
    registro.controlla('X resta 1.054,00 €, Y scende a 254,00 €', r2 === 'Il fornitore chiede 1.054,00 €; con le tue decisioni paghi 254,00 €.', r2);

    registro.titolo('3 Caso A: quantità della riga 1 a 12');
    const k1 = `${CASI.A.chiave}|1`;
    await f.fill(`input[data-chiave="${k1}"][data-campo="quantita"]`, '12');
    await f.press(`input[data-chiave="${k1}"][data-campo="quantita"]`, 'Enter');
    await f.waitForSelector(`tr[data-chiave-riga="${k1}"] [data-segno]`, { timeout: 15000 }).catch(() => {});
    await f.waitForTimeout(800);
    const r3 = await chiedePaghi();
    registro.controlla('Y = 294,00 €, X resta 1.054,00 €', r3 === 'Il fornitore chiede 1.054,00 €; con le tue decisioni paghi 294,00 €.', r3);
    const segni = await f.$$eval(`tr[data-chiave-riga="${k1}"] [data-segno]`, x => x.map(s => s.innerText.trim())).catch(() => []);
    const corpoPagina = norma(await f.evaluate(() => document.body.innerText));
    const volte = (corpoPagina.match(/Correzione salvata/g) || []).length;
    const nelAvviso = await testo('#sal-esito'); const sulla = await testo('tr[data-chiave-riga="' + k1 + '"] .sal-tc-salvata');
    registro.controlla('pillola «Corretta» sulla riga; «Correzione salvata.» ai passi 1-2 solo nell\'avviso grigio, mai sotto la voce', segni.includes('Corretta') && volte === 1 && nelAvviso === 'Correzione salvata.' && sulla === '', `${segni.join(',')} | volte ${volte} | sulla «${sulla}»`);

    registro.titolo('4 Caso B: fascia gialla solo con i due numeri della testata');
    await apri(f, 'B');
    const giallo = await testo('#sal-testata-diversa');
    registro.controlla('«La testata non coincide con le righe. Il fornitore scrive 900,00 € in testata, le sue righe fanno 1.054,00 €.»',
      giallo.replace(/^▲\s*/, '') === 'La testata non coincide con le righe. Il fornitore scrive 900,00 € in testata, le sue righe fanno 1.054,00 €.', giallo);
    registro.controlla('fascia gialla (avviso-attenzione) col segno ▲, senza «Il giro scrive» né «Si paga quello che decidi…»',
      await f.$eval('#sal-testata-diversa', x => x.classList.contains('avviso-attenzione') && x.innerText.includes('▲')).catch(() => false) && !/Il giro scrive|Si paga quello/.test(giallo), giallo);
    const r4 = await chiedePaghi();
    registro.controlla('riga grigia con la testata che non torna: «Le righe del fornitore fanno 1.054,00 €; con le tue decisioni paghi 1.054,00 €.»', r4 === 'Le righe del fornitore fanno 1.054,00 €; con le tue decisioni paghi 1.054,00 €.', r4);
    registro.controlla('nessun «Per l\'ufficio» (il giro torna)', !(await f.$('#sal-per-ufficio')));
    await scatta(f, 'ConfrontiNonTornano', 1536);
    await t.contesto.close();

    registro.titolo('5 Al telefono (390): niente scorrimento di lato, riga grigia e fascia visibili');
    const tt = await nuovoTelefono(browser, TEL);
    await abilita(tt, 'Telefono di prova confronti', 'telefono');
    await apri(tt.pagina, 'B');
    const tel = await tt.pagina.evaluate(() => ({
      scorrimento: document.documentElement.scrollWidth - innerWidth,
      riga: Boolean(document.querySelector('#sal-chiede-paghi')), fascia: Boolean(document.querySelector('#sal-testata-diversa')),
    }));
    registro.controlla('nessuno scorrimento di lato, riga grigia e fascia gialla presenti', tel.scorrimento <= 0 && tel.riga && tel.fascia, JSON.stringify(tel));
    await scatta(tt.pagina, 'ConfrontiNonTornano', 390);
    await apri(tt.pagina, 'A');
    await tt.pagina.evaluate(() => { const d = document.querySelector('#sal-per-ufficio'); if (d) d.scrollIntoView({ block: 'center' }); });
    await scatta(tt.pagina, 'ConfrontiTornano', 390);
    await tt.contesto.close();

    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(t.errori, []);
  },
};
