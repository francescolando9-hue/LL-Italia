// Le foto segnate «Per la riunione» sul database del gruppo (schema `riunione`),
// dietro l'interruttore RIUNIONE_FOTO. Qui c'è il segno, non la foto: la foto è una
// sola e si legge dove si legge oggi (src/riunione.js).
//
//   RIUNIONE_FOTO   assente, vuota o `spento` = spento: l'app non mostra niente;
//                   `database` = acceso;
//                   ogni altro valore vale spento, e lo dice il registro.
//
// Tabelle, procedure e ruolo: funzioni/strumenti/RiunioneDatabase.sql. Qui si chiamano
// SOLO procedure: il ruolo dell'app (`riunione_app`) non legge e non scrive le tabelle.
// Le ore sono istanti in UTC, all'andata e al ritorno.
export const IMPOSTAZIONE_RIUNIONE = 'RIUNIONE_FOTO';

export function riunioneAccesaDa(valore, registra = () => {}) {
  const v = String(valore ?? '').trim().toLowerCase();
  if (v === 'database') return true;
  if (v !== '' && v !== 'spento') registra('interruttore', new Error(`${IMPOSTAZIONE_RIUNIONE}: valore sconosciuto, foto per la riunione spente`));
  return false;
}

const testoSql = v => ({ tipo: 'NVarChar', valore: v === undefined || v === null || v === '' ? null : String(v) });
const intero = v => ({ tipo: 'Int', valore: Number(v) });
const istante = v => ({ tipo: 'DateTime2', valore: v });

const ESITI = {
  Segna: ['ok', 'gia_presente', 'gia_segnata', 'gia_vista', 'cantiere_sconosciuto', 'cantiere_diverso'],
  Togli: ['ok', 'gia_presente', 'gia_tolta', 'gia_vista', 'foto_non_segnata'],
  Vista: ['ok', 'gia_vista', 'foto_non_segnata'],
  Rimetti: ['ok', 'gia_presente', 'gia_da_vedere', 'foto_non_segnata'],
};

// `interroga(testo, parametri)`: src/dati-sql.js, l'unico punto d'accesso alla rete.
export function creaDatabaseRiunione({ interroga }) {
  const righe = async (procedura, parametri) => {
    const nomi = Object.keys(parametri);
    return (await interroga(`EXEC riunione.${procedura}${nomi.map((n, i) => `${i ? ',' : ''} @${n} = @${n}`).join('')}`, parametri)).righe;
  };
  const esitoDi = async (procedura, parametri) => {
    const r = (await righe(procedura, parametri))[0];
    // Una risposta che non si riconosce non è mai una riuscita.
    if (!r || !ESITI[procedura].includes(r.Esito)) throw new Error(`${procedura}: risposta non riconosciuta`);
    return { esito: r.Esito, vistaIl: r.VistaIl || null, vistaDa: r.VistaDa || '' };
  };
  return {
    segna: p => esitoDi('Segna', {
      IdFoto: testoSql(p.idFoto), Commessa: testoSql(p.commessa), Riga: testoSql(p.riga), Chi: testoSql(p.chi), Quando: istante(p.quando), IdRichiesta: testoSql(p.idRichiesta),
    }),
    togli: p => esitoDi('Togli', { IdFoto: testoSql(p.idFoto), Chi: testoSql(p.chi), IdRichiesta: testoSql(p.idRichiesta) }),
    vista: p => esitoDi('Vista', { IdFoto: testoSql(p.idFoto), Chi: testoSql(p.chi) }),
    rimetti: p => esitoDi('Rimetti', { IdFoto: testoSql(p.idFoto), Chi: testoSql(p.chi), IdRichiesta: testoSql(p.idRichiesta) }),
    daVedere: (commessa, quante) => righe('DaVedere', { Commessa: testoSql(commessa), Quante: intero(quante) }),
    storico: (dal, al, commessa, quante) => righe('Storico', { Dal: istante(dal), Al: istante(al), Commessa: testoSql(commessa), Quante: intero(quante) }),
    cerca: async idFoto => (await righe('Cerca', { IdFoto: testoSql(idFoto) }))[0] || null,
  };
}
