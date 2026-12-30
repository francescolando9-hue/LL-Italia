// Il database finto dei carichi, per i collaudi. DATI INVENTATI: sono le righe della lista
// finta (liste-magazzino-finte.js) passate alle colonne di `magazzino.Carichi` e
// `gruppo.Fornitori`, così lista e database hanno le stesse righe.
//
// Sostituisce `interroga` di src/dati-sql.js. La SELECT non si riconosce a memoria: dal testo
// si leggono TOP, tipo di JOIN, colonne, WHERE, ORDER BY e la domanda «la copia c'è?», e si
// applicano. Una SELECT cambiata dà quindi righe cambiate, come nel database vero. Lo schema
// vero e i permessi li prova il collaudo su LocalDB, che non sta qui (gli script delle tabelle
// sono del Magazzino).
import { giornoRoma } from '../src/magazzino.js';

export const COLONNE_CARICHI = ['Id', 'Articolo', 'NumeroBolla', 'DataConsegna', 'Quantita', 'UnitaMisura', 'Natura', 'Commessa', 'Fase', 'Attivita',
  'Lavorazione', 'Fornitore', 'CodiceArticoloFornitore', 'IdOrdine', 'IdRigaOrdine', 'IdArticoloFornitore', 'IdClient', 'RigaBolla', 'Scala', 'Piano',
  'Unita', 'CodiceCompatto', 'FonteFase', 'FonteAttivita', 'Confidenza', 'StatoAttribuzione', 'PrimaDelDatabase', 'CreatoIl', 'ModificatoIl', 'ModificatoDa'];
const COLONNE_FORNITORI = ['PartitaIva', 'IdLista', 'Nome', 'RagioneSociale'];

const errore = (number, messaggio) => Object.assign(new Error(messaggio), { number, code: 'EREQUEST' });

// Le righe della lista come le scrive il carico iniziale: stesso numero, giorno di Roma,
// fornitore per chiave (qui una chiave finta, non una partita IVA), fase per nome.
export function daListaADatabase(carichi, { primaDelDatabase = true } = {}) {
  const fornitori = new Map();
  const numeri = new Map(); // il numero nella lista `Fornitori`, che diventa `IdLista`
  const righe = carichi.map(r => {
    const nome = r.FornitoreRif ? r.FornitoreRif.Title : null;
    if (nome !== null && !fornitori.has(nome)) {
      fornitori.set(nome, `CHIAVE-${fornitori.size + 1}`);
      numeri.set(nome, r.FornitoreRifId ?? null);
    }
    return {
      Id: r.ID, Articolo: r.Title, NumeroBolla: r.NumeroBolla, DataConsegna: giornoRoma(r.DataConsegna), Quantita: r.Quantita, UnitaMisura: r.UnitaMisura,
      Natura: r.Natura === undefined ? 'Materiale' : r.Natura, Commessa: r.Commessa, Fase: r.Fase ? r.Fase.Title : null, Fornitore: nome === null ? 'CHIAVE-SENZA-RIGA' : fornitori.get(nome),
      CodiceArticoloFornitore: r.CodiceArticolo ?? null, IdOrdine: r.IdOrdine ?? null, IdClient: r.IdClient ?? null, StatoAttribuzione: r.StatoAttribuzione, PrimaDelDatabase: primaDelDatabase,
    };
  });
  return { righe, fornitori: [...fornitori].map(([Nome, PartitaIva]) => ({ PartitaIva, Nome, IdLista: numeri.get(Nome) })) };
}

export function creaDatabaseCarichiFinto({ righe = [], fornitori = [], guasto = null, senzaColonna = '' } = {}) {
  const stato = { richieste: [] };
  const colonne = COLONNE_CARICHI.filter(c => c !== senzaColonna);

  async function interroga(testo, parametri = {}) {
    stato.richieste.push({ testo, parametri });
    if (guasto) throw guasto;
    if (!/^\s*(WITH|SELECT)\b/i.test(testo) || /\b(INSERT|UPDATE|DELETE|MERGE|EXEC)\b/i.test(testo)) throw errore(229, 'The permission was denied on the object \'Carichi\'.');
    const m = /WITH ultimi AS \(\s*SELECT (?:TOP \((\d+)\)\s+)?([\s\S]+?)\s+FROM magazzino\.Carichi AS c\s+(LEFT |INNER )?JOIN gruppo\.Fornitori AS f ON f\.PartitaIva = c\.Fornitore\s+WHERE (c\.Commessa = @commessa|f\.IdLista = @fornitore)(?:\s+ORDER BY ([^)]+?))?\s*\)/.exec(testo);
    if (!m) throw new Error(`SELECT non prevista dal database finto: ${testo}`);
    const [, top, elenco, tipoJoin, dove, ordine] = m;

    // Le colonne: «c.Nome [AS Altro]» o «CONVERT(char(10), c.Nome, 23) AS Altro».
    const scelte = elenco.split(/,(?![^(]*\))/).map(x => {
      const giorno = /^CONVERT\(char\(10\), c\.(\w+), 23\) AS (\w+)$/.exec(x.trim());
      if (giorno) return { da: 'c', nome: giorno[1], fuori: giorno[2], comeTesto: true };
      const s = /^([cf])\.(\w+)(?: AS (\w+))?$/.exec(x.trim());
      if (!s) throw new Error(`colonna non prevista dal database finto: ${x}`);
      return { da: s[1], nome: s[2], fuori: s[3] || s[2] };
    });
    for (const s of scelte) {
      if (!(s.da === 'c' ? colonne : COLONNE_FORNITORI).includes(s.nome)) throw errore(207, `Invalid column name '${s.nome}'.`);
    }
    // Senza TOP escono tutte; senza ORDER BY, nell'ordine in cui sono scritte.
    const chiavi = (ordine ? ordine.split(',') : []).map(x => {
      const o = /^c\.(\w+)(?: (ASC|DESC))?$/.exec(x.trim());
      if (!o) throw new Error(`ordine non previsto dal database finto: ${x}`);
      return { nome: o[1], verso: o[2] === 'DESC' ? -1 : 1 };
    });

    const perChiave = new Map(fornitori.map(f => [f.PartitaIva, f]));
    // La collation del database non distingue le maiuscole.
    const uguale = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
    const trovate = righe
      .map(r => ({ c: r, f: perChiave.get(r.Fornitore) || null }))
      .filter(x => (dove.startsWith('c.') ? uguale(x.c.Commessa, parametri.commessa) : Boolean(x.f) && x.f.IdLista === parametri.fornitore.valore))
      .filter(x => x.f || (tipoJoin || '').trim() === 'LEFT')
      .sort((x, y) => {
        for (const k of chiavi) {
          const a = x.c[k.nome]; const b = y.c[k.nome];
          if (a !== b) return (a < b ? -1 : 1) * k.verso;
        }
        return 0;
      })
      .slice(0, top === undefined ? undefined : Number(top))
      .map(x => Object.fromEntries(scelte.map(s => {
        const v = x[s.da] ? x[s.da][s.nome] : null;
        // Una colonna `date` letta così com'è arriva dal client come Date a mezzanotte UTC.
        return [s.fuori, v === undefined ? null : s.nome === 'DataConsegna' && !s.comeTesto ? new Date(`${v}T00:00:00Z`) : v];
      })));

    // La domanda «la copia c'è?»: una riga ce l'ha sempre, anche senza carichi della commessa.
    const copia = /CASE WHEN EXISTS \(SELECT 1 FROM magazzino\.Carichi( WHERE PrimaDelDatabase = 1)?\) THEN 1 ELSE 0 END AS Copiati/.exec(testo);
    if (!copia) return { righe: trovate, righeToccate: trovate.length };
    const Copiati = righe.some(r => !copia[1] || r.PrimaDelDatabase) ? 1 : 0;
    const vuota = Object.fromEntries(scelte.map(s => [s.fuori, null]));
    const uscita = (trovate.length ? trovate : [vuota]).map(r => ({ Copiati, ...r }));
    return { righe: uscita, righeToccate: uscita.length };
  }
  return { interroga, stato };
}
