// Memoria persistente (dalla 0.46.0, decisione 1a di Francesco del 02/12/2026).
//
// Senza la richiesta il browser tiene i dati dell'app «finché c'è posto»: può
// svuotarli da sé quando il telefono è pieno, e con loro le code, lo storico
// delle bolle e l'identità del dispositivo. `navigator.storage.persist()` gli
// chiede di non farlo. Non protegge da chi cancella apposta i dati del sito
// (il caso di Paolo del 01/12/2026): quello lo copre lo storico riletto dal
// server, finché il telefono ha il suo identificativo.
//
// L'app chiede una volta all'avvio e non insiste: se il browser dice di no si
// va avanti, senza avvisi. L'esito si legge in Informazioni, «Dati protetti».

let esito = null;

// Chiede la memoria persistente. `vero` se il browser la concede (o l'aveva già
// concessa), `falso` se dice di no, se non sa farlo o se la richiesta fallisce.
export function chiediMemoriaPersistente() {
  if (!esito) {
    esito = (async () => {
      const memoria = navigator.storage;
      if (!memoria || typeof memoria.persist !== 'function') return false;
      try {
        if (typeof memoria.persisted === 'function' && await memoria.persisted()) return true;
        return Boolean(await memoria.persist());
      } catch {
        return false;
      }
    })();
  }
  return esito;
}

// L'esito per Informazioni. Rilegge `persisted()`, che dice lo stato di adesso:
// il permesso può essere stato concesso dopo l'avvio (per esempio installando
// l'app nella schermata iniziale).
export async function datiProtetti() {
  const memoria = navigator.storage;
  if (memoria && typeof memoria.persisted === 'function') {
    try {
      if (await memoria.persisted()) return true;
    } catch {
      // si ripiega sull'esito della richiesta
    }
  }
  return chiediMemoriaPersistente();
}
