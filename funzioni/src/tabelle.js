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
// Il nome di un campo nel filtro di `elenca({ dal })`: solo lettere e cifre.
const CAMPO_VALIDO = /^[A-Za-z][A-Za-z0-9]{0,63}$/;

// Il collegamento a una tabella: richiesta firmata e creazione alla prima
// scrittura. Dalla 0.50.0 lo usano due tabelle (le iscrizioni e i telefoni
// dello Stato fatture): una firma sola, scritta una volta.
function clientTabella(connessione, fetchFn, tabella) {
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

  return { chiama, assicuraTabella };
}

export function creaIscrizioniTabelle(connessione, { fetchFn = globalThis.fetch, tabella = TABELLA_ISCRIZIONI } = {}) {
  const { chiama, assicuraTabella } = clientTabella(connessione, fetchFn, tabella);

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

// --- I telefoni dello Stato fatture (dalla 0.50.0, specifica 0.50.0 §3) -------
//
// Tabella `TelefoniStatoFatture`, sullo stesso account (si crea da sola alla
// prima scrittura):
//   PartitionKey  `abilitati`, `in-attesa` o `revocati`
//   RowKey        l'impronta del telefono (SHA-256 della chiave pubblica, in
//                 base64url: solo lettere, cifre, `-` e `_`)
//   ChiavePubblica  la chiave pubblica ECDSA P-256 (SPKI, base64url)
//   IdDispositivo, Nome, Codice (della richiesta), Richiesta (ISO)
//   Abilitato, AbilitatoDa, Revocato, RevocatoDa, UltimoUso (ISO e impronte)
// Si revoca SPOSTANDO la riga, non cancellandola: la riga passa di partizione
// coi suoi campi e la data della revoca. Lo spostamento è scrittura nella
// partizione nuova e poi cancellazione nella vecchia: se si ferma a metà le
// righe sono due, e `leggi` sceglie la più prudente (revocati prima di tutto),
// così un telefono revocato non torna mai abilitato per un guasto.
export const TABELLA_TELEFONI = 'TelefoniStatoFatture';
export const PARTIZIONI_TELEFONI = ['abilitati', 'in-attesa', 'revocati'];
const PRUDENZA = ['revocati', 'in-attesa', 'abilitati'];
const IMPRONTA = /^[A-Za-z0-9_-]{43}$/;

const daEntita = e => {
  const { PartitionKey, RowKey, Timestamp, ...campi } = e;
  void Timestamp;
  return { partizione: PartitionKey, impronta: RowKey, ...campi };
};
const piuPrudente = righe => righe.sort((a, b) => PRUDENZA.indexOf(a.partizione) - PRUDENZA.indexOf(b.partizione))[0] || null;

export function creaTelefoniTabelle(connessione, { fetchFn = globalThis.fetch, tabella = TABELLA_TELEFONI } = {}) {
  const { chiama, assicuraTabella } = clientTabella(connessione, fetchFn, tabella);
  const entita = (partizione, impronta) => `${tabella}(PartitionKey='${chiaveOData(partizione)}',RowKey='${chiaveOData(impronta)}')`;
  const controlla = (partizione, impronta) => {
    if (!PARTIZIONI_TELEFONI.includes(partizione)) throw new Error(`telefoni: partizione sconosciuta ${partizione}`);
    if (!IMPRONTA.test(String(impronta))) throw new Error('telefoni: impronta non valida');
  };
  async function scrivi(partizione, impronta, campi) {
    controlla(partizione, impronta);
    await assicuraTabella();
    const r = await chiama('PUT', entita(partizione, impronta), { corpo: { ...campi } });
    if (!r.ok) throw new Error(`telefoni: scrittura ${r.status}`);
  }
  async function togli(partizione, impronta) {
    controlla(partizione, impronta);
    const r = await chiama('DELETE', entita(partizione, impronta), { intestazioni: { 'If-Match': '*' } });
    if (!r.ok && r.status !== 404) throw new Error(`telefoni: spostamento ${r.status}`);
  }
  async function righe(filtro) {
    const r = await chiama('GET', `${tabella}()`, { query: filtro ? `?$filter=${encodeURIComponent(filtro)}` : '' });
    if (r.status === 404) return [];
    if (!r.ok) throw new Error(`telefoni: lettura ${r.status}`);
    const dati = await r.json();
    return (dati.value || []).map(daEntita);
  }
  return {
    async leggi(impronta) {
      if (!IMPRONTA.test(String(impronta))) return null;
      return piuPrudente(await righe(`RowKey eq '${String(impronta).replace(/'/g, "''")}'`));
    },
    scrivi,
    async aggiorna(partizione, impronta, campi) {
      controlla(partizione, impronta);
      const r = await chiama('MERGE', entita(partizione, impronta), { corpo: { ...campi }, intestazioni: { 'If-Match': '*' } });
      if (!r.ok) throw new Error(`telefoni: aggiornamento ${r.status}`);
    },
    async sposta(riga, verso, campi = {}) {
      const { partizione, impronta, ...resto } = riga;
      await scrivi(verso, impronta, { ...resto, ...campi });
      if (partizione !== verso) await togli(partizione, impronta);
    },
    async elenca() {
      return righe('');
    },
  };
}

// --- Una tabella qualunque (dalla 0.57.0, specifica identità §3) ---------------
//
// Le tabelle dell'identità — Persone, Gestione (interruttore e registro),
// NonceFirme, UsiSenzaRegistrazione — hanno righe semplici: si leggono per
// chiave, si elencano per partizione, si scrivono. `inserisci` usa il POST del
// servizio, che rifiuta (409) una riga che c'è già: è il controllo atomico dei
// nonce fra più istanze. Le chiavi le sceglie chi chiama, ma passano dal
// controllo dei caratteri che le tabelle non ammettono.
export function creaTabella(connessione, { fetchFn = globalThis.fetch, tabella } = {}) {
  const { chiama, assicuraTabella } = clientTabella(connessione, fetchFn, tabella);
  const controlla = (pk, rk) => {
    if (!CHIAVE_VALIDA.test(String(pk)) || !CHIAVE_VALIDA.test(String(rk))) throw new Error(`${tabella}: chiave non valida`);
  };
  const entita = (pk, rk) => `${tabella}(PartitionKey='${chiaveOData(pk)}',RowKey='${chiaveOData(rk)}')`;
  const daRiga = e => {
    const { PartitionKey, RowKey, Timestamp, ...campi } = e;
    void Timestamp;
    return { pk: PartitionKey, rk: RowKey, ...campi };
  };
  return {
    async leggi(pk, rk) {
      controlla(pk, rk);
      const r = await chiama('GET', entita(pk, rk));
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`${tabella}: lettura ${r.status}`);
      return daRiga(await r.json());
    },
    // Le righe di una partizione (tutte, seguendo le pagine del servizio), o
    // solo le prime `quante`. `dal` (dalla 0.59.0): { campo, da } legge solo
    // le righe col campo (data ISO, confronto fra testi) da `da` in poi; il
    // filtro va al servizio, le altre righe restano in tabella e non si leggono.
    async elenca(pk, { quante = 0, dal = null } = {}) {
      const tutte = [];
      let seguito = '';
      const oltre = dal ? ` and ${CAMPO_VALIDO.test(dal.campo) ? dal.campo : 'campo_non_valido'} ge '${String(dal.da).replace(/'/g, "''")}'` : '';
      do {
        const filtro = `?$filter=${encodeURIComponent(`PartitionKey eq '${String(pk).replace(/'/g, "''")}'${oltre}`)}${quante ? `&$top=${quante}` : ''}${seguito}`;
        const r = await chiama('GET', `${tabella}()`, { query: filtro });
        if (r.status === 404) return [];
        if (!r.ok) throw new Error(`${tabella}: lettura ${r.status}`);
        const dati = await r.json();
        tutte.push(...(dati.value || []).map(daRiga));
        const intestazione = nome => (r.headers && typeof r.headers.get === 'function' ? r.headers.get(nome) : null);
        const pkSeg = intestazione('x-ms-continuation-NextPartitionKey');
        const rkSeg = intestazione('x-ms-continuation-NextRowKey');
        seguito = pkSeg && (!quante || tutte.length < quante)
          ? `&NextPartitionKey=${encodeURIComponent(pkSeg)}${rkSeg ? `&NextRowKey=${encodeURIComponent(rkSeg)}` : ''}` : '';
      } while (seguito);
      return quante ? tutte.slice(0, quante) : tutte;
    },
    async scrivi(pk, rk, campi) {
      controlla(pk, rk);
      await assicuraTabella();
      const r = await chiama('PUT', entita(pk, rk), { corpo: { ...campi } });
      if (!r.ok) throw new Error(`${tabella}: scrittura ${r.status}`);
    },
    // Vero se la riga è nuova, falso se c'era già.
    async inserisci(pk, rk, campi) {
      controlla(pk, rk);
      await assicuraTabella();
      const r = await chiama('POST', tabella, { corpo: { PartitionKey: String(pk), RowKey: String(rk), ...campi }, intestazioni: { Prefer: 'return-no-content' } });
      if (r.status === 409) return false;
      if (!r.ok) throw new Error(`${tabella}: inserimento ${r.status}`);
      return true;
    },
  };
}

// La stessa forma in memoria. `guasto` fa fallire l'operazione con quel nome.
export function creaTabellaInMemoria() {
  const righe = new Map(); // `pk|rk` → riga
  const stato = { guasto: '' };
  const fallisci = passo => { if (stato.guasto === passo) throw new Error(`guasto simulato: ${passo}`); };
  const k = (pk, rk) => `${pk}|${rk}`;
  return {
    righe,
    stato,
    async leggi(pk, rk) {
      fallisci('leggi');
      const r = righe.get(k(pk, rk));
      return r ? { ...r } : null;
    },
    async elenca(pk, { quante = 0, dal = null } = {}) {
      fallisci('elenca');
      const tutte = [...righe.values()].filter(r => r.pk === String(pk) && (!dal || (typeof r[dal.campo] === 'string' && r[dal.campo] >= String(dal.da)))).sort((a, b) => a.rk.localeCompare(b.rk)).map(r => ({ ...r }));
      return quante ? tutte.slice(0, quante) : tutte;
    },
    async scrivi(pk, rk, campi) {
      fallisci('scrivi');
      righe.set(k(pk, rk), { pk: String(pk), rk: String(rk), ...campi });
    },
    async inserisci(pk, rk, campi) {
      fallisci('inserisci');
      if (righe.has(k(pk, rk))) return false;
      righe.set(k(pk, rk), { pk: String(pk), rk: String(rk), ...campi });
      return true;
    },
  };
}

// La stessa forma in memoria, per i collaudi. `guasto` fa fallire il passo
// indicato; `righe` è la tabella: `partizione|impronta` → riga.
export function creaTelefoniInMemoria() {
  const righe = new Map();
  const k = (p, i) => `${p}|${i}`;
  const stato = { guasto: '' };
  const fallisci = passo => { if (stato.guasto === passo) throw new Error(`guasto simulato: ${passo}`); };
  return {
    righe,
    stato,
    async leggi(impronta) {
      fallisci('leggi');
      return piuPrudente([...righe.values()].filter(r => r.impronta === impronta).map(r => ({ ...r })));
    },
    async scrivi(partizione, impronta, campi) {
      fallisci('scrivi');
      righe.set(k(partizione, impronta), { partizione, impronta, ...campi });
    },
    async aggiorna(partizione, impronta, campi) {
      fallisci('aggiorna');
      const r = righe.get(k(partizione, impronta));
      if (!r) throw new Error('telefoni: aggiornamento 404');
      Object.assign(r, campi);
    },
    async sposta(riga, verso, campi = {}) {
      fallisci('sposta');
      const { partizione, impronta, ...resto } = riga;
      righe.set(k(verso, impronta), { partizione: verso, impronta, ...resto, ...campi });
      if (stato.guasto === 'sposta-a-meta') return;
      if (partizione !== verso) righe.delete(k(partizione, impronta));
    },
    async elenca() {
      fallisci('elenca');
      return [...righe.values()].map(r => ({ ...r }));
    },
  };
}
