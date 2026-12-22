// Un relay finto, in locale, che parla come il relay di Azure descritto nella
// pagina «Hybrid Connections protocol guide»: canale di controllo (`listen`),
// richieste HTTP girate come messaggi `request`, risposte sul canale o sul
// rendezvous, `renewToken`. NON è Azure: prova il protocollo come l'abbiamo
// letto, non il servizio. Ascolta solo su 127.0.0.1.
import http from 'node:http';
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';

export async function creaRelayFinto({ connessione = 'sportello-finto', scadenzaMs = 60000, soglia = 60000, ascoltiRifiutati = 0 } = {}) {
  const server = http.createServer();
  const wss = new WebSocketServer({ noServer: true, maxPayload: 32 * 1024 * 1024 });
  const ascoltatori = new Set();
  const rendezvous = new Map(); // id -> { socket, consegna }
  const stato = { gettoni: [], rinnovi: [], richiesteViste: 0, rendezvousAperti: 0, connessioniAscolto: 0, rifiutiAccept: [], ascoltiRifiutati: 0 };

  function inAttesaDi(id, scadenza) {
    return new Promise(risolvi => {
      const t = setTimeout(() => { rendezvous.delete(id); risolvi({ scaduta: true }); }, scadenza);
      rendezvous.set(id, { consegna: r => { clearTimeout(t); risolvi(r); } });
    });
  }

  // Legge messaggi `response` da un socket (controllo o rendezvous).
  function leggiRisposte(socket) {
    let attesa = null;
    socket.on('message', (dati, binario) => {
      if (binario) {
        if (attesa) {
          const r = attesa;
          attesa = null;
          const x = rendezvous.get(r.requestId);
          if (x) { rendezvous.delete(r.requestId); x.consegna({ ...r, byte: Buffer.isBuffer(dati) ? dati : Buffer.concat(dati) }); }
        }
        return;
      }
      let m;
      try { m = JSON.parse(dati.toString('utf8')); } catch { return; }
      if (m.renewToken) { stato.rinnovi.push(m.renewToken.token); return; }
      if (m.response) {
        const r = m.response;
        if (r.body) { attesa = r; return; }
        const x = rendezvous.get(r.requestId);
        if (x) { rendezvous.delete(r.requestId); x.consegna({ ...r, byte: Buffer.alloc(0) }); }
      }
    });
  }

  server.on('upgrade', (req, socket, head) => {
    const u = new URL(req.url, 'http://x');
    const azione = u.searchParams.get('sb-hc-action');
    if (u.pathname !== `/$hc/${connessione}`) { socket.write('HTTP/1.1 404 Not Found\r\n\r\n'); socket.destroy(); return; }
    if (azione === 'listen') {
      const gettone = u.searchParams.get('sb-hc-token') || '';
      if (!gettone.startsWith('SharedAccessSignature ')) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); socket.destroy(); return; }
      // Il servizio passeggero in errore: i primi N ascolti prendono un 503.
      if (stato.ascoltiRifiutati < ascoltiRifiutati) { stato.ascoltiRifiutati += 1; socket.end('HTTP/1.1 503 Service Unavailable\r\nContent-Length: 0\r\n\r\n'); return; }
      stato.gettoni.push(gettone);
      wss.handleUpgrade(req, socket, head, ws => {
        stato.connessioniAscolto += 1;
        ascoltatori.add(ws);
        ws.on('close', () => ascoltatori.delete(ws));
        leggiRisposte(ws);
      });
      return;
    }
    if (azione === 'request') {
      const id = u.searchParams.get('sb-hc-id') || '';
      wss.handleUpgrade(req, socket, head, ws => {
        stato.rendezvousAperti += 1;
        ws.id = id;
        leggiRisposte(ws);
        const x = rendezvous.get(`aperto:${id}`);
        if (x) { rendezvous.delete(`aperto:${id}`); x.consegna(ws); }
      });
      return;
    }
    if (u.searchParams.get('sb-hc-statusCode')) {
      stato.rifiutiAccept.push(u.searchParams.get('sb-hc-statusCode'));
      socket.write('HTTP/1.1 410 Gone\r\n\r\n');
      socket.destroy();
      return;
    }
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
  });

  // Il lato mittente: una richiesta HTTP diventa un messaggio `request`.
  server.on('request', (req, res) => {
    const pezzi = [];
    req.on('data', p => pezzi.push(p));
    req.on('end', async () => {
      const corpo = Buffer.concat(pezzi);
      const ascoltatore = [...ascoltatori][0];
      if (!ascoltatore) { res.writeHead(502); res.end('nessun ascoltatore'); return; }
      stato.richiesteViste += 1;
      const id = crypto.randomUUID();
      const indirizzo = `ws://${req.headers.host}/$hc/${connessione}?sb-hc-action=request&sb-hc-id=${id}`;
      const q = { address: indirizzo, id, method: req.method, requestTarget: req.url, requestHeaders: { 'Content-Type': req.headers['content-type'] || '' }, body: corpo.length > 0 };
      const attesa = inAttesaDi(id, scadenzaMs);
      if (corpo.length > soglia) {
        // Richiesta grande: sul canale va solo l'indirizzo, il resto sul rendezvous.
        const aperto = new Promise(r => rendezvous.set(`aperto:${id}`, { consegna: r }));
        ascoltatore.send(JSON.stringify({ request: { address: indirizzo, id } }));
        const ws = await aperto;
        ws.send(JSON.stringify({ request: q }));
        if (q.body) ws.send(corpo, { binary: true });
      } else {
        ascoltatore.send(JSON.stringify({ request: q }));
        if (q.body) ascoltatore.send(corpo, { binary: true });
      }
      const r = await attesa;
      if (r.scaduta) { res.writeHead(504); res.end('scaduta'); return; }
      const intestazioni = { ...r.responseHeaders, Via: '1.1 relay-finto' };
      res.writeHead(Number(r.statusCode), intestazioni);
      res.end(r.byte);
    });
  });

  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  return {
    host: `127.0.0.1:${port}`,
    connessione,
    stato,
    ascoltatori: () => ascoltatori.size,
    // Il PC «cade»: chiude i canali di ascolto.
    cadere() { for (const a of ascoltatori) a.terminate(); },
    // Un messaggio qualunque sul canale di controllo, com'è (per i casi cattivi).
    inviaCruda(messaggio) { [...ascoltatori][0].send(JSON.stringify(messaggio)); },
    // Una richiesta di accettazione WebSocket, come se un mittente si collegasse.
    accept(chi = 'mittente') {
      const [a] = [...ascoltatori];
      a.send(JSON.stringify({ accept: { address: `ws://127.0.0.1:${port}/$hc/${connessione}?sb-hc-action=accept&sb-hc-id=${chi}`, id: chi, connectHeaders: {} } }));
    },
    async chiedi(corpo, { metodo = 'POST', intestazioni = {} } = {}) {
      const dati = typeof corpo === 'string' || Buffer.isBuffer(corpo) ? corpo : JSON.stringify(corpo);
      const r = await fetch(`http://127.0.0.1:${port}/${connessione}`, {
        method: metodo, body: metodo === 'GET' ? undefined : dati, headers: { 'Content-Type': 'application/json', ...intestazioni },
      });
      return { stato: r.status, tipo: r.headers.get('content-type'), sigillo: r.headers.get('x-sportello-sigillo'), corpo: Buffer.from(await r.arrayBuffer()) };
    },
    async chiudi() {
      for (const a of ascoltatori) a.terminate();
      wss.close();
      server.closeAllConnections();
      await new Promise(r => server.close(r));
    },
  };
}
