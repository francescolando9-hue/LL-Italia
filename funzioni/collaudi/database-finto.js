// Il database finto dei collaudi (dalla 0.67.0): sostituisce `interroga` di
// src/dati-sql.js e risponde alle due query che fa src/liste-giri.js
// (`creaDatabaseGiri`): le colonne della tabella e, dalla 0.71.1, l'ultima corsa
// di ogni giro (riconosce PARTITION BY; senza, le ultime corse e basta). Righe
// inventate, quelle di lista-giri-finta.js, con le date come `Date` (come le
// dà il client SQL) e i `null` dove la colonna è vuota.
//
// Per la notifica dei giri fermi risponde anche alle letture di src/archivio-attese.js:
// `attesi` sono le righe di giri.Attesi, ognuna con le sue partenze in `attese` (istanti;
// giri.CorseAttese); senza `attesi` le due tabelle non ci sono (errore 208), com'è prima
// dello script. I battiti scritti stanno in `stato.battiti`.
import { CAMPI_GIRI } from '../src/liste-giri.js';
import { corseDiProva } from './lista-giri-finta.js';

export function creaDatabaseFinto({ righe = corseDiProva(), colonne = CAMPI_GIRI, guasto = null, attesi = null } = {}) {
  const stato = { richieste: [], battiti: [] };
  async function interroga(testo, parametri = {}) {
    stato.richieste.push({ testo, parametri });
    if (guasto) throw guasto;
    if (/INFORMATION_SCHEMA\.COLUMNS/.test(testo)) {
      return { righe: colonne.map(c => ({ COLUMN_NAME: c })) };
    }
    if (/giri\.(Attesi|CorseAttese|ScriviControlloApp)/.test(testo) && !attesi) throw Object.assign(new Error("Invalid object name 'giri.Attesi'."), { code: 'EREQUEST', number: 208 });
    if (/^EXEC giri\.ScriviControlloApp /.test(testo)) { stato.battiti.push(parametri); return { righe: [] }; }
    if (/FROM giri\.CorseAttese WHERE AnnullataIl IS NULL/.test(testo)) {
      return { righe: attesi.flatMap(g => (g.attese || []).map(t => ({ Area: g.Area, Giro: g.Giro, Attesa: new Date(t) }))) };
    }
    if (/FROM giri\.Attesi /.test(testo)) return { righe: attesi.map(({ attese, ...g }) => g) };
    const m = /SELECT TOP \(?(\d+)\)? /.exec(testo);
    if (!m) throw new Error(`query non prevista dal database finto: ${testo}`);
    const dateComeDate = r => ({
      ...r,
      Inizio: r.Inizio === null ? null : new Date(r.Inizio),
      Fine: new Date(r.Fine),
      UltimoAggiornamento: new Date(r.UltimoAggiornamento),
      DaFare: r.DaFare === '' ? null : r.DaFare,
    });
    // ORDER BY Inizio DESC: in SQL Server un Inizio vuoto va in fondo.
    let ordinate = righe.map(dateComeDate).sort((a, b) => (b.Inizio || 0) - (a.Inizio || 0) || b.ID - a.ID);
    // Dalla 0.71.1: con `PARTITION BY Area, Giro` il database dà l'ultima corsa di
    // ogni giro (ROW_NUMBER = 1) fra quelle con Inizio. Il confronto dei nomi imita
    // la collation di giri.Esiti (SQL_Latin1_General_CP1_CI_AS, misurata il 19/12):
    // maiuscole e spazi in coda non contano, gli spazi doppi in mezzo sì.
    if (/PARTITION BY Area, Giro ORDER BY Inizio DESC, ID DESC/.test(testo)) {
      if (!/WHERE Inizio IS NOT NULL/.test(testo)) throw new Error('il database finto vuole le sole corse con Inizio');
      const nome = v => String(v).toLowerCase().replace(/\s+$/, '');
      const viste = new Set();
      ordinate = ordinate.filter((r) => {
        if (r.Inizio === null) return false;
        const k = `${nome(r.Area)}|${nome(r.Giro)}`;
        if (viste.has(k)) return false;
        viste.add(k);
        return true;
      });
    }
    return { righe: ordinate.slice(0, Number(m[1])) };
  }
  return { interroga, stato, righe, attesi };
}
