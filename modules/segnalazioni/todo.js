// Il to do dalle segnalazioni, lato telefono (dalla 0.48.0, specifica 0.48.0 §2).
//
// Dalla 0.48.2 il to do è AUTOMATICO (decisione 1a di Francesco del
// 03/12/2026: «Quello deve essere automatico mica a vista»): nei passi di
// apertura, passaggio e riapertura non c'è nessun campo; il to do si accoda
// sempre, senza scadenza, per chi tocca dopo il passo. Sui cantieri senza
// piano (SNU, TN1) o fuori elenco non si accoda, senza frasi. La data si mette
// nella scheda con «Cambia la data».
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
// Sempre senza scadenza: la data si mette nella scheda.
// Dalla 0.55.0 niente to do per un passo che tocca alla «Riunione» (regola 4 di
// Francesco del 06/12/2026): né per lei né a Paolo per conto suo. Le funzioni
// lo rifiutano comunque (`todo_non_previsto`, motivo `riunione`): qui non lo si
// accoda, così la scheda non promette un to do che non nascerà.
export function todoDelPasso(commessa, destinatario) {
  if (!destinatario || todoNonPrevisto(commessa)) return null;
  if (NON_PERSONE.includes(destinatario)) return null;
  return { destinatario, scadenza: '', ...assegnatarioDi(destinatario) };
}

// Lo stato della riga `Task` come si legge nella scheda. Lo stato del task in
// Planner non si copia nell'app: questo è lo stato della riga.
const STATI = {
  // Dalla 0.62.0 (prova, rilievo 45) «in preparazione» dice che cosa aspetta.
  Pending: 'in preparazione, non ancora in Planner',
  Creato: 'in Planner',
  Errore: 'non creato in Planner',
  Annullato: 'annullato',
};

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
        ${t.stato === 'Errore' ? `<p class="avviso avviso-attenzione segn-todo-esito">${scappaHtml(t.esito || 'Il flusso non ha scritto il perché.')}</p>` : ''}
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
