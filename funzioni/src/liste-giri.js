// La lista dello stato dei giri (dalla 0.64.0, consegna 0.64.0 parte B §1):
// `GiriEsiti` sul sito Cantieri LL, con la gemella `GiriEsitiProva`.
//
// UNICO punto di accesso alla lista, come src/liste-sal.js per il SAL: tutte
// le letture passano da `chiama`, che in esercizio è il fetch col token
// dell'identità gestita (src/index.js) e nei collaudi la lista finta.
//
// Chi scrive cosa: ogni area scrive UNA riga a fine giro (corsa), con lo
// script comune `funzioni/strumenti/GiriEsiti.psm1` (Add-GiroEsito). L'app la
// legge e basta: qui non c'è nessuna scrittura.
//
// Colonne (le crea `funzioni/strumenti/CreaListeGiriEsiti.ps1`; le definizioni
// stanno in GiriEsiti.psm1, `Get-DefinizioneGiriEsiti`, e qui si copiano i soli
// nomi letti: il collaudo delle funzioni li confronta):
//   Title               la corsa: «Area|Giro|AAAAMMGGHHMM», unica (un giro
//                       riscritto due volte non fa due righe)
//   Area                l'area che ha fatto girare il giro (nome della cartella)
//   Giro                il giro in parole, come lo legge Francesco, mai un codice
//   Inizio, Fine        data e ora
//   Esito               Ok / Con avvisi / Fermo
//   Riepilogo           nota breve: cosa ha fatto
//   DaFare              nota: cosa ha lasciato da fare, a chi
//   UltimoAggiornamento quando la riga è stata scritta l'ultima volta
//   CadenzaOre          ogni quante ore il giro deve partire (in più rispetto
//                       alla consegna: senza, «non partito da più del
//                       previsto» non si può dire; vuota = 24)
//
// Gemella: con GIRI_LISTE diverso da `esercizio` (anche assente) si usa
// `GiriEsitiProva`. La lista vera si accende solo col sì di Francesco.
export const NOMI_GIRI = { prova: 'GiriEsitiProva', esercizio: 'GiriEsiti' };
export const modalitaGiriDa = v => (String(v || '').trim().toLowerCase() === 'esercizio' ? 'esercizio' : 'prova');

export const CAMPI_GIRI = ['ID', 'Title', 'Area', 'Giro', 'Inizio', 'Fine', 'Esito', 'Riepilogo', 'DaFare', 'UltimoAggiornamento', 'CadenzaOre'];
export const ESITI_GIRO = ['Ok', 'Con avvisi', 'Fermo'];
// Le corse si leggono dalle più recenti: bastano per avere l'ultima di ogni
// giro (con 30 giri al giorno, una settimana).
export const MASSIMO_CORSE = 1000;
const RILETTURA_CAMPI_MS = 10 * 60 * 1000;
const SKIPTOKEN = /^Paged=TRUE(&[A-Za-z_]+=[^&]{0,80}){0,4}$/;

export function causaErroreGiri(e) {
  if (e && e.campiMancanti) return 'campi_mancanti';
  if (e && e.stato === 404) return 'lista_non_trovata';
  if (e && (e.stato === 401 || e.stato === 403)) return 'lettura_negata';
  if (e && (e.stato === 429 || e.stato === 503)) return 'occupato';
  return 'errore_lista';
}

export function creaListeGiri({
  sito, chiama, modalita = 'prova', ora = () => Date.now(),
}) {
  const nome = NOMI_GIRI[modalitaGiriDa(modalita)];
  const base = `${String(sito).replace(/\/+$/, '')}/_api/web/lists/getbytitle('${encodeURIComponent(nome)}')`;
  let campiLetti = null;

  async function controllaCampi() {
    if (!campiLetti || ora() - campiLetti.quando > RILETTURA_CAMPI_MS) {
      const r = await chiama(`${base}/fields?$select=InternalName`);
      campiLetti = { quando: ora(), presenti: new Set(((r && r.value) || []).map(x => x.InternalName)) };
    }
    const mancanti = CAMPI_GIRI.filter(x => !campiLetti.presenti.has(x));
    if (mancanti.length > 0) {
      campiLetti = null;
      const e = new Error(`campi mancanti nella lista ${nome}: ${mancanti.join(', ')}`);
      e.campiMancanti = mancanti;
      throw e;
    }
  }

  // Le corse più recenti per inizio, fino a MASSIMO_CORSE. { righe, troncato }.
  async function corseRecenti() {
    await controllaCampi();
    const primo = `$select=${CAMPI_GIRI.join(',')}&$orderby=${encodeURIComponent('Inizio desc')}&$top=500`;
    const righe = [];
    let indirizzo = `${base}/items?${primo}`;
    let troncato = false;
    while (indirizzo) {
      const p = await chiama(indirizzo);
      righe.push(...((p && p.value) || []));
      let salto = '';
      const dopo = p && p['odata.nextLink'];
      if (dopo) {
        try { salto = new URL(dopo).searchParams.get('$skiptoken') || ''; } catch { salto = ''; }
        if (!SKIPTOKEN.test(salto)) { troncato = true; break; }
      }
      if (righe.length >= MASSIMO_CORSE) { troncato = troncato || Boolean(salto); break; }
      indirizzo = salto ? `${base}/items?${primo}&$skiptoken=${encodeURIComponent(salto)}` : '';
    }
    return { righe: righe.slice(0, MASSIMO_CORSE), troncato };
  }

  return { modalita: modalitaGiriDa(modalita), nome, controllaCampi, corseRecenti };
}
