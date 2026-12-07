// I ponti di Bolle e Foto (dalla 0.58.0, specifica «identità per dispositivo»,
// §4 e §8 punto 2).
//
// Prima della 0.58.0 i telefoni mandavano bolle e foto direttamente ai flow di
// Power Automate, con l'URL firmato del flow e il suo token salvati sul
// telefono. Da qui in avanti passano da due funzioni, `bolle` e `foto`, che:
//   1. controllano il codice di accesso dell'app (`token`, come le altre funzioni);
//   2. controllano la firma del dispositivo (`firmaDispositivo`, la stessa delle
//      Segnalazioni) e che la sua persona abbia il modulo acceso e il ruolo
//      `firma`; senza firma, finché l'interruttore «Solo dispositivi
//      registrati» è spento, passano come prima e si contano fra chi usa l'app
//      senza registrazione;
//   3. mettono l'`operatore` dalla persona del dispositivo (con la firma) e il
//      token del flow, che i telefoni non hanno più;
//   4. girano il corpo al flow e restituiscono la sua risposta così com'è:
//      stato, tipo e testo. Il flow non cambia, e l'app legge le stesse risposte
//      di prima (`gia_presente`, l'indirizzo del caricamento a blocchi).
//
// Il caricamento a blocchi dei file grandi NON passa di qui: il ponte gira solo
// `preparaCaricamento` e `completaCaricamento` (pochi byte), e i blocchi vanno
// dal telefono direttamente all'indirizzo che il flow ha preparato. Così il
// ponte non allunga i tempi dei video e non tocca la ripresa da dove si era.
//
// Gli URL firmati dei flow e i loro token stanno nelle impostazioni dell'app
// Azure (index.js): mai nel repository.
import { tokenValido } from './regole.js';

// Il ponte aspetta il flow al massimo così: sotto i 2 minuti di `functionTimeout`
// (host.json), perché la funzione possa ancora dire che il flow non ha risposto.
export const SCADENZA_FLOW_MS = 110 * 1000;
// La firma si fa sul telefono PRIMA di caricare: con una foto da 20 MB su una
// rete di cantiere il caricamento può durare minuti. L'app abbandona un invio
// dopo 8 minuti (core/coda-invio.js): la finestra li copre.
export const FINESTRA_PONTE_MS = 10 * 60 * 1000;

export const SERVIZI_PONTE = ['bolle', 'foto'];

const risposta = (stato, corpo) => ({ stato, corpo });

// `servizio`: 'bolle' o 'foto' (è anche il nome del modulo e l'azione firmata).
// `flow`: { url, token } dalle impostazioni; mancanti → 503 `ponte_non_configurato`.
// `identita`: src/identita.js, o null se la memoria tabelle non è partita.
// `inoltra`: fetch (sostituibile nei collaudi).
export function creaPonte({
  servizio, token, flow = {}, identita = null, inoltra = globalThis.fetch, scadenzaMs = SCADENZA_FLOW_MS,
}) {
  if (!SERVIZI_PONTE.includes(servizio)) throw new Error(`servizio del ponte sconosciuto: ${servizio}`);

  async function chi(d, registra) {
    if (!identita) {
      // Senza identità non si può controllare una firma: la si rifiuta invece di
      // far passare un invio a nome di chi dice il corpo. Senza firma, come prima.
      if (d.firmaDispositivo !== undefined) return { rifiuto: risposta(500, { esito: 'errore_identita' }) };
      return { d };
    }
    const p = await identita.perInvio(d, servizio, { log: { registra }, finestraMs: FINESTRA_PONTE_MS });
    if (p.rifiuto) return p;
    if (p.libero) {
      // La preparazione del caricamento a blocchi non è un invio: si conta il
      // completamento, così un video conta una volta come una foto.
      if (d.azione !== 'preparaCaricamento') {
        await identita.segnaSenzaRegistrazione(d.operatore, d.idDispositivo, servizio, { registra });
      }
      return { d };
    }
    const c = p.contesto;
    if (!c.moduli.includes(servizio)) return { rifiuto: risposta(403, { esito: 'modulo_spento', modulo: servizio }) };
    if (!c.ruoli.includes('firma')) return { rifiuto: risposta(403, { esito: 'senza_firma' }) };
    const { firmaDispositivo, ...resto } = d;
    void firmaDispositivo;
    return { d: { ...resto, operatore: c.firma } };
  }

  // Restituisce { stato, corpo } (risposta del ponte, JSON) oppure
  // { stato, testo, tipo } (la risposta del flow, girata com'è).
  async function gestisci(dati, { registra = () => {} } = {}) {
    if (!dati || typeof dati !== 'object' || Array.isArray(dati)) return risposta(400, { esito: 'payload_incompleto', campo: 'corpo' });
    if (!tokenValido(token, dati.token)) return risposta(401, { esito: 'token_non_valido' });
    // Prima l'identità, poi la configurazione: con «Solo dispositivi registrati»
    // acceso un non registrato deve avere `solo_registrati`, non il 503 che fa
    // ripiegare l'app sul flow diretto (revisione 0.58.0).
    const c = await chi(dati, registra);
    if (c.rifiuto) return c.rifiuto;
    if (!flow.url || !flow.token) return risposta(503, { esito: 'ponte_non_configurato', servizio });
    const corpo = { ...c.d, token: flow.token };
    const controllo = new AbortController();
    const timer = setTimeout(() => controllo.abort(), scadenzaMs);
    let r;
    try {
      r = await inoltra(flow.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
        signal: controllo.signal,
      });
    } catch (e) {
      registra(`${servizio}_flow`, e);
      return e && e.name === 'AbortError'
        ? risposta(504, { esito: 'flow_scaduto', secondi: Math.round(scadenzaMs / 1000) })
        : risposta(502, { esito: 'flow_non_raggiungibile' });
    } finally {
      clearTimeout(timer);
    }
    const testo = await r.text().catch(() => '');
    // Il flow rifiuta il SUO token, o il suo indirizzo non c'è più: è la
    // configurazione del ponte, non il telefono. Lo si dice come tale, perché
    // all'operatore un 401 direbbe «codice di accesso sbagliato».
    if (r.status === 401 || r.status === 403) {
      registra(`${servizio}_flow`, new Error(`il flow rifiuta il token del ponte: ${r.status}`));
      return risposta(502, { esito: 'flow_rifiuta_token', statoFlow: r.status });
    }
    if (r.status === 404) {
      registra(`${servizio}_flow`, new Error('il flow non c\'è all\'indirizzo del ponte: 404'));
      return risposta(502, { esito: 'flow_non_trovato', statoFlow: 404 });
    }
    return { stato: r.status, testo, tipo: r.headers.get('content-type') || '' };
  }

  return { gestisci, servizio };
}
