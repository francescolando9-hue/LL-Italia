// Collaudo 112 — «Il nostro SAL» e «Righe del SAL» con Scala, Piano e Alloggio in colonna (0.72.0).
// Francesco, 19/12/2026: «Dovrebbero essere tutti parte della tabella»; sui subtotali «si solo se
// servono». Decisioni di disegno del Designer del 19/12/2026 alle 12:53.
// DATI INVENTATI: cinque conteggi di un «Fornitore Prova Colonne», righe verdi, importi tondi.
// Funzione vera del SAL su liste finte; per la tavola 4 il database finto delle correzioni.
//
// PREVISIONE, scritta prima di girarlo (sul codice di main 89ae15e scala e piano sono righe di
// titolo e i subtotali ci sono sempre: i casi da 1 a 6 falliscono):
//   1  una scala e un piano (MAR, 1 riga, 300,00): colonne Riga, Scala, Piano, Alloggio, Fase…;
//      la riga dice 1 · P1 · 1.02; nessun subtotale; Totale del SAL 300,00 €;
//   2  più scale e più piani (MAR, 6 righe): ordine 6 (Tutte·Tutti·Tutti), 1, 2, 3, 4, 5;
//      «Totale scala 1 · piano P0» 300,00, «Totale scala 1» 460,00, «Totale scala 2» 500,00, e
//      nessun totale di piano per la scala 2; Totale del SAL 1.110,00 €; «Tutte» e «Tutti» in
//      colore secondario, i valori veri no;
//   3  una scala e più piani (SNZ2.2, 6 righe): piani P-1, P2, P2, P10, P10, Tetto (ordine
//      dell'edificio, non P-1, P10, P2); «… piano P2» 500,00 e «… piano P10» 200,00; nessun
//      totale di scala; Totale del SAL 1.350,00 €;
//   4  più scale, un piano ciascuna (MAR, 5 righe): «Totale scala 1» 300,00, «Totale scala 2»
//      200,00, nessun totale per la scala 3 (una riga) né di piano; Totale del SAL 580,00 €;
//   5  righe «Tutte» (MAR, 5 righe): ordine 1, 2, 3, 4, 5; «Totale righe su tutte le scale»
//      620,00 e «Totale scala 2» 100,00; Totale del SAL 820,00 €; «Cosa stai pagando» dice
//      «tutte le scale, tutti i piani, tutti gli alloggi» e mai «scala Tutti»;
//   6  a 1536 (caso 2): le tre colonne centrate (0.72.1; prima a sinistra), nel carattere dei codici, larghe almeno 72, 72
//      e 96 px; codici e importi su una riga; la tabella non scorre di lato;
//      «Il nostro SAL» a tutta larghezza (Responsabile, 19/12/2026): nei casi 2 e 3, con le
//      correzioni spente e accese, fuori dalla colonna di sinistra, largo almeno 1.100 px,
//      scorrimento 0 (prima, nella colonna di circa 790 px, il caso 3 scorreva);
//   7  «Righe del SAL» (caso 2, correzioni accese): colonne N., Voce del fornitore, Scala, Piano,
//      Alloggio, Fase · attività · lavorazione…, nessuna «Posizione», nessun subtotale; la riga 6
//      dice «Tutte»; scala della riga 3 da 1 a 2: in «Il nostro SAL» «Totale scala 1» 300,00 e
//      «Totale scala 2» 660,00, nessun totale di piano per la scala 1, «… piano P2» 500,00;
//      il database ha una correzione `posizione` con { scala: '2' };
//   8  registro delle funzioni vuoto, nessun errore in console.
//   9  (Designer, 29/12/2026 09:23) a 1366 e a 390, scorsa la pagina fino in fondo l'ultima riga e l'ultimo riquadro
//      escono interi sopra la barra fissa.
//   7b (29/12/2026; su 868e181 è rosso) i riquadri a coppie contano lo spazio accanto alla barra di sinistra: a 1366
//      con la barra a 420 una colonna, con la barra a 254 (1112 accanto) due; niente esce di lato.
// PREVISIONE dei ritocchi A e B del verde del Designer (19/12/2026 18:14), scritta prima del codice
// (sul codice di 6812b45 i controlli A, B1, B2 e B3 falliscono):
//   A  codici di «Il nostro SAL» a peso 350, anche sull'asse «wght» (font-variation-settings);
//   B1 caso 6: «Tramezzo di prova — scala 1, piano P1: alloggio 1.02, alloggio non assegnato:
//      150,00 €» (il piano una volta, gli alloggi veri prima, il non assegnato in fondo; «:» dopo
//      il piano quando gli alloggi sono più voci, «,» quando è una sola);
//   B2 caso 2 (tavola 2): «Tramezzo in blocchi di prova da 10 cm — scala 1: piano P0, alloggi 0.01
//      e 0.02; piano P1, alloggio 1.01: 460,00 €» e «Intonaco di prova … — scala 2, piano P2,
//      alloggi 2.02 e 2.03: 500,00 €»; mai lo stesso piano due volte;
//   B3 caso 5: resta «tutte le scale, piano P1, tutti gli alloggi»; caso 3: resta «e un'altra
//      posizione» (le prime tre posizioni, poi le altre si contano).
// Con SCHERMATE=<cartella> salva le tavole per il Designer (1536, chiaro e scuro), col timbro TIMBRO.
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');
const { nuovoTelefono } = require('./aiuto');

const SCHERMATE = process.env.SCHERMATE || '';
const TIMBRO = process.env.TIMBRO || '';
const TOKEN = 'LLI-SEGN-collaudo-colonne';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];
const FORNITORE = 'Fornitore Prova Colonne';
const chiaveDi = (n, commessa) => `FornitoreProvaColonne/20261219130${n}ConteggioCaso${n}.xlsx|${commessa}`;

// I cinque casi: [scala, piano, alloggio, fase, attività, lavorazione, quantità, prezzo].
const CASI = {
  1: { commessa: 'MAR', righe: [['1', 'P1', '1.02', 'Murature', 'Tramezzi', 'Tramezzo in blocchi di prova da 10 cm', 12, 25]] },
  2: {
    commessa: 'MAR',
    righe: [
      ['1', 'P0', '0.01', 'Murature', 'Tramezzi', 'Tramezzo in blocchi di prova da 10 cm', 10, 20],
      ['1', 'P0', '0.02', 'Murature', 'Tramezzi', 'Tramezzo in blocchi di prova da 10 cm', 5, 20],
      ['1', 'P1', '1.01', 'Murature', 'Tramezzi', 'Tramezzo in blocchi di prova da 10 cm', 8, 20],
      ['2', 'P2', '2.02', 'Finitura alloggi', 'Intonaci', 'Intonaco di prova su tramezzi e pareti perimetrali, compresi spigoli', 4, 50],
      ['2', 'P2', '2.03', 'Finitura alloggi', 'Intonaci', 'Intonaco di prova su tramezzi e pareti perimetrali, compresi spigoli', 6, 50],
      ['Tutti', 'Tutti', 'Tutti', 'Cantiere', 'Pulizie', 'Pulizia di prova di fine lavorazione', 1, 150],
    ],
  },
  3: {
    commessa: 'SNZ2.2',
    righe: [
      ['1', 'P10', '10A', 'Murature', 'Tramezzi', 'Tramezzo in blocchi di prova da 10 cm', 1, 100],
      ['1', 'P2', '2A', 'Murature', 'Tramezzi', 'Tramezzo in blocchi di prova da 10 cm', 3, 100],
      ['1', 'Tetto', 'Tutti', 'Impermeabilizzazioni', 'Guaine', 'Guaina di prova', 1, 250],
      ['1', 'P2', '2B', 'Murature', 'Tramezzi', 'Tramezzo in blocchi di prova da 10 cm', 2, 100],
      ['1', 'P-1', 'Tutti', 'Finitura parti comuni interne', 'Pavimenti', 'Pavimento di prova dell\'autorimessa', 1, 400],
      ['1', 'P10', '10C', 'Murature', 'Tramezzi', 'Tramezzo in blocchi di prova da 10 cm', 1, 100],
    ],
  },
  4: {
    commessa: 'MAR',
    righe: [
      ['1', 'P0', '0.01', 'Murature', 'Tramezzi', 'Tramezzo di prova', 1, 100],
      ['1', 'P0', '0.02', 'Murature', 'Tramezzi', 'Tramezzo di prova', 2, 100],
      ['2', 'P1', '1.03', 'Murature', 'Tramezzi', 'Tramezzo di prova', 3, 50],
      ['2', 'P1', '1.04', 'Murature', 'Tramezzi', 'Tramezzo di prova', 1, 50],
      ['3', 'P2', '2.04', 'Murature', 'Tramezzi', 'Tramezzo di prova', 1, 80],
    ],
  },
  5: {
    commessa: 'MAR',
    righe: [
      ['Tutti', 'Tutti', 'Tutti', 'Cantiere', 'Pulizie', 'Pulizia di prova', 1, 500],
      ['Tutti', 'P1', 'Tutti', 'Cantiere', 'Pulizie', 'Pulizia di prova del piano', 1, 120],
      ['1', 'P0', '0.01', 'Murature', 'Tramezzi', 'Tramezzo di prova', 1, 100],
      ['2', 'P0', '0.03', 'Murature', 'Tramezzi', 'Tramezzo di prova', 1, 60],
      ['2', 'P1', '1.03', 'Murature', 'Tramezzi', 'Tramezzo di prova', 1, 40],
    ],
  },
  // Alloggio vuoto (Designer, 19/12/2026 17:04, correzione 5): si scrive «—», in fondo al piano.
  6: {
    commessa: 'MAR',
    righe: [
      ['1', 'P1', '', 'Murature', 'Tramezzi', 'Tramezzo di prova', 2, 50],
      ['1', 'P1', '1.02', 'Murature', 'Tramezzi', 'Tramezzo di prova', 1, 50],
    ],
  },
};

function aggiungiCasi(dati) {
  let id = 5000;
  for (const [n, caso] of Object.entries(CASI)) {
    const chiave = chiaveDi(n, caso.commessa);
    const totale = caso.righe.reduce((s, r) => s + r[6] * r[7], 0);
    dati.ConteggiSalProva.push({
      ID: id++, Title: chiave, Fornitore: FORNITORE, Commessa: caso.commessa, SerieSal: 'Serie di prova', NumeroSal: Number(n), Stato: 'Verificato', MotivoStato: '',
      PeriodoDa: '2026-11-01T12:00:00Z', PeriodoA: '2026-11-30T12:00:00Z', Arrivato: '2026-12-19T12:00:00Z', FileConteggio: `Archivio/FornitoreProvaColonne/caso${n}.xlsx`,
      BozzaSal: '', UltimoGiro: '2026-12-19T12:05:00Z', TotaleDichiarato: totale, TotaleRicalcolato: totale, RigheVerdi: caso.righe.length, RigheGialle: 0, RigheRosse: 0,
    });
    caso.righe.forEach(([scala, piano, unita, fase, attivita, lavorazione, q, p], i) => dati.RigheConteggiSalProva.push({
      ID: id++, Title: `${chiave}|${i + 1}`, ChiaveConteggio: chiave, VoceFornitore: `Voce di prova ${i + 1}: ${lavorazione}`, VoceDizionario: lavorazione,
      Fase: fase, Attivita: attivita, Lavorazione: lavorazione, Posizione: '', Scala: scala, Piano: piano, Unita: unita, UM: 'm²',
      QuantitaDichiarata: q, QuantitaGiaContabilizzata: 0, QuantitaProgetto: null, FonteQuantita: '', PrezzoDichiarato: p, PrezzoRiferimento: p,
      FontePrezzo: 'SchedaFornitore', DocumentoPrezzo: 'Scheda di prova', ImportoDichiarato: q * p, ImportoRicalcolato: q * p, Esito: 'Verde', MotivoEsito: '', RigaSospesa: '',
    }));
  }
}

module.exports = {
  nome: '«Il nostro SAL» e «Righe del SAL»: scala, piano e alloggio in colonna',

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
    aggiungiCasi(dati);
    const finte = finteMod.creaListeSalFinte({ dati });
    finte.stato.pagamento = true;
    const db = dbMod.creaDatabaseSalFinto({ adesso: () => new Date() });
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, decisioniImporto: true });
    const registroFunzioni = [];
    const spenta = creaSal({ identita, liste, token: TOKEN });
    const accesa = creaSal({ identita, liste, token: TOKEN, correzioni: creaDatabaseCorrezioni({ interroga: db.interroga }) });
    let sal = spenta;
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
    const t = await nuovoTelefono(browser, PC);
    await t.pagina.goto(app.indirizzo + '/index.html');
    await aiuto.attendiInstallazione(t.pagina);
    await t.pagina.evaluate(s => {
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
    }, segn);
    const impronta = await t.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const { idDispositivo } = await import('./core/dispositivo.js');
      await a.chiamaAccesso('chiedi', { nome: 'Dispositivo di prova colonne', tipo: 'pc', idDispositivo: await idDispositivo() });
      return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
    });
    await identita.dispositivi.sposta(await identita.dispositivo(impronta), 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi('Amministratore di prova') });
    await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
    const f = t.pagina;

    const testo = sel => f.$eval(sel, e => e.innerText.replace(/ /g, ' ').trim()).catch(() => '');
    const apri = async n => {
      await f.goto(`${app.indirizzo}/index.html#/sal/scheda?chiave=${encodeURIComponent(chiaveDi(n, CASI[n].commessa))}`);
      await f.reload();
      await f.waitForSelector('#sal-nostro-blocco', { timeout: 20000 });
      await f.evaluate(() => { document.querySelector('#sal-nostro-blocco').open = true; });
      await f.waitForSelector('#sal-nostro', { timeout: 5000 });
      await f.waitForTimeout(150);
    };
    // Ciò che la tabella dice: intestazioni, righe (numero e tre codici, con «secondario» se è «Tutte/Tutti»), subtotali, totale.
    const leggi = () => f.$eval('#sal-nostro', tab => {
      const pulito = x => x.innerText.replace(/ /g, ' ').trim();
      return {
        testa: [...tab.querySelectorAll('thead th')].map(pulito),
        righe: [...tab.querySelectorAll('tr[data-nostro-riga]')].map(tr => ({
          n: tr.dataset.nostroRiga,
          codici: [...tr.querySelectorAll('td.sal-codice')].map(td => `${pulito(td)}${td.classList.contains('sal-tutti') ? '*' : ''}`).join('·'),
        })),
        corpo: [...tab.querySelectorAll('tbody tr')].map(tr => (tr.dataset.nostroRiga ? tr.dataset.nostroRiga : `[${pulito(tr.children[1])} ${pulito(tr.lastElementChild)}${tr.classList.contains('sal-totale-corpo') ? ' S' : ' P'}]`)),
        titoli: tab.querySelectorAll('.sal-gruppo-riga').length,
        totale: pulito(tab.querySelector('#sal-nostro-totale')),
      };
    });
    const scatta = async (nome, sel) => {
      if (!SCHERMATE) return;
      fs.mkdirSync(SCHERMATE, { recursive: true });
      for (const tema of ['chiaro', 'scuro']) {
        await f.evaluate(x => window.temaApp && window.temaApp.imposta(x), tema);
        await f.waitForTimeout(200);
        const T = tema === 'chiaro' ? 'Chiaro' : 'Scuro';
        const alto = await f.evaluate(() => Math.ceil(document.querySelector('#sal-corpo').getBoundingClientRect().bottom + 80));
        await f.setViewportSize({ width: 1536, height: Math.max(864, alto) });
        await f.waitForTimeout(200);
        await f.screenshot({ path: path.join(SCHERMATE, `AppSalColonne0720${nome}Pagina1536${T}${TIMBRO}Claude.png`), fullPage: true });
        const el = await f.$(sel);
        if (el) await el.screenshot({ path: path.join(SCHERMATE, `AppSalColonne0720${nome}Tabella1536${T}${TIMBRO}Claude.png`) });
        await f.setViewportSize({ width: 1536, height: 864 });
      }
      await f.evaluate(() => window.temaApp && window.temaApp.imposta('chiaro'));
    };
    const TESTA = 'Riga|Scala|Piano|Alloggio|Fase|Attività|Lavorazione|Quantità|Prezzo|Importo';

    registro.titolo('1 Una scala e un piano: solo il totale del SAL');
    await apri(1);
    let x = await leggi();
    registro.controlla('colonne Riga, Scala, Piano, Alloggio, Fase…; nessuna riga di titolo', x.testa.join('|') === TESTA && x.titoli === 0, x.testa.join('|'));
    registro.controlla('la riga 1 dice 1 · P1 · 1.02; nessun subtotale; Totale del SAL 300,00 €',
      x.righe.map(r => `${r.n}:${r.codici}`).join() === '1:1·P1·1.02' && x.corpo.join() === '1' && x.totale === '300,00 €', `${JSON.stringify(x.righe)} ${x.corpo} ${x.totale}`);
    await scatta('Tavola1UnaRiga', '#sal-nostro-blocco');

    registro.titolo('2 Più scale e più piani, una scala con un piano solo');
    await apri(2);
    x = await leggi();
    registro.controlla('ordine 6, 1, 2, 3, 4, 5; la 6 è Tutte·Tutti·Tutti in colore secondario, le altre in colore pieno',
      x.righe.map(r => `${r.n}:${r.codici}`).join() === '6:Tutte*·Tutti*·Tutti*,1:1·P0·0.01,2:1·P0·0.02,3:1·P1·1.01,4:2·P2·2.02,5:2·P2·2.03', x.righe.map(r => `${r.n}:${r.codici}`).join());
    registro.controlla('«Totale scala 1 · piano P0» 300,00, «Totale scala 1» 460,00, «Totale scala 2» 500,00, nessun totale di piano per la 2; 1.110,00 €',
      x.corpo.join() === '6,1,2,[Totale scala 1 · piano P0 300,00 € P],3,[Totale scala 1 460,00 € S],4,5,[Totale scala 2 500,00 € S]' && x.totale === '1.110,00 €', `${x.corpo.join()} ${x.totale}`);

    const riep2 = await testo('#sal-riepilogo');
    registro.controlla('B2: «scala 1: piano P0, alloggi 0.01 e 0.02; piano P1, alloggio 1.01: 460,00 €» e «scala 2, piano P2, alloggi 2.02 e 2.03: 500,00 €»',
      riep2.includes('Tramezzo in blocchi di prova da 10 cm — scala 1: piano P0, alloggi 0.01 e 0.02; piano P1, alloggio 1.01: 460,00 €')
      && /— scala 2, piano P2, alloggi 2\.02 e 2\.03: 500,00 €/.test(riep2) && !/piano P0[^;]*piano P0/.test(riep2), riep2.replace(/\n/g, ' · '));

    registro.titolo('6 A 1536: colonne, carattere, niente a capo, niente scorrimento');
    const misura = () => f.evaluate(() => {
      const tab = document.querySelector('#sal-nostro');
      const scorre = tab.closest('.sal-tabella-scorre');
      const th = [...tab.querySelectorAll('thead th.sal-codice')];
      const celle = [...tab.querySelectorAll('td.sal-codice, td.sal-num')];
      const unaRiga = td => { const r = document.createRange(); r.selectNodeContents(td); return r.getClientRects().length <= 1; };
      return {
        larghezze: th.map(x => Math.round(x.getBoundingClientRect().width)),
        lavorazione: Math.round(tab.querySelector('thead th.sal-nostro-lav').getBoundingClientRect().width),
        allineamento: [...th, ...tab.querySelectorAll('td.sal-codice')].every(x => getComputedStyle(x).textAlign === 'center'), // 0.72.1: Tabella Centrata Rule (Francesco, 19/12/2026) al posto di «a sinistra»
        carattere: getComputedStyle(tab.querySelector('td.sal-codice')).fontFamily,
        aCapo: celle.filter(td => !unaRiga(td)).length,
        scorre: scorre.scrollWidth - scorre.clientWidth,
        pagina: document.documentElement.scrollWidth,
        blocco: Math.round(document.querySelector('#sal-nostro-blocco').getBoundingClientRect().width),
        inColonna: !!tab.closest('.sal-pagina-sinistra'),
      };
    });
    // Da PC «Il nostro SAL» non scorre e sta fuori dalla colonna di sinistra, con le correzioni spente e accese.
    const misuraLarga = async quale => {
      const m = await misura();
      registro.controlla(`${quale}: niente a capo, la tabella e la pagina non scorrono, fuori dalla colonna di sinistra, largo almeno 1.100 px`,
        m.aCapo === 0 && m.scorre <= 0 && m.pagina <= 1536 && !m.inColonna && m.blocco >= 1100, JSON.stringify(m));
    };
    const misure = await misura();
    registro.controlla('Scala, Piano, Alloggio larghe almeno 72, 72 e 96 px, centrate (Tabella Centrata Rule, 19/12/2026), carattere dei codici (Bahnschrift)',
      misure.larghezze.length === 3 && misure.larghezze[0] >= 72 && misure.larghezze[1] >= 72 && misure.larghezze[2] >= 96 && misure.allineamento && /^Bahnschrift/.test(misure.carattere), JSON.stringify(misure));
    registro.controlla('codici e importi su una riga; la tabella e la pagina non scorrono di lato',
      misure.aCapo === 0 && misure.scorre <= 0 && misure.pagina <= 1536, JSON.stringify(misure));
    await misuraLarga('caso 2, correzioni spente');
    await scatta('Tavola2DueScale', '#sal-nostro-blocco');

    registro.titolo('3 Una scala e più piani: totali di piano, nessun totale di scala');
    await apri(3);
    x = await leggi();
    registro.controlla('piani P-1, P2, P2, P10, P10, Tetto (ordine dell\'edificio)', x.righe.map(r => r.codici.split('·')[1]).join() === 'P-1,P2,P2,P10,P10,Tetto', x.righe.map(r => r.codici).join(' | '));
    registro.controlla('«… piano P2» 500,00 e «… piano P10» 200,00; nessun totale di scala; 1.350,00 €',
      x.corpo.join() === '5,2,4,[Totale scala 1 · piano P2 500,00 € P],1,6,[Totale scala 1 · piano P10 200,00 € P],3' && x.totale === '1.350,00 €', `${x.corpo.join()} ${x.totale}`);
    const riep3 = await testo('#sal-riepilogo');
    registro.controlla('«Cosa stai pagando»: «e un\'altra posizione», mai «e altre 1 posizione»',
      /e un'altra posizione/.test(riep3) && !/altre 1 posizione/.test(riep3), riep3.replace(/\n/g, ' · '));
    await misuraLarga('caso 3, correzioni spente');
    await scatta('Tavola3UnaScalaPiuPiani', '#sal-nostro-blocco');

    registro.titolo('4 Più scale, un piano ciascuna: totali di scala, nessun totale di piano');
    await apri(4);
    x = await leggi();
    registro.controlla('«Totale scala 1» 300,00, «Totale scala 2» 200,00, niente per la scala 3 (una riga) né di piano; 580,00 €',
      x.corpo.join() === '1,2,[Totale scala 1 300,00 € S],3,4,[Totale scala 2 200,00 € S],5' && x.totale === '580,00 €', `${x.corpo.join()} ${x.totale}`);

    registro.titolo('5 Righe «Tutte»');
    await apri(5);
    x = await leggi();
    registro.controlla('«Totale righe su tutte le scale» 620,00 e «Totale scala 2» 100,00; 820,00 €',
      x.corpo.join() === '1,2,[Totale righe su tutte le scale 620,00 € S],3,4,5,[Totale scala 2 100,00 € S]' && x.totale === '820,00 €', `${x.corpo.join()} ${x.totale}`);
    registro.controlla('la riga 2 è Tutte·P1·Tutti, col piano in colore pieno', x.righe.find(r => r.n === '2').codici === 'Tutte*·P1·Tutti*', x.righe.map(r => r.codici).join(' | '));
    const riep = await testo('#sal-riepilogo');
    registro.controlla('«Cosa stai pagando»: «tutte le scale, tutti i piani, tutti gli alloggi», mai «scala Tutti»',
      /tutte le scale, tutti i piani, tutti gli alloggi/.test(riep) && /tutte le scale, piano P1, tutti gli alloggi/.test(riep) && !/scala Tutti|piano Tutti|alloggio Tutti/.test(riep), riep.replace(/\n/g, ' · '));

    registro.titolo('5 bis Alloggio vuoto: «—», mai «parti comuni»');
    await apri(6);
    x = await leggi();
    const riep6 = await testo('#sal-riepilogo');
    registro.controlla('righe 2 e 1: 1·P1·1.02 poi 1·P1·— (il vuoto in fondo al piano); nessun subtotale; 150,00 €',
      x.righe.map(r => `${r.n}:${r.codici}`).join() === '2:1·P1·1.02,1:1·P1·—' && x.corpo.join() === '2,1' && x.totale === '150,00 €', `${x.righe.map(r => `${r.n}:${r.codici}`).join()} ${x.corpo} ${x.totale}`);
    registro.controlla('«parti comuni» non c\'è, né in tabella né in «Cosa stai pagando»',
      !/parti comuni/.test(await testo('#sal-nostro-blocco')), riep6.replace(/\n/g, ' · '));
    // I codici al peso delle altre celle e sulla stessa linea di base (correzione 3).
    const pesi = await f.evaluate(() => {
      const tr = document.querySelector('#sal-nostro tr[data-nostro-riga="2"]');
      const fondo = td => { const r = document.createRange(); r.selectNodeContents(td); return r.getClientRects()[0].bottom; };
      const cod = tr.querySelector('td.sal-codice');
      const fase = tr.children[4];
      return { peso: getComputedStyle(cod).fontWeight, asse: getComputedStyle(cod).fontVariationSettings, pesoFase: getComputedStyle(fase).fontWeight, scarto: Math.round(Math.abs(fondo(cod) - fondo(fase)) * 10) / 10 };
    });
    registro.controlla('A: codici a peso 350 anche sull\'asse «wght»; linea di base allineata (scarto del fondo del testo al massimo 1 px)',
      pesi.peso === '350' && /"wght" 350/.test(pesi.asse) && pesi.scarto <= 1, JSON.stringify(pesi));
    registro.controlla('B1: «Tramezzo di prova — scala 1, piano P1: alloggio 1.02, alloggio non assegnato: 150,00 €»',
      riep6.includes('Tramezzo di prova — scala 1, piano P1: alloggio 1.02, alloggio non assegnato: 150,00 €'), riep6.replace(/\n/g, ' · '));
    await scatta('Tavola5AlloggioVuoto', '#sal-nostro-blocco');

    registro.titolo('7 «Righe del SAL» con le tre colonne (correzioni accese)');
    sal = accesa;
    await apri(2);
    await f.waitForSelector('#sal-tabella', { timeout: 20000 });
    const righeSal = await f.$eval('#sal-righe', s => ({
      testa: [...s.querySelectorAll('#sal-tabella thead th')].map(x => x.innerText.trim()),
      totali: s.querySelectorAll('.sal-totale-riga').length,
      r6: [...s.querySelector('tr[data-riga="6"]').querySelectorAll('td.sal-codice')].map(td => `${(td.querySelector('input') || td).value || td.innerText.trim()}${td.classList.contains('sal-tutti') ? '*' : ''}`).join('·'),
      r3: [...s.querySelector('tr[data-riga="3"]').querySelectorAll('td.sal-codice input')].map(i => i.value).join('·'),
    }));
    registro.controlla('colonne N., Voce del fornitore, Scala, Piano, Alloggio, Fase · attività · lavorazione…; nessuna «Posizione»; nessun subtotale',
      righeSal.testa.slice(0, 6).join('|') === 'N.|Voce del fornitore|Scala|Piano|Alloggio|Fase · attività · lavorazione' && !righeSal.testa.includes('Posizione') && righeSal.totali === 0, righeSal.testa.join('|'));
    registro.controlla('la riga 6 dice Tutte·Tutti·Tutti in colore secondario; la 3 dice 1·P1·1.01', righeSal.r6 === 'Tutte*·Tutti*·Tutti*' && righeSal.r3 === '1·P1·1.01', `${righeSal.r6} | ${righeSal.r3}`);
    // Dal 29/12/2026: gli stessi codici anche qui, nel campo e nel testo, a peso 350 come in «Il nostro SAL».
    const inRighe = await f.$$eval('#sal-tabella tr[data-riga="3"] td.sal-codice', tds => tds.map(td => {
      const s = getComputedStyle(td.querySelector('input, span') || td);
      return `${/^Bahnschrift/.test(s.fontFamily)} ${s.fontWeight} ${/"wght" 350/.test(s.fontVariationSettings)}`;
    }));
    registro.controlla('in «Righe del SAL» i codici sono in Bahnschrift a peso 350, anche sull\'asse «wght»',
      inRighe.length === 3 && inRighe.every(x => x === 'true 350 true'), JSON.stringify(inRighe));
    await misuraLarga('caso 2, correzioni accese');
    registro.controlla('in testa a «Righe del SAL» non c\'è più la frase «Cambia quantità…»', !/Cambia quantità/.test(await testo('#sal-righe')), (await testo('#sal-righe')).slice(0, 120));
    // Riquadri a coppie sotto le tabelle (correzione 1) e spazio sotto il titolo (correzione 2).
    const coppie = await f.evaluate(() => {
      const r = s => document.querySelector(s) && document.querySelector(s).getBoundingClientRect();
      const doc = r('#sal-documenti');
      const giri = r('#sal-giri');
      const nostro = r('#sal-nostro-blocco');
      // Dal fondo del testo del titolo all'inizio del primo contenuto visibile.
      const fondoTesto = s => { const g = document.createRange(); g.selectNodeContents(document.querySelector(s)); return g.getClientRects()[0].bottom; };
      const titolo = (sez, primo) => Math.round(document.querySelector(primo).getBoundingClientRect().top - fondoTesto(sez));
      return {
        nelleCoppie: Boolean(document.querySelector('#sal-riquadri-coppie #sal-documenti') && document.querySelector('#sal-riquadri-coppie #sal-giri')),
        colonne: document.querySelectorAll('.sal-pagina-sinistra, .sal-pagina-destra').length,
        stessaAltezza: Math.abs(doc.top - giri.top) <= 1,
        documentiASinistra: doc.left < giri.left,
        sottoLeTabelle: doc.top > nostro.bottom,
        larghi: [Math.round(doc.width), Math.round(giri.width)],
        spazioNostro: titolo('#sal-nostro-blocco > summary', '#sal-riepilogo'),
        spazioRighe: titolo('#sal-righe-titolo', '#sal-tc-va-bene-tutte'),
      };
    });
    registro.controlla('«Documenti del SAL» a sinistra e «Girato a» a destra, alla stessa altezza, sotto le tabelle; niente due colonne',
      coppie.nelleCoppie && coppie.colonne === 0 && coppie.stessaAltezza && coppie.documentiASinistra && coppie.sottoLeTabelle
      && coppie.larghi.every(l => l >= 520 && l <= 704), JSON.stringify(coppie));
    // Sotto i 1328 px una colonna sola, nello stesso ordine (regola delle due colonne, punto 6).
    await f.setViewportSize({ width: 1280, height: 864 });
    await f.waitForTimeout(150);
    const una = await f.evaluate(() => {
      const doc = document.querySelector('#sal-documenti').getBoundingClientRect();
      const giri = document.querySelector('#sal-giri').getBoundingClientRect();
      return { stessaSinistra: Math.abs(doc.left - giri.left) <= 1, giriSotto: giri.top >= doc.bottom };
    });
    await f.setViewportSize({ width: 1536, height: 864 });
    registro.controlla('a 1280 una colonna sola: «Girato a» sotto «Documenti del SAL»', una.stessaSinistra && una.giriSotto, JSON.stringify(una));
    for (const [barra, due] of [[420, false], [254, true]]) {
      await f.evaluate(px => localStorage.setItem('llitalia.larghezze', JSON.stringify({ barra: { moduli: px } })), barra);
      // Un passo a un'altra misura: la barra si rilegge quando la finestra cambia.
      await f.setViewportSize({ width: 1356, height: 864 });
      await f.waitForTimeout(200);
      await f.setViewportSize({ width: 1366, height: 864 });
      await f.waitForTimeout(300);
      const m = await f.evaluate(() => {
        const r = s => document.querySelector(s).getBoundingClientRect();
        const [doc, giri, vista] = ['#sal-documenti', '#sal-giri', '#vista'].map(r);
        const v = document.querySelector('#vista');
        return {
          barra: Math.round(r('.barra-moduli').width), documenti: [Math.round(doc.left), Math.round(doc.right)], giri: [Math.round(giri.left), Math.round(giri.right)],
          vista: [Math.round(vista.left), Math.round(vista.right)], affiancati: Math.abs(doc.top - giri.top) <= 1 && giri.left > doc.right, sotto: giri.top >= doc.bottom && Math.abs(doc.left - giri.left) <= 1,
          diLato: v.scrollWidth - v.clientWidth,
        };
      });
      registro.controlla(`a 1366 con la barra a ${barra}: ${due ? 'due colonne' : 'una colonna sola'}, niente esce di lato`,
        m.barra === barra && (due ? m.affiancati : m.sotto) && m.diLato <= 0 && Math.min(m.documenti[0], m.giri[0]) >= m.vista[0] && Math.max(m.documenti[1], m.giri[1]) <= m.vista[1], JSON.stringify(m));
    }
    await f.evaluate(() => localStorage.removeItem('llitalia.larghezze'));
    await f.setViewportSize({ width: 1536, height: 864 });
    await f.waitForTimeout(300);
    registro.controlla('fra il titolo «Il nostro SAL» e «Cosa stai pagando» al massimo lo spazio di «Righe del SAL» più 4 px',
      coppie.spazioNostro <= coppie.spazioRighe + 4, JSON.stringify(coppie));
    await scatta('Tavola4RigheDelSal', '#sal-righe');
    // 9: in fondo la barra non copre niente.
    for (const [larghezza, altezza] of [[1366, 768], [390, 844]]) {
      await f.setViewportSize({ width: larghezza, height: altezza });
      await f.waitForTimeout(300);
      const fondo = await f.evaluate(async () => {
        const vista = document.querySelector('#vista');
        for (let el = document.querySelector('#sal-righe'); el; el = el.parentElement) el.scrollTop = el.scrollHeight;
        window.scrollTo(0, document.documentElement.scrollHeight);
        await new Promise(r => setTimeout(r, 200));
        const barra = document.querySelector('#sal-barra').getBoundingClientRect();
        const righe = [...document.querySelectorAll('#sal-righe [data-riga]')].filter(x => x.getClientRects().length);
        const scatole = [...vista.querySelectorAll('.sal-scheda')].filter(x => x.getClientRects().length).map(x => x.getBoundingClientRect().bottom);
        return { barra: Math.round(barra.top), alta: Math.round(barra.height), righe: righe.length, ultima: Math.round(righe[righe.length - 1].getBoundingClientRect().bottom), pagina: Math.round(Math.max(...scatole)) };
      });
      registro.controlla(`a ${larghezza}, in fondo, l'ultima riga e l'ultimo riquadro stanno sopra la barra`, fondo.righe >= 6 && fondo.ultima <= fondo.barra && fondo.pagina <= fondo.barra, JSON.stringify(fondo));
    }
    await f.setViewportSize({ width: 1536, height: 864 });
    await f.waitForTimeout(300);
    const k3 = `${chiaveDi(2, 'MAR')}|3`;
    await f.fill(`input[data-chiave="${k3}"][data-campo="scala"]`, '2');
    await f.press(`input[data-chiave="${k3}"][data-campo="scala"]`, 'Enter');
    await f.waitForFunction(k => { const i = document.querySelector(`input[data-chiave="${k}"][data-campo="scala"]`); return i && !i.disabled && i.value === '2'; }, k3, { timeout: 15000 }).catch(() => {});
    await f.evaluate(() => { document.querySelector('#sal-nostro-blocco').open = true; });
    x = await leggi();
    registro.controlla('scala della riga 3 a 2: «Totale scala 1» 300,00, «Totale scala 2» 660,00, «… piano P2» 500,00; 1.110,00 €',
      x.corpo.join() === '6,1,2,[Totale scala 1 300,00 € S],3,4,5,[Totale scala 2 · piano P2 500,00 € P],[Totale scala 2 660,00 € S]' && x.totale === '1.110,00 €', `${x.corpo.join()} ${x.totale}`);
    const scritte = db.dati.map(r => `${r.Tipo}:${r.Valori}`).join(' | ');
    registro.controlla('nel database una correzione «posizione» con { scala: "2" }', db.dati.length === 1 && db.dati[0].Tipo === 'posizione' && /"scala":"2"/.test(scritte), scritte);
    // Quantità corretta (correzione 7): in «Il nostro SAL» quantità, prezzo e importo dalla stessa
    // fonte. Riga 1 da 10 a 12 m² a 20,00 €: 240,00 €; totale da 1.110,00 a 1.150,00 €.
    const k1 = `${chiaveDi(2, 'MAR')}|1`;
    await f.fill(`input[data-chiave="${k1}"][data-campo="quantita"]`, '12');
    await f.press(`input[data-chiave="${k1}"][data-campo="quantita"]`, 'Enter');
    await f.waitForFunction(k => { const i = document.querySelector(`input[data-chiave="${k}"][data-campo="quantita"]`); return i && !i.disabled && /^12/.test(i.value); }, k1, { timeout: 15000 }).catch(() => {});
    await f.evaluate(() => { document.querySelector('#sal-nostro-blocco').open = true; });
    const r1 = await f.$eval('#sal-nostro tr[data-nostro-riga="1"]', tr => [...tr.querySelectorAll('td.sal-num')].map(td => td.innerText.replace(/\s+/g, ' ').trim()));
    x = await leggi();
    registro.controlla('riga 1 corretta a 12: «12 m²», «20,00 €», «240,00 €»; Totale del SAL 1.150,00 €',
      r1.join('|') === '12 m²|20,00 €|240,00 €' && x.totale === '1.150,00 €', `${r1.join('|')} ${x.totale}`);
    await apri(3);
    await misuraLarga('caso 3, correzioni accese');

    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(t.errori, []);
    await t.contesto.close();
  },
};
