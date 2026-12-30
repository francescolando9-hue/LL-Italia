// Stato, esiti per riga e validazioni delle fatture dal database del gruppo, al posto delle tre
// liste di SharePoint, dietro l'interruttore FATTURE_ARCHIVIO. Stessa interfaccia dei tre lettori
// di oggi (lista-stato-fatture.js, lista-esiti-righe.js, lista-validazioni.js): stato-fatture.js e
// validazione.js non sanno quale archivio hanno davanti, e le app installate nemmeno.
//
//   assente, vuota o `lista`  le liste, e resta tutto com'è;
//   `fermo`                   si legge dalle liste e non si scrivono validazioni: è per la sera del
//                             cambio, fra l'ultima copia e l'accensione del database;
//   `database`                le tabelle dello schema `fatture`;
//   qualunque altro valore    un errore su letture e scritture, senza chiamare nessuno.
// Vale per le tre liste insieme. Se il database non risponde lo si dice: NESSUN ripiego sulle
// liste, che dopo il cambio sono ferme. Restano su SharePoint le copie leggibili.
//
// Tabelle, viste e procedura le tiene l'area Fatture: tutti i nomi stanno in OGGETTI e COLONNE.
// L'app legge, e scrive SOLO con la procedura. La regola di che cosa sta nell'elenco dell'app
// resta nel giro: qui si leggono i suoi segni (`NellElencoApp`, `UscitaIl`).
//
// Mai un elenco vuoto che sembra buono: ogni lettura porta con sé l'ora dell'ultima scrittura
// intera di ciò che legge (OGGETTI.aggiornamento). Se manca, la copia non è stata fatta: errore.
//
// Qui non c'è nessun modo di arrivare alla rete: `interroga(testo, parametri)` viene da
// src/dati-sql.js. Ogni domanda apre una connessione: per questo ogni lettura è UNA domanda.
import { ID_MASSIMO_DATABASE, casoErroreDatabaseDecisioni } from './liste-decisioni.js';
import {
  ID_RIGA, NOMI_MS, PER_PAGINA, PER_PRECEDENTI, STATI, STATI_FILTRO, VALORI_DEL_FILTRO, chiaveConfronto, scegliFornitori, vistaRiga as vistaFattura,
} from './lista-stato-fatture.js';
import { COLORI, MAX_RIGHE_FATTURA, ordine as ordineEsiti, vistaRiga as vistaEsito } from './lista-esiti-righe.js';
import { MAX_RIGHE, RIGHE_ELENCO, vistaValidazione } from './lista-validazioni.js';

export const IMPOSTAZIONE_FATTURE = 'FATTURE_ARCHIVIO';
export function archivioFattureDa(v) {
  const x = String(v ?? '').trim().toLowerCase();
  if (x === '') return 'lista';
  return ['lista', 'fermo', 'database'].includes(x) ? x : 'sconosciuto';
}

// --- Il contratto con le Fatture ------------------------------------------------------
export const OGGETTI = {
  stato: 'fatture.VistaStatoFatture',
  // La vista, non la tabella `EsitiRighe`: su quella l'app non ha il permesso.
  esiti: 'fatture.VistaEsitiRighe',
  validazioni: 'fatture.Validazioni',
  // Una riga sola, con le ore (UTC) dell'ultima scrittura intera di ciascuna.
  aggiornamento: 'fatture.VistaAggiornamentoListe',
  scrivi: 'fatture.ScriviValidazione',
};
export const COLONNE = {
  // `IdFattura` è il numero stabile della fattura: lo dà il database quando nasce, da 1.000.001, e non cambia più.
  stato: ['Chiave', 'Fornitore', 'Numero', 'DataFattura', 'Commessa', 'Commesse', 'Totale', 'StatoFattura', 'DataPagamento', 'Scadenza', 'CopiaLeggibile', 'IdFattura'],
  // I due segni del giro: si usano per filtrare, non si consegnano.
  segni: ['NellElencoApp', 'UscitaIl'],
  esiti: ['Chiave', 'Tipo', 'Certificato', 'Riga', 'Occorrenza', 'Descrizione', 'Quantita', 'UnitaMisura', 'PrezzoUnitario', 'PrezzoTotale',
    'Colore', 'Motivo', 'PrezzoAtteso', 'FontePrezzo', 'DataPrezzo', 'Differenza', 'DocumentoConcordato', 'PaginaConcordato', 'CertificatoSal', 'LinkSal',
    'Commessa', 'Fase', 'Attivita', 'Lavorazione'],
  // Anche i parametri della procedura, che rende la riga più `GiaPresente`.
  validazioni: ['IdEvento', 'Chiave', 'NumeroLinea', 'IdPersona', 'Persona', 'Esito', 'Nota', 'Quando', 'GiratoDa', 'GiratoIl', 'Dispositivo'],
  aggiornamento: { stato: 'StatoFattureIl', esiti: 'EsitiRigheIl', validazioni: 'ValidazioniCopiateIl', nota: 'Nota' },
};
// `Tipo` di una riga di VistaEsitiRighe: una riga della fattura o una voce del SAL.
export const TIPO_SAL = 'Sal';
// Le colonne solo giorno si leggono come testo AAAA-MM-GG: niente spostamenti di fuso.
const GIORNI = new Set(['DataFattura', 'DataPagamento', 'Scadenza', 'DataPrezzo']);
// La vista le toglie già: qui si rileggono i segni, così una vista cambiata non le mostra.
const IN_ELENCO = 'NellElencoApp = 1 AND UscitaIl IS NULL';
// Quanto è lunga al massimo `Chiave` nelle tabelle: una più lunga non è di nessuna fattura.
export const CHIAVE_MASSIMA = 120;
// Quante chiavi in una domanda (SQL Server ammette 2.100 parametri).
const CHIAVI_PER_DOMANDA = 500;

// --- Gli errori -----------------------------------------------------------------------
// I tre lettori di oggi dicono il caso con `stato` (404, 401, 403) e `campiMancanti`: gli stessi
// segni, così ogni guasto ha la frase che le app installate hanno già.
const CHIAVE_DOPPIA = new Set([2601, 2627]);
const PROCEDURA_ASSENTE = 2812;
// Colonna che non c'è; parametro che la procedura vuole e non riceve, o che non conosce.
const FORMA_DIVERSA = new Set([207, 201, 8144, 8145]);
// I rifiuti di ScriviValidazione: non sono guasti da riprovare. La risposta è già quella per
// l'app, con le frasi che le app installate hanno. Un codice già usato per un'altra fattura o
// un'altra persona NON è «già fatto»: questa validazione non è scritta.
const CODICE_RIUSATO = { stato: 400, corpo: { esito: 'payload_incompleto', campo: 'idEvento' } };
const RIFIUTI = {
  52094: { stato: 400, corpo: { esito: 'payload_incompleto', campo: 'validazione' } },
  52095: { stato: 404, corpo: { esito: 'fattura_non_trovata' } },
  52096: CODICE_RIUSATO,
};
const STATO_DEL_CASO = { database_non_configurato: 404, tabella_non_trovata: 404, lettura_negata: 403, scrittura_negata: 403 };
function guasto(e, scrittura = false) {
  const numero = e && e.number;
  const caso = numero === PROCEDURA_ASSENTE ? 'tabella_non_trovata' : casoErroreDatabaseDecisioni(e, { scrittura });
  const messaggio = (e && e.message) || String(e);
  const nome = FORMA_DIVERSA.has(numero) ? /'([^']+)'|(@\w+)/.exec(messaggio) : null;
  return Object.assign(new Error(`database: ${messaggio}`, { cause: e }), {
    ...(numero ? { number: numero } : {}),
    ...(STATO_DEL_CASO[caso] ? { stato: STATO_DEL_CASO[caso] } : {}),
    ...(FORMA_DIVERSA.has(numero) ? { campiMancanti: [nome ? nome[1] || nome[2] : '?'] } : {}),
    ...(scrittura ? { scrittura: true, ...(RIFIUTI[numero] ? { rifiuto: RIFIUTI[numero] } : {}) } : {}),
  });
}
// Una cosa da sistemare a mano, non da riprovare: «non si trova: avvisa Francesco».
const daSistemare = messaggio => Object.assign(new Error(messaggio), { stato: 404 });

// --- Il segno di pagina ---------------------------------------------------------------
// «Altre» riparte dall'ultima fattura vista (data e chiave), non da un conteggio: se fra una
// pagina e l'altra il giro ne aggiunge o ne toglie, nessuna si ripete e nessuna si salta. La forma
// è diversa da quella di SharePoint: un segno dell'altro archivio non passa (400).
const PREFISSO = 'db1.';
export const segnoDopo = r => `${PREFISSO}${Buffer.from(`${r.data}|${r.chiave}`, 'utf8').toString('base64url')}`;
export function leggiSegno(t) {
  if (typeof t !== 'string' || !/^db1\.[A-Za-z0-9_-]{1,800}$/.test(t)) return null;
  const testo = Buffer.from(t.slice(PREFISSO.length), 'base64url').toString('utf8');
  const [data, chiave] = [testo.slice(0, 10), testo.slice(11)];
  // La chiave non si giudica: è di una fattura già mostrata, e viaggia come parametro.
  return /^\d{4}-\d{2}-\d{2}$/.test(data) && testo[10] === '|' && chiave ? { data, chiave } : null;
}

// «GG/MM/AAAA HH:MM» in ora italiana, come la scriveva il giro nella descrizione della lista.
const ORA_ITALIANA = new Intl.DateTimeFormat('it-IT', {
  timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
export function oraItaliana(v) {
  const p = Object.fromEntries(ORA_ITALIANA.formatToParts(new Date(v)).map(x => [x.type, x.value]));
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}`;
}

const iso = v => (v === null || v === undefined || v === '' ? '' : v instanceof Date ? v.toISOString() : String(v));
const nullo = v => (v === '' || v === undefined ? null : v);
const elenco = colonne => colonne.map(c => (GIORNI.has(c) ? `CONVERT(char(10), ${c}, 23) AS ${c}` : c)).join(', ');
// `IN (…)` con un parametro per valore.
function fra(colonna, nome, valori, parametri) {
  valori.forEach((v, i) => { parametri[`${nome}${i}`] = v; });
  return `${colonna} IN (${valori.map((_, i) => `@${nome}${i}`).join(', ')})`;
}

// `avvisa` porta nel registro della funzione ciò che non ferma la risposta.
export function creaDatabaseFatture({ interroga, sito, ora = () => Date.now(), avvisa = t => console.error(`stato-fatture ${t}`) }) {
  async function esegui(testo, parametri, scrittura = false) {
    try {
      const r = await interroga(testo, parametri);
      return (r && r.righe) || [];
    } catch (e) {
      throw guasto(e, scrittura);
    }
  }

  // Una lettura di `quale`, con accanto l'ora della sua ultima scrittura intera. Il LEFT JOIN dà
  // sempre almeno una riga: senza righe trovate resta l'ora, e un elenco vuoto è vuoto davvero.
  async function leggi(quale, {
    colonne = elenco(COLONNE[quale]), dove = '', raggruppa = '', ordine, massimo = 0, parametri = {},
  }) {
    const segni = COLONNE.aggiornamento;
    const righe = await esegui(
      `SELECT s.CopiaIl, s.NotaCopia, r.* FROM (SELECT MAX(${segni[quale]}) AS CopiaIl, MAX(${segni.nota}) AS NotaCopia FROM ${OGGETTI.aggiornamento}) AS s`
      + ` LEFT JOIN (SELECT ${massimo ? `TOP (${massimo}) ` : ''}ROW_NUMBER() OVER (ORDER BY ${ordine}) AS Posto, ${colonne} FROM ${OGGETTI[quale]}`
      + `${dove ? ` WHERE ${dove}` : ''}${raggruppa ? ` GROUP BY ${raggruppa}` : ''}${massimo ? ` ORDER BY ${ordine}` : ''}) AS r ON 1 = 1 ORDER BY r.Posto`,
      parametri,
    );
    if (righe.length === 0 || !righe[0].CopiaIl) throw daSistemare(`${OGGETTI[quale]}: manca l'ora dell'ultima scrittura intera (${segni[quale]}), la copia iniziale non è stata fatta`);
    return {
      righe: righe.filter(r => r.Posto !== null && r.Posto !== undefined).map(r => ({ ...r, Posto: Number(r.Posto) })),
      copiaIl: righe[0].CopiaIl,
      nota: String(righe[0].NotaCopia || ''),
    };
  }

  // --- lo stato (come creaListaStatoFatture) ------------------------------------------
  const PIU_RECENTI = 'DataFattura DESC, Chiave';
  const comeFattura = r => vistaFattura({
    Title: r.Fornitore, Numero: r.Numero, DataFattura: r.DataFattura, Commessa: r.Commessa, Commesse: r.Commesse, Totale: r.Totale,
    Stato: r.StatoFattura, PagataIl: r.DataPagamento, Scadenza: r.Scadenza, Fattura: r.CopiaLeggibile, Chiave: r.Chiave,
    ID: r.IdFattura,
  });
  let nomiLetti = null;
  async function nomiFornitori() {
    if (nomiLetti && ora() - nomiLetti.quando <= NOMI_MS) return nomiLetti.nomi;
    const inizio = Date.now();
    const { righe } = await leggi('stato', { colonne: 'Fornitore, COUNT(*) AS Righe', dove: IN_ELENCO, raggruppa: 'Fornitore', ordine: 'Fornitore' });
    const nomi = righe.map(r => String(r.Fornitore || '')).filter(n => n.trim()).map(nome => ({ nome, chiave: chiaveConfronto(nome) }));
    nomiLetti = { quando: ora(), nomi, righe: righe.reduce((n, r) => n + Number(r.Righe), 0), ms: Date.now() - inizio };
    return nomi;
  }

  const lista = {
    STATI,
    STATI_FILTRO,
    continuaValido: t => leggiSegno(t) !== null,
    elencoNomi: () => (nomiLetti ? { righe: nomiLetti.righe, nomi: nomiLetti.nomi.length, pagine: 1, ms: nomiLetti.ms } : null),
    async cerca({ cantiere, stato, fornitore, partitaIva }, continua = '') {
      const parametri = {};
      const dove = [IN_ELENCO];
      if (fornitore) dove.push(fra('Fornitore', 'fornitore', await scegliFornitori(fornitore, nomiFornitori), parametri));
      if (partitaIva) {
        // Il primo pezzo della chiave, come nella lista.
        dove.push('Chiave LIKE @inizioChiave');
        parametri.inizioChiave = `${partitaIva}|%`;
      }
      if (cantiere) {
        // Anche fra le commesse secondarie, a parola intera: «SNZ» non è «SNZ2.1».
        dove.push("(Commessa = @commessa OR CONCAT(' ', Commesse, ' ') LIKE @fraLeCommesse)");
        Object.assign(parametri, { commessa: cantiere, fraLeCommesse: `%[^A-Za-z0-9.]${cantiere}[^A-Za-z0-9.]%` });
      }
      if (stato) dove.push(fra('StatoFattura', 'stato', VALORI_DEL_FILTRO[stato] || [stato], parametri));
      if (continua) {
        const da = leggiSegno(continua);
        if (!da) throw new Error('segno di pagina non del database');
        dove.push('(DataFattura < CONVERT(date, @dopoData, 23) OR (DataFattura = CONVERT(date, @dopoData, 23) AND Chiave > @dopoChiave))');
        Object.assign(parametri, { dopoData: da.data, dopoChiave: da.chiave });
      }
      // Una riga in più dice se ce ne sono altre.
      const r = await leggi('stato', { dove: dove.join(' AND '), ordine: PIU_RECENTI, massimo: PER_PAGINA + 1, parametri });
      const righe = r.righe.slice(0, PER_PAGINA).map(comeFattura);
      return { righe, continua: r.righe.length > PER_PAGINA ? segnoDopo(righe[righe.length - 1]) : '', nota: r.nota, aggiornata: oraItaliana(r.copiaIl), ...(cantiere ? { soloPrincipale: false } : {}) };
    },
    async perChiavi(chiavi) {
      const uniche = [...new Set(chiavi.map(String))];
      const trovate = [];
      for (let i = 0; i < uniche.length; i += CHIAVI_PER_DOMANDA) {
        const gruppo = new Set(uniche.slice(i, i + CHIAVI_PER_DOMANDA));
        const parametri = {};
        const { righe } = await leggi('stato', { dove: `${IN_ELENCO} AND ${fra('Chiave', 'chiave', [...gruppo], parametri)}`, ordine: 'Chiave', parametri });
        // Il database confronta i testi senza badare alle maiuscole: qui contano.
        trovate.push(...righe.map(comeFattura).filter(r => gruppo.has(r.chiave)));
      }
      return trovate;
    },
    // La fattura con questo numero, o null. La colonna è `int`: un numero fuori misura non è di nessuna fattura.
    async perId(id) {
      if (!ID_RIGA.test(String(id)) || Number(id) > ID_MASSIMO_DATABASE) return null;
      const { righe } = await leggi('stato', {
        dove: `${IN_ELENCO} AND IdFattura = @idFattura`, ordine: 'Chiave', massimo: 1, parametri: { idFattura: { tipo: 'Int', valore: Number(id) } },
      });
      return righe.length ? comeFattura(righe[0]) : null;
    },
    async precedenti({ fornitore, data, chiave }) {
      if (!String(fornitore || '').trim()) return [];
      const parametri = { fornitore, chiave };
      const dove = [IN_ELENCO, 'Fornitore = @fornitore', 'Chiave <> @chiave'];
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(data || ''))) {
        dove.push('DataFattura <= CONVERT(date, @data, 23)');
        parametri.data = data;
      }
      return (await leggi('stato', { dove: dove.join(' AND '), ordine: PIU_RECENTI, massimo: PER_PRECEDENTI, parametri })).righe.map(comeFattura);
    },
  };

  // --- gli esiti per riga (come creaListaEsitiRighe) ----------------------------------
  // `ChiaveRiga` nella forma della lista, dalla chiave della tabella; `#n` dalla seconda occorrenza.
  // Il giro scrive i colori con la maiuscola: `verde` vale Verde, un altro resta senza colore (la
  // riga si vede grigia) e lo si dice nel registro.
  const coloreDi = v => COLORI.find(c => c.toLowerCase() === String(v ?? '').trim().toLowerCase()) || '';
  const intero = v => String(v ?? '').trim();
  function comeEsito(r) {
    const sal = String(r.Tipo).toLowerCase() === TIPO_SAL.toLowerCase();
    const volte = Number(r.Occorrenza) > 1 ? `#${r.Occorrenza}` : '';
    const vista = vistaEsito({
      ...r,
      ID: r.Posto,
      NumeroLinea: sal ? null : r.Riga,
      ChiaveRiga: `${r.Chiave}|${sal ? `S${r.Certificato}|` : ''}${r.Riga}${volte}`,
      Colore: coloreDi(r.Colore),
    }, sito);
    // Le misure dei testi sono delle tabelle: qui non si accorcia niente.
    return {
      ...vista,
      voceSal: sal ? { certificato: intero(r.Certificato), riga: intero(r.Riga), ripetuta: Number(r.Occorrenza) > 1 ? Number(r.Occorrenza) : null } : null,
      ...Object.fromEntries(TESTI_ESITO.map(c => [c[0].toLowerCase() + c.slice(1), intero(r[c])])),
    };
  }
  const TESTI_ESITO = ['Descrizione', 'UnitaMisura', 'Motivo', 'FontePrezzo', 'DocumentoConcordato', 'PaginaConcordato', 'CertificatoSal', 'Commessa', 'Fase', 'Attivita', 'Lavorazione'];
  const righe = {
    // Le colonne ci sono e si possono leggere: una domanda senza righe.
    controllaCampi: async () => { await leggi('esiti', { dove: '1 = 0', ordine: 'Chiave' }); },
    // La soglia delle 5.000 righe è di SharePoint: qui non c'è.
    chiaveIndicizzata: () => true,
    async dellaFattura(chiave) {
      const r = await leggi('esiti', {
        dove: 'Chiave = @chiave', ordine: 'Tipo, Certificato, TRY_CONVERT(int, Riga), Riga, Occorrenza', massimo: MAX_RIGHE_FATTURA, parametri: { chiave },
      });
      const sue = r.righe.filter(x => x.Chiave === chiave);
      const strani = sue.filter(x => !coloreDi(x.Colore)).map(x => JSON.stringify(String(x.Colore ?? '').slice(0, 20)));
      if (strani.length) avvisa(`righe: colore sconosciuto su ${strani.length} righe di ${sue.length}: ${[...new Set(strani)].slice(0, 5).join(', ')}`);
      return sue.map(comeEsito).sort(ordineEsiti);
    },
  };

  // --- le validazioni (come creaListaValidazioni) -------------------------------------
  // `id` serve solo a dire quale viene dopo a parità di ora: la più recente ha il più alto.
  const comeValidazione = (r, id) => vistaValidazione({
    ...r, ID: id, Title: String(r.IdEvento || '').toLowerCase(), Quando: iso(r.Quando), GiratoIl: iso(r.GiratoIl),
  });
  async function eventi(dove, parametri, massimo = MAX_RIGHE) {
    const r = await leggi('validazioni', { dove, ordine: 'Quando DESC, IdEvento DESC', massimo, parametri });
    return r.righe.map((x, i) => comeValidazione(x, r.righe.length - i));
  }
  // L'evento di un codice deve essere di quella fattura e di quella persona.
  function sua(evento, di) {
    if (evento && di && (evento.chiave !== di.chiave || evento.idPersona !== di.idPersona)) {
      throw Object.assign(new Error('codice dell\'evento già usato per un\'altra fattura o un\'altra persona'), { scrittura: true, rifiuto: CODICE_RIUSATO });
    }
    return evento;
  }
  const perIdEvento = async (idEvento, di = null) => sua((await eventi('IdEvento = @IdEvento', { IdEvento: idEvento }, 1))[0] || null, di);
  const momento = v => ({ tipo: 'DateTime2', valore: nullo(v) === null ? null : new Date(v) });
  const validazioni = {
    chiaveMassima: CHIAVE_MASSIMA,
    diPersona: idPersona => eventi('IdPersona = @IdPersona', { IdPersona: idPersona }),
    dellaFattura: chiave => eventi('Chiave = @Chiave', { Chiave: chiave }),
    ultime: () => eventi('', {}, RIGHE_ELENCO),
    perIdEvento,
    // `campi` coi nomi della lista. Con `gia: true` l'evento c'era già: due tocchi insieme passano
    // tutti e due il controllo di prima, e la riga la scrive uno solo. Si rende SEMPRE la riga che
    // c'è: se nel frattempo esito o nota sono cambiati, vale quella di prima.
    async scrivi(campi) {
      const valori = {
        ...Object.fromEntries(COLONNE.validazioni.map(c => [c, nullo(campi[c]) ?? null])),
        IdEvento: campi.Title,
        NumeroLinea: { tipo: 'Int', valore: nullo(campi.NumeroLinea) ?? null },
        Quando: momento(campi.Quando),
        GiratoIl: momento(campi.GiratoIl),
      };
      let scritta;
      let gia = false;
      try {
        const [r] = await esegui(`EXEC ${OGGETTI.scrivi} ${COLONNE.validazioni.map(c => `@${c} = @${c}`).join(', ')}`, valori, true);
        if (!r) throw Object.assign(new Error(`${OGGETTI.scrivi} non ha reso la riga`), { scrittura: true });
        scritta = comeValidazione(r, 1);
        gia = r.GiaPresente === true || r.GiaPresente === 1;
      } catch (e) {
        if (!CHIAVE_DOPPIA.has(e.number)) throw e;
        scritta = await perIdEvento(campi.Title, { chiave: campi.Chiave, idPersona: campi.IdPersona });
        if (!scritta) throw e;
        gia = true;
      }
      sua(scritta, { chiave: campi.Chiave, idPersona: campi.IdPersona });
      return gia ? { ...scritta, gia: true } : scritta;
    },
  };

  return { lista, validazioni, righe };
}

// I tre lettori, da dove dice l'interruttore. Spento, `liste` torna com'è.
export function conArchivioFatture({ archivio, liste, database }) {
  const quale = archivioFattureDa(archivio);
  if (quale === 'lista') return liste;
  if (quale === 'database') return database();
  if (quale === 'fermo') {
    const scrivi = async () => {
      throw Object.assign(new Error(`${IMPOSTAZIONE_FATTURE} è «fermo»: si legge e non si scrivono validazioni, è in corso il passaggio al database`), { scrittura: true });
    };
    return { ...liste, validazioni: { ...liste.validazioni, scrivi } };
  }
  // L'errore nasce alla richiesta, non all'avvio: il resto dell'app non se ne accorge.
  const rifiuta = async () => {
    throw daSistemare(`${IMPOSTAZIONE_FATTURE} ha un valore sconosciuto: ${JSON.stringify(String(archivio).slice(0, 20))} (valgono lista, fermo, database)`);
  };
  const chiuse = (lettore, tranne = []) => Object.fromEntries(Object.entries(lettore).map(([k, v]) => [k, typeof v === 'function' && !tranne.includes(k) ? rifiuta : v]));
  return {
    lista: chiuse(liste.lista, ['continuaValido', 'elencoNomi']),
    validazioni: chiuse(liste.validazioni),
    righe: chiuse(liste.righe, ['chiaveIndicizzata']),
  };
}
