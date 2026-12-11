// La copia leggibile di una fattura, letta dal server (dalla 0.60.0).
//
// Decisione di Francesco del 08/12/2026 15:31 (SistemaPassaggioDecisioniGrafica0600…):
// «Fattura visibile da subito, accanto alla scheda, da PC: Sì, nella 0.60.0».
// La funzione legge il PDF con la sua identità, DOPO il controllo «girata a te»
// (src/validazione.js), e lo passa alla pagina senza conservarlo: niente cache,
// né qui né nel browser (Cache-Control: no-store in src/index.js).
//
// Si legge solo dalla raccolta delle copie leggibili sul sito delle funzioni
// (`CopieLeggibiliFatture`, registro di Fatture del 06/12/2026 21:28): un
// collegamento che porta altrove (il server dell'ufficio, un altro sito) non si
// segue. Il collegamento viene dalla lista `StatoFatture`, mai dalla richiesta.

export const PDF_MAX = 8 * 1024 * 1024;
const RACCOLTA = 'CopieLeggibiliFatture';

function guasto(caso, messaggio) {
  const e = new Error(messaggio || caso);
  e.caso = caso;
  return e;
}

// Il percorso relativo al server, decodificato, del file nella raccolta; '' se
// il collegamento non porta lì.
// `cartella` (dalla 0.65.1, seconda parte): la cartella radice della raccolta
// come la dà SharePoint (`RootFolder/ServerRelativeUrl`, es.
// `/sites/prova/EmissioniSal`). Se c'è, vale lei e non `sito` + `raccolta`: il
// nome nell'indirizzo di una raccolta può essere diverso dal suo titolo.
export function percorsoNellaRaccolta(collegamento, sito, raccolta = RACCOLTA, cartella = '') {
  let u;
  let s;
  try {
    u = new URL(String(collegamento || ''));
    s = new URL(String(sito || ''));
  } catch {
    return '';
  }
  if (u.protocol !== 'https:' || u.host.toLowerCase() !== s.host.toLowerCase()) return '';
  let percorso;
  try {
    percorso = decodeURIComponent(u.pathname);
  } catch {
    return '';
  }
  const radiceCartella = String(cartella || '').replace(/\/+$/, '');
  if (cartella && (!radiceCartella.startsWith('/') || /(^|\/)\.\.(\/|$)/.test(radiceCartella))) return '';
  const base = radiceCartella ? `${radiceCartella}/` : `${decodeURIComponent(s.pathname).replace(/\/+$/, '')}/${raccolta}/`;
  if (!percorso.toLowerCase().startsWith(base.toLowerCase())) return '';
  // Niente risalite né caratteri di controllo.
  if (/(^|\/)\.\.(\/|$)/.test(percorso) || /[\u0000-\u001f]/.test(percorso)) return '';
  if (!/\.pdf$/i.test(percorso)) return '';
  return percorso;
}

// chiama(indirizzo, { massimo }) → { byte: Uint8Array } oppure lancia un errore
// con `stato` (codice di SharePoint) o `troppoGrande`.
export function creaLettoreCopie({ sito, raccolta = RACCOLTA, chiama, massimo = PDF_MAX }) {
  const base = String(sito || '').replace(/\/+$/, '');
  return {
    async leggi(collegamento, { cartella = '' } = {}) {
      const percorso = percorsoNellaRaccolta(collegamento, base, raccolta, cartella);
      if (!percorso) throw guasto('copia_assente');
      const indirizzo = `${base}/_api/web/GetFileByServerRelativePath(decodedurl='${encodeURIComponent(percorso.replace(/'/g, "''"))}')/$value`;
      let r;
      try {
        r = await chiama(indirizzo, { massimo });
      } catch (e) {
        if (e && e.troppoGrande) throw guasto('copia_troppo_grande', e.message);
        if (e && e.stato === 404) throw guasto('copia_non_trovata', e.message);
        if (e && (e.stato === 401 || e.stato === 403)) throw guasto('copia_accesso_negato', e.message);
        throw guasto('errore_copia', e && e.message);
      }
      const byte = r && r.byte;
      if (!byte || byte.length > massimo) throw guasto(byte ? 'copia_troppo_grande' : 'errore_copia');
      // «%PDF-» in testa: un file che non è un PDF non va alla pagina.
      const testa = String.fromCharCode(...byte.slice(0, 5));
      if (testa !== '%PDF-') throw guasto('copia_non_pdf');
      return byte;
    },
  };
}

// Il codice della risposta per ciascun guasto.
export const STATO_COPIA = {
  copia_assente: 404,
  copia_non_trovata: 404,
  copia_troppo_grande: 413,
  copia_non_pdf: 502,
  copia_accesso_negato: 502,
  errore_copia: 502,
};
