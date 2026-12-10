// Piccole regole della lingua, in un posto solo (dalla 0.62.0).

// «a» davanti a un nome, con la «d» eufonica solo davanti a una parola che
// comincia per «a» (Designer, 09/12/2026 08:24): «Passata ad Alessia»,
// «Passata ad Andrea», ma «Passata a Enzo», «Girata a Ottavio».
export function aDavanti(nome) {
  return /^\s*[aàáâAÀÁÂ]/.test(String(nome || '')) ? 'ad' : 'a';
}

// L'articolo davanti a una data (Designer, 10/12/2026 10:42): davanti a 8 e a
// 11 (anche «08») si elide. `davanti` è la parola che precede la data: «il»,
// «del», «dal», «al», «nel», «entro il», «scaduta il»…
//   conData('entro il', '11/12')  → «entro l'11/12»
//   conData('del', '08/11/2026')  → «dell'08/11/2026»
//   conData('il', '05/12')        → «il 05/12»
const ELISE = { il: 'l\'', del: 'dell\'', dal: 'dall\'', al: 'all\'', nel: 'nell\'', sul: 'sull\'' };
export function conData(davanti, data) {
  const testo = String(data || '');
  const parole = String(davanti || '').split(' ');
  const ultima = parole[parole.length - 1];
  if (!/^(0?8|11)(\D|$)/.test(testo) || !ELISE[ultima]) return `${davanti} ${testo}`;
  parole[parole.length - 1] = ELISE[ultima];
  return `${parole.join(' ')}${testo}`;
}

// Dopo i due punti la minuscola (Designer, 10/12/2026 10:42): «Sblocca:
// l'ordine…», «Perché: costa meno…». Si abbassa solo la prima lettera di una
// parola scritta in minuscolo dopo la prima (sigle e codici restano: «MNG»).
export function dopoIDuePunti(testo) {
  const t = String(testo || '');
  return /^[A-ZÀ-Ý][a-zà-ÿ'’]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t;
}
