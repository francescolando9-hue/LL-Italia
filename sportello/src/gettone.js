// Il gettone di firma d'accesso (Shared Access Signature) per il relay. Sta in un
// file a parte, senza dipendenze, perché il collaudo delle funzioni lo confronta
// con la sua copia (funzioni/src/sportello.js).
import crypto from 'node:crypto';

// `uri` è l'indirizzo della connessione.
export function creaGettone({ uri, regola, chiave, ora = () => Date.now(), durataS = 3600 }) {
  const se = Math.floor(ora() / 1000) + durataS;
  const sr = encodeURIComponent(uri);
  const sig = crypto.createHmac('sha256', chiave).update(`${sr}\n${se}`).digest('base64');
  return `SharedAccessSignature sr=${sr}&sig=${encodeURIComponent(sig)}&se=${se}&skn=${encodeURIComponent(regola)}`;
}

