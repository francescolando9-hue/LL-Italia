// La lista GiriEsiti finta, per i collaudi (dati inventati). Risponde alle
// stesse richieste REST che fa src/liste-giri.js: i campi e le righe, ordinate
// per Inizio decrescente, a pagine di `pagina` righe.
import { CAMPI_GIRI } from '../src/liste-giri.js';

export const ORA_COLLAUDO = Date.UTC(2026, 11, 10, 9, 0, 0);
const ore = n => new Date(ORA_COLLAUDO - n * 3600000).toISOString();

// Sei giri inventati: due a posto, uno con avvisi, uno fermo, uno non partito
// da più del previsto, uno ogni 5 minuti a posto. Più corse vecchie dello
// stesso giro, che non devono vincere sull'ultima.
export function corseDiProva() {
  let id = 0;
  const r = (area, giro, oreFa, esito, { durata = 0.2, riepilogo = '', daFare = '', cadenza = 24 } = {}) => ({
    ID: ++id,
    Title: `${area}|${giro}|${ore(oreFa).replace(/\D/g, '').slice(0, 12)}`,
    Area: area, Giro: giro, Inizio: ore(oreFa), Fine: ore(oreFa - durata), Esito: esito,
    Riepilogo: riepilogo, DaFare: daFare, UltimoAggiornamento: ore(oreFa - durata), CadenzaOre: cadenza,
  });
  return [
    r('Fatture', 'Controllo delle fatture della sera', 10, 'Ok', { riepilogo: '12 fatture lette, 12 a posto' }),
    r('Fatture', 'Controllo delle fatture della sera', 34, 'Fermo', { riepilogo: 'corsa vecchia' }),
    r('SAL', 'Conteggi dei fornitori', 3, 'Con avvisi', { riepilogo: '3 conteggi, 1 da guardare', daFare: 'Un conteggio senza listino: lo guarda chi supervisiona' }),
    r('Magazzino', 'Bolle in arrivo', 0.05, 'Ok', { cadenza: 0.0833, riepilogo: '2 bolle' }),
    r('App', 'Archiviazione delle foto', 2, 'Fermo', { riepilogo: 'Cartella non raggiungibile', daFare: 'Riavviare il giro dopo aver controllato la rete' }),
    r('Acquisti', 'Ordini della settimana', 200, 'Ok', { cadenza: 168, riepilogo: '4 ordini' }),
    r('Sistema', 'Guardia notturna', 40, 'Ok', { riepilogo: 'tutto a posto' }),
  ];
}

export function creaListaGiriFinta({ righe = corseDiProva(), campi = CAMPI_GIRI, pagina = 500, guasto = null } = {}) {
  const stato = { richieste: [] };
  async function chiama(indirizzo, { metodo = 'GET' } = {}) {
    stato.richieste.push(`${metodo} ${indirizzo}`);
    if (guasto) { const e = new Error('guasto finto'); e.stato = guasto; throw e; }
    if (/\/fields\?/.test(indirizzo)) return { value: campi.map(c => ({ InternalName: c })) };
    const u = new URL(indirizzo);
    const salto = Number((/Paged=TRUE&p_ID=(\d+)/.exec(u.searchParams.get('$skiptoken') || '') || [])[1] || 0);
    const ordinate = [...righe].sort((a, b) => Date.parse(b.Inizio) - Date.parse(a.Inizio));
    const da = salto ? ordinate.findIndex(x => x.ID === salto) + 1 : 0;
    const blocco = ordinate.slice(da, da + pagina);
    const altre = da + pagina < ordinate.length;
    return {
      value: blocco,
      ...(altre ? { 'odata.nextLink': `${u.origin}${u.pathname}?$skiptoken=${encodeURIComponent(`Paged=TRUE&p_ID=${blocco[blocco.length - 1].ID}`)}` } : {}),
    };
  }
  return { chiama, stato };
}
