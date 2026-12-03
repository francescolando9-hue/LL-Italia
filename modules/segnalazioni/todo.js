// Il to do dalle segnalazioni, lato telefono (dalla 0.48.0, specifica 0.48.0 §2).
//
// All'apertura e al passaggio «Crea il to do» (acceso di default) ed «Entro il»
// (facoltativo). Il to do è un elemento suo della coda (azione `todo`, vedi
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
import { etichettaCantiere } from '../../core/cantieri.js';
import { fetchConScadenza } from '../../core/coda-invio.js';
import { impostazioniSegnalazioni, normalizzaEndpoint } from './impostazioni.js';

export const AZIONE_TODO = 'todo';
export const AZIONE_SCADENZA = 'scadenza';

// Perché un cantiere non ha il to do: una frase per caso.
export const FRASI_NON_PREVISTO = {
  commessa_senza_piano: 'Il to do non si crea per questo cantiere: non ha un piano in Planner.',
  commessa_fuori_elenco: 'Il to do non si crea per questo cantiere: non è fra quelli della lista dei task.',
  segnalazione_senza_data: 'Il to do non si è creato: la segnalazione non ha ancora la sua data sul server.',
};

export function fraseNonPrevisto(commessa) {
  const caso = todoNonPrevisto(commessa);
  return caso ? FRASI_NON_PREVISTO[caso] : '';
}
// I campi del modulo: «Crea il to do» ed «Entro il». Per un cantiere senza
// piano, la frase al posto dei campi.
export function campiTodo(prefisso, commessa) {
  const non = commessa ? fraseNonPrevisto(commessa) : '';
  return `
    <div class="campo segn-todo" id="${prefisso}todo">
      ${non ? `<p class="tenue" id="${prefisso}todo-no" data-caso="${scappaHtml(todoNonPrevisto(commessa))}">${scappaHtml(non)}</p>` : `
      <label class="segn-todo-scelta" for="${prefisso}crea-todo"><input id="${prefisso}crea-todo" type="checkbox" checked> Crea il to do</label>
      <div class="segn-todo-entro">
        <label for="${prefisso}entro">Entro il <span class="tenue">(facoltativo)</span></label>
        <input id="${prefisso}entro" type="date">
      </div>
      <p class="aiuto tenue" id="${prefisso}todo-aiuto">Arriva in Planner a chi tocca.</p>`}
    </div>`;
}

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

export const campoDaScadenza = s => (/^\d{8}$/.test(String(s || '')) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : '');
export const scadenzaLeggibile = s => (/^\d{8}$/.test(String(s || '')) ? `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)}` : '');

// Il to do da mettere in coda col passo, o null. `destinatario` è chi tocca
// dopo il passo; `prefisso` quello dei campi nella pagina. Un errore (data non
// valida) torna come { errore }.
export function todoDalModulo(el, prefisso, commessa, destinatario) {
  const scelta = el.querySelector(`#${prefisso}crea-todo`);
  if (!scelta || !scelta.checked || !destinatario || todoNonPrevisto(commessa)) return null;
  const scadenza = scadenzaDaCampo(el.querySelector(`#${prefisso}entro`).value);
  if (scadenza === null) return { errore: 'La data di «Entro il» non è valida.' };
  return { destinatario, scadenza, ...assegnatarioDi(destinatario) };
}

// Lo stato della riga `Task` come si legge nella scheda. Lo stato del task in
// Planner non si copia nell'app: questo è lo stato della riga.
const STATI = {
  Pending: 'in arrivo in Planner',
  Creato: 'in Planner',
  Errore: 'non creato in Planner',
  Annullato: 'annullato',
};

const nomeDa = indirizzo => String(indirizzo || '').split('@')[0].split('.')
  .map(p => (p ? p[0].toUpperCase() + p.slice(1) : p)).join(' ');

// I to do della scheda. `todo` è quello della storia (null: non letti).
export function righeTodo(todo, puoCambiare) {
  return todo.map(t => {
    const modificabile = puoCambiare && (t.stato === 'Pending' || t.stato === 'Creato');
    return `
      <li class="segn-todo-riga" data-id-task="${scappaHtml(t.idTask)}" data-stato="${scappaHtml(t.stato)}">
        <strong>To do per ${scappaHtml(nomeDa(t.assegnatario))}</strong> · ${scappaHtml(STATI[t.stato] || t.stato || 'stato non letto')}
        <br><span class="tenue">${scappaHtml(t.titolo || '')}</span>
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
  non_valida: 'La data non è valida.',
  senza_rete: 'Senza rete la data non si cambia: riprova dove c\'è campo.',
  scadenza_cambiata: 'Qualcuno ha cambiato la data nel frattempo: riapri la scheda per vedere quella nuova.',
  task_non_modificabile: 'Il to do non si può più cambiare da qui (è chiuso o in errore).',
  task_sconosciuto: 'Il server non trova questo to do: riapri la scheda.',
  operatore_non_ammesso: 'La data la cambia chi può aprire le segnalazioni.',
  token_non_valido: 'Il server ha rifiutato il cambio (codice di accesso): chiedi a Francesco.',
  server_vecchio: 'Il server non è ancora aggiornato per cambiare la data: riprova nei prossimi giorni.',
  errore_server: 'Il server non è riuscito a cambiare la data: riprova più tardi.',
};

// Cambia «Entro il» di una riga: una richiesta diretta, non in coda (la data
// di prima va controllata adesso, non fra un'ora). Torna { caso, frase }.
export async function cambiaScadenza({ idTask, operatore, scadenzaPrima, scadenza }) {
  const i = impostazioniSegnalazioni();
  if (!scadenza) return { caso: 'vuota', frase: FRASI_SCADENZA.vuota };
  if (!navigator.onLine) return { caso: 'senza_rete', frase: FRASI_SCADENZA.senza_rete };
  let risposta;
  try {
    risposta = await fetchConScadenza(normalizzaEndpoint(i.endpoint), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: i.token, azione: AZIONE_SCADENZA, idTask, operatore, scadenzaPrima, scadenza }),
    }, 30000);
  } catch {
    return { caso: 'senza_rete', frase: FRASI_SCADENZA.senza_rete };
  }
  let corpo = null;
  try { corpo = await risposta.json(); } catch { corpo = null; }
  const esito = corpo && corpo.esito;
  if (risposta.ok && esito === 'ok') return corpo.invariata ? { caso: 'invariata', frase: FRASI_SCADENZA.invariata } : { caso: 'ok', frase: FRASI_SCADENZA.ok };
  if (risposta.status === 401) return { caso: 'token_non_valido', frase: FRASI_SCADENZA.token_non_valido };
  // Le funzioni di prima della 0.48.0 non conoscono `scadenza`: la prendono per
  // un passo senza i suoi campi.
  if (esito === 'payload_incompleto' && corpo.campo !== 'scadenza' && corpo.campo !== 'scadenzaPrima' && corpo.campo !== 'idTask') {
    return { caso: 'server_vecchio', frase: FRASI_SCADENZA.server_vecchio };
  }
  if (FRASI_SCADENZA[esito]) return { caso: esito, frase: FRASI_SCADENZA[esito] };
  return { caso: 'errore_server', frase: `${FRASI_SCADENZA.errore_server} (HTTP ${risposta.status}${esito ? `, ${esito}` : ''})` };
}

// Per la riga della coda: «To do per Nome · cantiere».
export function dicituraTodo(p) {
  return `To do per ${scappaHtml(p.destinatario || nomeDa(p.assegnatario))} · ${scappaHtml(etichettaCantiere(p.commessa) || p.commessa || '')}`;
}
