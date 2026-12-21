// Il to do dalle segnalazioni, lato telefono (dalla 0.48.0, specifica 0.48.0 §2).
//
// Dalla 0.48.2 il to do è AUTOMATICO (decisione 1a di Francesco del
// 03/12/2026: «Quello deve essere automatico mica a vista»): nei passi di
// apertura, passaggio e riapertura non c'è nessun campo del to do; il to do si
// accoda sempre per chi tocca dopo il passo. Sui cantieri senza piano (SNU,
// TN1) o fuori elenco non si accoda, senza frasi.
// La scadenza: dalla 0.66.7 (decisione di Francesco del 15/12/2026, che
// sostituisce la scelta del 03/12/2026 «la data si mette nella scheda») la
// «Data prevista dell'intervento» del passo, se scelta, è la scadenza del to
// do che nasce con lui (apertura e passaggio, che hanno il campo); senza data
// il to do nasce senza scadenza, come prima. Si cambia ancora dalla scheda con
// «Cambia la data». Il dato è quello che il to do aveva già (`scadenza`,
// AAAAMMGG): niente colonne nuove, e il flusso del Cronoprogramma riceve la
// riga `Task` come sempre.
//
// Il to do è un elemento suo della coda (azione `todo`, vedi
// coda.js), mandato dopo il suo passo: le funzioni scrivono la riga `Task`
// (Pending), poi `TaskRif` sulla segnalazione; il task in Planner lo crea il
// flusso del Cronoprogramma. Va a chi tocca dopo il passo, con l'indirizzo
// della tabella unica (core/indirizzi.js); chi non ha indirizzo → Paolo, col
// nome nel titolo.
//
// Nella scheda: i to do letti con la storia (dalle righe `Task`, non una
// copia), l'Esito di una riga in Errore, e «Entro il» che si cambia con una
// richiesta diretta (MERGE del solo campo, controllato dalle funzioni).
import { scappaHtml } from '../../core/impostazioni.js';
import { assegnatarioDi, todoNonPrevisto } from '../../core/indirizzi.js';
import { NON_PERSONE } from '../../core/operatori.js';
import { etichettaCantiere } from '../../core/cantieri.js';
import { fetchConScadenza } from '../../core/coda-invio.js';
import { conFirma, rifiutoLettura } from '../../core/accesso.js';
import { nascondiTecnico } from '../../core/tecnico.js';
import { impostazioniSegnalazioni, normalizzaEndpoint } from './impostazioni.js';

export const AZIONE_TODO = 'todo';
export const AZIONE_SCADENZA = 'scadenza';

// `AAAA-MM-GG` del campo data → `AAAAMMGG`, oppure '' (vuoto) o null (non valida).
export function scadenzaDaCampo(valore) {
  const v = String(valore || '').trim();
  if (!v) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (d.getUTCFullYear() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return null;
  return `${m[1]}${m[2]}${m[3]}`;
}

// Oggi sul dispositivo, AAAAMMGG (ora locale: la scadenza è un giorno, non un istante).
export const oggiAaaammgg = (d = new Date()) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
export const campoDaScadenza = s => (/^\d{8}$/.test(String(s || '')) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : '');
export const scadenzaLeggibile = s => (/^\d{8}$/.test(String(s || '')) ? `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)}` : '');

// Il to do da mettere in coda col passo, o null (cantiere senza piano o fuori
// elenco, nessun destinatario). `destinatario` è chi tocca dopo il passo.
// `scadenza`: AAAAMMGG dalla data prevista del passo (dalla 0.66.7), o ''.
// Dalla 0.55.0 niente to do per un passo che tocca alla «Riunione» (regola 4 di
// Francesco del 06/12/2026): né per lei né a Paolo per conto suo. Le funzioni
// lo rifiutano comunque (`todo_non_previsto`, motivo `riunione`): qui non lo si
// accoda, così la scheda non promette un to do che non nascerà.
export function todoDelPasso(commessa, destinatario, scadenza = '') {
  if (!destinatario || todoNonPrevisto(commessa)) return null;
  if (NON_PERSONE.includes(destinatario)) return null;
  return { destinatario, scadenza: /^\d{8}$/.test(String(scadenza || '')) ? scadenza : '', ...assegnatarioDi(destinatario) };
}

// La scadenza del to do dalla data prevista del campo (AAAA-MM-GG): AAAAMMGG,
// o '' se la data non c'è o non è valida.
export const scadenzaDaDataPrevista = valore => scadenzaDaCampo(valore) || '';
// «entro il 22/12» della riga prima di premere (testo del Designer, 15/12/2026).
const entroIl = s => (/^\d{8}$/.test(String(s || '')) ? `entro il ${s.slice(6, 8)}/${s.slice(4, 6)}` : 'senza scadenza');

// Dalla 0.66.6 (Francesco, 15/12/2026: «rendere più chiaro quando e se parte il
// to do»): ciò che il passo farà, detto PRIMA di premere. Le stesse regole di
// `todoDelPasso` (il collaudo 81 le confronta su tutte le combinazioni).
// `azione`: apertura, passaggio, riapertura, chiusura. `toccaA`: chi ha la
// segnalazione adesso (il passaggio a chi ce l'ha già non crea un to do nuovo).
// `scadenza` (dalla 0.66.7): AAAAMMGG dalla data prevista, o ''.
export function previsioneTodo({ azione, commessa, destinatario, toccaA = '', scadenza = '' }) {
  if (azione === 'chiusura') return { nasce: false, caso: 'chiusura', frase: 'Se la chiudi, nessun to do.' };
  if (!commessa) return { nasce: false, caso: 'manca_cantiere', frase: 'Scegli il cantiere: dal cantiere dipende se nasce un to do.' };
  if (!destinatario) return { nasce: false, caso: 'manca_destinatario', frase: '' };
  if (NON_PERSONE.includes(destinatario)) {
    return { nasce: false, caso: 'riunione', frase: 'Nessun to do: tocca alla Riunione, che non ne riceve.' };
  }
  const motivo = todoNonPrevisto(commessa);
  if (motivo) {
    return {
      nasce: false,
      caso: motivo === 'commessa_senza_piano' ? 'senza_piano' : 'fuori_elenco',
      frase: motivo === 'commessa_senza_piano'
        ? `Nessun to do: ${etichettaCantiere(commessa) || commessa} non ha ancora un cronoprogramma.`
        : `Nessun to do: ${etichettaCantiere(commessa) || commessa} non è fra i cantieri con un cronoprogramma.`,
    };
  }
  if (azione === 'passaggio' && destinatario === toccaA) {
    return { nasce: false, caso: 'ripasso', frase: `Nessun to do nuovo: ce l'ha già ${destinatario}.` };
  }
  const { perConto: aNomeDi } = assegnatarioDi(destinatario);
  const quando = entroIl(scadenza);
  return aNomeDi
    ? { nasce: true, caso: 'per_conto', frase: `Nasce un to do a nome di ${destinatario}, ${quando}: lo riceve Paolo Sanzarello.` }
    : { nasce: true, caso: 'nasce', frase: `Nasce un to do per ${destinatario}, ${quando}.` };
}

// Dalla 0.66.7 (proposta 2A del Designer, 15/12/2026): il to do non ha più una
// riga sua in coda né fra i «Non accettati», né una frase a sé nella storia: è
// la seconda riga del suo passo, «To do per Operaio Due: in attesa di invio,
// parte con il passo.». Le frasi sono quelle di FRASI_STATO_TODO, con
// l'iniziale minuscola e il loro primo due punti diventato virgola (in una
// frase i due punti sono uno solo). `nome` è «te» quando il to do è tuo.
export function rigaTodoDelPasso(nome, frase) {
  const f = String(frase || '').replace(':', ',');
  return `To do per ${nome}: ${f.charAt(0).toLowerCase()}${f.slice(1)}`;
}

// Dopo il tocco, i momenti del to do con le loro parole: una fonte sola per la
// riga in coda, la scheda e la conferma. I primi tre sono del telefono; gli
// ultimi quattro dicono lo stato della riga `Task` letta dalla lista.
export const FRASI_STATO_TODO = {
  in_coda: 'In attesa di invio: parte con il passaggio.',
  invio: 'Invio in corso.',
  riprova: 'Non ancora inviato: riprova da sola.',
  inviato: 'Inviato: lo vedi creato qui alla prossima lettura.',
  inviato_senza_lettura: 'Inviato. Per vedere se è nato apri la scheda dove c\'è campo.',
  Pending: 'Creato, in arrivo in Planner.',
  Creato: 'Creato e in Planner.',
  Errore: 'Creato qui, ma non è arrivato in Planner.',
  Annullato: 'Annullato.',
};

// Lo stato della riga `Task` come si legge nella scheda. Lo stato del task in
// Planner non si copia nell'app: questo è lo stato della riga.
const STATI = {
  Pending: FRASI_STATO_TODO.Pending,
  Creato: FRASI_STATO_TODO.Creato,
  Errore: FRASI_STATO_TODO.Errore,
  Annullato: FRASI_STATO_TODO.Annullato,
};

// I to do di questo telefono che la storia non porta ancora: in coda, in invio,
// in errore, rifiutati, oppure inviati e non ancora letti dalla lista `Task`.
// `locali`: gli elementi `todo` della coda per questa segnalazione. `letti`: i
// to do della storia (null: lista non letta). `motivoRifiuto(esito)`: la frase
// del rifiuto definitivo, o ''.
export function todoDelTelefono(locali, letti, motivoRifiuto = () => '', attesaDelPasso = '') {
  const noti = new Set((letti || []).map(t => t.idTask).filter(Boolean));
  return locali.filter(p => !(p.idTask && noti.has(p.idTask))).map(p => {
    const rifiuto = p.stato === 'inviata' ? motivoRifiuto(p.esitoServer) : '';
    let momento = p.stato === 'inviata' ? (letti ? 'inviato' : 'inviato_senza_lettura') : p.stato === 'invio' ? 'invio' : p.stato === 'errore' && p.ultimoErrore && p.ultimoErrore !== attesaDelPasso ? 'riprova' : 'in_coda';
    if (rifiuto) momento = 'non_creato';
    return { p, momento, frase: rifiuto || FRASI_STATO_TODO[momento], errore: p.stato === 'errore' && p.ultimoErrore !== attesaDelPasso ? p.ultimoErrore || '' : '' };
  });
}

export function righeTodoTelefono(elementi) {
  return elementi.map(({ p, momento, frase, errore }) => `
      <li class="segn-todo-riga segn-todo-locale" data-momento="${scappaHtml(momento)}">
        <strong>${dicituraTodo(p)}</strong> · ${scappaHtml(frase)}
        ${errore ? `<br><span class="tenue">${scappaHtml(errore)}</span>` : ''}
      </li>`).join('');
}

const nomeDa = indirizzo => String(indirizzo || '').split('@')[0].split('.')
  .map(p => (p ? p[0].toUpperCase() + p.slice(1) : p)).join(' ');

// Il titolo scritto dalle funzioni finisce con «— per Nome» quando il to do va
// a qualcun altro per conto di chi non ha un indirizzo (funzioni/src/todo.js,
// titoloTodo). Nella scheda lo si dice in chiaro accanto al destinatario.
const PER_CONTO = /\s—\sper\s(.+)$/;
export const perConto = titolo => (String(titolo || '').match(PER_CONTO) || [])[1] || '';
export const senzaPerConto = titolo => String(titolo || '').replace(PER_CONTO, '');

// I to do della scheda. `todo` è quello della storia (null: non letti).
export function righeTodo(todo, puoCambiare) {
  return todo.map(t => {
    const modificabile = puoCambiare && (t.stato === 'Pending' || t.stato === 'Creato');
    return `
      <li class="segn-todo-riga" data-id-task="${scappaHtml(t.idTask)}" data-stato="${scappaHtml(t.stato)}">
        <strong>To do per ${scappaHtml(nomeDa(t.assegnatario))}</strong>${perConto(t.titolo) ? ` per conto di ${scappaHtml(perConto(t.titolo))}, che non ha un indirizzo di posta` : ''} · ${scappaHtml(STATI[t.stato] || t.stato || 'stato non letto')}
        <br><span class="tenue">${scappaHtml(senzaPerConto(t.titolo))}</span>
        <br><span>Entro il: <span class="segn-todo-data">${t.scadenza ? scappaHtml(scadenzaLeggibile(t.scadenza)) : 'nessuna data'}</span></span>
        ${t.stato === 'Errore' ? `<p class="avviso avviso-attenzione segn-todo-esito">${scappaHtml(t.esito || 'Il flusso non ha scritto il perché.')} Avvisa Francesco Lando, ufficio: il to do non è in Planner.</p>` : ''}
        ${modificabile ? `
        <div class="segn-todo-entro">
          <input type="date" aria-label="Nuova data di Entro il" value="${scappaHtml(campoDaScadenza(t.scadenza))}" data-entro>
          <button class="btn btn-secondario btn-piccolo" type="button" data-cambia-entro>Cambia la data</button>
        </div>
        <p class="tenue segn-todo-cambio" aria-live="polite"></p>` : ''}
      </li>`;
  }).join('');
}

// Le frasi del cambio di scadenza, una per caso.
export const FRASI_SCADENZA = {
  ok: 'Data cambiata.',
  invariata: 'La data era già questa.',
  vuota: 'Scegli la nuova data.',
  // Dalla 0.62.0 (prova a occhi nuovi, rilievo 46): una data già passata non si
  // accetta più in silenzio.
  passata: 'La data è già passata: scegli oggi o un giorno dopo.',
  non_valida: 'La data non è valida.',
  senza_rete: 'Senza rete la data non si cambia: riprova dove c\'è campo.',
  scadenza_cambiata: 'Qualcuno ha cambiato la data nel frattempo: riapri la scheda per vedere quella nuova.',
  task_non_modificabile: 'Questo to do è chiuso o in errore: non si cambia da qui.',
  task_sconosciuto: 'Questo to do non si trova: riapri la scheda.',
  operatore_non_ammesso: 'La data la cambia chi può aprire le segnalazioni.',
  token_non_valido: 'Cambio non autorizzato: chiedi a Francesco.',
  server_vecchio: 'La data non si cambia ancora da qui: riprova nei prossimi giorni.',
  errore_server: 'La data non è cambiata. Riprova tra poco.',
};

// Cambia «Entro il» di una riga: una richiesta diretta, non in coda (la data
// di prima va controllata adesso, non fra un'ora). Torna { caso, frase }.
export async function cambiaScadenza({ idTask, operatore, scadenzaPrima, scadenza }) {
  const i = impostazioniSegnalazioni();
  if (!scadenza) return { caso: 'vuota', frase: FRASI_SCADENZA.vuota };
  if (/^\d{8}$/.test(scadenza) && scadenza < oggiAaaammgg()) return { caso: 'passata', frase: FRASI_SCADENZA.passata };
  if (!navigator.onLine) return { caso: 'senza_rete', frase: FRASI_SCADENZA.senza_rete };
  let risposta;
  try {
    risposta = await fetchConScadenza(normalizzaEndpoint(i.endpoint), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(await conFirma({ token: i.token, azione: AZIONE_SCADENZA, idTask, operatore, scadenzaPrima, scadenza }, 'segnalazioni')),
    }, 30000);
  } catch {
    return { caso: 'senza_rete', frase: FRASI_SCADENZA.senza_rete };
  }
  let corpo = null;
  try { corpo = await risposta.json(); } catch { corpo = null; }
  const esito = corpo && corpo.esito;
  if (risposta.ok && esito === 'ok') return corpo.invariata ? { caso: 'invariata', frase: FRASI_SCADENZA.invariata } : { caso: 'ok', frase: FRASI_SCADENZA.ok };
  // Un rifiuto dell'identità (dalla 0.57.0) arriva anche con HTTP 401: prima del codice di accesso.
  const identita = rifiutoLettura(esito);
  if (identita) return { caso: esito, frase: identita }; // senza «(HTTP …)» dalla 0.59.0
  if (risposta.status === 401) return { caso: 'token_non_valido', frase: FRASI_SCADENZA.token_non_valido };
  // Le funzioni di prima della 0.48.0 non conoscono `scadenza`: la prendono per
  // un passo senza i suoi campi.
  if (esito === 'payload_incompleto' && corpo.campo !== 'scadenza' && corpo.campo !== 'scadenzaPrima' && corpo.campo !== 'idTask') {
    return { caso: 'server_vecchio', frase: FRASI_SCADENZA.server_vecchio };
  }
  if (FRASI_SCADENZA[esito]) return { caso: esito, frase: FRASI_SCADENZA[esito] };
  // C19: il codice tecnico nel title e in console, non a video (core/tecnico.js).
  return { caso: 'errore_server', frase: nascondiTecnico(FRASI_SCADENZA.errore_server, `HTTP ${risposta.status}${esito ? `, ${esito}` : ''}`) };
}

// Per la riga della coda: «To do per Nome · cantiere».
export function dicituraTodo(p) {
  return `To do per ${scappaHtml(p.destinatario || nomeDa(p.assegnatario))} · ${scappaHtml(etichettaCantiere(p.commessa) || p.commessa || '')}`;
}
