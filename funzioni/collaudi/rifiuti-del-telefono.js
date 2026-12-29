// Gli esiti che il telefono prende per definitivi, letti da
// modules/segnalazioni/invio.js così com'è (non si può importare: usa il browser).
import { readFileSync } from 'node:fs';

const INVIO = readFileSync(new URL('../../modules/segnalazioni/invio.js', import.meta.url), 'utf8');
function chiavi(nome) {
  const dopo = INVIO.replace(/\r\n/g, '\n').split(`export const ${nome} = {`)[1];
  if (!dopo) throw new Error(`${nome} non trovato in invio.js`);
  return [...dopo.split('\n};')[0].matchAll(/^ {2}(\w+):/gm)].map(x => x[1]);
}
export const RIFIUTI_DEFINITIVI = chiavi('RIFIUTI_DEFINITIVI');
export const RIFIUTI_IDENTITA = chiavi('RIFIUTI_IDENTITA');
