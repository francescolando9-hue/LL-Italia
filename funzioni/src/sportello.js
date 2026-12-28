// Il lato funzione dello sportello dei file (azione `documento` della funzione
// `sal`): chi può chiedere, il riferimento che arriva dalla lista (mai dal
// telefono), il sigillo, la chiamata al relay di Azure e la verifica di ciò che
// torna. Il programma che serve i file sta in `sportello/` (PC 24/7).
//
// Impostazioni (tutte sul server, nessuna nel repository):
//   SPORTELLO_ATTIVO            `si` accende l'azione; altro = spenta (interruttore)
//   SPORTELLO_PERSONE           chi può: `id`, oppure `id:tipo+tipo`; più voci con `,`
//   SPORTELLO_RELAY_SPAZIO      il nome dello spazio del relay (senza dominio)
//   SPORTELLO_RELAY_CONNESSIONE il nome della connessione
//   SPORTELLO_RELAY_REGOLA      il nome della regola con il solo diritto «chiedi»
//   SPORTELLO_RELAY_CHIAVE      la chiave di quella regola
//   SPORTELLO_SIGILLO           la chiave del secondo sigillo (la stessa sul PC)
import crypto from 'node:crypto';

export const TIPI_DOCUMENTO = ['bozza', 'pdf', 'conteggio'];
export const MASSIMO_BYTE = 8 * 1024 * 1024;
export const ATTESA_RELAY_MS = 25000;
export const VERSIONE_SIGILLO = 'sportello-1';
const DOMINIO = '.servicebus.windows.net';
const MIME = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

// --- Il sigillo: stesso testo, carattere per carattere, di sportello/src/sigillo.js
function ordinato(v) {
  if (Array.isArray(v)) return v.map(ordinato);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map(k => [k, ordinato(v[k])]));
  return v;
}
const CAMPI_SIGILLATI = ['v', 'tipo', 'chiave', 'riferimento', 'impronta', 'istante', 'nonce'];
export function testoDaSigillare(corpo) {
  const campi = {};
  for (const k of CAMPI_SIGILLATI) campi[k] = corpo[k];
  return `${VERSIONE_SIGILLO}\n${JSON.stringify(ordinato(campi))}`;
}
export function chiaveSigilloDa(testo) {
  const t = String(testo || '').trim();
  if (!/^[A-Za-z0-9_+/=-]+$/.test(t)) return null;
  const byte = Buffer.from(t, 'base64url');
  return byte.length >= 32 ? byte : null;
}
export const firmaSigillo = (chiave, corpo) => crypto.createHmac('sha256', chiave).update(testoDaSigillare(corpo)).digest('base64url');

// Il sigillo di RITORNO (stesso testo di sportello/src/sigillo.js): la risposta del PC
// porta un HMAC su nonce della richiesta, SHA-256 dei byte e tipo.
export const VERSIONE_RITORNO = 'sportello-1-ritorno';
export function firmaRitorno(chiave, { nonce, byte, tipo }) {
  const impronta = crypto.createHash('sha256').update(byte).digest('hex');
  return crypto.createHmac('sha256', chiave).update(`${VERSIONE_RITORNO}\n${nonce}\n${impronta}\n${tipo}`).digest('base64url');
}

// Il gettone di firma d'accesso (stesso calcolo di sportello/src/relay.js).
export function creaGettone({ uri, regola, chiave, ora = () => Date.now(), durataS = 300 }) {
  const se = Math.floor(ora() / 1000) + durataS;
  const sr = encodeURIComponent(uri);
  const sig = crypto.createHmac('sha256', chiave).update(`${sr}\n${se}`).digest('base64');
  return `SharedAccessSignature sr=${sr}&sig=${encodeURIComponent(sig)}&se=${se}&skn=${encodeURIComponent(regola)}`;
}

// --- Chi può -------------------------------------------------------------------------
// `francesco`, oppure `francesco:pdf+bozza`; senza i due punti = tutti i tipi. Coi due
// punti e nessun tipo valido la voce non abilita niente: un refuso chiude, non allarga.
export function personeAbilitateDa(testo) {
  const mappa = new Map();
  for (const voce of String(testo || '').split(',').map(s => s.trim()).filter(Boolean)) {
    const [id, tipi] = voce.split(':');
    if (!/^[a-z0-9-]{2,60}$/.test(id)) continue;
    const elenco = tipi !== undefined ? tipi.split('+').map(s => s.trim()).filter(t => TIPI_DOCUMENTO.includes(t)) : TIPI_DOCUMENTO;
    if (elenco.length > 0) mappa.set(id, new Set(elenco));
  }
  return mappa;
}

// --- Dal percorso della lista al riferimento ---------------------------------------------
// Nelle liste il percorso porta la lettera dell'unità. Al PC si manda quello che
// segue, con barre dritte: niente lettera, niente server. Il PC lo ricontrolla
// tutto comunque. Un percorso che non ha la lettera (di rete, relativo) non si manda.
export function riferimentoDa(percorso) {
  const t = String(percorso || '').trim();
  const m = /^[A-Za-z]:[\\/]+(.+)$/.exec(t);
  if (!m) return null;
  const rif = m[1].replace(/\\/g, '/');
  if (rif.length > 500 || /[\u0000-\u001f:*?"<>|]/.test(rif) || rif.startsWith('/')) return null;
  const segmenti = rif.split('/');
  if (segmenti.some(s => s === '' || s === '.' || s === '..')) return null;
  return rif;
}

// --- Il relay --------------------------------------------------------------------------
const tipoDaByte = b => {
  if (b.length >= 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 && b[4] === 0x2d) return 'pdf';
  if (b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) return 'xlsx';
  return null;
};

// Gli esiti con cui il PC può rifiutare, e lo stato con cui li passiamo all'app.
export const ESITI_SPORTELLO = {
  file_non_trovato: 404,
  file_troppo_grande: 413,
  contenuto_non_valido: 422,
  estensione_non_ammessa: 403,
  cartella_non_ammessa: 403,
  cartella_esclusa: 403,
  collegamento_fuori: 403,
  percorso_non_ammesso: 403,
  accesso_negato: 502,
  passaggio_negato: 502,
  errore_lettura: 502,
  radice_non_raggiungibile: 503,
  sportello_fermato: 503,
  registro_non_scrivibile: 503,
  occupato: 503,
};

async function leggiLimitato(r, massimo) {
  const dichiarato = Number(r.headers.get('content-length') || 0);
  if (dichiarato > massimo) return null;
  const pezzi = [];
  let totale = 0;
  const lettore = r.body.getReader();
  for (;;) {
    const { done, value } = await lettore.read();
    if (done) break;
    totale += value.length;
    if (totale > massimo) { await lettore.cancel(); return null; }
    pezzi.push(value);
  }
  return Buffer.concat(pezzi);
}

export function creaSportello({ ambiente = process.env, chiama = (...a) => fetch(...a), ora = () => Date.now() } = {}) {
  const persone = personeAbilitateDa(ambiente.SPORTELLO_PERSONE);
  const attivo = () => String(ambiente.SPORTELLO_ATTIVO || '').trim().toLowerCase() === 'si';
  const abilitata = (idPersona, tipo) => Boolean(idPersona) && persone.has(idPersona) && persone.get(idPersona).has(tipo);
  // Il pulsante nell'app: quali tipi può aprire questa persona (vuoto = nessun pulsante).
  const tipiPer = idPersona => (attivo() && idPersona && persone.has(idPersona) ? [...persone.get(idPersona)] : []);

  async function chiedi({ tipo, chiave, riferimento, impronta, registra = () => {} }) {
    const spazio = String(ambiente.SPORTELLO_RELAY_SPAZIO || '').trim();
    const connessione = String(ambiente.SPORTELLO_RELAY_CONNESSIONE || '').trim();
    const regola = String(ambiente.SPORTELLO_RELAY_REGOLA || '').trim();
    const chiaveRelay = String(ambiente.SPORTELLO_RELAY_CHIAVE || '').trim();
    const chiaveSigillo = chiaveSigilloDa(ambiente.SPORTELLO_SIGILLO);
    if (!/^[a-z0-9][a-z0-9-]{4,48}[a-z0-9]$/i.test(spazio) || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/.test(connessione) || !regola || !chiaveRelay || !chiaveSigillo) {
      return { stato: 503, corpo: { esito: 'sportello_non_configurato' } };
    }
    const corpo = {
      v: 1, tipo, chiave, riferimento, impronta: String(impronta || '').slice(0, 60), istante: ora(), nonce: crypto.randomBytes(18).toString('base64url'),
    };
    corpo.sigillo = firmaSigillo(chiaveSigillo, corpo);
    const host = `${spazio}${DOMINIO}`;
    const gettone = creaGettone({ uri: `http://${host}/${connessione}`, regola, chiave: chiaveRelay, ora });
    const controllo = new AbortController();
    const timer = setTimeout(() => controllo.abort(), ATTESA_RELAY_MS);
    try {
      let r;
      try {
        r = await chiama(`https://${host}/${connessione}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ServiceBusAuthorization: gettone },
          body: JSON.stringify(corpo),
          signal: controllo.signal,
          redirect: 'error',
        });
      } catch (e) {
        if (e && e.name === 'AbortError') return { stato: 504, corpo: { esito: 'sportello_scaduto' } };
        registra('relay', e);
        return { stato: 503, corpo: { esito: 'sportello_spento' } };
      }
      if (r.status !== 200) {
        // Prima si guarda se il rifiuto ha l'esito del PC (JSON con `esito`): i
        // codici di stato da soli non distinguono il relay dal PC (un 503 può
        // essere «nessuno in ascolto» o «sportello fermato»).
        let esito = '';
        try { esito = String(JSON.parse((await leggiLimitato(r, 4096) || Buffer.alloc(0)).toString('utf8')).esito || ''); } catch { esito = ''; }
        if (Object.hasOwn(ESITI_SPORTELLO, esito)) return { stato: ESITI_SPORTELLO[esito], corpo: { esito } };
        if (/^sigillo_/.test(esito)) { registra('relay', new Error(`sigillo rifiutato dal PC: ${esito}`)); return { stato: 502, corpo: { esito: 'sportello_non_allineato' } }; }
        // Nessuno in ascolto (502, 503): il PC è spento o lo sportello non è partito.
        if (r.status === 502 || r.status === 503) return { stato: 503, corpo: { esito: 'sportello_spento' } };
        if (r.status === 504) return { stato: 504, corpo: { esito: 'sportello_scaduto' } };
        // Il relay non accetta il gettone o il nome: configurazione da rivedere.
        if (r.status === 401 || r.status === 403 || r.status === 404) { registra('relay', new Error(`relay ${r.status}`)); return { stato: 502, corpo: { esito: 'sportello_non_allineato' } }; }
        return { stato: 502, corpo: { esito: 'errore_sportello' } };
      }
      const tipoDichiarato = String(r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (tipoDichiarato !== MIME.pdf && tipoDichiarato !== MIME.xlsx) { await r.arrayBuffer().catch(() => {}); return { stato: 502, corpo: { esito: 'risposta_non_valida' } }; }
      const byte = await leggiLimitato(r, MASSIMO_BYTE);
      if (byte === null) return { stato: 413, corpo: { esito: 'documento_troppo_grande' } };
      const dalByte = tipoDaByte(byte);
      if (!dalByte || MIME[dalByte] !== tipoDichiarato) return { stato: 502, corpo: { esito: 'risposta_non_valida' } };
      // Il PC firma anche la risposta: senza il suo sigillo i byte non passano.
      const atteso = Buffer.from(firmaRitorno(chiaveSigillo, { nonce: corpo.nonce, byte, tipo: tipoDichiarato }));
      const dato = Buffer.from(String(r.headers.get('x-sportello-sigillo') || ''));
      if (atteso.length !== dato.length || !crypto.timingSafeEqual(atteso, dato)) {
        registra('relay', new Error('sigillo di ritorno mancante o non valido'));
        return { stato: 502, corpo: { esito: 'risposta_non_valida' } };
      }
      return { stato: 200, binario: byte, tipo: tipoDichiarato };
    } finally {
      clearTimeout(timer);
    }
  }

  return { attivo, abilitata, tipiPer, chiedi };
}
