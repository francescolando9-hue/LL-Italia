// Il motivo che il giro scrive in `ConteggiSal.MotivoStato` quando la bozza del SAL non parte (0.72.1).
//
// IL CONTRATTO STA SOLO QUI. Il giro (GeneratoreGiroSal, ramo `rinvio-richieste`, commit 7cc3c54) scrive la frase;
// l'app la legge senza altre colonne, quindi la distingue dalle parole. L'espressione è la stessa, carattere per
// carattere, del §2 di `Documentazione/GeneratoreSalCorrezioni.md` del giro (ritorno del SAL del 19/12/2026 21:23):
// chi la cambia da una parte la cambia dall'altra, e il collaudo `funzioni/collaudi/passi-sal.test.js` la prova.
//
//   Bozza ferma: [motivo]. Correggi la riga N.        (N in sole cifre)
//   Bozza ferma: [motivo]. Correggi le righe indicate.
//   Bozza ferma: [motivo]. Ripristina la riga N.
//   Bozza ferma: [motivo]. Ci pensa l'ufficio.
//   Bozza da rifare: [motivo]. In coda dal GG/MM alle hh:mm.
//
// Una frase fuori contratto non si interpreta: si mostra com'è, senza pulsante di correzione. Nessuna regola qui
// dipende da una colonna: se un giorno arriva `StatoBozza` (con l'ok di Francesco) basta cambiare `statoBozza`.
export const CONTRATTO_MOTIVO = /^(?:Bozza ferma: [^.]+\. (?:Correggi la riga [0-9]+\.|Correggi le righe indicate\.|Ripristina la riga [0-9]+\.|Ci pensa l'ufficio\.)|Bozza da rifare: [^.]+\. In coda dal [0-9]{2}\/[0-9]{2} alle [0-9]{2}:[0-9]{2}\.)$/;

// Il motivo di `divisione_non_torna` come lo scrive il giro, con la riga: solo allora la riga N ha «Dividi».
const MOTIVO_DIVISIONE = /^Bozza ferma: le parti non fanno la quantità della riga\. Correggi la riga [0-9]+\.$/;

// I cinque tipi di frase. `fuori`: frase che non rispetta il contratto.
export const STATI_BOZZA = {
  correggi: 'correggi', // ferma, si corregge nell'app (una riga o più righe)
  ripristina: 'ripristina', // ferma, si ripristina una riga
  ufficio: 'ufficio', // ferma, non dipende da chi approva
  coda: 'coda', // da rifare, il giro l'ha già in coda
  fuori: 'fuori', // fuori contratto
};

/**
 * Legge il motivo del passo 3. Torna null se il motivo è vuoto; altrimenti
 * { stato, frase, riga (numero o null), quando (solo «In coda dal …») }.
 * La frase è quella del giro, tolti gli spazi ai bordi.
 */
export function statoBozza(motivoStato) {
  const frase = String(motivoStato || '').trim();
  if (!frase) return null;
  if (!CONTRATTO_MOTIVO.test(frase)) return { stato: STATI_BOZZA.fuori, frase, riga: null };
  let m = /Correggi la riga ([0-9]+)\.$/.exec(frase);
  // «Dividi» solo se le parti non fanno la quantità della riga (`divisione_non_torna`): il motivo sta nella frase (Designer, 20/12/2026).
  if (m) return { stato: STATI_BOZZA.correggi, frase, riga: Number(m[1]), dividi: MOTIVO_DIVISIONE.test(frase) };
  if (/Correggi le righe indicate\.$/.test(frase)) return { stato: STATI_BOZZA.correggi, frase, riga: null };
  m = /Ripristina la riga ([0-9]+)\.$/.exec(frase);
  if (m) return { stato: STATI_BOZZA.ripristina, frase, riga: Number(m[1]) };
  if (/Ci pensa l'ufficio\.$/.test(frase)) return { stato: STATI_BOZZA.ufficio, frase, riga: null };
  m = /In coda (dal [0-9]{2}\/[0-9]{2} alle [0-9]{2}:[0-9]{2})\.$/.exec(frase);
  return { stato: STATI_BOZZA.coda, frase, riga: null, quando: m ? m[1] : '' };
}

// La bozza è ferma (si deve fare qualcosa, o toccherà all'ufficio): tutto tranne «da rifare, in coda».
export const bozzaFerma = s => Boolean(s) && s.stato !== STATI_BOZZA.coda;
