// Piccole regole della lingua, in un posto solo (dalla 0.62.0).

// «a» davanti a un nome, con la «d» eufonica solo davanti a una parola che
// comincia per «a» (Designer, 09/12/2026 08:24): «Passata ad Alessia»,
// «Passata ad Andrea», ma «Passata a Enzo», «Girata a Ottavio».
export function aDavanti(nome) {
  return /^\s*[aàáâAÀÁÂ]/.test(String(nome || '')) ? 'ad' : 'a';
}
