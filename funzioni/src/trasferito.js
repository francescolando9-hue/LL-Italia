// Il trasferimento delle funzioni su un'altra app (dalla 0.70.0, disegno
// «Funzioni su Flex» §4).
//
// Quando le funzioni passano a un'app nuova, l'app vecchia riceve
// l'impostazione TRASFERITO_A con l'indirizzo base nuovo (`https://<app
// nuova>/api/`). Da quel momento OGNI funzione registrata risponde SUBITO
// `410 { esito: 'trasferito', funzioni: <indirizzo> }`, prima di leggere la
// richiesta, le liste, il database o le tabelle: il telefono aggiornato
// (core/ripresa.js) riscrive da solo l'indirizzo salvato e ripete la chiamata
// verso l'app nuova. La chiave delle funzioni la controlla Azure prima di
// arrivare qui (tranne `accesso-invito`, anonima): un estraneo con la chiave
// sbagliata non vede l'indirizzo nuovo. Il ritorno indietro è la stessa
// impostazione sull'app nuova, verso la vecchia.
//
// Senza l'impostazione tutto resta com'era. Un valore presente ma non valido
// (non https, host che non finisce in `.azurewebsites.net`, percorso che non
// finisce in `/api/`) si ignora, e lo dice il log a ogni chiamata, senza il
// valore: meglio funzioni che lavorano che telefoni mandati altrove.
//
// Si usa così, una volta sola, in src/index.js, prima di ogni `app.http`:
//   conTrasferimento(app);
// Avvolge `app.http`, così ogni handler registrato dopo passa da qui.

export const IMPOSTAZIONE_TRASFERITO = 'TRASFERITO_A';
const AVVOLTO = Symbol.for('llitalia.trasferito');

// L'indirizzo base nuovo normalizzato (`https://<host>/api/`), o null se il
// valore non è accettabile.
export function indirizzoTrasferito(valore) {
  const testo = String(valore === undefined || valore === null ? '' : valore).trim();
  if (!testo) return null;
  let u;
  try {
    u = new URL(testo);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || u.port) return null;
  const host = u.hostname.toLowerCase();
  if (!host.endsWith('.azurewebsites.net') || host.length <= '.azurewebsites.net'.length) return null;
  if (!/^\/api\/?$/.test(u.pathname)) return null;
  return `https://${host}/api/`;
}

function avvisa(contesto, testo) {
  if (contesto && typeof contesto.warn === 'function') contesto.warn(testo);
  else console.warn(testo);
}

// Avvolge `app.http`: ogni handler registrato dopo risponde 410 quando
// TRASFERITO_A è valida. `ambiente` è `process.env` (si legge a ogni
// chiamata); i collaudi ne passano uno loro.
export function conTrasferimento(app, { ambiente = process.env } = {}) {
  if (app.http[AVVOLTO]) return app;
  const registra = app.http.bind(app);
  const avvolta = (nome, opzioni) => {
    const handler = opzioni && opzioni.handler;
    if (typeof handler !== 'function') return registra(nome, opzioni);
    return registra(nome, {
      ...opzioni,
      handler: async (richiesta, contesto) => {
        const valore = ambiente[IMPOSTAZIONE_TRASFERITO];
        if (valore) {
          const funzioni = indirizzoTrasferito(valore);
          if (funzioni) {
            return { status: 410, jsonBody: { esito: 'trasferito', funzioni }, headers: { 'Cache-Control': 'no-store' } };
          }
          avvisa(contesto, `${nome}: ${IMPOSTAZIONE_TRASFERITO} non valida (serve https, host che finisce in .azurewebsites.net, percorso /api/): ignorata`);
        }
        return handler(richiesta, contesto);
      },
    });
  };
  avvolta[AVVOLTO] = true;
  app.http = avvolta;
  return app;
}
