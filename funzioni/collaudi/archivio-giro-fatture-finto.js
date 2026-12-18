// L'archivio finto del giro delle fatture (dalla 0.71.0), per i collaudi e per il banco.
// DATI INVENTATI: società, fornitori, partite IVA, numeri e importi non sono veri.
//
// Stessa interfaccia di src/archivio-giro-fatture.js (quadro, scelte, scriviDecisioni,
// scriviRichiesta, daPagare, copiaDi), con le tabelle in memoria e le regole che nel
// database fa SQL Server, prese dal file SQL dove si può:
//   - l'ordine della coda: ArrivoIl, poi NomeFile, poi Chiave;
//   - il giro scelto: l'aperto più recente, se no l'ultimo chiuso;
//   - un IdEvento già scritto non si riscrive (WHERE NOT EXISTS);
//   - le colonne che l'app può scrivere sono quelle del GRANT INSERT a fatture_app (dal file);
//   - la forma degli eventi (CK_DecisioniApp_Forma), ripetuta qui: un evento fuori forma dà
//     l'errore 547 come il database, e il collaudo lo vede;
//   - la vista «Da pagare»: ultima coda e ultima autorizzazione Registrata, Autorizzata, non pagata.
// `registra(…)` fa la parte del giro delle Fatture (segna Registrata o Rifiutata), che l'app
// non fa mai.
import fs from 'node:fs';
import { COMMESSE_DEL_GRUPPO } from '../src/archivio-giro-fatture.js';

export const FILE_SQL = new URL('../strumenti/GiroFattureDatabase.sql', import.meta.url);

// Le colonne di una tabella dal CREATE TABLE del file SQL, nell'ordine del file.
export function colonneDelFileSql(tabella, testo = fs.readFileSync(FILE_SQL, 'utf8')) {
  const inizio = testo.indexOf(`CREATE TABLE fatture.${tabella} (`);
  if (inizio < 0) return [];
  const corpo = testo.slice(inizio, testo.indexOf('\nGO', inizio));
  return [...corpo.matchAll(/^\s{4}([A-Za-z]+)\s+(int|uniqueidentifier|nvarchar\(\d+\)|char\(\d+\)|decimal\(\d+,\d+\)|date|bit|datetime2\(\d\))(?=[\s,])/gm)]
    .map(m => ({ nome: m[1], tipo: m[2] }));
}
// Le colonne del GRANT INSERT (…) di una tabella a fatture_app.
export function colonneInsertDelFileSql(tabella, testo = fs.readFileSync(FILE_SQL, 'utf8')) {
  const m = new RegExp(`GRANT INSERT \\(([^)]*)\\) ON fatture\\.${tabella} TO fatture_app;`).exec(testo);
  return m ? m[1].split(',').map(x => x.trim()).filter(Boolean) : [];
}

const GIORNO_MS = 86400000;
const iso = t => `${new Date(t).toISOString().slice(0, 19)}Z`;
const giorno = t => new Date(t).toISOString().slice(0, 10);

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
  // Le commesse: quelle inventate delle proposte del giro, più l'elenco del gruppo (come l'archivio vero).
  return { fasi, attivita, lavorazioni, commesse: ['BOS', 'CED', 'DUN1', ...COMMESSE_DEL_GRUPPO] };
})();

const SOCIETA = ['Societa Uno', 'Societa Due', 'Societa Tre'];
const FORNITORI = [
  ['Calcestruzzi del Nord Srl', 'IT00000000011', 'A'], ['Ferramenta Bianchi Snc', 'IT00000000022', 'B'], ['Idraulica Verdi Srl', 'IT00000000033', 'C'],
  ['Elettro Neri Spa', 'IT00000000044', 'B'], ['Noleggi Gialli Srl', 'IT00000000055', 'D'], ['Murature Blu Srl', 'IT00000000066', 'A'],
  ['Servizi Viola Srl', 'IT00000000077', null],
];
const BLOCCO_DI = { A: ['AAutomatica', 'APreautorizzata'], B: ['ProposteUnivoche', 'PreautorizzateBCD'], C: ['ProposteUnivoche', 'Eccezioni'], D: ['PreautorizzateBCD', 'SenzaProposta'] };

// Un giro inventato: `quante` fatture su tre società, con `righe` righe in media. Due arrivi
// nello stesso minuto (si ordinano per nome del file). `adesso` è il giorno del giro.
export function giroInventato({ quante = 60, adesso = Date.parse('2026-12-17T14:00:00Z'), commesse = ['CED', 'BOS', 'DUN1'] } = {}) {
  const giro = { IdGiro: 7, Tipo: 'Straordinario', ApertoIl: iso(adesso - 3600000), AggiornatoIl: iso(adesso - 1800000), ChiusoIl: null, EsitoChiusura: null };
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
    let imponibile = 0;
    for (let k = 1; k <= quanteRighe; k++) {
      const l = lav[(i * 3 + k) % lav.length];
      const importo = Math.round((50 + ((i * 37 + k * 11) % 900)) * 100) / 100;
      imponibile += importo;
      const conProposta = blocco !== 'SenzaProposta' && blocco !== 'SenzaFamiglia' && !(blocco === 'Eccezioni' && k === 1);
      righe.push({
        IdGiro: giro.IdGiro, Chiave: chiave, NumeroLinea: k, Descrizione: `${l.nome} — fornitura di prova ${k}`, Quantita: k * 2, UM: 'n', Importo: importo,
        Commessa: conProposta ? commessa : null, Fase: conProposta ? l.fase : null, Attivita: conProposta ? l.attivita : null, Lavorazione: conProposta ? l.codice : null,
        FonteProposta: conProposta ? 'Storico' : null, Colore: ['verde', 'giallo', 'rosso'][(i + k) % 3], Motivo: ['Prezzo a listino', 'Nessuno storico', 'Sopra la mediana'][(i + k) % 3],
      });
    }
    imponibile = Math.round(imponibile * 100) / 100;
    coda.push({
      IdGiro: giro.IdGiro, Chiave: chiave, Societa: societa, Fornitore: fornitore, PartitaIva: piva, Numero: numero,
      DataFattura: giorno(arrivi[i] - 5 * GIORNO_MS), Imponibile: imponibile, Totale: Math.round(imponibile * 122) / 100,
      Scadenza: giorno(arrivi[i] + 25 * GIORNO_MS), ArrivoIl: iso(Math.floor(arrivi[i] / 60000) * 60000), FonteArrivo: i === 0 ? 'Osservata' : 'CreazioneFile',
      NomeFile: i === 5 ? `IT00000000000_A${String(i - 1).padStart(4, '0')}.xml` : i === 4 ? `IT00000000000_A${String(i + 1).padStart(4, '0')}.xml` : `IT00000000000_A${String(i).padStart(4, '0')}.xml`,
      Famiglia: famiglia, Blocco: blocco, MotivoBlocco: blocco === 'Eccezioni' ? 'Prezzo sopra la mediana su una riga' : null, Protocollo: i % 4 === 0 ? `P${2000 + i}` : null,
      StatoPagamento: 'Da pagare', RegistrataMatrix: i % 4 === 0, MatrixLettoIl: iso(adesso - 7200000),
      CopiaLeggibile: i % 11 === 10 ? null : `https://esempio.sharepoint.invalid/sites/prova/CopieLeggibiliFatture/${piva}_${i}.pdf`,
      DaGuardare: i % 13 === 12 ? 'Correzione chiesta dalla contabilità per mail' : null, AggiornataIl: iso(adesso - 1800000),
    });
  }
  return { giri: [giro], coda, righe, decisioni: [], richieste: [] };
}

// Gli errori come li darebbe il database, con il numero di SQL Server.
const erroreSql = (number, message) => Object.assign(new Error(message), { number });

export function creaArchivioGiroFattureFinto({ dati = giroInventato(), ora = () => Date.now(), guasto = null } = {}) {
  const stato = { ...dati, letture: 0, scritture: 0 };
  const insertDecisioni = colonneInsertDelFileSql('DecisioniApp');
  const insertRichieste = colonneInsertDelFileSql('RichiesteGiro');
  const prova = passo => { if (guasto) { const e = guasto(passo); if (e) throw e; } };
  const copia = r => JSON.parse(JSON.stringify(r));

  function giroDa(idGiro) {
    if (idGiro) return stato.giri.find(g => g.IdGiro === idGiro) || null;
    const aperti = stato.giri.filter(g => !g.ChiusoIl).sort((a, b) => b.IdGiro - a.IdGiro);
    return aperti[0] || [...stato.giri].sort((a, b) => b.IdGiro - a.IdGiro)[0] || null;
  }
  const perArrivo = (a, b) => a.ArrivoIl.localeCompare(b.ArrivoIl) || a.NomeFile.localeCompare(b.NomeFile) || a.Chiave.localeCompare(b.Chiave);

  function formaValida(e) {
    if (e.Tipo === 'Codifica') return e.Decisione === null && e.Fase && e.Attivita && e.Lavorazione && e.Commessa && e.Origine;
    if (e.Tipo === 'Autorizzazione') {
      return e.NumeroLinea === 0 && e.Decisione && e.Fase === null && e.Lavorazione === null
        && (e.Decisione !== 'NonAutorizzata' || e.Motivo) && (e.Decisione !== 'Rinviata' || e.Nota);
    }
    return false;
  }

  const archivio = {
    modalita: 'database',
    stato,
    async quadro({ idGiro = null, conRighe = false, chiave = null } = {}) {
      prova('quadro');
      stato.letture += 1;
      const g = giroDa(idGiro);
      const id = g ? g.IdGiro : null;
      const righeGiro = stato.righe.filter(r => r.IdGiro === id);
      const righePerFattura = {};
      for (const r of righeGiro) righePerFattura[r.Chiave] = (righePerFattura[r.Chiave] || 0) + 1;
      return copia({
        giro: g,
        coda: stato.coda.filter(c => c.IdGiro === id).sort(perArrivo),
        decisioni: stato.decisioni.filter(d => d.IdGiro === id).sort((a, b) => a.Quando.localeCompare(b.Quando) || a.IdEvento.localeCompare(b.IdEvento)),
        richieste: [...stato.richieste].sort((a, b) => b.Quando.localeCompare(a.Quando)).slice(0, 20),
        righe: conRighe ? righeGiro.filter(r => !chiave || r.Chiave === chiave).sort((a, b) => a.Chiave.localeCompare(b.Chiave) || a.NumeroLinea - b.NumeroLinea) : [],
        righePerFattura,
      });
    },
    async scelte() {
      prova('scelte');
      stato.letture += 1;
      return copia(SCELTE_FINTE);
    },
    async scriviDecisioni(eventi) {
      prova('scrivi');
      stato.scritture += 1;
      let scritte = 0;
      const nuovi = [];
      for (const ev of eventi) {
        const fuori = Object.keys(ev).filter(k => !insertDecisioni.includes(k));
        if (fuori.length) throw erroreSql(230, `permesso INSERT negato sulle colonne ${fuori.join(', ')}`);
        const r = Object.fromEntries(insertDecisioni.map(c => [c, ev[c] === undefined || ev[c] === '' ? null : ev[c]]));
        r.IdEvento = String(r.IdEvento).toLowerCase();
        if (r.Importo !== null) r.Importo = Number(r.Importo);
        if (!formaValida(r)) throw erroreSql(547, 'CK_DecisioniApp_Forma');
        if (stato.decisioni.some(d => d.IdEvento === r.IdEvento) || nuovi.some(d => d.IdEvento === r.IdEvento)) continue;
        nuovi.push({ ...r, Quando: iso(ora()), Recepimento: 'Nuova', RecepitaIl: null, MotivoRifiuto: null });
        scritte += 1;
      }
      stato.decisioni.push(...nuovi);
      return scritte;
    },
    async scriviRichiesta(r) {
      prova('richiesta');
      stato.scritture += 1;
      const fuori = Object.keys(r).filter(k => !insertRichieste.includes(k));
      if (fuori.length) throw erroreSql(230, `permesso INSERT negato sulle colonne ${fuori.join(', ')}`);
      if (stato.richieste.some(x => x.IdRichiesta === r.IdRichiesta)) return 0;
      if (r.Tipo === 'ChiudiGiro' && !r.IdGiro) throw erroreSql(547, 'CK_RichiesteGiro_Chiudi');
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
          .sort((a, b) => a.Quando.localeCompare(b.Quando)).pop();
        const automatiche = stato.coda.filter(x => x.Chiave === chiave && x.Blocco === 'AAutomatica').sort((a, b) => a.AggiornataIl.localeCompare(b.AggiornataIl));
        const auto = automatiche.length ? automatiche[automatiche.length - 1] : null;
        const aut = app || (auto ? { Decisione: 'Autorizzata', Quando: auto.AggiornataIl, IdGiro: auto.IdGiro } : null);
        if (!aut || aut.Decisione !== 'Autorizzata' || c.StatoPagamento === 'Pagata') continue;
        let commesse = [...new Set(stato.decisioni.filter(d => d.Chiave === chiave && d.Tipo === 'Codifica' && d.Recepimento === 'Registrata').map(d => d.Commessa))].sort();
        if (!commesse.length) commesse = [...new Set(stato.righe.filter(r => r.IdGiro === c.IdGiro && r.Chiave === chiave && r.Commessa).map(r => r.Commessa))].sort();
        righe.push({
          Chiave: chiave, Societa: c.Societa, Fornitore: c.Fornitore, Numero: c.Numero, DataFattura: c.DataFattura, Scadenza: c.Scadenza, Totale: c.Totale,
          Protocollo: c.Protocollo, RegistrataMatrix: c.RegistrataMatrix, CopiaLeggibile: c.CopiaLeggibile, AutorizzataIl: aut.Quando, IdGiro: aut.IdGiro,
          Commesse: commesse.length ? commesse.join(', ') : null,
        });
      }
      righe.sort((a, b) => a.Societa.localeCompare(b.Societa) || String(a.Scadenza).localeCompare(String(b.Scadenza)) || a.Fornitore.localeCompare(b.Fornitore) || a.Numero.localeCompare(b.Numero));
      const attesa = new Set(stato.decisioni.filter(d => d.Tipo === 'Autorizzazione' && d.Decisione === 'Autorizzata' && d.Recepimento === 'Nuova').map(d => d.Chiave));
      return copia({ righe, inRegistrazione: attesa.size });
    },
    async copiaDi(chiave) {
      prova('copia');
      stato.letture += 1;
      const c = stato.coda.filter(x => x.Chiave === chiave).sort((a, b) => b.IdGiro - a.IdGiro)[0];
      if (!c) return null;
      const { righe } = await archivio.daPagare();
      return { idGiro: c.IdGiro, collegamento: c.CopiaLeggibile || '', daPagare: righe.some(r => r.Chiave === chiave) };
    },
    // La parte del giro delle Fatture: registra (o rifiuta) gli eventi «Nuova».
    registra({ rifiuta = () => null } = {}) {
      let n = 0;
      for (const d of stato.decisioni) {
        if (d.Recepimento !== 'Nuova') continue;
        const motivo = rifiuta(d);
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
