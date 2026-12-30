// La lettura della lista «Stato fatture» (dalla 0.50.0, specifica 0.50.0 §3).
//
// La lista la crea e la scrive l'area Fatture (sito Cantieri LL); qui SOLO
// lettura. Nomi interni riletti dalle Fatture dopo la creazione (ritorno del
// 03/12/2026 19:06, §4): `Title` (fornitore), `Numero`, `DataFattura`,
// `Commessa` (principale), `Commesse` (tutte), `Totale`, `Stato`, `PagataIl`
// e altri che il modulo non mostra. Le date sono scritte a mezzogiorno UTC: il
// giorno è quello della data, e si consegna come `AAAA-MM-GG`.
//
// Si legge col REST di SharePoint e l'identità gestita della Function App, come
// le segnalazioni (src/sharepoint.js): è la strada già misurata per quella
// identità e per il suo `Sites.Selected` sul sito. La specifica diceva Graph:
// cambia il canale, non i permessi né le regole (filtri, pagine, campi).
//
// Regole per la soglia delle 5.000 righe:
//   - filtri SOLO su colonne indicizzate: `Commessa`, `Stato`, `Title`
//     (`eq`), e ordinamento su `DataFattura`, indicizzata;
//   - il fornitore si cerca da qualsiasi parte del nome (dalla 0.58.0,
//     Francesco: cercando un pezzo dal mezzo del nome non trovava niente). `substringof` su una
//     lista sopra la soglia rischia l'errore, quindi: l'elenco dei nomi (`Title`
//     e basta, a pagine da 5.000 senza filtro, come SharePoint consente) si
//     legge qui e si tiene 30 minuti; il testo cercato si confronta coi nomi
//     normalizzati (minuscole, senza accenti né punteggiatura), e i nomi trovati
//     vanno nel filtro come `Title eq` in OR, a ogni pagina. Più di
//     `MAX_FORNITORI` nomi: una frase che chiede qualche lettera in più;
//   - `$top=50` e lettura a pagine: «Altre» manda il `$skiptoken` che
//     SharePoint ha dato con la pagina prima, e i filtri si ricostruiscono qui;
//   - campi chiesti per nome interno, solo quelli mostrati. I campi si
//     controllano prima di leggere: un campo che manca è un errore che dice
//     quale, non un elenco vuoto.
//
// La data dell'ultimo aggiornamento sta nella descrizione della lista (la
// scrive il giro delle Fatture, ritorno del 03/12/2026 19:22).

// Dalla 0.52.0 i quattro stati di Francesco (05/12/2026), nel suo ordine:
// «1. Pagata 2. Autorizzata, ancora da pagare 3. Da pagare 4. Scadute». Il
// valore lo scrive il giro delle Fatture (proposta dei nomi del 05/12 alle
// 12:50). Una fattura scaduta ma già autorizzata ha un quinto stato,
// «Scaduta, autorizzata», senza colonne nuove: Francesco, 05/12/2026, al Capo:
// «un quinto stato, tanto non capiterà praticamente mai». Gli altri quattro
// restano per le fatture senza scadenza (decisione di Francesco del 09/10).
// «Fuori da Matrix» (Francesco, 05/12/2026: «Sì, aggiungilo»; testo esatto
// dalle Fatture alle 18:58): fatture di LL Immobiliare, LL Italia e MLP
// precedenti a Matrix, che prima stavano in «Chiedere a Contabilità». Non è
// uno stato aperto.
export const STATI = [
  'Pagata', 'Autorizzata, ancora da pagare', 'Da pagare', 'Scaduta', 'Scaduta, autorizzata',
  'Nota di credito', 'Annullata', 'Nulla da pagare', 'Fuori da Matrix', 'Chiedere a Contabilità',
];
// Dalla 0.58.1 il filtro «Stato» dell'app ha solo queste scelte, in
// quest'ordine, più «Tutti gli stati» (Francesco, 08/12/2026: «Non avevamo
// deciso di avere da pagare, pagato, autorizzato ma non pagato e scaduto? […]
// se vogliamo tenere anche le note di credito, va bene»; col riquadro «Quattro
// più note credito», e gli altri valori restano nella lista). `STATI` resta
// l'elenco dei valori della lista, che sono dell'area Fatture: le fatture con
// gli altri valori si vedono con «Tutti gli stati».
export const STATI_FILTRO = ['Da pagare', 'Autorizzata, ancora da pagare', 'Scaduta', 'Pagata', 'Nota di credito'];
// Una scelta del filtro che comprende più valori della lista: «Scaduta» prende
// anche «Scaduta, autorizzata». Nel filtro va come `Stato eq` in OR, sulla
// colonna indicizzata, a ogni pagina (come i fornitori dalla 0.58.0).
// «Ancora da pagare» (dalla 0.83.0) è la scelta dei collegamenti dalle pagine «Fornitore» e
// «Commessa»: non sta fra quelle del menù, che le app installate leggono da STATI_FILTRO.
export const ANCORA_DA_PAGARE = 'Ancora da pagare';
export const VALORI_DEL_FILTRO = {
  Scaduta: ['Scaduta', 'Scaduta, autorizzata'],
  [ANCORA_DA_PAGARE]: ['Da pagare', 'Autorizzata, ancora da pagare', 'Scaduta', 'Scaduta, autorizzata'],
};
const valoriDi = stato => VALORI_DEL_FILTRO[stato] || [stato];

// `Scadenza` (data) e `Fattura` (testo: il collegamento alla copia leggibile)
// ci sono già nella lista dalla 0.50.0; la 0.52.0 le legge.
// `Chiave` (dalla 0.60.0): la chiave della fattura delle Fatture
// (`[paese+IVA]|[tipo]|[anno]|[numero]`, colonna unica e indicizzata, ritorno
// delle Fatture dell'08/12/2026 14:50): il giro a una persona e la sua
// validazione si legano lì.
export const CAMPI = ['Title', 'Numero', 'DataFattura', 'Commessa', 'Commesse', 'Totale', 'Stato', 'PagataIl', 'Scadenza', 'Fattura', 'Chiave'];
// Il numero di riga, che l'app mette nell'indirizzo della scheda al posto della chiave (contiene la partita IVA).
// Nella lista è l'`ID`: il giro aggiorna le righe sul posto, quindi resta finché la fattura resta nella lista. Non sta
// in CAMPI perché SharePoint lo ha sempre. Tutto ciò che sa da dove viene il numero è qui e in `vistaRiga`; col
// database è `IdFattura` (src/archivio-fatture.js).
const LETTI = ['ID', ...CAMPI].join(',');
export const ID_RIGA = /^[1-9]\d{0,9}$/;
// La forma della chiave che il server accetta da un'app: testo stampabile, con
// le tre `|` della forma delle Fatture, al massimo 255 caratteri. Nel filtro va
// fra apici, con l'apice raddoppiato.
export const CHIAVE_FATTURA = /^[^|\u0000-\u001f<>]{1,80}\|[^|\u0000-\u001f<>]{1,40}\|[^|\u0000-\u001f<>]{1,20}\|[^|\u0000-\u001f<>]{1,100}$/;
// Quante fatture per chiave in una lettura (`Chiave eq` in OR) e quante
// precedenti dello stesso fornitore si mostrano.
export const PER_CHIAVI = 20;
export const PER_PRECEDENTI = 20;

// Il collegamento alla copia leggibile passa solo se è un indirizzo web
// (`http:` o `https:`), intero e senza spazi: è testo scritto nella lista, e il
// telefono lo mette in un pulsante. Tutto il resto (vuoto, `javascript:`,
// percorsi di rete di Windows, `file:`) diventa '' e il pulsante non c'è.
export function collegamentoValido(v) {
  const s = String(v || '').trim();
  if (!s || s.length > 2000 || /\s/.test(s)) return '';
  try {
    const u = new URL(s);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname ? u.href : '';
  } catch {
    return '';
  }
}
// La partita IVA (col paese) è il primo pezzo della chiave.
export const PARTITA_IVA = /^[A-Z0-9]{4,30}$/;
export const partitaIvaDi = chiave => String(chiave || '').split('|')[0];
// La fattura è di questo cantiere? `Commesse` le ha tutte; il separatore non è fissato (come in
// `tuttaUff`, src/stato-fatture.js), e «SNZ» non è «SNZ2.1».
export const delCantiere = (r, cantiere) => r.commessa === cantiere || r.commesse.split(/[^A-Za-z0-9.]+/).includes(cantiere);
export const PER_PAGINA = 50;
export const RILETTURA_MS = 10 * 60 * 1000;
const SKIPTOKEN = /^Paged=TRUE(&[A-Za-z_]+=[^&]{0,80}){0,4}$/;

const odata = v => `'${String(v).replace(/'/g, "''")}'`;
const giorno = v => (v ? String(v).slice(0, 10) : '');

// Dalla descrizione: «… lista aggiornata il 02/12/2026 21:00 …».
export function aggiornataDa(descrizione) {
  const m = /lista aggiornata il (\d{2}\/\d{2}\/\d{4} \d{2}:\d{2})/i.exec(String(descrizione || ''));
  return m ? m[1] : '';
}

// I nomi dei fornitori vanno per primi: sono la condizione più stretta.
// Con `tutteLeCommesse` il cantiere si cerca anche fra le commesse secondarie: `Commesse` non ha
// un indice, quindi va dopo le condizioni che lo hanno.
export function filtroDi({ cantiere, stato, fornitori = [], partitaIva = '', tutteLeCommesse = false }) {
  const parti = [];
  if (partitaIva) parti.push(`startswith(Chiave,${odata(`${partitaIva}|`)})`);
  if (fornitori.length === 1) parti.push(`Title eq ${odata(fornitori[0])}`);
  if (fornitori.length > 1) parti.push(`(${fornitori.map(n => `Title eq ${odata(n)}`).join(' or ')})`);
  if (cantiere && !tutteLeCommesse) parti.push(`Commessa eq ${odata(cantiere)}`);
  if (stato) {
    const valori = valoriDi(stato);
    parti.push(valori.length === 1 ? `Stato eq ${odata(valori[0])}` : `(${valori.map(v => `Stato eq ${odata(v)}`).join(' or ')})`);
  }
  if (cantiere && tutteLeCommesse) parti.push(`(Commessa eq ${odata(cantiere)} or substringof(${odata(cantiere)},Commesse))`);
  return parti.join(' and ');
}

// Il fornitore da qualsiasi parte del nome (dalla 0.58.0).
export const MAX_FORNITORI = 20;
// Anche i caratteri contano: 20 nomi lunghi farebbero un indirizzo che
// SharePoint può rifiutare. Oltre questa lunghezza del filtro codificato vale
// «Troppi fornitori» (revisione 0.58.0).
export const MAX_FILTRO = 1800;
export const NOMI_MS = 30 * 60 * 1000;
const PAGINA_NOMI = 5000;
export function normalizzaNome(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/['’`.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
// Il confronto si fa senza spazi: «l edile» trova «L'Edile» (l'apostrofo
// sparisce), «verde srl» trova «Monteverde Srl».
export const chiaveConfronto = s => normalizzaNome(s).replace(/ /g, '');
// Un errore della ricerca del fornitore: non è un guasto della lista, è la
// risposta (nessun nome, troppi, o un testo che senza punteggiatura è corto).
function guastoElenco(perche) {
  const e = new Error(`elenco dei fornitori: ${perche}`);
  e.elencoFornitori = true;
  return e;
}
function erroreFornitore(esito, stato, extra) {
  const e = new Error(esito);
  e.esitoRicerca = esito;
  e.statoRicerca = stato;
  Object.assign(e, extra);
  return e;
}

// I nomi da mettere nel filtro per il testo cercato, o l'errore della ricerca.
// `leggiNomi` dà [{ nome, chiave }]: dalla lista qui sotto, o dal database
// (src/archivio-fatture.js), con le stesse regole e le stesse risposte.
export async function scegliFornitori(testo, leggiNomi) {
  const cercato = chiaveConfronto(testo);
  // «...» o «- -» diventano vuoti: troverebbero tutti i nomi.
  if (cercato.length < 3) throw erroreFornitore('fornitore_corto', 400, {});
  const trovati = (await leggiNomi()).filter(n => n.chiave.includes(cercato)).map(n => n.nome).sort();
  if (trovati.length === 0) throw erroreFornitore('fornitore_nessuno', 200, { cercato: testo });
  const lungo = encodeURIComponent(filtroDi({ fornitori: trovati })).length > MAX_FILTRO;
  if (trovati.length > MAX_FORNITORI || lungo) throw erroreFornitore('fornitore_troppi', 400, { cercato: testo, quanti: trovati.length });
  return trovati;
}

// `chiama(indirizzo)` restituisce il JSON della risposta o lancia un errore con
// lo stato (in esercizio: token dell'identità gestita e fetch; nei collaudi la
// lista finta).
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Perché la lettura non è riuscita, in un codice per la risposta: ogni causa
// la sua frase sul telefono (soglia, lista assente, accesso negato, altro).
export function causaErroreLista(e) {
  if (e && e.campiMancanti) return 'lista_campi_mancanti';
  // L'elenco dei fornitori non si legge per intero: riprovare non serve.
  if (e && e.elencoFornitori) return 'lista_elenco_fornitori';
  if (e && /threshold|SPQueryThrottledException/i.test(String(e.message || ''))) return 'lista_soglia';
  if (e && e.stato === 404) return 'lista_non_trovata';
  if (e && (e.stato === 401 || e.stato === 403)) return 'lista_accesso_negato';
  return 'errore_lista';
}

// La lista si legge per id se c'è (`idLista`, impostazione
// LISTA_STATO_FATTURE_ID): non cambia se qualcuno rinomina la lista. Senza, per
// titolo.
export function creaListaStatoFatture({ sito, lista = 'StatoFatture', idLista = '', chiama, ora = () => Date.now() }) {
  if (idLista && !GUID.test(String(idLista))) throw new Error(`id della lista non valido: ${idLista}`);
  const radice = `${String(sito).replace(/\/+$/, '')}/_api/web/lists`;
  const base = idLista ? `${radice}(guid'${idLista}')` : `${radice}/getbytitle('${encodeURIComponent(lista)}')`;
  let campiLetti = null; // { quando, presenti: Set }
  let descrizioneLetta = null; // { quando, testo }
  let nomiLetti = null; // { quando, nomi: [{ nome, chiave }], righe, pagine, ms }

  // Tutti i `Title` della lista, a pagine da 5.000 nell'ordine dell'ID (senza
  // filtro: è la lettura che la soglia consente). I nomi diversi, una volta.
  async function nomiFornitori() {
    if (nomiLetti && ora() - nomiLetti.quando <= NOMI_MS) return nomiLetti.nomi;
    const inizio = Date.now();
    const visti = new Map();
    let righe = 0;
    let pagine = 0;
    const primo = `${base}/items?$select=Title&$top=${PAGINA_NOMI}`;
    let indirizzo = primo;
    while (indirizzo) {
      const p = await chiama(indirizzo);
      pagine += 1;
      for (const r of (p && p.value) || []) {
        righe += 1;
        // Il nome com'è scritto, spazi compresi: il filtro `Title eq` lo vuole
        // identico (revisione 0.58.0); il confronto usa la chiave.
        const nome = String(r.Title || '');
        if (nome.trim() && !visti.has(nome)) visti.set(nome, chiaveConfronto(nome));
      }
      // Dal link di SharePoint si prende solo il `$skiptoken`, e l'indirizzo si
      // ricostruisce qui: il link può nominare la lista in un'altra forma
      // (per id invece che per titolo), e non deve portare altrove.
      let salto = '';
      try {
        salto = p && p['odata.nextLink'] ? new URL(p['odata.nextLink']).searchParams.get('$skiptoken') || '' : '';
      } catch {
        salto = '';
      }
      // Un'altra pagina che non si sa chiedere: errore, non un elenco a metà.
      if (p && p['odata.nextLink'] && !(salto && SKIPTOKEN.test(salto))) throw guastoElenco('pagina successiva non leggibile');
      indirizzo = salto ? `${primo}&$skiptoken=${encodeURIComponent(salto)}` : '';
      if (pagine > 200) throw guastoElenco('più di 200 pagine');
    }
    nomiLetti = { quando: ora(), nomi: [...visti].map(([nome, chiave]) => ({ nome, chiave })), righe, pagine, ms: Date.now() - inizio };
    return nomiLetti.nomi;
  }

  async function controllaCampi() {
    if (!campiLetti || ora() - campiLetti.quando > RILETTURA_MS) {
      const r = await chiama(`${base}/fields?$select=InternalName`);
      campiLetti = { quando: ora(), presenti: new Set((r.value || []).map(c => c.InternalName)) };
    }
    const mancanti = CAMPI.filter(c => !campiLetti.presenti.has(c));
    if (mancanti.length > 0) {
      // Alla prossima ricerca si rilegge: le Fatture potrebbero averla sistemata.
      campiLetti = null;
      const e = new Error(`campi mancanti nella lista ${lista}: ${mancanti.join(', ')}`);
      e.campiMancanti = mancanti;
      throw e;
    }
  }

  async function descrizione() {
    if (!descrizioneLetta || ora() - descrizioneLetta.quando > RILETTURA_MS) {
      const r = await chiama(`${base}?$select=Description`);
      descrizioneLetta = { quando: ora(), testo: String((r && r.Description) || '') };
    }
    return descrizioneLetta.testo;
  }

  return {
    STATI,
    STATI_FILTRO,
    continuaValido: t => typeof t === 'string' && SKIPTOKEN.test(t),
    // Quante righe e quanti nomi ha letto l'ultimo elenco, e in quanto tempo
    // (per la misura sul server vero e per il registro).
    elencoNomi: () => (nomiLetti ? { righe: nomiLetti.righe, nomi: nomiLetti.nomi.length, pagine: nomiLetti.pagine, ms: nomiLetti.ms } : null),
    async cerca(filtri, continua = '') {
      await controllaCampi();
      const { fornitore, ...altri } = filtri;
      const daFiltrare = fornitore ? { ...altri, fornitori: await scegliFornitori(fornitore, nomiFornitori) } : altri;
      // Il cantiere fra tutte le commesse solo quando un'altra condizione indicizzata restringe già:
      // da solo, o con «Pagata», toccherebbe troppe righe e la lista rifiuterebbe.
      const { cantiere, stato, partitaIva } = filtri;
      let tutteLeCommesse = Boolean(cantiere && (fornitore || partitaIva || (stato && stato !== 'Pagata')));
      const query = () => [
        `$select=${LETTI}`,
        `$filter=${encodeURIComponent(filtroDi({ ...daFiltrare, tutteLeCommesse }))}`,
        `$orderby=${encodeURIComponent('DataFattura desc')}`,
        `$top=${PER_PAGINA}`,
        ...(continua ? [`$skiptoken=${encodeURIComponent(continua)}`] : []),
      ].join('&');
      let pagina;
      try {
        try {
          pagina = await chiama(`${base}/items?${query()}`);
        } catch (e) {
          // La lista rifiuta il filtro largo (soglia, o colonna che non si filtra): si ripiega sul
          // cantiere principale. Se il guasto è un altro, si ripete e si dice.
          if (!tutteLeCommesse || !(causaErroreLista(e) === 'lista_soglia' || (e && [400, 500].includes(e.stato)))) throw e;
          tutteLeCommesse = false;
          pagina = await chiama(`${base}/items?${query()}`);
        }
      } catch (e) {
        // Una colonna tolta dopo l'ultima lettura dei campi: SharePoint risponde
        // 400 al `$select`. Si rileggono subito i campi, così l'errore dice
        // quale manca invece di un «non risponde» generico.
        if (e && e.stato === 400) {
          campiLetti = null;
          await controllaCampi();
        }
        throw e;
      }
      let prossima = '';
      const link = pagina && pagina['odata.nextLink'];
      if (link) {
        try {
          prossima = new URL(link).searchParams.get('$skiptoken') || '';
        } catch {
          prossima = '';
        }
      }
      const testo = await descrizione().catch(() => '');
      return {
        righe: ((pagina && pagina.value) || []).slice(0, PER_PAGINA).map(vistaRiga).filter(r => !tutteLeCommesse || delCantiere(r, cantiere)),
        ...(cantiere ? { soloPrincipale: !tutteLeCommesse } : {}),
        continua: SKIPTOKEN.test(prossima) ? prossima : '',
        nota: testo,
        aggiornata: aggiornataDa(testo),
      };
    },
    // Le fatture di queste chiavi (dalla 0.60.0: le girate a una persona, la
    // scheda). Filtro `Chiave eq` in OR sulla colonna indicizzata, a gruppi di
    // `PER_CHIAVI`. Una chiave che la lista non ha più semplicemente manca.
    async perChiavi(chiavi) {
      await controllaCampi();
      const uniche = [...new Set(chiavi.map(String))];
      const trovate = [];
      for (let i = 0; i < uniche.length; i += PER_CHIAVI) {
        const gruppo = uniche.slice(i, i + PER_CHIAVI);
        const filtro = gruppo.length === 1 ? `Chiave eq ${odata(gruppo[0])}` : `(${gruppo.map(k => `Chiave eq ${odata(k)}`).join(' or ')})`;
        const pagina = await chiama(`${base}/items?$select=${LETTI}&$filter=${encodeURIComponent(filtro)}&$top=${PER_CHIAVI}`);
        trovate.push(...((pagina && pagina.value) || []).map(vistaRiga));
      }
      return trovate;
    },
    // La fattura con questo numero di riga, o null.
    async perId(id) {
      if (!ID_RIGA.test(String(id))) return null;
      await controllaCampi();
      const pagina = await chiama(`${base}/items?$select=${LETTI}&$filter=${encodeURIComponent(`ID eq ${id}`)}&$top=1`);
      const [r] = (pagina && pagina.value) || [];
      return r ? vistaRiga(r) : null;
    },
    // Le fatture dello stesso fornitore fino al giorno di questa, dalla più
    // recente, senza questa (dalla 0.60.0). Il fornitore è il `Title` della
    // fattura com'è scritto nella lista: `Title eq`, indicizzata, per prima.
    async precedenti({ fornitore, data, chiave }) {
      await controllaCampi();
      if (!String(fornitore || '').trim()) return [];
      const parti = [`Title eq ${odata(fornitore)}`];
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(data || ''))) parti.push(`DataFattura le datetime'${data}T23:59:59Z'`);
      const query = [
        `$select=${LETTI}`,
        `$filter=${encodeURIComponent(parti.join(' and '))}`,
        `$orderby=${encodeURIComponent('DataFattura desc')}`,
        `$top=${PER_PRECEDENTI + 1}`,
      ].join('&');
      const pagina = await chiama(`${base}/items?${query}`);
      return ((pagina && pagina.value) || []).map(vistaRiga).filter(r => r.chiave !== chiave).slice(0, PER_PRECEDENTI);
    },
  };
}

// Una riga della lista, com'è consegnata all'app.
export function vistaRiga(r) {
  return {
    // Senza numero il campo manca, e l'app lascia il pulsante o il testo.
    ...(ID_RIGA.test(String(r.ID ?? '')) ? { id: String(r.ID) } : {}),
    chiave: String(r.Chiave || ''),
    fornitore: String(r.Title || ''),
    numero: String(r.Numero || ''),
    data: giorno(r.DataFattura),
    commessa: String(r.Commessa || ''),
    commesse: String(r.Commesse || ''),
    totale: typeof r.Totale === 'number' ? r.Totale : (r.Totale === null || r.Totale === undefined || r.Totale === '' ? null : Number(r.Totale)),
    stato: String(r.Stato || ''),
    pagataIl: giorno(r.PagataIl),
    scadenza: giorno(r.Scadenza),
    // Testo, o colonna «collegamento» di SharePoint, che in REST arriva
    // come `{ Description, Url }` (le Fatture la chiamano «collegamento,
    // testo “Apri PDF”», ritorno del 05/12 18:32): si prende `Url`.
    fattura: collegamentoValido(r.Fattura && typeof r.Fattura === 'object' ? r.Fattura.Url : r.Fattura),
  };
}
