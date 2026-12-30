// «Arrivato» del Magazzino dal database del gruppo, dietro l'interruttore
// MAGAZZINO_CARICHI. SOLA LETTURA: una SELECT su `magazzino.Carichi` col nome del
// fornitore da `gruppo.Fornitori`. Le tabelle sono del Magazzino.
//
//   MAGAZZINO_CARICHI   assente, vuota o `lista` = la lista `Carichi`, come sempre;
//                       `database` = le tabelle; ogni altro valore è un errore che si vede.
//
// Cambia solo da dove arrivano i carichi: bolle, ordini e foto restano sulle liste. Le righe
// escono con la forma di quelle della lista ({ ID, Title, DataConsegna, FornitoreRif: { Title },
// … }), così src/magazzino.js e le app installate non vedono nessuna differenza. In più c'è
// `Natura`, che la lista non dà: senza, l'app mostra tutte le righe.
//
// Mai un elenco vuoto o vecchio presentato come buono:
//   - se il database non risponde NON si ripiega sulla lista, che da quella sera è ferma;
//   - senza nessuna riga venuta dalla lista (`PrimaDelDatabase = 1`) la copia iniziale non è
//     stata fatta: è un errore, non «niente è arrivato».
import { MASSIMI } from './liste-magazzino.js';
import { casoErroreDatabase } from './liste-giri.js';

export const IMPOSTAZIONE_CARICHI = 'MAGAZZINO_CARICHI';
// 'lista', 'database', o '' per un valore che non si riconosce.
export function archivioCarichiDa(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (s === '' || s === 'lista') return 'lista';
  return s === 'database' ? 'database' : '';
}

const guasto = (messaggio, casoDatabase) => Object.assign(new Error(messaggio), { casoDatabase, lista: 'carichi' });

// Una domanda sola, quindi una fotografia sola: le righe della commessa (una più del tetto,
// per sapere se ce ne sono altre) e, su ogni riga, se la copia iniziale c'è. Il LEFT JOIN da
// `s` dà sempre almeno una riga; quello sul fornitore non fa sparire un carico. A parità di
// giorno l'ordine è quello del numero, come dalla lista.
const COLONNE = `c.Id AS ID, c.Articolo AS Title, CONVERT(char(10), c.DataConsegna, 23) AS DataConsegna, f.Nome AS NomeFornitore, f.IdLista AS IdFornitore,
    c.NumeroBolla, c.Quantita, c.UnitaMisura, c.Natura, c.Commessa, c.Fase, c.StatoAttribuzione, c.IdClient`;
const domanda = ({ tetto = '', colonne, dove = 'c.Commessa = @commessa', ordine = '' }) => `WITH ultimi AS (
  SELECT ${tetto}${colonne}
  FROM magazzino.Carichi AS c LEFT JOIN gruppo.Fornitori AS f ON f.PartitaIva = c.Fornitore
  WHERE ${dove}${ordine}
)
SELECT s.Copiati, u.* FROM (SELECT CASE WHEN EXISTS (SELECT 1 FROM magazzino.Carichi WHERE PrimaDelDatabase = 1) THEN 1 ELSE 0 END AS Copiati) AS s
LEFT JOIN ultimi AS u ON 1 = 1 ORDER BY u.DataConsegna DESC, u.ID`;
const recenti = dove => domanda({ tetto: `TOP (${MASSIMI.carichi + 1}) `, colonne: COLONNE, dove, ordine: ' ORDER BY c.DataConsegna DESC, c.Id' });
export const SELECT_CARICHI = recenti();
// Gli arrivi di un fornitore in tutte le commesse, per numero.
export const SELECT_CARICHI_FORNITORE = recenti('f.IdLista = @fornitore');
// Per i materiali sommati: le stesse righe SENZA tetto, perché un totale tagliato sarebbe
// sbagliato. In più il codice del fornitore e la chiave del fornitore, che serve solo a non
// unire due fornitori senza numero: nella risposta non esce (è la partita IVA).
export const SELECT_MATERIALI = domanda({ colonne: `${COLONNE}, c.CodiceArticoloFornitore AS CodiceArticolo, c.Fornitore AS ChiaveFornitore` });

const comeLista = r => ({
  ID: r.ID,
  Title: r.Title,
  DataConsegna: r.DataConsegna,
  FornitoreRif: { Title: r.NomeFornitore },
  // Il numero del fornitore nella lista `Fornitori`: lo stesso che gli ordini hanno in `FornitoreRifId`.
  FornitoreRifId: r.IdFornitore,
  NumeroBolla: r.NumeroBolla,
  Quantita: r.Quantita,
  UnitaMisura: r.UnitaMisura,
  Natura: r.Natura,
  Commessa: r.Commessa,
  Fase: { Title: r.Fase },
  StatoAttribuzione: r.StatoAttribuzione,
  IdClient: r.IdClient,
});
const comeMateriale = r => ({ ...comeLista(r), CodiceArticolo: r.CodiceArticolo, ChiaveFornitore: r.ChiaveFornitore });

// `interroga(testo, parametri)`: src/dati-sql.js, l'unico punto d'accesso alla rete.
export function creaDatabaseCarichi({ interroga }) {
  async function leggi(select, parametri) {
    let righe;
    try {
      const r = await interroga(select, parametri);
      righe = (r && r.righe) || [];
    } catch (e) {
      const colonna = e && e.number === 207 ? /'([^']+)'/.exec(String(e.message || '')) : null;
      if (colonna) e.campiMancanti = [colonna[1]];
      e.casoDatabase = casoErroreDatabase(e);
      e.lista = 'carichi';
      throw e;
    }
    if (righe.length === 0 || !righe[0].Copiati) throw guasto('magazzino.Carichi senza le righe della lista: la copia iniziale non è stata fatta', 'carichi_non_copiati');
    return righe.filter(r => r.ID !== null);
  }
  // Stesso controllo della lista: solo la commessa chiesta, con la sua grafia.
  const della = (righe, commessa) => righe.filter(r => String(r.Commessa || '').trim() === commessa);
  return {
    // Come `carichi` di src/liste-magazzino.js: { righe, troncato }.
    async carichi(commessa) {
      const trovate = await leggi(SELECT_CARICHI, { commessa });
      return { righe: della(trovate.slice(0, MASSIMI.carichi), commessa).map(comeLista), troncato: trovate.length > MASSIMI.carichi };
    },
    async carichiDelFornitore(fornitore) {
      const trovate = await leggi(SELECT_CARICHI_FORNITORE, { fornitore: { tipo: 'Int', valore: fornitore } });
      return { righe: trovate.slice(0, MASSIMI.carichi).map(comeLista), troncato: trovate.length > MASSIMI.carichi };
    },
    // Tutte le righe della commessa, di ogni natura: le somma `vistaMateriali` (src/magazzino.js).
    async materiali(commessa) {
      return della(await leggi(SELECT_MATERIALI, { commessa }), commessa).map(comeMateriale);
    },
  };
}

// Le liste del Magazzino, con i carichi da dove dice l'interruttore. Spento, `liste` torna
// com'è, e senza `materiali`: la lista non dà la natura. Con un valore che non si riconosce
// si ferma solo ciò che legge i carichi.
export function conArchivioCarichi({ archivio, liste, database }) {
  const da = archivioCarichiDa(archivio);
  if (da === 'lista') return liste;
  if (da === 'database') {
    const db = database();
    return { ...liste, carichi: commessa => db.carichi(commessa), carichiDelFornitore: f => db.carichiDelFornitore(f), materiali: commessa => db.materiali(commessa) };
  }
  const ferma = async () => { throw guasto(`${IMPOSTAZIONE_CARICHI} non vale né «lista» né «database»`, 'database_non_configurato'); };
  return { ...liste, carichi: ferma, carichiDelFornitore: ferma, materiali: ferma };
}
