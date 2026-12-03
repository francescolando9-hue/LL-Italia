// Notifiche dell'app a chi viene assegnata una segnalazione (dalla 0.48.0,
// specifica 0.48.0 §3; decisione di Francesco del 03/12/2026, punto 2a).
//
// Si notifica chi DIVENTA «a chi tocca» (apertura, passaggio, riapertura),
// purché non sia chi ha fatto il passo. Testo: cantiere e titolo, «Tocca a te»;
// il tocco apre la scheda.
//
// Regola che non si piega: **l'invio non blocca mai il passo.** Qualunque
// guasto (chiavi mancanti, tabella che non risponde, servizio push in errore o
// lento) finisce nel registro delle funzioni, e il passo risponde come se le
// notifiche non ci fossero. C'è un tetto di tempo per tutto l'invio.
//
// Questo file non sa niente di Azure: riceve le iscrizioni (src/tabelle.js in
// esercizio, la memoria nei collaudi), le chiavi e il modo di inviare.
import { chiaviNonValide, inviaPush as inviaPushVero, endpointPushAmmesso } from './webpush.js';

export const TETTO_NOTIFICHE_MS = 5000;
// Le iscrizioni che il servizio push dà per scadute: si tolgono.
export const STATI_SCADUTA = [404, 410];
const ID_DISPOSITIVO = /^[A-Za-z0-9-]{8,64}$/;
const CHIAVE_B64URL = /^[A-Za-z0-9_-]{16,200}$/;

const risposta = (stato, corpo) => ({ stato, corpo });

// Chi diventa «a chi tocca» con questo passo, o '' se nessuno di nuovo.
export function destinatarioDi(d) {
  const operatore = String(d.operatore || '');
  let chi = '';
  if (d.azione === 'apertura' || d.azione === 'riapertura') chi = String(d.passaA || '') || operatore;
  else if (d.azione === 'passaggio') chi = String(d.passaA || '');
  return chi && chi !== operatore ? chi : '';
}

export function creaNotifiche({
  iscrizioni, chiavi, registra = () => {}, inviaPush = inviaPushVero, endpointAmmesso = endpointPushAmmesso, tetto = TETTO_NOTIFICHE_MS,
}) {
  const guasto = chiaviNonValide(chiavi);
  const attive = () => !guasto && Boolean(iscrizioni);

  // Manda a tutti i telefoni iscritti di `nome`. Restituisce i conti, per il
  // registro e per i collaudi; non lancia mai.
  async function avvisa(nome, messaggio) {
    const conti = { iscritti: 0, mandate: 0, tolte: 0, fallite: 0 };
    if (!attive()) {
      registra('notifica', new Error(guasto || 'memoria delle iscrizioni non disponibile'));
      return conti;
    }
    const lavoro = (async () => {
      const elenco = await iscrizioni.elenca(nome);
      conti.iscritti = elenco.length;
      const testo = JSON.stringify(messaggio);
      await Promise.all(elenco.map(async i => {
        if (!endpointAmmesso(i.endpoint)) {
          conti.fallite += 1;
          registra('notifica', new Error(`servizio push non ammesso: ${new URL(i.endpoint).host}`));
          return;
        }
        try {
          const stato = await inviaPush(i, testo, chiavi, { tetto });
          if (stato >= 200 && stato < 300) conti.mandate += 1;
          else if (STATI_SCADUTA.includes(stato)) {
            conti.tolte += 1;
            await iscrizioni.togli(nome, i.idDispositivo);
          } else {
            conti.fallite += 1;
            registra('notifica', new Error(`servizio push ${stato}`));
          }
        } catch (e) {
          conti.fallite += 1;
          registra('notifica', e);
        }
      }));
    })();
    let timer;
    const scadenza = new Promise(ok => { timer = setTimeout(() => ok('scaduto'), tetto + 1000); });
    try {
      if (await Promise.race([lavoro.then(() => 'fatto'), scadenza]) === 'scaduto') {
        registra('notifica', new Error(`invio oltre ${tetto + 1000} ms: lasciato andare`));
      }
    } catch (e) {
      registra('notifica', e);
    } finally {
      clearTimeout(timer);
    }
    return conti;
  }

  // Le richieste dell'app, dalla funzione dell'elenco: `{ notifiche: 'chiave' |
  // 'iscrivi' | 'togli', … }`. `modalita: 'notifiche'` dice all'app che il
  // server le conosce (le funzioni di prima rispondono con l'elenco).
  async function richiesta(d) {
    const base = { modalita: 'notifiche' };
    if (!attive()) return risposta(200, { ...base, esito: 'notifiche_non_attive' });
    if (d.notifiche === 'chiave') return risposta(200, { ...base, esito: 'ok', chiave: chiavi.pubblica });
    const nome = String(d.operatore || '');
    if (!nome || !iscrizioni.chiaveValida(nome)) return risposta(400, { ...base, esito: 'payload_incompleto', campo: 'operatore' });
    if (!ID_DISPOSITIVO.test(String(d.idDispositivo || ''))) return risposta(400, { ...base, esito: 'payload_incompleto', campo: 'idDispositivo' });
    if (d.notifiche === 'togli') {
      try {
        await iscrizioni.togli(nome, d.idDispositivo);
      } catch (e) {
        registra('notifiche_togli', e);
        return risposta(500, { ...base, esito: 'errore_iscrizioni' });
      }
      return risposta(200, { ...base, esito: 'ok', tolta: true });
    }
    if (d.notifiche !== 'iscrivi') return risposta(400, { ...base, esito: 'payload_incompleto', campo: 'notifiche' });
    const i = d.iscrizione;
    if (!i || !endpointAmmesso(i.endpoint) || !i.keys || !CHIAVE_B64URL.test(String(i.keys.p256dh || '')) || !CHIAVE_B64URL.test(String(i.keys.auth || ''))) {
      return risposta(400, { ...base, esito: 'payload_incompleto', campo: 'iscrizione' });
    }
    try {
      await iscrizioni.salva(nome, d.idDispositivo, { endpoint: String(i.endpoint), keys: { p256dh: i.keys.p256dh, auth: i.keys.auth } });
    } catch (e) {
      registra('notifiche_iscrivi', e);
      return risposta(500, { ...base, esito: 'errore_iscrizioni' });
    }
    return risposta(200, { ...base, esito: 'ok', iscritto: nome });
  }

  return { attive, avvisa, richiesta };
}
