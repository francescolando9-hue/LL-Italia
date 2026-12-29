// L'UNICO punto da cui l'app arriva al database del gruppo (dalla 0.67.0).
//
// Il modo d'accesso alla rete sta qui e soltanto qui, perché dopo il parere di
// ACET può cambiare (regola di rete «servizi di Azure», rete privata, indirizzo
// d'uscita fisso): chi legge il database (src/liste-giri.js) riceve da qui una
// funzione `interroga(testo, parametri)` e non sa altro.
//
// Identità: quella gestita della Function App (stesso IDENTITY_ENDPOINT delle
// liste), con ambito `https://database.windows.net/`. Nessuna password, nessun
// segreto nelle impostazioni. Il database la riconosce come utente coi ruoli
// `giri_lettura` (SELECT su giri.Esiti) e, dalla 0.68.0, `decisioni_app` (SELECT su
// decisioni.Decisioni e UPDATE delle sole colonne della risposta), niente altro.
//
// Impostazioni dell'app, senza segreti:
//   GIRI_ARCHIVIO   database | lista   (assente = lista, come prima della 0.67.0)
//   DATI_SQL_SERVER nome completo del server, es. «<server>.database.windows.net»
//   DATI_SQL_DB     nome del database
//
// Client SQL: `tedious` (Microsoft, solo JavaScript), versione esatta 20.4.4 in
// funzioni/package.json (decisione di Francesco, 13/12/2026; confermata il 16/12 dopo la
// lettura del pacchetto, installato senza script: funzioni/strumenti/AlberoTediousLetto.json
// e PacchettoFunzioni.ps1). Si carica alla prima
// richiesta; se non si carica, l'errore è «database non disponibile». Nei collaudi non
// serve: c'è il database finto (funzioni/collaudi/database-finto.js).
const AMBITO_DATABASE = 'https://database.windows.net/';
let tokenInCache = null;

export async function tokenDatabase(env = process.env, richiedi = fetch) {
  if (tokenInCache && tokenInCache.scade - Date.now() > 5 * 60 * 1000) return tokenInCache.valore;
  const indirizzo = `${env.IDENTITY_ENDPOINT}?resource=${encodeURIComponent(AMBITO_DATABASE)}&api-version=2019-08-01`;
  // Limite finito anche qui: senza, una richiesta appesa aspetterebbe fino allo scadere della funzione.
  const r = await richiedi(indirizzo, { headers: { 'X-IDENTITY-HEADER': env.IDENTITY_HEADER }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`token database: ${r.status}`);
  const dati = await r.json();
  tokenInCache = { valore: dati.access_token, scade: Number(dati.expires_on) * 1000 };
  return tokenInCache.valore;
}

const TIPI = { schema: 'NVarChar', tabella: 'NVarChar' };
// Dalla 0.68.0 (Decisioni): un parametro può dichiarare il suo tipo, { tipo, valore },
// solo fra questi. Un parametro scritto come valore semplice resta testo (NVarChar),
// com'era per i giri. Un tipo fuori elenco è un errore di chi chiama, prima di collegarsi.
// `VarBinary` (un Buffer) è delle foto delle segnalazioni (src/segnalazioni-database.js).
export const TIPI_AMMESSI = ['NVarChar', 'Int', 'TinyInt', 'Bit', 'Date', 'DateTime2', 'VarBinary'];
const tipizzato = v => Boolean(v) && typeof v === 'object' && !(v instanceof Date) && Object.prototype.hasOwnProperty.call(v, 'tipo');

// Restituisce `interroga(testo, parametri) -> { righe, righeToccate }` sul server e
// database dati. `righeToccate` è il numero di righe che un UPDATE o un INSERT ha
// toccato (dalla 0.68.0; per una SELECT è il numero di righe lette).
// `caricaClient` si può sostituire (prove); `token` dà il token d'accesso.
export function creaAccessoSql({
  server, database, token = () => tokenDatabase(), caricaClient = () => import('tedious'), scadenzaMs = 15000,
}) {
  if (!server || !database) {
    return async () => { throw Object.assign(new Error('DATI_SQL_SERVER o DATI_SQL_DB non impostati'), { configurazioneMancante: true }); };
  }
  return async function interroga(testo, parametri = {}) {
    for (const [nome, valore] of Object.entries(parametri)) {
      if (tipizzato(valore) && !TIPI_AMMESSI.includes(valore.tipo)) throw new Error(`tipo di parametro non ammesso: ${nome} ${valore.tipo}`);
    }
    const tedious = await caricaClient();
    const { Connection, Request, TYPES } = tedious.default || tedious;
    const accessToken = await token();
    return new Promise((risolvi, rifiuta) => {
      const righe = [];
      let conclusa = false;
      const conn = new Connection({
        server,
        authentication: { type: 'azure-active-directory-access-token', options: { token: accessToken } },
        options: {
          database, encrypt: true, port: 1433, connectTimeout: scadenzaMs, requestTimeout: scadenzaMs, rowCollectionOnRequestCompletion: false,
        },
      });
      const chiudi = (errore, esito) => { conclusa = true; try { conn.close(); } catch { /* già chiusa */ } if (errore) rifiuta(errore); else risolvi(esito); };
      // Senza ascoltatore un evento «error» della connessione fa cadere il processo della
      // funzione. Qui chiude la richiesta in corso come errore (che chi legge trasforma in
      // «dato non disponibile»); se la richiesta è già finita, lo registra e basta. Solo il
      // messaggio: mai la configurazione né il token.
      conn.on('error', errore => {
        const messaggio = (errore && errore.message) || String(errore);
        if (conclusa) { console.warn(`dati-sql: errore di connessione dopo la fine della richiesta: ${messaggio}`); return; }
        chiudi(errore instanceof Error ? errore : new Error(messaggio));
      });
      conn.on('connect', errore => {
        if (errore) return chiudi(errore);
        const richiesta = new Request(testo, (e, quante) => (e ? chiudi(e) : chiudi(null, { righe, righeToccate: Number.isInteger(quante) ? quante : null })));
        for (const [nome, valore] of Object.entries(parametri)) {
          if (tipizzato(valore)) richiesta.addParameter(nome, TYPES[valore.tipo], valore.valore === undefined ? null : valore.valore);
          else richiesta.addParameter(nome, TYPES[TIPI[nome] || 'NVarChar'], valore);
        }
        richiesta.on('row', colonne => {
          const riga = {};
          for (const c of colonne) riga[c.metadata.colName] = c.value;
          righe.push(riga);
        });
        return conn.execSql(richiesta);
      });
      conn.connect();
    });
  };
}
