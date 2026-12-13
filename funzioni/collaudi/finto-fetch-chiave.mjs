// Il fetch finto per il collaudo di strumenti/imposta-chiave-invito.js: si
// carica con `node --import` e sostituisce la prova sulle funzioni vere.
// FINTO_FETCH_ESITO: l'esito che rispondono le funzioni finte (di solito
// `token_non_valido`, cioè chiave accettata); 'rete' = fetch che fallisce
// con un messaggio che contiene l'indirizzo, come Node.
globalThis.fetch = async url => {
  const esito = process.env.FINTO_FETCH_ESITO || 'token_non_valido';
  if (esito === 'rete') throw new TypeError(`fetch failed: ${url}`);
  return new Response(JSON.stringify({ esito }), { status: 401, headers: { 'Content-Type': 'application/json' } });
};
