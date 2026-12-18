// I permessi per modulo e livello (dalla 0.63.0, consegna §9 B; schema e
// conversione approvati da Francesco il 09/12/2026 alle 18:5x: «Sì, approvo»).
//
// Per ogni persona: i moduli che ha e, per ognuno, il livello. I livelli si
// sommano: chi supervisiona fa anche ciò che fa chi lavora e chi vede. Due
// caselle a parte: «Riceve i to do» e «Amministra l'app».
//
// I dati non si cancellano: la colonna `Ruoli` della tabella resta e si scrive
// ancora (coi ruoli ricavati dai livelli), e se ne aggiunge una, `Livelli`. Una
// persona senza `Livelli` (tutte, fino al primo salvataggio nel gestionale nuovo)
// ha i livelli ricavati dai suoi `Moduli` e `Ruoli` con la tabella del §3.
// Niente nomi qui: la conversione è uguale per tutti.

export const LIVELLI = ['vede', 'lavora', 'supervisiona'];
const RANGO = { vede: 1, lavora: 2, supervisiona: 3 };

// I livelli che hanno senso in ogni modulo (consegna §9 B, tabella del §2).
// Bolle e Foto: uno solo (chi ha il modulo senza firma oggi non vede la pagina).
// Stato fatture e Validazione fatture su due righe (scelta 2): i livelli si
// sommano, e chi valida non deve avere la ricerca su tutte le fatture.
export const LIVELLI_DEL_MODULO = {
  bolle: ['lavora'],
  foto: ['lavora'],
  segnalazioni: ['vede', 'lavora', 'supervisiona'],
  'stato-fatture': ['vede'],
  'validazione-fatture': ['lavora', 'supervisiona'],
  magazzino: ['vede'],
  sal: ['lavora', 'supervisiona'],
  // Dalla 0.66.7 (Francesco, 15/12/2026): le Decisioni si danno persona per
  // persona, come gli altri moduli; un livello solo. «Amministra» non le dà.
  decisioni: ['lavora'],
  // Dalla 0.70.0 (Francesco, 17/12/2026 22:1x): il giro di codifica e autorizzazione delle
  // fatture. Lavora codifica; Supervisiona codifica e autorizza («Solo tu, un clic»: lo dà
  // Francesco a sé stesso nel gestionale). «Da pagare» per la contabilità, solo Vede.
  // «Amministra» non dà nessuno dei due.
  'giro-fatture': ['lavora', 'supervisiona'],
  'da-pagare': ['vede'],
};
export const MODULI_CON_LIVELLI = Object.keys(LIVELLI_DEL_MODULO);
export const CASELLE = ['todo', 'amministra'];

export const almeno = (livelli, modulo, livello) => Boolean(livelli && livelli[modulo]) && RANGO[livelli[modulo]] >= RANGO[livello];

// Da `{ moduli, ruoli }` di oggi ai livelli (tabella del §3).
export function livelliDaRuoli({ moduli = [], ruoli = [] } = {}) {
  const ha = m => moduli.includes(m);
  const r = x => ruoli.includes(x);
  const amministra = r('amministra');
  const l = {};
  if (ha('bolle') && r('firma')) l.bolle = 'lavora';
  if (ha('foto') && r('firma')) l.foto = 'lavora';
  // Dalla 0.66.7 (Francesco, 15/12/2026) «amministra» non dà Supervisiona nelle
  // Segnalazioni: apre solo persone e dispositivi; il livello si scrive.
  if (ha('segnalazioni')) l.segnalazioni = r('coordina') ? 'supervisiona' : r('apre') ? 'lavora' : 'vede';
  if (ha('stato-fatture')) l['stato-fatture'] = 'vede';
  // Scelta 4: amministra = Supervisiona in Validazione fatture e nel SAL.
  if (amministra) l['validazione-fatture'] = 'supervisiona';
  else if (ha('validazione-fatture')) l['validazione-fatture'] = 'lavora';
  if (ha('magazzino')) l.magazzino = 'vede';
  if (amministra) l.sal = 'supervisiona';
  else if (ha('sal')) l.sal = 'lavora';
  if (ha('decisioni')) l.decisioni = 'lavora';
  if (ha('giro-fatture')) l['giro-fatture'] = 'lavora';
  if (ha('da-pagare')) l['da-pagare'] = 'vede';
  return l;
}

export const caselleDaRuoli = ruoli => CASELLE.filter(c => (ruoli || []).includes(c));

// Dai livelli e dalle caselle ai `{ moduli, ruoli }` che il resto del server
// e le app di prima leggono: si continuano a scrivere nella tabella.
export function ruoliDaLivelli(livelli, caselle = []) {
  const moduli = MODULI_CON_LIVELLI.filter(m => livelli[m]);
  const ruoli = [];
  if (almeno(livelli, 'bolle', 'lavora') || almeno(livelli, 'foto', 'lavora')) ruoli.push('firma');
  if (almeno(livelli, 'segnalazioni', 'lavora')) ruoli.push('apre');
  // Decisione del 09/12/2026: chi ha le Segnalazioni le riceve (niente «non riceve»).
  if (livelli.segnalazioni) ruoli.push('riceve');
  if (almeno(livelli, 'segnalazioni', 'supervisiona')) ruoli.push('coordina');
  for (const c of CASELLE) if (caselle.includes(c)) ruoli.push(c);
  return { moduli, ruoli };
}

// Controllo di un insieme di livelli arrivato dal gestionale. Restituisce il
// campo sbagliato, o ''.
export function livelliNonValidi(livelli, caselle) {
  if (!livelli || typeof livelli !== 'object' || Array.isArray(livelli)) return 'livelli';
  for (const [m, v] of Object.entries(livelli)) {
    if (!LIVELLI_DEL_MODULO[m] || !LIVELLI_DEL_MODULO[m].includes(v)) return 'livelli';
  }
  if (!Array.isArray(caselle) || caselle.some(c => !CASELLE.includes(c))) return 'caselle';
  return '';
}

// La colonna `Livelli`: «bolle:lavora,segnalazioni:supervisiona».
export const livelliVersoTesto = l => MODULI_CON_LIVELLI.filter(m => l[m]).map(m => `${m}:${l[m]}`).join(',');
export function livelliDaTesto(t) {
  const l = {};
  for (const parte of String(t || '').split(',')) {
    const [m, v] = parte.split(':').map(x => String(x || '').trim());
    if (LIVELLI_DEL_MODULO[m] && LIVELLI_DEL_MODULO[m].includes(v)) l[m] = v;
  }
  return l;
}

// «Cosa cambia coi livelli nuovi» (Francesco, 09/12/2026, per chi amministra):
// per una persona non ancora salvata col gestionale nuovo, ciò che i livelli
// ricavati le danno o le tolgono rispetto a oggi, in parole. Solo i cambiamenti
// che si sentono (testi del Designer del 09/12/2026 19:05; `tipo` non cambia più
// la frase, resta per le chiamate di prima): un modulo Bolle o Foto senza firma che si spegne non cambia
// niente (la pagina già non si vedeva).
export function cosaCambia({ moduli = [], ruoli = [], tipo = 'persona' } = {}) {
  const l = livelliDaRuoli({ moduli, ruoli });
  const frasi = [];
  if (l.segnalazioni) {
    if (l.segnalazioni === 'supervisiona') {
      if (!ruoli.includes('amministra')) frasi.push('da ora chiude qualunque segnalazione, non solo quelle che ha in carico');
    } else {
      frasi.push('non chiude più le segnalazioni che ha in carico: le passa a un supervisore');
    }
    if (!ruoli.includes('riceve')) frasi.push('da ora riceve le segnalazioni');
    if (ruoli.includes('coordina') && !ruoli.includes('apre')) frasi.push('da ora apre segnalazioni');
  }
  return frasi;
}
