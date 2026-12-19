// L'ascoltatore del relay di Azure (Hybrid Connections): il PC apre UNA
// connessione WebSocket in uscita sulla 443 e non ascolta su nessuna porta
// locale. Il protocollo è quello della pagina «Azure Relay Hybrid Connections
// protocol guide» di Microsoft Learn, letta il 19/12/2026: canale di controllo,
// messaggi `request` e `response`, rendezvous per le risposte sopra 64 kB,
// `renewToken`, ping, riconnessione con attese crescenti.
//
// Scelta tecnica: nessuna libreria Microsoft (hyco-https porta 38 pacchetti
// con sé); solo `ws`, fissata a una versione, che permette di spezzare in
// frammenti il corpo di una risposta grande.
import crypto from 'node:crypto';
import WebSocket from 'ws';

export const LIMITE_CANALE = 60 * 1000; // il canale di controllo regge 64 kB: si resta sotto
export const FRAMMENTO = 64 * 1024;
export const ATTESE_S = [0, 1, 2, 5, 10, 30];
const DOMINIO = '.servicebus.windows.net';
const CONTEMPORANEE = 4;

// Il gettone di firma d'accesso (Shared Access Signature) che dà il diritto di
// ascolto. `uri` è l'indirizzo della connessione.
export function creaGettone({ uri, regola, chiave, ora = () => Date.now(), durataS = 3600 }) {
  const se = Math.floor(ora() / 1000) + durataS;
  const sr = encodeURIComponent(uri);
  const sig = crypto.createHmac('sha256', chiave).update(`${sr}\n${se}`).digest('base64');
  return `SharedAccessSignature sr=${sr}&sig=${encodeURIComponent(sig)}&se=${se}&skn=${encodeURIComponent(regola)}`;
}

const attendi = ms => new Promise(r => setTimeout(r, ms));

// host: `nome.servicebus.windows.net` (nei collaudi, l'indirizzo del relay
// finto con schema 'ws'). Il parametro `schema` non viene mai dalla
// configurazione del PC: in esercizio è sempre 'wss'.
export function avviaAscolto({
  host, schema = 'wss', connessione, regola, chiave, gestisci, evento = () => {}, ora = () => Date.now(),
  durataGettoneS = 3600, attese = ATTESE_S, intervalloPingMs = 30000,
}) {
  let fermato = false;
  let controllo = null;
  let indice = -1;
  let timerRiconnessione = null;
  let timerPing = null;
  let timerRinnovo = null;
  let inCorso = 0;
  const aperti = new Set();

  const uriConnessione = `http://${host.replace(/:\d+$/, '')}/${connessione}`;
  const gettone = () => creaGettone({ uri: uriConnessione, regola, chiave, ora, durataS: durataGettoneS });

  // L'indirizzo di accettazione o di rendezvous si usa com'è, ma solo se
  // punta allo stesso schema e allo stesso spazio (o a un nodo del servizio).
  function indirizzoAmmesso(testo) {
    let u;
    try {
      u = new URL(testo);
    } catch {
      return false;
    }
    if (u.protocol !== `${schema}:`) return false;
    if (u.host === host) return true;
    return schema === 'wss' && u.hostname.endsWith(DOMINIO);
  }

  function inviaRisposta(socket, id, r) {
    const corpo = r.byte ? r.byte : Buffer.from(JSON.stringify(r.corpo || {}));
    const intestazioni = {
      'Content-Type': r.mime || 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    };
    const testa = JSON.stringify({ response: { requestId: id, statusCode: r.stato, responseHeaders: intestazioni, body: true } });
    return new Promise((risolvi, rifiuta) => {
      const fine = e => (e ? rifiuta(e) : risolvi());
      socket.send(testa, { binary: false }, e => {
        if (e) return fine(e);
        if (corpo.length <= FRAMMENTO) return socket.send(corpo, { binary: true, fin: true }, fine);
        // Corpo grande: un solo messaggio in più frammenti, l'ultimo con FIN.
        let da = 0;
        const avanti = errore => {
          if (errore) return fine(errore);
          if (da >= corpo.length) return fine();
          const a = Math.min(da + FRAMMENTO, corpo.length);
          const ultimo = a >= corpo.length;
          const pezzo = corpo.subarray(da, a);
          da = a;
          return socket.send(pezzo, { binary: true, fin: ultimo }, ultimo ? fine : avanti);
        };
        return avanti();
      });
    });
  }

  function apriRendezvous(indirizzo) {
    return new Promise((risolvi, rifiuta) => {
      if (!indirizzoAmmesso(indirizzo)) return rifiuta(new Error('indirizzo di rendezvous fuori dallo spazio'));
      const s = new WebSocket(indirizzo, { handshakeTimeout: 15000, maxPayload: 1 << 20 });
      s.once('open', () => { collega(s, true); risolvi(s); });
      s.once('error', rifiuta);
      return undefined;
    });
  }

  async function elabora(richiesta, corpo, socket) {
    const id = richiesta.id;
    let risposta;
    if (inCorso >= CONTEMPORANEE) {
      risposta = { stato: 503, corpo: { esito: 'occupato' } };
    } else {
      inCorso += 1;
      try {
        risposta = await gestisci({ metodo: String(richiesta.method || '').toUpperCase(), corpoTesto: corpo ? corpo.toString('utf8') : '' });
      } catch {
        risposta = { stato: 500, corpo: { esito: 'errore_interno' } };
      } finally {
        inCorso -= 1;
      }
    }
    try {
      const grande = risposta.byte && risposta.byte.length > LIMITE_CANALE;
      if (grande && !socket.rendezvous) {
        // Risposta oltre 64 kB su una richiesta arrivata dal canale di
        // controllo: si passa dal rendezvous.
        const r = await apriRendezvous(richiesta.address);
        await inviaRisposta(r, id, risposta);
      } else {
        await inviaRisposta(socket, id, risposta);
      }
    } catch (e) {
      evento('risposta_non_inviata', { motivo: e && e.message });
    }
  }

  // Un canale (di controllo o di rendezvous): legge i messaggi `request`.
  function collega(socket, rendezvous) {
    socket.rendezvous = rendezvous;
    aperti.add(socket);
    let attesa = null;
    let inattivo = null;
    const riarma = () => {
      if (!rendezvous) return;
      clearTimeout(inattivo);
      inattivo = setTimeout(() => socket.close(1000), 60000);
      inattivo.unref();
    };
    riarma();
    socket.on('message', (dati, binario) => {
      riarma();
      if (binario) {
        if (attesa) {
          const r = attesa;
          attesa = null;
          elabora(r, Buffer.isBuffer(dati) ? dati : Buffer.concat(dati), socket);
        }
        return;
      }
      attesa = null;
      let m;
      try {
        m = JSON.parse(dati.toString('utf8'));
      } catch {
        return;
      }
      if (m && m.accept && m.accept.address) {
        // Questo sportello non accetta WebSocket dai mittenti: si rifiuta col
        // protocollo previsto (la connessione di rifiuto fallisce di proposito).
        if (indirizzoAmmesso(m.accept.address)) {
          const u = new URL(m.accept.address);
          u.searchParams.set('sb-hc-statusCode', '403');
          u.searchParams.set('sb-hc-statusDescription', 'non ammesso');
          const r = new WebSocket(u.toString(), { handshakeTimeout: 10000 });
          r.on('error', () => {});
          r.on('unexpected-response', () => r.terminate());
        }
        return;
      }
      if (m && m.request) {
        const q = m.request;
        if (!q.requestTarget) {
          // Richiesta grande: arriva sul rendezvous, che si apre qui.
          if (typeof q.address === 'string') apriRendezvous(q.address).catch(e => evento('rendezvous_non_aperto', { motivo: e && e.message }));
          return;
        }
        if (q.body === true) attesa = q;
        else elabora(q, null, socket);
      }
    });
    socket.on('close', () => { clearTimeout(inattivo); aperti.delete(socket); });
    socket.on('error', e => evento('errore_canale', { motivo: e && e.message }));
  }

  function connetti() {
    if (fermato) return;
    const url = `${schema}://${host}/$hc/${encodeURIComponent(connessione)}?sb-hc-action=listen&sb-hc-id=${crypto.randomUUID()}&sb-hc-token=${encodeURIComponent(gettone())}`;
    const s = new WebSocket(url, { handshakeTimeout: 15000, maxPayload: 1 << 20 });
    controllo = s;
    let vivo = true;
    s.once('open', () => {
      indice = -1;
      evento('connesso', {});
      collega(s, false);
      timerPing = setInterval(() => {
        if (!vivo) { s.terminate(); return; }
        vivo = false;
        try { s.ping(); } catch { s.terminate(); }
      }, intervalloPingMs);
      timerRinnovo = setInterval(() => {
        try { s.send(JSON.stringify({ renewToken: { token: gettone() } })); } catch { /* si riconnette alla caduta */ }
      }, Math.floor(durataGettoneS * 1000 * 0.8));
      timerPing.unref();
      timerRinnovo.unref();
    });
    s.on('pong', () => { vivo = true; });
    s.on('unexpected-response', (_q, r) => { evento('rifiutato_dal_servizio', { stato: r.statusCode }); r.resume(); });
    s.on('error', e => evento('errore_controllo', { motivo: e && e.message }));
    s.once('close', codice => {
      clearInterval(timerPing);
      clearInterval(timerRinnovo);
      if (fermato) return;
      indice = Math.min(indice + 1, attese.length - 1);
      evento('caduto', { codice, riprovaTraS: attese[indice] });
      timerRiconnessione = setTimeout(connetti, attese[indice] * 1000);
    });
  }

  connetti();
  return {
    async ferma() {
      fermato = true;
      clearTimeout(timerRiconnessione);
      clearInterval(timerPing);
      clearInterval(timerRinnovo);
      for (const s of aperti) { try { s.close(1000); } catch { /* già chiuso */ } }
      if (controllo) { try { controllo.close(1000); } catch { /* già chiuso */ } }
      await attendi(50);
    },
  };
}
