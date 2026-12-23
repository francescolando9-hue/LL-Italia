// L'archivio finto del giro delle fatture (dalla 0.71.0), per i collaudi e per il banco.
// DATI INVENTATI: società, fornitori, partite IVA, numeri e importi non sono veri.
//
// Stessa interfaccia di src/archivio-giro-fatture.js (quadro, scelte, scriviDecisioni,
// scriviRichiesta, daPagare, copiaDi), con le tabelle in memoria e le regole che nel
// database fanno le viste e le procedure delle Fatture, prese dal file SQL dove si può
// (funzioni/strumenti/FattureDatabase.sql, copia dell'originale delle Fatture):
//   - l'ordine della coda: ArrivoIl, poi NomeFile, poi Chiave;
//   - il giro scelto: l'aperto più recente, se no l'ultimo chiuso;
//   - le righe: UNA per Chiave + NumeroLinea, con l'ultima proposta del giro; un giro le vede
//     per le fatture della sua coda (fatture.VistaRigheGiro);
//   - si scrive solo coi parametri delle procedure (dal file): un parametro in più dà l'errore
//     8145 come SQL Server;
//   - i controlli di fatture.ScriviDecisione, ripetuti qui, con gli stessi numeri: id non valido
//     52001, giro chiuso 52003, fattura fuori coda 52004, riga che non c'è 52005, commessa non
//     scelta 52006, terna non in uso 52007, UFF 52008, le tre fasi di cantiere senza attività
//     52009, fase generale su un cantiere 52010, fase non ammessa per la commessa 52013 (lo schema in esercizio su LLItaliaDati dal
//     18/12/2026 16:1x); la forma (CK_DecisioniApp_Forma) 547; un IdEvento
//     già scritto non si riscrive;
//   - i controlli della procedura NUOVA (Fatture, 23/12/2026 09:06 e 09:07), che nel file SQL non c'è ancora: ultima
//     decisione valida già «Autorizzata» 52014 (autorizzazione: le non rifiutate di questo giro e, degli altri, solo le
//     `Registrata`) e 52015 (codifica: solo questo giro; Fatture, 09:39); `CodificaVista`, solo con
//     `Autorizzata`: assente non controlla, vuoto vuole nessuna codifica dell'app nel giro, un id vuole una codifica di
//     quella fattura in quel giro senza una con `Quando` maggiore, se no 52016; `occupate` (chiavi) dà 52017.
//     Le ore si tengono al millesimo, come datetime2(3), ed escono al secondo come dall'archivio vero;
//   - una transazione per fattura, e gli errori fattura per fattura;
//   - fatture.ScriviRichiesta: giro da chiudere già chiuso 52012;
//   - le commesse (fatture.VistaCommesse): i cantieri dell'app, UFF e tre inventate (BOS, CED,
//     DUN1); più un «altro nome» inventato, SNZ di SNZ2.1, che non si sceglie;
//   - la vista «Da pagare»: ultima coda e ultima autorizzazione Registrata, Autorizzata, non pagata.
// `registra(…)` fa la parte del giro delle Fatture (segna Registrata o Rifiutata), che l'app
// non fa mai.
import fs from 'node:fs';
import { CANTIERI } from '../../core/cantieri.js';

export const FILE_SQL = new URL('../strumenti/FattureDatabase.sql', import.meta.url);
const leggiSql = () => fs.readFileSync(FILE_SQL, 'utf8');

// Divide un elenco SQL sulle virgole che non stanno fra parentesi.
function dividiVirgole(testo) {
  const pezzi = [];
  let livello = 0;
  let pezzo = '';
  for (const ch of testo) {
    if (ch === '(') livello += 1;
    if (ch === ')') livello -= 1;
    if (ch === ',' && livello === 0) { pezzi.push(pezzo); pezzo = ''; } else pezzo += ch;
  }
  if (pezzo.trim()) pezzi.push(pezzo);
  return pezzi.map(x => x.trim()).filter(Boolean);
}

// Le colonne di una tabella dal CREATE TABLE del file SQL, nell'ordine del file.
export function colonneDelFileSql(tabella, testo = leggiSql()) {
  const [schema, nome] = tabella.includes('.') ? tabella.split('.') : ['fatture', tabella];
  const inizio = testo.indexOf(`CREATE TABLE ${schema}.${nome} (`);
  if (inizio < 0) return [];
  const corpo = testo.slice(inizio, testo.indexOf('\nGO', inizio));
  return [...corpo.matchAll(/^\s{4}([A-Za-z]+)\s+(int|uniqueidentifier|nvarchar\(\d+\)|char\(\d+\)|decimal\(\d+,\d+\)|date|bit|datetime2\(\d\))(?=[\s,])/gm)]
    .map(m => ({ nome: m[1], tipo: m[2] }));
}
// Le colonne di una vista (`fatture.VistaCoda`): l'ultimo SELECT a inizio riga del CREATE VIEW,
// fino al FROM; di ogni voce l'alias (AS …) o il nome della colonna.
export function colonneDellaVista(vista, testo = leggiSql()) {
  const inizio = testo.indexOf(`CREATE OR ALTER VIEW ${vista} AS`);
  if (inizio < 0) return [];
  const corpo = testo.slice(inizio, testo.indexOf('\nGO', inizio));
  const s = corpo.lastIndexOf('\nSELECT ');
  const f = corpo.indexOf('\nFROM ', s);
  return dividiVirgole(corpo.slice(s + 8, f)).map((voce) => {
    const as = /\bAS\s+([A-Za-z]+)\s*$/i.exec(voce);
    return as ? as[1] : /([A-Za-z]+)\s*$/.exec(voce)[1];
  });
}
// I parametri di una procedura (`fatture.ScriviDecisione`), senza la @, nell'ordine del file.
export function parametriDellaProcedura(procedura, testo = leggiSql()) {
  const inizio = testo.indexOf(`CREATE OR ALTER PROCEDURE ${procedura}`);
  if (inizio < 0) return [];
  const testa = testo.slice(inizio, testo.indexOf('\nAS\n', inizio));
  return [...testa.matchAll(/@([A-Za-z]+)\s/g)].map(m => m[1]);
}
// Cosa il file concede a un ruolo: { SELECT: [...], EXECUTE: [...], scritture: [...] }.
export function concessiA(ruolo, testo = leggiSql()) {
  const fuori = { SELECT: [], EXECUTE: [], scritture: [] };
  for (const m of testo.matchAll(/^GRANT\s+([A-Z]+)(?:\s*\([^)]*\))?\s+ON\s+([A-Za-z.]+)\s+TO\s+([A-Za-z_]+);/gm)) {
    if (m[3] !== ruolo) continue;
    if (m[1] === 'SELECT' || m[1] === 'EXECUTE') fuori[m[1]].push(m[2]);
    else fuori.scritture.push(`${m[1]} ${m[2]}`);
  }
  return fuori;
}

const GIORNO_MS = 86400000;
const iso = t => `${new Date(t).toISOString().slice(0, 19)}Z`;
const giorno = t => new Date(t).toISOString().slice(0, 10);
const alMillesimo = t => new Date(t).toISOString();
const alSecondo = s => (s ? iso(Date.parse(s)) : s);
const perOra = (a, b) => Date.parse(a.Quando) - Date.parse(b.Quando) || a.IdEvento.localeCompare(b.IdEvento);

// Le commesse finte (stessa forma di fatture.VistaCommesse): i cantieri dell'app, UFF, tre
// inventate e un altro nome. Nessun elenco del gruppo scritto qui: i codici veri vengono da
// core/cantieri.js.
export const COMMESSE_FINTE = Object.freeze([
  ...CANTIERI.map(c => ({ Codice: c.codice, AltroNomeDi: null })),
  { Codice: 'UFF', AltroNomeDi: null },
  { Codice: 'BOS', AltroNomeDi: null }, { Codice: 'CED', AltroNomeDi: null }, { Codice: 'DUN1', AltroNomeDi: null },
  { Codice: 'SNZ', AltroNomeDi: 'SNZ2.1' },
].map(c => Object.freeze({ ...c, SceltaInCodifica: c.AltroNomeDi === null })));

// Fasi, attività e lavorazioni inventate (stessa forma dello schema codifica).
export const SCELTE_FINTE = (() => {
  const albero = [
    ['Strutture', [['Getti in opera', ['Calcestruzzo per fondazioni', 'Calcestruzzo per elevazioni', 'Pompa per getti']], ['Ferro', ['Ferro lavorato', 'Rete elettrosaldata']]]],
    ['Murature', [['Blocchi', ['Blocchi da 30', 'Blocchi da 10', 'Collante']], ['Posa blocchi', ['Posa murature esterne', 'Posa tramezzi']]]],
    ['ImpiantoIdraulico', [['Tubazioni', ['Tubo multistrato', 'Raccordi', 'Collettori']], ['Sanitari', ['Vaso sospeso', 'Lavabo']]]],
    ['ImpiantoElettrico', [['Cavi', ['Cavo unipolare', 'Corrugato']], ['Quadri', ['Quadro di alloggio']]]],
    ['Noli', [['Noli a caldo', ['Gru a torre', 'Autogru']], ['Noli a freddo', ['Ponteggio']]]],
  ];
  const fasi = [];
  const attivita = [];
  const lavorazioni = [];
  let n = 100;
  albero.forEach(([fase, att]) => {
    fasi.push(fase);
    att.forEach(([nome, lav]) => {
      attivita.push({ fase, nome });
      lav.forEach(l => { n += 1; lavorazioni.push({ fase, attivita: nome, codice: `LAV00${n}`, nome: l, um: 'n' }); });
    });
  });
  // Le fasi delle spese generali (ambito «generale» nel master, solo su UFF), senza attività né
  // lavorazioni, come nel master: gen, tec e cespiti.
  const fasiGenerali = ['gen', 'tec', 'cespiti'];
  fasi.push(...fasiGenerali);
  // Le fasi di cantiere senza attività (Acquisto terreno, Extra, Marketing), come nel master.
  fasi.push('Acquisto terreno', 'Extra', 'Marketing');
  // Le commesse: quelle che si scelgono in codifica (come la vista con SceltaInCodifica = 1).
  return { fasi, fasiGenerali, attivita, lavorazioni, commesse: COMMESSE_FINTE.filter(c => c.SceltaInCodifica).map(c => c.Codice).sort() };
})();

const SOCIETA = ['Societa Uno', 'Societa Due', 'Societa Tre'];
const FORNITORI = [
  ['Calcestruzzi del Nord Srl', 'IT00000000011', 'A'], ['Ferramenta Bianchi Snc', 'IT00000000022', 'B'], ['Idraulica Verdi Srl', 'IT00000000033', 'C'],
  ['Elettro Neri Spa', 'IT00000000044', 'B'], ['Noleggi Gialli Srl', 'IT00000000055', 'D'], ['Murature Blu Srl', 'IT00000000066', 'A'],
  ['Servizi Viola Srl', 'IT00000000077', null],
];
const BLOCCO_DI = { A: ['AAutomatica', 'APreautorizzata'], B: ['ProposteUnivoche', 'PreautorizzateBCD'], C: ['ProposteUnivoche', 'Eccezioni'], D: ['PreautorizzateBCD', 'SenzaProposta'] };

// Dalla 0.73.0 le codifiche già decise come le scrive il giro delle Fatture (CaricoDatabase, codifica
// decisa nelle righe): le «preautorizzate B, C, D» sono registrate in Matrix e hanno la fonte Registro;
// le quattro «Eccezioni» del giro da 60 coprono i quattro casi:
//   i9   codificata nel registro, ma la codifica non è ancora arrivata nelle righe: non si vede;
//   i23  codificata nel registro, completa;
//   i37  famiglia A senza codifica: da guardare a mano e codificare;
//   i51  dal consuntivo storico, senza lavorazione, col dubbio in testa a Motivo.
// Le fatture con una proposta non sono mai registrate; delle automatiche una parte sì, con la fonte Registro.
// Due casi della coda vera (Fatture, 22/12/2026), messi dentro fatture che ci sono già: i totali non cambiano.
//   i17 e i23  già codificate, con l'ultima riga a importo zero senza fonte né codifica: non conta;
//   i40        automatica registrata in Matrix e divisa su più fasi: c'è la commessa, non la fase.
const ECCEZIONI_FINTE = {
  9: { motivo: 'codificata, autorizzazione da decidere (registro)', registrata: true },
  23: { motivo: 'codificata, autorizzazione da decidere (registro)', registrata: true, fonte: 'Registro' },
  51: { motivo: 'aperta, fuori dal giro: senza data di arrivo', registrata: false, fonte: 'StoriaConsuntivo', senzaLavorazione: true },
};
const ULTIMA_RIGA_A_ZERO = [17, 23];
const DIVISE = { 40: 'dubbio: codifica divisa fra Strutture e Murature | ' };

// Un giro inventato: `quante` fatture su tre società, con `righe` righe in media. Due arrivi
// nello stesso minuto (si ordinano per nome del file). `adesso` è il giorno del giro.
// Le righe sono UNA per Chiave + NumeroLinea (fatture.RigheFatture), senza giro: il giro le
// vede dalla sua coda.
export function giroInventato({ quante = 60, adesso = Date.parse('2026-12-17T14:00:00Z'), commesse = ['CED', 'BOS', 'DUN1'] } = {}) {
  const giro = {
    IdGiro: 7, CodiceGiro: '20261217140000', Tipo: 'Straordinario', ApertoIl: iso(adesso - 3600000), AggiornatoIl: iso(adesso - 1800000), ChiusoIl: null, EsitoChiusura: null,
  };
  const coda = [];
  const righe = [];
  const lav = SCELTE_FINTE.lavorazioni;
  // Arrivi: dal più vecchio, ogni 7 minuti; la 5a e la 6a nello stesso minuto, coi nomi al contrario
  // dell'ordine di inserimento (prova che l'ordine lo fa il nome del file, non l'inserimento).
  const arrivi = [];
  for (let i = 0; i < quante; i++) arrivi.push(adesso - 2 * 3600000 - (quante - i) * 7 * 60000);
  if (quante > 6) arrivi[5] = arrivi[4];
  for (let i = 0; i < quante; i++) {
    const [fornitore, piva, famiglia] = FORNITORI[i % FORNITORI.length];
    const societa = SOCIETA[i % 3];
    const numero = `${100 + i}/2026`;
    const chiave = `${piva}|TD01|2026|${numero}`;
    const blocchi = famiglia ? BLOCCO_DI[famiglia] : ['SenzaFamiglia'];
    const blocco = blocchi[i % blocchi.length];
    const quanteRighe = 1 + (i % 7);
    const commessa = commesse[i % commesse.length];
    const eccezione = blocco === 'Eccezioni' ? ECCEZIONI_FINTE[i] : null;
    const registrata = blocco === 'PreautorizzateBCD' || (eccezione ? eccezione.registrata : blocco === 'AAutomatica' && i % 4 === 0);
    const fonteDecisa = eccezione ? eccezione.fonte : registrata ? 'Registro' : null;
    const divisa = DIVISE[i] || '';
    let imponibile = 0;
    for (let k = 1; k <= quanteRighe; k++) {
      const l = lav[(i * 3 + k) % lav.length];
      if (ULTIMA_RIGA_A_ZERO.includes(i) && k === quanteRighe) {
        righe.push({
          Chiave: chiave, NumeroLinea: k, Descrizione: 'Riferimento a un ordine di prova', Quantita: null, UM: null, Importo: 0,
          Commessa: null, Fase: null, Attivita: null, Lavorazione: null, FonteProposta: null, Colore: null, Motivo: null,
        });
        continue;
      }
      const importo = Math.round((50 + ((i * 37 + k * 11) % 900)) * 100) / 100;
      imponibile += importo;
      const conProposta = blocco !== 'SenzaProposta' && blocco !== 'SenzaFamiglia' && !(blocco === 'Eccezioni' && !fonteDecisa && k === 1);
      const senzaLavorazione = Boolean(eccezione && eccezione.senzaLavorazione);
      righe.push({
        Chiave: chiave, NumeroLinea: k, Descrizione: `${l.nome} — fornitura di prova ${k}`, Quantita: k * 2, UM: 'n', Importo: importo,
        Commessa: conProposta ? commessa : null, Fase: conProposta && !divisa ? l.fase : null, Attivita: conProposta && !divisa ? l.attivita : null, Lavorazione: conProposta && !divisa && !senzaLavorazione ? l.codice : null,
        FonteProposta: fonteDecisa || (conProposta ? ['Ordine', 'Indirizzo', 'UltimaCodifica', 'SerieSal'][(i + k) % 4] : null), Colore: ['verde', 'giallo', 'rosso'][(i + k) % 3], Motivo: `${divisa}${senzaLavorazione ? 'dubbio: codifica dal consuntivo storico senza lavorazione | ' : ''}${['Prezzo a listino', 'Nessuno storico', 'Sopra la mediana'][(i + k) % 3]}`,
      });
    }
    imponibile = Math.round(imponibile * 100) / 100;
    coda.push({
      IdGiro: giro.IdGiro, Chiave: chiave, Societa: societa, Fornitore: fornitore, PartitaIva: piva, Numero: numero,
      DataFattura: giorno(arrivi[i] - 5 * GIORNO_MS), Imponibile: imponibile, Totale: Math.round(imponibile * 122) / 100,
      Scadenza: giorno(arrivi[i] + 25 * GIORNO_MS), ArrivoIl: iso(Math.floor(arrivi[i] / 60000) * 60000), FonteArrivo: i === 0 ? 'Osservata' : 'CreazioneFile',
      NomeFile: i === 5 ? `IT00000000000_A${String(i - 1).padStart(4, '0')}.xml` : i === 4 ? `IT00000000000_A${String(i + 1).padStart(4, '0')}.xml` : `IT00000000000_A${String(i).padStart(4, '0')}.xml`,
      Famiglia: famiglia, Blocco: blocco, MotivoBlocco: eccezione ? eccezione.motivo : blocco === 'Eccezioni' ? 'Prezzo sopra la mediana su una riga' : null, Protocollo: registrata ? `P${2000 + i}` : null,
      StatoPagamento: registrata ? 'da pagare' : 'non in Matrix', StatoFattura: registrata ? 'Da pagare' : null, RegistrataMatrix: registrata, MatrixLettoIl: iso(adesso - 7200000),
      CopiaLeggibile: i % 11 === 10 ? null : `https://esempio.sharepoint.invalid/sites/prova/CopieLeggibiliFatture/${piva}_${i}.pdf`,
      DaGuardare: i % 13 === 12 ? 'Correzione chiesta dalla contabilità per mail' : null, AggiornataIl: iso(adesso - 1800000),
    });
  }
  return { giri: [giro], coda, righe, decisioni: [], richieste: [] };
}

// Gli errori come li darebbe il database, con il numero di SQL Server.
const erroreSql = (number, message) => Object.assign(new Error(message), { number });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Lo schema delle Fatture in esercizio su LLItaliaDati dal 18/12/2026 16:1x (ritorno delle Fatture
// delle 16:17): UFF con una fase di ambito generale, senza attività; Acquisto terreno, Extra e
// Marketing con la sola fase; le fasi generali sui cantieri rifiutate (52010). L'interruttore di
// prima (`uffSenzaLavorazione`, per lo schema di prima della correzione) non c'è più.
// `fasiNonAmmesse`: coppie «commessa|fase» che la procedura rifiuta con 52013 (tabella delle fasi per tipo di
// commessa) e che la vista fatture.VistaFasiAmmesse non porta. Senza, tutte le fasi di cantiere sono ammesse.
// `soloRegistro`: righe di «Da pagare» autorizzate nel registro delle Fatture e mai passate da una coda.
export function creaArchivioGiroFattureFinto({ dati = giroInventato(), ora = () => Date.now(), guasto = null, soloRegistro = [], fasiNonAmmesse = [] } = {}) {
  const stato = { ...dati, letture: 0, scritture: 0 };
  // Il parametro nuovo si aggiunge finché la copia del file SQL è quella di prima.
  const parDecisione = [...new Set([...parametriDellaProcedura('fatture.ScriviDecisione'), 'CodificaVista'])];
  const occupate = new Set();
  const parRichiesta = parametriDellaProcedura('fatture.ScriviRichiesta');
  const prova = passo => { if (guasto) { const e = guasto(passo); if (e) throw e; } };
  const copia = r => JSON.parse(JSON.stringify(r));
  const terne = new Set(SCELTE_FINTE.lavorazioni.map(l => `${l.fase}|${l.attivita}|${l.codice}`));

  function giroDa(idGiro) {
    if (idGiro) return stato.giri.find(g => g.IdGiro === idGiro) || null;
    const aperti = stato.giri.filter(g => !g.ChiusoIl).sort((a, b) => b.IdGiro - a.IdGiro);
    return aperti[0] || [...stato.giri].sort((a, b) => b.IdGiro - a.IdGiro)[0] || null;
  }
  const perArrivo = (a, b) => a.ArrivoIl.localeCompare(b.ArrivoIl) || a.NomeFile.localeCompare(b.NomeFile) || a.Chiave.localeCompare(b.Chiave);
  const aperto = id => stato.giri.some(g => g.IdGiro === id && !g.ChiusoIl);
  // fatture.VistaRigheGiro: le righe delle fatture della coda di un giro, col giro.
  const righeDelGiro = (id) => {
    const inCoda = new Set(stato.coda.filter(c => c.IdGiro === id).map(c => c.Chiave));
    return stato.righe.filter(r => inCoda.has(r.Chiave)).map(r => ({ IdGiro: id, ...r }));
  };

  // CK_DecisioniApp_Forma: UFF attività vuota, lavorazione facoltativa; cantieri con Acquisto
  // terreno, Extra e Marketing: attività e lavorazione vuote; gli altri cantieri: attività e lavorazione.
  const SOLO_FASE = ['Acquisto terreno', 'Extra', 'Marketing'];
  const codiciLavorazioni = new Set(SCELTE_FINTE.lavorazioni.map(l => l.codice));
  const forma = e => (e.Commessa === 'UFF'
    ? e.Attivita === null
    : SOLO_FASE.includes(e.Fase) ? e.Attivita === null && e.Lavorazione === null : Boolean(e.Attivita && e.Lavorazione));
  function formaValida(e) {
    if (e.Tipo === 'Codifica') return e.Decisione === null && e.Commessa && e.Fase && e.Origine && forma(e);
    if (e.Tipo === 'Autorizzazione') {
      return e.NumeroLinea === 0 && e.Decisione && e.Commessa === null && e.Fase === null && e.Attivita === null && e.Lavorazione === null && e.Origine === null
        && (e.Decisione !== 'NonAutorizzata' || e.Motivo) && (e.Decisione !== 'Rinviata' || e.Nota);
    }
    return false;
  }
  // I controlli di fatture.ScriviDecisione, nello stesso ordine.
  function controllaDecisione(r) {
    if (!UUID.test(String(r.IdEvento || ''))) throw erroreSql(52001, 'ScriviDecisione: IdEvento non valido');
    if (r.Importo !== null && !Number.isFinite(Number(r.Importo))) throw erroreSql(52002, 'ScriviDecisione: Importo non e\' un numero');
    if (!aperto(r.IdGiro)) throw erroreSql(52003, 'ScriviDecisione: il giro non c\'e\' o e\' gia\' chiuso');
    if (!stato.coda.some(c => c.IdGiro === r.IdGiro && c.Chiave === r.Chiave)) throw erroreSql(52004, 'ScriviDecisione: la fattura non e\' nella coda');
    if (r.NumeroLinea > 0 && !stato.righe.some(x => x.Chiave === r.Chiave && x.NumeroLinea === r.NumeroLinea)) throw erroreSql(52005, 'ScriviDecisione: riga che non c\'e\'');
    if (r.Tipo === 'Codifica') {
      if (!COMMESSE_FINTE.some(c => c.Codice === r.Commessa && c.SceltaInCodifica)) throw erroreSql(52006, 'ScriviDecisione: commessa non nell\'elenco');
      if (r.Commessa === 'UFF') {
        if (!SCELTE_FINTE.fasiGenerali.includes(r.Fase) || r.Attivita !== null) throw erroreSql(52008, 'ScriviDecisione: su UFF va una fase generale del master, senza attivita');
        if (r.Lavorazione !== null && !codiciLavorazioni.has(r.Lavorazione)) throw erroreSql(52007, 'ScriviDecisione: la lavorazione non e\' in uso nel master');
      } else if (SCELTE_FINTE.fasiGenerali.includes(r.Fase)) {
        throw erroreSql(52010, 'ScriviDecisione: le fasi generali vanno solo su UFF, non su un cantiere');
      } else if (fasiNonAmmesse.includes(`${r.Commessa}|${r.Fase}`)) {
        throw erroreSql(52013, 'ScriviDecisione: fase non ammessa su questo tipo di commessa');
      } else if (SOLO_FASE.includes(r.Fase)) {
        if (r.Attivita !== null || r.Lavorazione !== null) throw erroreSql(52009, 'ScriviDecisione: Acquisto terreno, Extra e Marketing vanno con la sola fase');
      } else if (r.Lavorazione === null || !terne.has(`${r.Fase}|${r.Attivita}|${r.Lavorazione}`)) {
        throw erroreSql(52007, 'ScriviDecisione: terna non in uso');
      }
    }
    if (!formaValida(r)) throw erroreSql(547, 'CK_DecisioniApp_Forma');
  }

  // I controlli nuovi, dopo quello sull'id già scritto. `scritti`: le righe della tabella più quelle della transazione.
  function controllaInsieme(r, scritti) {
    if (occupate.has(r.Chiave)) throw erroreSql(52017, 'ScriviDecisione: la fattura e\' occupata da un\'altra scrittura');
    const miei = scritti.filter(d => d.Chiave === r.Chiave);
    const delGiro = d => d.IdGiro === r.IdGiro && d.Recepimento !== 'Rifiutata';
    const conta = r.Tipo === 'Codifica' ? delGiro : d => delGiro(d) || d.Recepimento === 'Registrata';
    const ultima = miei.filter(d => d.Tipo === 'Autorizzazione' && conta(d)).sort(perOra).pop();
    const autorizzata = Boolean(ultima && ultima.Decisione === 'Autorizzata');
    if (r.Tipo === 'Codifica' && autorizzata) throw erroreSql(52015, 'ScriviDecisione: la fattura e\' gia\' autorizzata');
    if (r.Decisione !== 'Autorizzata') return;
    if (autorizzata) throw erroreSql(52014, 'ScriviDecisione: la fattura e\' gia\' autorizzata da una persona');
    if (r.CodificaVista === null) return;
    const codifiche = miei.filter(d => d.Tipo === 'Codifica' && d.IdGiro === r.IdGiro);
    const vista = codifiche.find(d => d.IdEvento === String(r.CodificaVista).toLowerCase());
    if (r.CodificaVista === '' ? codifiche.length > 0 : !vista || codifiche.some(d => Date.parse(d.Quando) > Date.parse(vista.Quando))) {
      throw erroreSql(52016, 'ScriviDecisione: la codifica e\' cambiata rispetto a quella vista');
    }
  }
  // Il giro corretto (che va in linea prima della procedura): rifiutata la codifica in vigore, rifiuta anche
  // l'autorizzazione che la seguiva, nello stesso recepimento.
  function codificaRifiutataSotto(aut) {
    let vigore = new Map();
    for (const d of stato.decisioni.filter(x => x.Chiave === aut.Chiave && x.Tipo === 'Codifica' && x.IdGiro === aut.IdGiro && Date.parse(x.Quando) <= Date.parse(aut.Quando)).sort(perOra)) {
      if (d.NumeroLinea === 0) vigore = new Map();
      vigore.set(d.NumeroLinea, d);
    }
    return [...vigore.values()].find(d => d.Recepimento === 'Rifiutata') || null;
  }

  const archivio = {
    modalita: 'database',
    stato,
    occupate,
    async quadro({ idGiro = null, conRighe = false, chiave = null } = {}) {
      prova('quadro');
      stato.letture += 1;
      const g = giroDa(idGiro);
      const id = g ? g.IdGiro : null;
      const righeGiro = righeDelGiro(id);
      // Come l'insieme «sintesi» del vero: una voce per ogni codifica diversa di una fattura.
      const voci = new Map();
      for (const r of [...righeGiro].sort((a, b) => a.Chiave.localeCompare(b.Chiave) || a.NumeroLinea - b.NumeroLinea)) {
        const campi = ['Chiave', 'Commessa', 'Fase', 'Attivita', 'Lavorazione', 'FonteProposta'];
        const k = campi.map(c => r[c]).join('|');
        if (!voci.has(k)) voci.set(k, { ...Object.fromEntries(campi.map(c => [c, r[c]])), Righe: 0, Linee: '', Rosse: 0, Gialle: 0, Dubbio: null });
        const v = voci.get(k);
        v.Righe += 1;
        v.Linee += `${v.Linee ? ',' : ''}${r.NumeroLinea}`;
        if (r.Colore === 'rosso') v.Rosse += 1;
        if (r.Colore === 'giallo') v.Gialle += 1;
        if (/^dubbio:/.test(r.Motivo || '') && (v.Dubbio === null || r.Motivo > v.Dubbio)) v.Dubbio = r.Motivo;
      }
      return copia({
        giro: g,
        coda: stato.coda.filter(c => c.IdGiro === id).sort(perArrivo),
        decisioni: stato.decisioni.filter(d => d.IdGiro === id).sort(perOra).map(d => ({ ...d, Quando: alSecondo(d.Quando) })),
        // Come l'insieme «precedente» del vero: autorizzazioni registrate dei giri di prima, per la coda di questo.
        precedenti: stato.decisioni.filter(d => d.IdGiro !== id && d.Tipo === 'Autorizzazione' && d.Recepimento === 'Registrata'
          && stato.coda.some(c => c.IdGiro === id && c.Chiave === d.Chiave)).sort(perOra).map(d => ({ ...d, Quando: alSecondo(d.Quando) })),
        richieste: [...stato.richieste].sort((a, b) => b.Quando.localeCompare(a.Quando)).slice(0, 20),
        righe: conRighe ? righeGiro.filter(r => !chiave || r.Chiave === chiave).sort((a, b) => a.Chiave.localeCompare(b.Chiave) || a.NumeroLinea - b.NumeroLinea) : [],
        sintesi: [...voci.values()],
      });
    },
    async scelte() {
      prova('scelte');
      stato.letture += 1;
      const fasiAmmesse = SCELTE_FINTE.commesse.filter(c => c !== 'UFF').flatMap(commessa => SCELTE_FINTE.fasi
        .filter(fase => !SCELTE_FINTE.fasiGenerali.includes(fase) && !fasiNonAmmesse.includes(`${commessa}|${fase}`)).map(fase => ({ commessa, fase })));
      return copia({ ...SCELTE_FINTE, fasiAmmesse });
    },
    // Come l'archivio vero: una transazione per fattura, tutti i suoi eventi o nessuno.
    async scriviDecisioni(eventi) {
      prova('scrivi');
      stato.scritture += 1;
      let scritte = 0;
      const errori = [];
      for (const chiave of new Set(eventi.map(ev => ev.Chiave))) {
        try {
          scritte += archivio.transazione(eventi.filter(ev => ev.Chiave === chiave));
        } catch (errore) {
          errori.push({ chiave, errore: Object.assign(errore, { casoDatabase: 'scrittura_rifiutata', scrittura: true }) });
        }
      }
      return { scritte, errori };
    },
    transazione(eventi) {
      const nuovi = [];
      for (const ev of eventi) {
        const fuori = Object.keys(ev).filter(k => !parDecisione.includes(k));
        if (fuori.length) throw erroreSql(8145, `${fuori.join(', ')} non e' un parametro della procedura ScriviDecisione`);
        const r = Object.fromEntries(parDecisione.map(c => [c, ev[c] === undefined || (ev[c] === '' && c !== 'CodificaVista') ? null : ev[c]]));
        r.IdEvento = String(r.IdEvento).toLowerCase();
        if (stato.decisioni.some(d => d.IdEvento === r.IdEvento) || nuovi.some(d => d.IdEvento === r.IdEvento)) continue;
        controllaInsieme(r, [...stato.decisioni, ...nuovi]);
        controllaDecisione(r);
        if (r.Importo !== null) r.Importo = Number(r.Importo);
        delete r.CodificaVista; // non è una colonna
        nuovi.push({ ...r, Quando: alMillesimo(ora()), Recepimento: 'Nuova', RecepitaIl: null, MotivoRifiuto: null });
      }
      stato.decisioni.push(...nuovi);
      return nuovi.length;
    },
    async scriviRichiesta(r) {
      prova('richiesta');
      stato.scritture += 1;
      const fuori = Object.keys(r).filter(k => !parRichiesta.includes(k));
      if (fuori.length) throw erroreSql(8145, `${fuori.join(', ')} non e' un parametro della procedura ScriviRichiesta`);
      if (!UUID.test(String(r.IdRichiesta || ''))) throw erroreSql(52011, 'ScriviRichiesta: IdRichiesta non valido');
      if (stato.richieste.some(x => x.IdRichiesta === r.IdRichiesta)) return 0;
      if (r.Tipo === 'ChiudiGiro' && !aperto(r.IdGiro)) throw erroreSql(52012, 'ScriviRichiesta: il giro da chiudere non c\'e\' o e\' gia\' chiuso');
      stato.richieste.push({ ...r, Quando: iso(ora()), Stato: 'Nuova', Esito: null, AggiornataIl: null });
      return 1;
    },
    async daPagare() {
      prova('pagare');
      stato.letture += 1;
      const ultimaCoda = new Map();
      for (const c of stato.coda) if (!ultimaCoda.has(c.Chiave) || ultimaCoda.get(c.Chiave).IdGiro < c.IdGiro) ultimaCoda.set(c.Chiave, c);
      const righe = [];
      for (const [chiave, c] of ultimaCoda) {
        // Prima l'autorizzazione dell'app registrata, la più recente; senza, quella automatica del giro (AAutomatica).
        const app = stato.decisioni.filter(d => d.Chiave === chiave && d.Tipo === 'Autorizzazione' && d.Recepimento === 'Registrata')
          .sort(perOra).pop();
        const automatiche = stato.coda.filter(x => x.Chiave === chiave && x.Blocco === 'AAutomatica').sort((a, b) => a.AggiornataIl.localeCompare(b.AggiornataIl));
        const auto = automatiche.length ? automatiche[automatiche.length - 1] : null;
        const aut = app || (auto ? { Decisione: 'Autorizzata', Quando: auto.AggiornataIl, IdGiro: auto.IdGiro } : null);
        if (!aut || aut.Decisione !== 'Autorizzata' || String(c.StatoFattura || '').toLowerCase() === 'pagata') continue;
        let commesse = [...new Set(stato.decisioni.filter(d => d.Chiave === chiave && d.Tipo === 'Codifica' && d.Recepimento === 'Registrata').map(d => d.Commessa))].sort();
        if (!commesse.length) commesse = [...new Set(stato.righe.filter(r => r.Chiave === chiave && r.Commessa).map(r => r.Commessa))].sort();
        righe.push({
          Chiave: chiave, Societa: c.Societa, Fornitore: c.Fornitore, Numero: c.Numero, DataFattura: c.DataFattura, Scadenza: c.Scadenza, Totale: c.Totale,
          Protocollo: c.Protocollo, RegistrataMatrix: c.RegistrataMatrix, CopiaLeggibile: c.CopiaLeggibile, AutorizzataIl: alSecondo(aut.Quando), IdGiro: aut.IdGiro,
          Commesse: commesse.length ? commesse.join(', ') : null,
        });
      }
      righe.push(...soloRegistro);
      righe.sort((a, b) => a.Societa.localeCompare(b.Societa) || String(a.Scadenza).localeCompare(String(b.Scadenza)) || a.Fornitore.localeCompare(b.Fornitore) || a.Numero.localeCompare(b.Numero));
      const attesa = new Set(stato.decisioni.filter(d => d.Tipo === 'Autorizzazione' && d.Decisione === 'Autorizzata' && d.Recepimento === 'Nuova').map(d => d.Chiave));
      return copia({ righe, inRegistrazione: attesa.size });
    },
    async copiaDi(chiave) {
      prova('copia');
      stato.letture += 1;
      const c = stato.coda.filter(x => x.Chiave === chiave).sort((a, b) => b.IdGiro - a.IdGiro)[0];
      const p = (await archivio.daPagare()).righe.find(r => r.Chiave === chiave);
      if (!c && !p) return null;
      return { idGiro: c ? c.IdGiro : null, collegamento: (c && c.CopiaLeggibile) || (p && p.CopiaLeggibile) || '', daPagare: Boolean(p) };
    },
    // La parte del giro delle Fatture: registra (o rifiuta) gli eventi «Nuova».
    // Prima le codifiche: un'autorizzazione cade con la sua.
    registra({ rifiuta = () => null } = {}) {
      let n = 0;
      for (const d of [...stato.decisioni].sort((a, b) => (a.Tipo === 'Codifica' ? 0 : 1) - (b.Tipo === 'Codifica' ? 0 : 1))) {
        if (d.Recepimento !== 'Nuova') continue;
        // Con una codifica già decisa (registrata in Matrix) l'autorizzazione vale lo stesso.
        const inMatrix = stato.coda.some(c => c.Chiave === d.Chiave && c.RegistrataMatrix);
        const sotto = d.Decisione === 'Autorizzata' && !inMatrix ? codificaRifiutataSotto(d) : null;
        const motivo = rifiuta(d) || (sotto && `codifica della stessa fattura rifiutata: ${sotto.MotivoRifiuto}`);
        d.Recepimento = motivo ? 'Rifiutata' : 'Registrata';
        d.MotivoRifiuto = motivo || null;
        d.RecepitaIl = iso(ora());
        n += 1;
      }
      return n;
    },
    // La parte del giro delle Fatture alla chiusura: richiesta fatta, giro chiuso.
    chiudi(idGiro) {
      const g = stato.giri.find(x => x.IdGiro === idGiro);
      if (g) { g.ChiusoIl = iso(ora()); g.EsitoChiusura = 'File della contabilità scritto, mail mandata'; }
      for (const r of stato.richieste) if (r.Tipo === 'ChiudiGiro' && r.IdGiro === idGiro && r.Stato === 'Nuova') { r.Stato = 'Fatta'; r.AggiornataIl = iso(ora()); }
    },
  };
  return archivio;
}
