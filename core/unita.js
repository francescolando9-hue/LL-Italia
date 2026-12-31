// Le unità di misura accanto a un numero, in un punto solo (decisione del Designer, 30/12/2026).
// Nei dati resta la voce della codifica (`sacco`); a schermo «140 sacchi». Il plurale viene da un
// elenco chiuso: le sigle, `ore`, `giorni`, `a corpo` e ogni altra voce restano come sono.
const PLURALI = new Map([
  ['sacco', 'sacchi'], ['bancale', 'bancali'], ['viaggio', 'viaggi'], ['confezione', 'confezioni'], ['ora', 'ore'], ['giorno', 'giorni'],
]);
// Quattro decimali, come la colonna del database.
const FORMATO = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 4, useGrouping: 'always' });

// Nelle descrizioni il numero non si stacca mai dalla sua unità, né una misura al segno «×»:
// «spessore 13 mm», «sp. 13 mm» e «1200 × 3000 mm» vanno a capo interi.
const CON_UNITA = /(\d) +(?=(?:mm|cm|dm|m|km|mq|mc|m²|m³|ml|lt?|cl|kg|g|t|kn|mpa|w|kw|v|hz|bar|pz|°c?|%)(?![\p{L}\p{N}]))/giu;
export const unitaAttaccate = testo => String(testo).replace(CON_UNITA, '$1\u00a0').replace(/\b(sp\.) +(?=\d)/giu, '$1\u00a0').replace(/(\d) +([×x]) +(?=\d)/giu, '$1\u00a0$2\u00a0');

// Il numero senza unità, dove l'unità sta altrove.
export const soloNumero = n => (typeof n === 'number' && Number.isFinite(n) ? FORMATO.format(n) : '—');
export const QUANTITA_NON_INDICATA = 'Quantità non indicata';
// Il nome senza numero: «anche in sacchi».
export const nomeUnita = unita => PLURALI.get(unita) || unita;
// «140 sacchi», «1 bancale», «12 pz», senza andare a capo in mezzo. Una quantità che manca non è 0.
export function conUnita(n, unita) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return QUANTITA_NON_INDICATA;
  const nome = n === 1 ? unita : nomeUnita(unita);
  return `${FORMATO.format(n)}${nome ? `\u00a0${nome}` : ''}`;
}
