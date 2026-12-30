// Le scelte del Giro fatture mandate e non ancora confermate dal server, da sole o in blocco. Chi chiude la pagina nei 6
// secondi di «Annulla», o con la coda ancora in viaggio, può perderle (il perché e la memoria stanno in core/sospesi.js).
// Alla riapertura si rilegge il giro: una scelta che non c'è non è partita, e la pagina lo dice.
//
// Qui non si manda mai niente (Responsabile dell'area, 30/12/2026): una scelta riparte solo con un tocco.
//
// Per ogni fattura al massimo due ricordi, la codifica e la decisione. In ognuno:
//   gruppo   'codifica' | 'autorizza' | 'decisione' (rinviata o non autorizzata): per la frase
//   prima    gli stati della fattura, come impronte, che c'erano prima di questa scelta: se ne trova uno, non è arrivata.
//            Una scelta data sopra un'altra ancora in sospeso tiene anche i suoi: può essere arrivata la prima e non la seconda
//   attesa   lo stato che la scelta porta
import { creaSospesi, aspettaArrivo, impronta } from '../../core/sospesi.js';

const sospesi = creaSospesi('llitalia.giro-fatture.scelte-sospese');
const idDi = (chiave, codifica) => `${chiave}|${codifica ? 'codifica' : 'decisione'}`;

// Lo stato della codifica e quello della decisione, come li dà la funzione. `breve`: la codifica come testo.
const statoCodifica = (f, breve) => impronta(['codifica', f.registrazione === 'rifiutata', Boolean(f.codificata), breve(f.codifica)].join('|'));
const statoDecisione = f => impronta(['decisione', Boolean(f.giaAutorizzata), Boolean(f.decaduta), f.decisione || '', String(f.decisioneEvento || '').toLowerCase()].join('|'));
const statoDi = (f, codifica, breve) => (codifica ? statoCodifica(f, breve) : statoDecisione(f));

// L'evento che la funzione scrive per una decisione: come `idDerivato` in funzioni/src/giro-fatture.js (collaudo 170).
export async function eventoDecisione(idEvento, chiave) {
  const h = await impronta(`${idEvento}|${chiave}|Autorizzazione`);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${(8 + (parseInt(h[16], 16) & 3)).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

// Una alla volta, nell'ordine: ogni ricordo legge quello di prima.
let fila = Promise.resolve();
const inFila = fai => { fila = fila.then(fai).catch(() => null); return fila; };

// scelta: { idEvento, chiave, decisione (null per la codifica), prima (la fattura com'era), codifica (quella data) }.
// Torna la promessa del segno da dare a `dimentica`.
export function ricorda({ idEvento, chiave, decisione, prima, codifica }, breve) {
  const com = !decisione;
  const era = { ...prima };
  return inFila(async () => {
    const id = idDi(chiave, com);
    const vecchia = await sospesi.mio(id);
    const stati = [await statoDi(era, com, breve), ...(vecchia ? [...vecchia.prima, vecchia.attesa] : [])];
    const attesa = com ? await statoCodifica({ codificata: true, codifica }, breve) : await statoDecisione({ decisione, decisioneEvento: await eventoDecisione(idEvento, chiave) });
    return sospesi.ricorda(id, {
      gruppo: com ? 'codifica' : decisione === 'Autorizzata' ? 'autorizza' : 'decisione',
      prima: [...new Set(stati)].filter(x => x !== attesa),
      attesa,
    });
  });
}
export const dimentica = segno => inFila(async () => sospesi.dimentica(await segno));
// L'avviso è stato letto e chiuso: queste non si dicono più.
export const dimenticaDi = (chiavi, codifica) => inFila(async () => {
  for (const k of chiavi) sospesi.dimentica(await sospesi.mio(idDi(k, codifica)));
});

// Fra queste fatture, le scelte che non sono arrivate: [{ chiave, gruppo }], o null se non c'è niente in sospeso o non si
// sa. `rileggi` si chiama passati i 15 secondi e torna le fatture lette in quel momento, o null.
export async function sceltePerse(fatture, breve, rileggi) {
  await fila;
  const mie = [];
  for (const f of fatture) {
    for (const codifica of [true, false]) {
      const s = await sospesi.mio(idDi(f.chiave, codifica));
      if (s) mie.push({ chiave: f.chiave, codifica, s });
    }
  }
  if (!mie.length) return null;
  await Promise.all(mie.map(m => aspettaArrivo(m.s)));
  const ora = await rileggi();
  if (!ora) return null;
  await fila;
  const perse = [];
  for (const { chiave, codifica, s } of mie) {
    const f = ora.find(x => x.chiave === chiave);
    // Intanto si è scelto di nuovo, o annullato: quella scelta non è più in sospeso.
    const adesso = await sospesi.mio(idDi(chiave, codifica));
    if (!f || !adesso || adesso.tentativo !== s.tentativo) continue;
    if (s.prima.includes(await statoDi(f, codifica, breve))) perse.push({ chiave, gruppo: s.gruppo });
    else sospesi.dimentica(s);
  }
  return perse;
}
