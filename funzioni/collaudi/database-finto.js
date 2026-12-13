// Il database finto dei collaudi (dalla 0.67.0): sostituisce `interroga` di
// src/dati-sql.js e risponde alle due query che fa src/liste-giri.js
// (`creaDatabaseGiri`): le colonne della tabella e le ultime corse. Righe
// inventate, quelle di lista-giri-finta.js, con le date come `Date` (come le
// dà il client SQL) e i `null` dove la colonna è vuota.
import { CAMPI_GIRI } from '../src/liste-giri.js';
import { corseDiProva } from './lista-giri-finta.js';

export function creaDatabaseFinto({ righe = corseDiProva(), colonne = CAMPI_GIRI, guasto = null } = {}) {
  const stato = { richieste: [] };
  async function interroga(testo, parametri = {}) {
    stato.richieste.push({ testo, parametri });
    if (guasto) throw guasto;
    if (/INFORMATION_SCHEMA\.COLUMNS/.test(testo)) {
      return { righe: colonne.map(c => ({ COLUMN_NAME: c })) };
    }
    const m = /SELECT TOP (\d+) /.exec(testo);
    if (!m) throw new Error(`query non prevista dal database finto: ${testo}`);
    const dateComeDate = r => ({
      ...r,
      Inizio: new Date(r.Inizio),
      Fine: new Date(r.Fine),
      UltimoAggiornamento: new Date(r.UltimoAggiornamento),
      DaFare: r.DaFare === '' ? null : r.DaFare,
    });
    const ordinate = righe.map(dateComeDate).sort((a, b) => b.Inizio - a.Inizio || b.ID - a.ID);
    return { righe: ordinate.slice(0, Number(m[1])) };
  }
  return { interroga, stato };
}
