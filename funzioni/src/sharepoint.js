// L'archivio vero: le due liste del sito Cantieri LL, via REST di SharePoint.
//
// L'identità è quella della Function App (identità gestita dal sistema), a cui
// è concesso «write» SOLO sul sito Cantieri LL (Sites.Selected), come
// all'archiviatore delle foto. Nessun segreto nel codice né nelle impostazioni:
// il token lo dà la piattaforma, all'indirizzo che mette in IDENTITY_ENDPOINT.
//
// Si usa il REST di SharePoint e non Graph perché Graph non sa gestire gli
// allegati degli elementi di una lista, e le foto stanno lì.
//
// Impostazioni dell'app (le scrive lo script iniziale):
//   SITO_URL            https://<tenant>.sharepoint.com/sites/<sito>
//   LISTA_SEGNALAZIONI  Segnalazioni
//   LISTA_INTERVENTI    SegnalazioniInterventi
// Dalla 0.46.0, facoltative (il valore predefinito è il nome vero):
//   LISTA_FOTO          FotoCantiere     (raccolta delle foto, stesso sito)
//   LISTA_BOLLE         BolleInArrivo    (raccolta delle bolle, stesso sito,
//                                         del Magazzino: qui SOLO lettura)
// Dalla 0.48.0, facoltativa:
//   LISTA_TASK          Task             (lista del Cronoprogramma, stesso sito:
//                                         righe nuove `Pending`, MERGE della sola
//                                         `Scadenza`; sulle segnalazioni il solo
//                                         `TaskRif`)

const CAMPI_SEGNALAZIONE = [
  'ID', 'IdSegnalazione', 'IdClient', 'Commessa', 'Ambito', 'Piano', 'Unita', 'ParteComune', 'Testo',
  'ApertaDa', 'ApertaIl', 'Stato', 'ToccaA', 'UltimoIntervento', 'UltimoOperatore', 'UltimaNota',
  'ChiusaDa', 'ChiusaIl', 'NumeroFoto', 'Modified',
];
// La colonna `Titolo` (dalla 0.46.0) la crea Francesco: finché non c'è, non si
// chiede nel `$select`, che con una colonna inesistente fallirebbe tutto
// l'elenco (400). Se c'è lo si sa leggendo i campi della lista, una volta ogni
// dieci minuti.
// Dalla 0.63.0 anche `DataPrevista` (data, solo data), stessa regola.
const COLONNE_FACOLTATIVE = ['Titolo', 'DataPrevista'];
const RILETTURA_COLONNE_MS = 10 * 60 * 1000;
// Lo storico degli invii (dalla 0.46.0): le colonne delle due raccolte, come
// le scrivono i due flow. `Created` è l'arrivo in raccolta.
// Dalla 0.47.0 le bolle non chiedono più `IdBolla`, `Pagina` e `Pagine`: in
// `BolleInArrivo` non esistono, e la lettura rispondeva 500 (riscontro del
// 02/12/2026). Ogni campo chiesto qui deve stare nell'elenco dei campi veri di
// collaudi/campi-veri.test.js, che diventa rosso altrimenti.
const CAMPI_STORICO = {
  foto: ['IdClient', 'Commessa', 'Fase', 'Piano', 'Unita', 'Prospetto', 'Scala', 'Operatore', 'DataScatto',
    'Progressivo', 'Genere', 'Nota', 'Created'],
  bolle: ['IdClient', 'Commessa', 'Fase', 'Operatore', 'DataScatto', 'Progressivo', 'Created'],
};
// «Ultime foto del cantiere» (dalla 0.47.0): le colonne che servono alla riga,
// e quelle che servono a trovare il file. Tutte nell'elenco dei campi veri di
// collaudi/campi-veri.test.js.
const CAMPI_FOTO_CANTIERE = ['ID', 'IdClient', 'Commessa', 'Fase', 'Piano', 'Unita', 'Prospetto', 'Scala', 'Operatore',
  'DataScatto', 'Genere', 'Tipo', 'Created'];
// La dimensione del file non è una colonna della raccolta: si legge da
// `File/Length` con `$expand=File` (arriva come stringa). `File_x0020_Size`
// sul sito risponde 400 (riscontro del 02/12/2026 dopo il rilascio).
const CAMPI_FILE_FOTO = ['IdClient', 'Commessa', 'Genere', 'FileRef', 'File/Length'];
// Dalla 0.44.0 la storia restituisce anche IdClient (c'era già fra i campi
// letti) e, per le righe `foto`, l'idPasso che sta in Testo: nessun campo nuovo.
// La lista `Task` (dalla 0.48.0): le colonne che servono al to do e alla
// scheda. Riscontro dello schema del 03/12/2026 (Graph, sola lettura), anche
// nell'elenco dei campi veri di collaudi/campi-veri.test.js.
const CAMPI_TASK = ['ID', 'Title', 'IdTask', 'Commessa', 'Assegnatario', 'Scadenza', 'Stato', 'Esito'];
// Una ricerca a più valori letta col REST: `[35, 36]` in `nometadata`, o
// `{ results: [...] }` in `verbose`.
function idDiRicerca(valori) {
  const elenco = Array.isArray(valori) ? valori : (valori && Array.isArray(valori.results) ? valori.results : []);
  return elenco.map(Number).filter(Number.isFinite);
}
const CAMPI_INTERVENTO = ['ID', 'IdSegnalazione', 'IdClient', 'Azione', 'Operatore', 'PassaA', 'Testo', 'DataIntervento', 'NumeroFoto'];

let tokenInCache = null;

export async function tokenSharePoint(sito) {
  if (tokenInCache && tokenInCache.scade - Date.now() > 5 * 60 * 1000) return tokenInCache.valore;
  const risorsa = new URL(sito).origin;
  const indirizzo = `${process.env.IDENTITY_ENDPOINT}?resource=${encodeURIComponent(risorsa)}&api-version=2019-08-01`;
  const r = await fetch(indirizzo, { headers: { 'X-IDENTITY-HEADER': process.env.IDENTITY_HEADER } });
  if (!r.ok) throw new Error(`token: ${r.status}`);
  const dati = await r.json();
  tokenInCache = { valore: dati.access_token, scade: Number(dati.expires_on) * 1000 };
  return tokenInCache.valore;
}

export function creaArchivioSharePoint(env = process.env) {
  const sito = String(env.SITO_URL || '').replace(/\/+$/, '');
  if (!sito) throw new Error('SITO_URL non impostato');
  const listaS = env.LISTA_SEGNALAZIONI || 'Segnalazioni';
  const listaI = env.LISTA_INTERVENTI || 'SegnalazioniInterventi';
  const listaT = env.LISTA_TASK || 'Task';
  const lista = nome => `${sito}/_api/web/lists/getbytitle('${encodeURIComponent(nome)}')`;

  async function chiama(indirizzo, { metodo = 'GET', corpo, intestazioni = {}, binario = false } = {}) {
    const token = await tokenSharePoint(sito);
    const r = await fetch(indirizzo, {
      method: metodo,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json;odata=nometadata',
        ...(corpo !== undefined && !binario ? { 'Content-Type': 'application/json;odata=nometadata' } : {}),
        ...intestazioni,
      },
      body: corpo === undefined ? undefined : (binario ? corpo : JSON.stringify(corpo)),
    });
    if (!r.ok) {
      // Lo stato viaggia con l'errore: il cambio di scadenza distingue il 412
      // (etag cambiato) dagli altri guasti.
      const e = new Error(`SharePoint ${metodo} ${r.status}`);
      e.stato = r.status;
      throw e;
    }
    const testo = await r.text();
    return testo ? JSON.parse(testo) : null;
  }

  async function tutte(indirizzo, massimo = Infinity) {
    const righe = [];
    let prossimo = indirizzo;
    while (prossimo && righe.length < massimo) {
      const pagina = await chiama(prossimo);
      righe.push(...(pagina.value || []));
      prossimo = pagina['odata.nextLink'] || null;
    }
    return righe.slice(0, massimo);
  }

  // Un file in binario (dalla 0.47.0: le foto per le miniature e la foto
  // intera). `null` se SharePoint dice che non c'è (404): l'allegato è sparito.
  async function scarica(indirizzo) {
    const token = await tokenSharePoint(sito);
    const r = await fetch(indirizzo, { headers: { Authorization: `Bearer ${token}` } });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`SharePoint GET ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  }
  // Un nome dentro un apice OData: l'apice si raddoppia, il resto si codifica.
  const tralApici = testo => encodeURIComponent(String(testo).replace(/'/g, "''"));
  const raccoltaFoto = () => env.LISTA_FOTO || 'FotoCantiere';

  // Gli identificativi arrivano già controllati da regole.js (lettere, cifre,
  // trattini): nel filtro non può entrare un apice.
  const filtro = (campo, valore) => `$filter=${campo} eq '${valore}'`;
  const scegli = campi => `$select=${campi.join(',')}`;

  let colonne = null;
  async function colonnePresenti() {
    if (colonne && Date.now() - colonne.lette < RILETTURA_COLONNE_MS) return colonne.nomi;
    const filtroNomi = COLONNE_FACOLTATIVE.map(n => `InternalName eq '${n}'`).join(' or ');
    const r = await chiama(`${lista(listaS)}/fields?$select=InternalName&$filter=${filtroNomi}`);
    colonne = { lette: Date.now(), nomi: new Set((r.value || []).map(c => c.InternalName)) };
    return colonne.nomi;
  }
  const campiSegnalazione = async () => [...CAMPI_SEGNALAZIONE, ...(await colonnePresenti())];

  return {
    async colonnaPresente(nome) {
      return (await colonnePresenti()).has(nome);
    },
    // Gli invii di un dispositivo arrivati dal giorno `dal`, dalla raccolta
    // delle bolle o delle foto. `idDispositivo` arriva già controllato da
    // regole.js (lettere, cifre, trattini). Il filtro su `IdDispositivo` non
    // è indicizzato: oltre le 5.000 righe SharePoint rifiuta la lettura, e le
    // regole la trasformano in un errore che l'app dice.
    async storicoInvii(tipo, idDispositivo, dal) {
      const nome = tipo === 'bolle' ? (env.LISTA_BOLLE || 'BolleInArrivo') : (env.LISTA_FOTO || 'FotoCantiere');
      const quando = dal.toISOString().slice(0, 19) + 'Z';
      return tutte(`${lista(nome)}/items?${scegli(CAMPI_STORICO[tipo])}`
        + `&$filter=(IdDispositivo eq '${idDispositivo}') and (Created ge datetime'${quando}')&$orderby=Created desc&$top=500`);
    },
    // --- Foto (dalla 0.47.0), tutto in sola lettura ---------------------------
    // Il file di un allegato della segnalazione, o null se non c'è più.
    async scaricaAllegato(id, nome) {
      return scarica(`${lista(listaS)}/items(${Number(id)})/AttachmentFiles('${tralApici(nome)}')/$value`);
    },
    // Le righe di FotoCantiere di una commessa arrivate dal giorno `dal`, dalla
    // più recente, al massimo `massimo` (lo decide regole.js). `commessa` arriva
    // già controllata da regole.js (lettere, cifre e punto). Il primo confronto
    // è su `Created`: con una raccolta oltre le 5.000 righe SharePoint vuole un
    // indice su `Created` (che i 7 giorni restringono sotto la soglia) e uno su
    // `Commessa`; senza, rifiuta la lettura e l'app dice «errore del server».
    async fotoCantiere(commessa, dal, massimo = Infinity) {
      const quando = dal.toISOString().slice(0, 19) + 'Z';
      return tutte(`${lista(raccoltaFoto())}/items?${scegli(CAMPI_FOTO_CANTIERE)}`
        + `&$filter=(Created ge datetime'${quando}') and (Commessa eq '${commessa}')&$orderby=Created desc&$top=500`,
      massimo);
    },
    // Dove sta il file di una foto di cantiere: la riga con FileRef e
    // dimensione, o null. `idClient` è indicizzata in FotoCantiere.
    async fileFotoCantiere(commessa, idClient) {
      const r = await chiama(`${lista(raccoltaFoto())}/items?${scegli(CAMPI_FILE_FOTO)}&$expand=File`
        + `&$filter=(IdClient eq '${idClient}') and (Commessa eq '${commessa}')&$top=1`);
      return (r.value || [])[0] || null;
    },
    // Le foto di cantiere con questi identificativi, di qualunque giorno e commessa: una
    // riga per foto trovata, nessuna per quelle che nella raccolta non ci sono. Venti per
    // lettura, perché l'indirizzo resti corto; il filtro è sulla sola colonna indicizzata.
    async fotoCantierePerId(ids) {
      const gruppi = [];
      for (let i = 0; i < ids.length; i += 20) gruppi.push(ids.slice(i, i + 20));
      const lette = await Promise.all(gruppi.map(g => chiama(`${lista(raccoltaFoto())}/items?${scegli([...CAMPI_FOTO_CANTIERE, 'FileRef', 'File/Length'])}&$expand=File`
        + `&$filter=${g.map(id => `(IdClient eq '${id}')`).join(' or ')}&$top=${g.length * 2}`)));
      return lette.flatMap(r => r.value || []);
    },
    async scaricaFile(fileRef) {
      const percorso = String(fileRef).split('/').map(p => encodeURIComponent(p.replace(/'/g, "''"))).join('/');
      return scarica(`${sito}/_api/web/GetFileByServerRelativeUrl('${percorso}')/$value`);
    },
    async cercaIntervento(idClient) {
      const r = await chiama(`${lista(listaI)}/items?${scegli(['ID'])}&${filtro('IdClient', idClient)}&$top=1`);
      return (r.value || [])[0] || null;
    },
    // Dalla 0.48.1 anche le colonne facoltative (`Titolo`): il to do prende il
    // suo titolo da qui, e senza `Titolo` ripiegava sul testo (riscontro del
    // rilascio 0.48.0, 03/12/2026).
    async cercaSegnalazione(idSegnalazione) {
      const r = await chiama(`${lista(listaS)}/items?${scegli(await campiSegnalazione())}&${filtro('IdSegnalazione', idSegnalazione)}&$top=1`);
      return (r.value || [])[0] || null;
    },
    async creaSegnalazione(campi) {
      const r = await chiama(`${lista(listaS)}/items`, { metodo: 'POST', corpo: campi });
      return r.ID || r.Id;
    },
    async aggiornaSegnalazione(id, campi) {
      await chiama(`${lista(listaS)}/items(${Number(id)})`, {
        metodo: 'POST', corpo: campi, intestazioni: { 'X-HTTP-Method': 'MERGE', 'IF-MATCH': '*' },
      });
    },
    async fotoPresenti(id) {
      const r = await chiama(`${lista(listaS)}/items(${Number(id)})/AttachmentFiles`);
      return (r.value || []).map(a => a.FileName);
    },
    async aggiungiFoto(id, nome, byte) {
      await chiama(`${lista(listaS)}/items(${Number(id)})/AttachmentFiles/add(FileName='${encodeURIComponent(nome)}')`, {
        metodo: 'POST', corpo: byte, binario: true,
      });
    },
    async creaIntervento(campi) {
      await chiama(`${lista(listaI)}/items`, { metodo: 'POST', corpo: campi });
    },
    async elenco(dal) {
      const quando = dal.toISOString().slice(0, 19) + 'Z';
      return tutte(`${lista(listaS)}/items?${scegli(await campiSegnalazione())}`
        + `&$filter=(Stato eq 'Aperta') or (Modified ge datetime'${quando}')&$orderby=ID desc&$top=500`);
    },
    async storia(idSegnalazione) {
      return tutte(`${lista(listaI)}/items?${scegli(CAMPI_INTERVENTO)}&${filtro('IdSegnalazione', idSegnalazione)}&$orderby=ID asc&$top=500`);
    },
    // --- To do (dalla 0.48.0): la lista `Task` del Cronoprogramma, stesso sito ---
    // La riga per `IdTask` (indicizzata, a valori unici), con l'etag per il
    // MERGE della scadenza: `odata.etag` arriva con `minimalmetadata`.
    // `idTask` arriva già controllato da todo.js (lettere, cifre, trattino).
    async cercaTask(idTask) {
      const r = await chiama(`${lista(listaT)}/items?${scegli(CAMPI_TASK)}&${filtro('IdTask', idTask)}&$top=1`, {
        intestazioni: { Accept: 'application/json;odata=minimalmetadata' },
      });
      const riga = (r.value || [])[0];
      return riga ? { ...riga, etag: riga['odata.etag'] || '*' } : null;
    },
    async creaTask(campi) {
      const r = await chiama(`${lista(listaT)}/items`, { metodo: 'POST', corpo: campi });
      return r.ID || r.Id;
    },
    // Gli id delle righe `Task` collegate a una segnalazione (ricerca a più
    // valori: `TaskRifId` è l'elenco degli id).
    async taskRifDi(id) {
      const r = await chiama(`${lista(listaS)}/items(${Number(id)})?${scegli(['ID', 'TaskRifId'])}`);
      return idDiRicerca(r && r.TaskRifId);
    },
    // MERGE del solo `TaskRif`, con tutti i valori (quelli di prima più il nuovo).
    async collegaTask(id, ids) {
      await chiama(`${lista(listaS)}/items(${Number(id)})`, {
        metodo: 'POST', corpo: { TaskRifId: ids.map(Number) }, intestazioni: { 'X-HTTP-Method': 'MERGE', 'IF-MATCH': '*' },
      });
    },
    // MERGE del solo `Scadenza`, con l'etag letto: se la riga è cambiata, 412.
    async aggiornaScadenza(id, scadenza, etag) {
      await chiama(`${lista(listaT)}/items(${Number(id)})`, {
        metodo: 'POST', corpo: { Scadenza: String(scadenza) }, intestazioni: { 'X-HTTP-Method': 'MERGE', 'IF-MATCH': etag || '*' },
      });
    },
    // Le righe `Task` di una segnalazione, per la scheda.
    async taskDellaSegnalazione(idSegnalazione) {
      const s = await chiama(`${lista(listaS)}/items?${scegli(['ID', 'TaskRifId'])}&${filtro('IdSegnalazione', idSegnalazione)}&$top=1`);
      const riga = (s.value || [])[0];
      const ids = idDiRicerca(riga && riga.TaskRifId).slice(0, 20);
      if (ids.length === 0) return [];
      const r = await chiama(`${lista(listaT)}/items?${scegli(CAMPI_TASK)}&$filter=${ids.map(i => `(ID eq ${i})`).join(' or ')}&$top=20`);
      return r.value || [];
    },
  };
}
