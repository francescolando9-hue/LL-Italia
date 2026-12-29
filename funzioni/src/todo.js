// Il to do dalle segnalazioni (dalla 0.48.0, specifica 0.48.0 §2).
//
// Il contratto è la risposta del Cronoprogramma del 02/12/2026 alle 17:57 (la
// lista `Task` è sua): le funzioni scrivono una riga con `Stato = Pending` e
// `IdTaskPlanner` vuoto, e il flusso `TaskListaAPlanner` crea il task in
// Planner. Decisioni di Francesco del 02/12/2026 alle 18:25: le righe nate da
// una segnalazione entrano senza la sua conferma riga per riga (1), e il task
// di chi non ha un indirizzo va a Paolo col nome nel titolo (2).
//
// Il to do è un elemento suo della coda del telefono (azione `todo`), mandato
// DOPO il suo passo, come le foto: un guasto qui non ferma il passo, e un nuovo
// tentativo non raddoppia niente, perché:
//   - `IdTask` dipende solo dalla segnalazione e dalla posizione del passo
//     nella storia (stabile fra i tentativi), e la colonna è a valori unici;
//   - si scrive PRIMA la riga `Task`, POI `TaskRif` sulla segnalazione, e solo
//     se la riga non c'è già fra i suoi valori.
//
// Schema della lista `Task` riscontrato il 03/12/2026 (Graph, sola lettura):
// `IdTask` testo obbligatorio a valori unici; `Commessa` e `Assegnatario`
// scelte; `Scadenza` testo di 8; `Stato` Pending/Creato/Errore/Annullato.

export const AZIONE_TODO = 'todo';
export const AZIONE_SCADENZA = 'scadenza';
// Le scelte di `Task.Commessa` meno `Gruppo` (mai per una segnalazione) e meno
// quelle senza un piano in Planner (risposta del Cronoprogramma, §2).
export const COMMESSE_CON_PIANO = ['BRU', 'MAR', 'MNG', 'SNZ2.1', 'SNZ2.2'];
export const COMMESSE_SENZA_PIANO = ['SNU', 'TN1'];
// Le scelte di `Task.Assegnatario` (riscontro del 03/12/2026), senza `N/D`: un
// to do deve arrivare a qualcuno. La tabella persona → indirizzo è nell'app
// (core/indirizzi.js); il collaudo todo.test.js controlla che ogni indirizzo
// della tabella stia qui.
export const INDIRIZZI_TASK = [
  'alessio.ferrara@llitalia.com', 'contabilita@llitalia.com', 'domenico.caminiti@llitalia.com',
  'francesco.lando@llitalia.com', 'giovanni.lippolis@llitalia.com', 'maurizio.lando@llitalia.com',
  'paolo.sanzarello@llitalia.com', 'segreteria@llitalia.com',
];
// I passi che possono avere un to do, e quindi un numero: l'apertura è -01.
// La riapertura dal 03/12/2026 (decisione di Francesco sul ritorno 0.48.0:
// «il to do si passa e si evolve»): to do nuovo, quello di prima non si riapre.
export const PASSI_CON_TODO = ['apertura', 'passaggio', 'riapertura'];
// Chi non è una persona e non riceve il to do (dalla 0.55.0, regola 4 di
// Francesco del 06/12/2026: «non nasce il to do automatico»): né per lei né a
// Paolo per conto suo. È l'eccezione scritta alla regola del to do, che resta
// una. Stesso elenco di `NON_PERSONE` in core/operatori.js: il collaudo
// riunione.test.js li confronta. Il numero del passo resta occupato: il to do del
// passo dopo non lo riusa, così `IdTask` non cambia fra un tentativo e l'altro.
export const SENZA_TODO = ['Riunione'];

// Chi tocca dopo un passo della storia: chi riceve, o — per apertura e
// riapertura senza passaggio — chi lo ha fatto.
export function destinatarioDelPasso(i) {
  const passa = String((i && i.PassaA) || '');
  if (i && i.Azione === 'passaggio') return passa;
  return passa || String((i && i.Operatore) || '');
}
// Chi può cambiare la scadenza dall'app: chi può aprire una segnalazione.
const STATI_MODIFICABILI = ['Pending', 'Creato'];

const ID_VALIDO = /^[A-Za-z0-9-]{8,64}$/;
const ID_TASK_SEGNALAZIONE = /^Segnalazione[A-Za-z0-9]{8}\d{12}-\d{2}$/;

const risposta = (stato, corpo) => ({ stato, corpo });
const testo = (v, massimo = 4000) => (typeof v === 'string' ? v.slice(0, massimo) : '');

// `AAAAMMGG` di un giorno che esiste, oppure ''. Un altro valore è un errore.
export function scadenzaValida(v) {
  if (v === '' || v === undefined || v === null) return '';
  const s = String(v);
  if (!/^\d{8}$/.test(s)) return null;
  const a = Number(s.slice(0, 4));
  const m = Number(s.slice(4, 6));
  const g = Number(s.slice(6, 8));
  const data = new Date(Date.UTC(a, m - 1, g));
  if (a < 2020 || a > 2100 || data.getUTCMonth() !== m - 1 || data.getUTCDate() !== g) return null;
  return s;
}

// `Segnalazione` + prime 8 lettere o cifre dell'id + data-ora della
// segnalazione (12 cifre, ora del telefono, cioè italiana) + `-NN`.
export function idTaskDi(idSegnalazione, apertaIl, numero) {
  const otto = String(idSegnalazione || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 8);
  const quando = String(apertaIl || '').replace(/\D/g, '').slice(0, 12);
  if (otto.length !== 8 || quando.length !== 12 || !(numero >= 1 && numero <= 99)) return '';
  return `Segnalazione${otto}${quando}-${String(numero).padStart(2, '0')}`;
}

export function commessaDelTodo(commessa) {
  if (COMMESSE_CON_PIANO.includes(commessa)) return '';
  return COMMESSE_SENZA_PIANO.includes(commessa) ? 'commessa_senza_piano' : 'commessa_fuori_elenco';
}

function luogoDi(s) {
  return [s.Commessa, s.Unita ? `alloggio ${s.Unita}` : (s.ParteComune || '')].filter(Boolean).join(' · ');
}

// Il titolo della riga: quello della segnalazione (o l'inizio del testo, per
// una aperta da una 0.45.0) e, quando il task va a Paolo per conto di chi non
// ha un indirizzo, «— per Nome».
export function titoloTodo(s, perConto) {
  const base = String(s.Titolo || '').trim()
    || (String(s.Testo || '').trim().length > 40 ? `${String(s.Testo).trim().slice(0, 40)}…` : String(s.Testo || '').trim())
    || 'Segnalazione';
  return `${base}${perConto ? ` — per ${perConto}` : ''}`.slice(0, 255);
}

export function payloadTodoIncompleto(d) {
  if (!ID_VALIDO.test(String(d.idClient || ''))) return 'idClient';
  if (!ID_VALIDO.test(String(d.idSegnalazione || ''))) return 'idSegnalazione';
  if (!ID_VALIDO.test(String(d.idPasso || ''))) return 'idPasso';
  if (!testo(d.operatore)) return 'operatore';
  if (!INDIRIZZI_TASK.includes(d.assegnatario)) return 'assegnatario';
  if (d.perConto !== undefined && typeof d.perConto !== 'string') return 'perConto';
  if (scadenzaValida(d.scadenza) === null) return 'scadenza';
  return '';
}

export async function riceviTodo(d, archivio, registra = () => {}) {
  const manca = payloadTodoIncompleto(d);
  if (manca) return risposta(400, { esito: 'payload_incompleto', campo: manca });
  // Un to do «per conto della Riunione» non si scrive, nemmeno a Paolo: lo si
  // sa già dalla richiesta, senza leggere niente.
  if (SENZA_TODO.includes(testo(d.perConto, 60).trim())) return risposta(200, { esito: 'todo_non_previsto', motivo: 'riunione' });
  let seg;
  let storia;
  try {
    seg = await archivio.cercaSegnalazione(d.idSegnalazione);
    if (seg) storia = await archivio.storia(d.idSegnalazione);
  } catch (e) {
    registra('lettura_todo', e);
    return risposta(500, { esito: 'errore_lettura' });
  }
  if (!seg) return risposta(409, { esito: 'segnalazione_sconosciuta' });
  const fuori = commessaDelTodo(seg.Commessa);
  if (fuori) return risposta(200, { esito: 'todo_non_previsto', motivo: fuori, commessa: seg.Commessa || '' });
  const passi = (storia || []).filter(i => PASSI_CON_TODO.includes(i.Azione));
  const posizione = passi.findIndex(i => i.IdClient === d.idPasso);
  // Il passo non è ancora arrivato: il telefono riprova (come una foto).
  if (posizione < 0) return risposta(409, { esito: 'passo_non_arrivato' });
  // E dalla storia: il passo è arrivato e tocca alla Riunione, qualunque cosa
  // dica la richiesta (un'app che la manda col solo indirizzo di Paolo).
  if (SENZA_TODO.includes(destinatarioDelPasso(passi[posizione]))) {
    return risposta(200, { esito: 'todo_non_previsto', motivo: 'riunione', commessa: seg.Commessa || '' });
  }
  const idTask = idTaskDi(seg.IdSegnalazione, seg.ApertaIl, posizione + 1);
  if (!idTask) return risposta(200, { esito: 'todo_non_previsto', motivo: 'segnalazione_senza_data', commessa: seg.Commessa || '' });
  const scadenza = scadenzaValida(d.scadenza);
  const perConto = testo(d.perConto, 60).trim();

  // 1. La riga. Se c'è già (un tentativo prima l'ha scritta) non si riscrive.
  let riga;
  let nuova = false;
  try {
    riga = await archivio.cercaTask(idTask);
  } catch (e) {
    registra('lettura_task', e);
    return risposta(500, { esito: 'errore_lettura_task' });
  }
  const campi = {
    Title: titoloTodo(seg, perConto),
    IdTask: idTask,
    Commessa: seg.Commessa,
    Descrizione: `${luogoDi(seg)}\n\n${testo(seg.Testo)}`.trim(),
    Assegnatario: d.assegnatario,
    ...(scadenza ? { Scadenza: scadenza } : {}),
    Origine: `Segnalazione ${idTask.slice(-15, -3)}`,
    Stato: 'Pending',
  };
  // Un archivio che sa scrivere task e legame in un colpo solo (il database, quando
  // anche i task ci saranno) lo fa da sé: rimandato due volte dà la stessa riga.
  if (typeof archivio.registraTask === 'function') {
    try {
      const r = await archivio.registraTask(campi, { id: seg.ID, idSegnalazione: seg.IdSegnalazione });
      return risposta(200, { esito: 'ok', idTask, id: Number(r.ID), nuova: Boolean(r.nuova) });
    } catch (e) {
      registra('scrittura_task', e);
      return risposta(500, { esito: 'errore_scrittura_task' });
    }
  }
  if (!riga) {
    try {
      const id = await archivio.creaTask(campi);
      riga = { ID: id, IdTask: idTask };
      nuova = true;
    } catch (e) {
      // Due tentativi insieme: la lista rifiuta il doppione dell'IdTask. Se la
      // riga adesso c'è, è quella giusta.
      try {
        riga = await archivio.cercaTask(idTask);
      } catch {
        riga = null;
      }
      if (!riga) {
        registra('scrittura_task', e);
        return risposta(500, { esito: 'errore_scrittura_task' });
      }
    }
  }

  // 2. Poi `TaskRif`, solo il campo, con i valori di prima più questo.
  try {
    const prima = await archivio.taskRifDi(seg.ID);
    if (!prima.includes(Number(riga.ID))) await archivio.collegaTask(seg.ID, [...prima, Number(riga.ID)]);
  } catch (e) {
    registra('scrittura_taskrif', e);
    return risposta(500, { esito: 'errore_scrittura_taskrif', idTask });
  }
  return risposta(200, { esito: 'ok', idTask, id: Number(riga.ID), nuova });
}

// La scadenza cambiata nell'app: MERGE del solo `Scadenza`, controllando lo
// stato della riga, il valore di prima e l'etag (risposta del Cronoprogramma
// §5). Lo stato del task non si copia nell'app.
export async function cambiaScadenza(d, archivio, { possono = [], registra = () => {} } = {}) {
  if (!ID_TASK_SEGNALAZIONE.test(String(d.idTask || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idTask' });
  if (!possono.includes(d.operatore)) return risposta(403, { esito: 'operatore_non_ammesso' });
  const prima = scadenzaValida(d.scadenzaPrima);
  if (prima === null) return risposta(400, { esito: 'payload_incompleto', campo: 'scadenzaPrima' });
  const nuova = scadenzaValida(d.scadenza);
  // Togliere la data dall'app non la toglierebbe in Planner (§6.7 del
  // Cronoprogramma): non si offre.
  if (!nuova) return risposta(400, { esito: 'payload_incompleto', campo: 'scadenza' });
  let riga;
  try {
    riga = await archivio.cercaTask(d.idTask);
  } catch (e) {
    registra('lettura_task', e);
    return risposta(500, { esito: 'errore_lettura_task' });
  }
  if (!riga) return risposta(404, { esito: 'task_sconosciuto' });
  if (!STATI_MODIFICABILI.includes(riga.Stato)) return risposta(409, { esito: 'task_non_modificabile', stato: riga.Stato || '' });
  if ((riga.Scadenza || '') !== prima) return risposta(409, { esito: 'scadenza_cambiata', attuale: riga.Scadenza || '' });
  if (nuova === prima) return risposta(200, { esito: 'ok', idTask: d.idTask, scadenza: nuova, invariata: true });
  try {
    await archivio.aggiornaScadenza(riga.ID, nuova, riga.etag);
  } catch (e) {
    // 412: l'etag non è più quello letto, qualcuno ha cambiato la riga.
    if (e && e.stato === 412) return risposta(409, { esito: 'scadenza_cambiata', attuale: '' });
    registra('scrittura_scadenza', e);
    return risposta(500, { esito: 'errore_scrittura_task' });
  }
  return risposta(200, { esito: 'ok', idTask: d.idTask, scadenza: nuova });
}

// I to do di una segnalazione per la scheda: letti dalle righe `Task` per
// `TaskRif`. Non è una copia: si leggono a ogni apertura della scheda.
export async function todoDellaSegnalazione(idSegnalazione, archivio, registra = () => {}) {
  if (typeof archivio.taskDellaSegnalazione !== 'function') return null;
  try {
    const righe = await archivio.taskDellaSegnalazione(idSegnalazione);
    return righe
      .filter(r => String(r.IdTask || '').startsWith('Segnalazione'))
      .sort((a, b) => String(a.IdTask).localeCompare(String(b.IdTask)))
      .map(r => ({
        idTask: r.IdTask || '', stato: r.Stato || '', scadenza: r.Scadenza || '', esito: r.Esito || '',
        assegnatario: r.Assegnatario || '', titolo: r.Title || '',
      }));
  } catch (e) {
    registra('lettura_todo_scheda', e);
    return null;
  }
}
