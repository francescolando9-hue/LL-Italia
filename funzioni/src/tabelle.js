// Le iscrizioni alle notifiche nella memoria tabelle (dalla 0.48.0, specifica
// 0.48.0 §3): l'account di archiviazione che la Function App ha già, la sua
// stringa di connessione in `AzureWebJobsStorage`. Niente lista SharePoint
// nuova, niente permesso nuovo, niente libreria: il REST delle tabelle con la
// firma `SharedKeyLite` di `node:crypto`.
//
// Riscontro del 03/12/2026 (sola lettura): `AzureWebJobsStorage` è una stringa
// di connessione e l'account non ha la chiave condivisa disattivata.
//
// Tabella `IscrizioniNotifiche` (si crea da sola alla prima scrittura):
//   PartitionKey  il nome dell'operatore in esadecimale (vedi `chiavePartizione`)
//   RowKey        l'id del dispositivo (lettere, cifre, trattini)
//   Nome          il nome dell'operatore, leggibile («Paolo Sanzarello»)
//   Endpoint, P256dh, Auth   l'iscrizione del browser
//   Aggiornata    ISO, l'ultima volta che il telefono l'ha mandata
// Un telefono che si iscrive di nuovo riscrive la sua riga: niente doppioni.
import crypto from 'node:crypto';

export const TABELLA_ISCRIZIONI = 'IscrizioniNotifiche';
const VERSIONE_API = '2019-02-02';

// `DefaultEndpointsProtocol=https;AccountName=…;AccountKey=…;EndpointSuffix=…`
export function leggiConnessione(testo) {
  const parti = Object.fromEntries(String(testo || '').split(';').filter(Boolean).map(p => {
    const i = p.indexOf('=');
    return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
  }));
  if (!parti.AccountName || !parti.AccountKey) throw new Error('stringa di connessione senza AccountName o AccountKey');
  const protocollo = parti.DefaultEndpointsProtocol || 'https';
  const indirizzo = (parti.TableEndpoint || `${protocollo}://${parti.AccountName}.table.${parti.EndpointSuffix || 'core.windows.net'}`).replace(/\/+$/, '');
  return { conto: parti.AccountName, chiave: parti.AccountKey, indirizzo };
}

// SharedKeyLite per il servizio tabelle: firma di «data\n/conto/risorsa».
export function firma(conto, chiave, data, risorsa) {
  const daFirmare = `${data}\n/${conto}/${risorsa}`;
  return crypto.createHmac('sha256', Buffer.from(chiave, 'base64')).update(daFirmare, 'utf8').digest('base64');
}

// Un valore dentro una chiave OData: l'apice si raddoppia, il resto si codifica.
export const chiaveOData = v => encodeURIComponent(String(v).replace(/'/g, "''"));

export const chiavePartizione = nome => Buffer.from(String(nome), 'utf8').toString('hex');

// I caratteri che le chiavi delle tabelle non ammettono.
const CHIAVE_VALIDA = /^[^/\\#?\u0000-\u001f\u007f-\u009f]{1,200}$/;

export function creaIscrizioniTabelle(connessione, { fetchFn = globalThis.fetch, tabella = TABELLA_ISCRIZIONI } = {}) {
  const { conto, chiave, indirizzo } = leggiConnessione(connessione);
  let tabellaPronta = false;

  async function chiama(metodo, risorsa, { corpo, intestazioni = {}, query = '' } = {}) {
    const data = new Date().toUTCString();
    const r = await fetchFn(`${indirizzo}/${risorsa}${query}`, {
      method: metodo,
      headers: {
        'x-ms-date': data,
        'x-ms-version': VERSIONE_API,
        Accept: 'application/json;odata=nometadata',
        DataServiceVersion: '3.0;NetFx',
        MaxDataServiceVersion: '3.0;NetFx',
        Authorization: `SharedKeyLite ${conto}:${firma(conto, chiave, data, risorsa.split('?')[0])}`,
        ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...intestazioni,
      },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
    return r;
  }

  async function assicuraTabella() {
    if (tabellaPronta) return;
    const r = await chiama('POST', 'Tables', { corpo: { TableName: tabella }, intestazioni: { Prefer: 'return-no-content' } });
    // 409: c'è già.
    if (!r.ok && r.status !== 409) throw new Error(`tabelle: creazione ${r.status}`);
    tabellaPronta = true;
  }

  // Le chiavi vanno nel percorso della richiesta, che entra nella firma: con
  // spazi e apostrofi (i nomi degli operatori) la firma dipenderebbe da come il
  // servizio decodifica il percorso. Il nome viaggia quindi in esadecimale
  // (solo 0-9 e a-f) e resta leggibile nella colonna `Nome`.
  const entita = (nome, dispositivo) => `${tabella}(PartitionKey='${chiavePartizione(nome)}',RowKey='${chiaveOData(dispositivo)}')`;

  return {
    chiaveValida: v => CHIAVE_VALIDA.test(String(v || '')),
    async elenca(nome) {
      const filtro = encodeURIComponent(`PartitionKey eq '${chiavePartizione(nome)}'`);
      const r = await chiama('GET', `${tabella}()`, { query: `?$filter=${filtro}` });
      // La tabella non c'è ancora: nessuno si è iscritto.
      if (r.status === 404) return [];
      if (!r.ok) throw new Error(`tabelle: lettura ${r.status}`);
      const dati = await r.json();
      return (dati.value || []).map(e => ({
        idDispositivo: e.RowKey, endpoint: e.Endpoint, keys: { p256dh: e.P256dh, auth: e.Auth }, aggiornata: e.Aggiornata,
      }));
    },
    async salva(nome, dispositivo, iscrizione, ora = new Date()) {
      await assicuraTabella();
      const r = await chiama('PUT', entita(nome, dispositivo), {
        corpo: {
          Nome: String(nome),
          Endpoint: iscrizione.endpoint, P256dh: iscrizione.keys.p256dh, Auth: iscrizione.keys.auth, Aggiornata: ora.toISOString(),
        },
      });
      if (!r.ok) throw new Error(`tabelle: scrittura ${r.status}`);
    },
    async togli(nome, dispositivo) {
      const r = await chiama('DELETE', entita(nome, dispositivo), { intestazioni: { 'If-Match': '*' } });
      // 404: già tolta.
      if (!r.ok && r.status !== 404) throw new Error(`tabelle: cancellazione ${r.status}`);
    },
  };
}

// La stessa forma in memoria: per i collaudi delle funzioni e dell'app.
export function creaIscrizioniInMemoria() {
  const righe = new Map(); // `${nome}\u0000${dispositivo}` → riga
  const k = (nome, dispositivo) => `${nome}\u0000${dispositivo}`;
  return {
    righe,
    guasto: '',
    chiaveValida: v => CHIAVE_VALIDA.test(String(v || '')),
    async elenca(nome) {
      if (this.guasto === 'elenca') throw new Error('guasto simulato: elenca');
      return [...righe.values()].filter(r => r.nome === nome).map(r => ({ ...r.iscrizione, idDispositivo: r.dispositivo }));
    },
    async salva(nome, dispositivo, iscrizione) {
      if (this.guasto === 'salva') throw new Error('guasto simulato: salva');
      righe.set(k(nome, dispositivo), { nome, dispositivo, iscrizione: { endpoint: iscrizione.endpoint, keys: { ...iscrizione.keys } } });
    },
    async togli(nome, dispositivo) {
      righe.delete(k(nome, dispositivo));
    },
  };
}
