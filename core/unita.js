// Le unità di misura accanto a un numero, in un punto solo (decisione del Designer, 30/12/2026).
// Nei dati resta la voce della codifica (`sacco`); a schermo «140 sacchi». Il plurale viene da un
// elenco chiuso: le sigle, `ore`, `giorni`, `a corpo` e ogni altra voce restano come sono.
const PLURALI = new Map([
  ['sacco', 'sacchi'], ['bancale', 'bancali'], ['viaggio', 'viaggi'], ['confezione', 'confezioni'], ['ora', 'ore'], ['giorno', 'giorni'],
]);
// Quattro decimali, come la colonna del database.
const FORMATO = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 4, useGrouping: 'always' });

export const QUANTITA_NON_INDICATA = 'Quantità non indicata';
// Il nome senza numero: «anche in sacchi».
export const nomeUnita = unita => PLURALI.get(unita) || unita;
// «140 sacchi», «1 bancale», «12 pz», senza andare a capo in mezzo. Una quantità che manca non è 0.
export function conUnita(n, unita) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return QUANTITA_NON_INDICATA;
  const nome = n === 1 ? unita : nomeUnita(unita);
  return `${FORMATO.format(n)}${nome ? `\u00a0${nome}` : ''}`;
}
