// L'elenco dei giri attesi sul database (`giri.Attesi`, `giri.CorseAttese`) e il
// battito del controllo dell'app. Schema, procedure e ruoli:
// funzioni/strumenti/GiriAttesiDatabase.sql.
//
// Chi scrive cosa: l'elenco lo tiene il controllo dei giri sul PC (partenze previste, con
// `giri.ScriviAttesa`) e lo accende l'amministratore (`giri.AccendiGiro`). L'app legge;
// scrive SOLO il proprio battito, con `giri.ScriviControlloApp`.
//
// Come src/liste-giri.js: nessun accesso alla rete, `interroga(testo, parametri)` è
// l'unico punto d'accesso (src/dati-sql.js).
import { casoErroreDatabase } from './liste-giri.js';
import { chiaveGiro, istanteDi } from './attese-giri.js';

// Il giro con cui il controllo dell'app scrive il proprio battito in giri.Esiti: gli
// stessi nomi della procedura (li confronta un collaudo). Il controllo sul PC lo legge:
// se è vecchio, la funzione a orario è ferma, e parla la posta.
export const BATTITO = { area: 'App', giro: 'Controllo dei giri dall\'app', cadenzaOre: 0.25 };
export const MASSIMO_ATTESI = 500;
// Le partenze più recenti di ogni giro. Bastano finché coprono un tempo più lungo della
// tolleranza: un giro che parte ogni ora o più spesso si mette in elenco con la cadenza.
export const PARTENZE_PER_GIRO = 20;

export function creaArchivioAttese({ interroga }) {
  async function chiedi(testo, parametri = {}) {
    try {
      const r = await interroga(testo, parametri);
      return (r && r.righe) || [];
    } catch (e) {
      if (e && typeof e === 'object') e.casoDatabase = casoErroreDatabase(e);
      throw e;
    }
  }

  // I giri in elenco, spenti compresi, ognuno con le sue partenze previste.
  async function elenco() {
    const giri = await chiedi(
      `SELECT TOP (${MASSIMO_ATTESI}) Area, Giro, Pc, TolleranzaMinuti, CadenzaOre, Acceso, AttivoDal FROM giri.Attesi ORDER BY Area, Giro`,
    );
    const partenze = await chiedi(
      'WITH recenti AS (SELECT Area, Giro, Attesa, ROW_NUMBER() OVER (PARTITION BY Area, Giro ORDER BY Attesa DESC) AS n FROM giri.CorseAttese WHERE AnnullataIl IS NULL) '
      + `SELECT Area, Giro, Attesa FROM recenti WHERE n <= ${PARTENZE_PER_GIRO}`,
    );
    const perGiro = new Map();
    for (const p of partenze) {
      const k = chiaveGiro(p.Area, p.Giro);
      const t = istanteDi(p.Attesa);
      if (t === null) continue;
      if (!perGiro.has(k)) perGiro.set(k, []);
      perGiro.get(k).push(t);
    }
    return giri.map(g => ({
      chiave: chiaveGiro(g.Area, g.Giro),
      area: String(g.Area || ''),
      giro: String(g.Giro || ''),
      pc: String(g.Pc || ''),
      tolleranzaMinuti: g.TolleranzaMinuti,
      cadenzaOre: g.CadenzaOre,
      acceso: g.Acceso === true || g.Acceso === 1,
      attivoDal: istanteDi(g.AttivoDal),
      attese: perGiro.get(chiaveGiro(g.Area, g.Giro)) || [],
    }));
  }

  async function scriviBattito({ esito, riepilogo = '', daFare = '' }) {
    await chiedi('EXEC giri.ScriviControlloApp @Esito = @Esito, @Riepilogo = @Riepilogo, @DaFare = @DaFare', {
      Esito: esito, Riepilogo: riepilogo.slice(0, 1000), DaFare: daFare.slice(0, 1000),
    });
  }

  return { elenco, scriviBattito };
}
