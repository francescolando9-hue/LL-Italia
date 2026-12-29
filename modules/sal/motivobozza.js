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

// --- A SAL pronto: cosa guardare prima di mandarlo ---------------------------------------------------
// Lo stesso campo, dopo la bozza (contratto del giro, `Format-MotivoProntoSal` e le note del generatore):
//   SAL n. N pronto il GG/MM alle hh:mm.[ Da guardare: voce; voce.]
//   Correzioni arrivate dopo il SAL già pronto: non applicate. Ci pensa l'ufficio.[ …]   (in testa, una volta)
//   Richiesta di bozza arrivata dopo il SAL già pronto: niente da rifare.[ Da guardare: …]
// Le voci cominciano dopo «Da guardare: », si dividono su «; » (dentro una voce il giro non lo scrive) e vanno
// fino in fondo al campo, col punto finale. I conteggi scritti prima hanno «già emesso»: si riconoscono tutte e due.
export const NOTA_CORREZIONI = 'Correzioni arrivate dopo il SAL già pronto: non applicate. Ci pensa l\'ufficio.';
const NOTE_CORREZIONI = [NOTA_CORREZIONI, NOTA_CORREZIONI.replace('già pronto', 'già emesso')];
const DA_GUARDARE = 'Da guardare: ';
// Frasi riconosciute che non chiedono niente a chi invia: la prima la dice già il PDF.
const DA_NON_MOSTRARE = /^(?:SAL n\. [0-9]+ pronto il [0-9]{2}\/[0-9]{2} alle [0-9]{2}:[0-9]{2}\.|Richiesta di bozza arrivata dopo il SAL già pronto: niente da rifare\.)/;

/**
 * { correzioni (c'è la nota, riconosciuta solo all'inizio del campo), voci, altro }.
 * `altro` è il testo che non si riconosce: si mostra com'è, mai nascosto.
 */
export function leggiDaGuardare(motivoStato) {
  let resto = String(motivoStato || '').trim();
  let correzioni = false;
  let nota;
  while ((nota = NOTE_CORREZIONI.find(n => resto.startsWith(n)))) {
    correzioni = true;
    resto = resto.slice(nota.length).trim();
  }
  let voci = [];
  const i = resto.indexOf(DA_GUARDARE);
  if (i >= 0) {
    voci = resto.slice(i + DA_GUARDARE.length).replace(/\.$/, '').split('; ').map(v => v.trim()).filter(Boolean);
    resto = resto.slice(0, i).trim();
  }
  let m;
  while ((m = DA_NON_MOSTRARE.exec(resto))) resto = resto.slice(m[0].length).trim();
  return { correzioni, voci, altro: resto };
}
export const haDaGuardare = l => l.correzioni || l.voci.length > 0 || Boolean(l.altro);

// La voce che aggiunge l'app (29/12/2026): il conteggio agganciato e il SAL emesso hanno due numeri, e sono diversi.
// Il numero del conteggio (`NumeroSal`) è il nostro, non quello del fornitore: il giro lo calcola quando controlla il
// conteggio e il generatore lo riscrive a bozza pronta (area SAL, 29/12/2026). Se è diverso, di solito nel frattempo è
// uscito un altro SAL. Se ne manca uno non si dice niente. Va in testa, così è fra le tre a vista; se il giro l'ha già
// scritta con queste stesse parole non si ripete (con parole diverse l'app non la riconosce).
export function conNumeroDiverso(letto, delConteggio, delEmesso) {
  if (!Number.isFinite(delConteggio) || !Number.isFinite(delEmesso) || delConteggio === delEmesso) return letto;
  const voce = `al controllo era il SAL n. ${delConteggio}, adesso è il SAL n. ${delEmesso}`;
  if (letto.voci.some(v => v.toLowerCase() === voce.toLowerCase())) return letto;
  return { ...letto, voci: [voce, ...letto.voci] };
}

// Quante sono le cose da guardare: «e altre N voci: le ha l'ufficio» (il giro, quando le voci non ci stanno tutte) vale
// N, ogni altra voce vale 1 (Designer, 28/12/2026). Il giro non scrive mai «e altre 1 voci».
const ALTRE_VOCI = /^e altre ([0-9]+) voci: le ha l'ufficio$/;
export const contaVoci = voci => voci.reduce((n, v) => n + Number(ALTRE_VOCI.exec(v)?.[1] ?? 1), 0);
