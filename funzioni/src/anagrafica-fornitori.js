// L'anagrafica dei fornitori (`gruppo.Fornitori`), SOLA LETTURA: l'unico punto dell'app che lega
// il numero di un fornitore alla sua partita IVA (dalla 0.83.0, pagina «Fornitore»).
//
// Il numero è `IdLista`, lo stesso che ordini e carichi hanno in `FornitoreRifId`: sta negli
// indirizzi dell'app. La partita IVA (col paese) è la chiave di fatture e SAL e non entra mai in un
// indirizzo né nel registro. Un fornitore si riconosce per chiave, mai per nome. Il giorno che il
// numero diventa un altro si cambia qui.
//
// Sono poche centinaia di righe: si leggono insieme e si tengono dieci minuti.
export const RILETTURA_MS = 10 * 60 * 1000;
// Un numero che non c'è può essere di un fornitore appena nato: si rilegge, ma non a ogni richiesta.
export const RILETTURA_ASSENTE_MS = 60 * 1000;
export const SELECT_FORNITORI = 'SELECT PartitaIva, IdLista, IdListaGruppo, Nome FROM gruppo.Fornitori';

// Il numero com'è arrivato dall'app, o 0 se non è un numero di fornitore.
export function numeroFornitore(v) {
  return /^[1-9]\d{0,8}$/.test(String(v ?? '')) && ['string', 'number'].includes(typeof v) ? Number(v) : 0;
}
const chiaveDi = v => String(v ?? '').trim().toUpperCase();

// `interroga(testo, parametri)`: src/dati-sql.js.
export function creaAnagraficaFornitori({ interroga, ora = () => Date.now() }) {
  let letta = null; // { quando, perNumero, perIva }

  async function leggi(durata) {
    if (letta && ora() - letta.quando <= durata) return letta;
    let righe;
    try {
      const r = await interroga(SELECT_FORNITORI, {});
      righe = (r && r.righe) || [];
    } catch (e) {
      throw Object.assign(new Error(`anagrafica dei fornitori: ${(e && e.message) || e}`, { cause: e }), { anagrafica: true });
    }
    const conNumero = righe.map(r => ({
      id: numeroFornitore(r.IdLista), nome: String(r.Nome || '').trim(), partitaIva: chiaveDi(r.PartitaIva), capofila: numeroFornitore(r.IdListaGruppo) || numeroFornitore(r.IdLista),
    })).filter(f => f.id);
    letta = { quando: ora(), perNumero: new Map(conNumero.map(f => [f.id, f])), perIva: new Map(conNumero.map(f => [f.partitaIva, f.id])) };
    return letta;
  }

  return {
    // { id, nome, partitaIva, gruppo: [{ id, nome }] }, o null se non è in anagrafica. `gruppo`:
    // gli altri fornitori con lo stesso capofila («stesso gruppo, altra partita IVA»).
    async perNumero(numero) {
      let a = await leggi(RILETTURA_MS);
      if (!a.perNumero.has(numero)) a = await leggi(RILETTURA_ASSENTE_MS);
      const f = a.perNumero.get(numero);
      if (!f) return null;
      const gruppo = [...a.perNumero.values()].filter(x => x.capofila === f.capofila && x.id !== f.id)
        .map(({ id, nome }) => ({ id, nome })).sort((x, y) => x.nome.localeCompare(y.nome, 'it'));
      return { id: f.id, nome: f.nome, partitaIva: f.partitaIva, gruppo };
    },
    // Da partite IVA a numeri: Map con le sole trovate, sotto il testo chiesto.
    async numeri(partiteIva) {
      const { perIva } = await leggi(RILETTURA_MS);
      return new Map([...new Set(partiteIva)].filter(p => perIva.has(chiaveDi(p))).map(p => [p, perIva.get(chiaveDi(p))]));
    },
  };
}
