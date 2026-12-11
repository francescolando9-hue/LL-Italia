// Il percorso unico del SAL (dalla 0.65.1, seconda parte). Schizzi e ritorno
// del Designer dell'11/12/2026 09:15; scelte di Francesco dell'11/12 alle 09:4x
// (consegna AppConsegnaSviluppo0651PercorsoSal…, «Cosa fare»).
//
// Ogni SAL è a uno dei quattro passi: 1 Verifica righe, 2 Approva, 3 Bozza,
// 4 Invia. «Da fare» mostra un SAL per riga finché non è partito; quello che
// non può entrare nel percorso va in «Conteggi da sistemare» (il foglio senza
// cantiere; una riga con la lavorazione non trovata, che sceglie il
// Responsabile delle Fatture prima che il SAL arrivi a chi lo verifica); i
// conteggi superati e i SAL partiti stanno nello «Storico».
//
// Modulo PURO (niente pagina, niente rete): lo usano «Da fare», la pagina del
// SAL, la Home, il numero del menu e le prove delle funzioni
// (funzioni/collaudi/passi-sal.test.js). Per questo qui stanno anche
// `statoInvio` e `quandoParte` (prima in invio.js, che li riesporta).
import { statoApp, daDecidereDi, daRivedereDi, STATI_LAVORABILI } from './stati.js';

// --- Le parole (al Designer: raccolte qui, facili da cambiare) -------------------------
export const PASSI = ['Verifica righe', 'Approva', 'Bozza', 'Invia'];
export const TESTI_PASSI = {
  te: 'Te',
  supervisore: 'Chi supervisiona',
  giro: 'Giro dei SAL',
  giroDelle7: 'Giro delle 7',
  fatture: 'Fatture',
  // La parola del passo, nella riga di «Da fare»: «1 · Verifica righe: 2 da verificare».
  passo: (n, parola) => `${n} · ${PASSI[n - 1]}${parola ? `: ${parola}` : ''}`,
  daVerificare: n => `${n} da verificare`,
  daConfermare: n => `${n} ${n === 1 ? 'che torna' : 'che tornano'} da confermare`,
  ilGiroControlla: 'le controlla il giro',
  tutteDecise: 'righe tutte decise',
  nessunaDaPagare: 'nessuna riga da pagare',
  bozzaNonPartita: 'la bozza non è partita, approva di nuovo',
  inPreparazione: 'in preparazione',
  bozzaPronta: 'bozza pronta',
  programmato: 'programmato',
  senzaPdf: 'il PDF non c\'è ancora',
  nonPartito: 'non partito',
  // I pulsanti, uno per riga.
  verifica: 'Verifica le righe',
  approva: importo => `Approva · ${importo}`,
  rivedi: 'Rivedi le righe',
  controllaInvia: 'Controlla e invia',
  aggiungiIndirizzo: 'Aggiungi l\'indirizzo',
  scegliCantiere: 'Scegli il cantiere',
  apriDecisione: 'Apri la decisione',
  // Quando tocca ad altri: la parola o l'ora.
  toccaA: chi => `Tocca a ${chi}`,
  toccaAlleFatture: 'Tocca alle Fatture',
  toccaChiSupervisiona: 'Tocca a chi supervisiona',
  ilGiroLeControlla: 'Le controlla il giro',
  pdfColGiro: 'Il PDF arriva col giro',
  parte: quando => `Parte ${quando}`,
  // L'ora del passo 3 (la bozza la fa il giro da solo dopo «Approva»).
  prontaPresto: 'Pronta entro un quarto d\'ora',
  prontaAlle7: 'Pronta alle 7',
  prontaDomani: 'Pronta domani alle 7',
  // «Conteggi da sistemare».
  lavorazioneDaScegliere: righe => `Lavorazione da scegliere: ${righe.length === 1 ? `riga ${righe[0]}` : `righe ${elencoNumeri(righe)}`}`,
  mancaIndirizzo: 'Manca l\'indirizzo email del fornitore',
  mancaIndirizzoDove: nome => `Manca l'indirizzo email del fornitore. Si aggiunge nella scheda del fornitore, in Fornitori › ${nome}.`,
  inviatoIl: (giorno, ora) => `Inviato il ${giorno} alle ${ora}`,
  inviatoSenzaData: 'Inviato, data non registrata',
};
// «2 e 3», «2, 3 e 5».
export function elencoNumeri(n) {
  const l = [...n];
  return l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`;
}

// --- Le ore dei giri (all'ora italiana) ------------------------------------------------
// Il lanciatore del SAL passa ogni 15 minuti dalle 7 alle 21: guarda le
// richieste di bozza (PreparaBozza) e d'invio (InviaSal).
const ORA_MINUTI = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
const ORA_SOLA = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', hour: 'numeric', hourCycle: 'h23' });
const minutiDelGiorno = adesso => {
  const p = Object.fromEntries(ORA_MINUTI.formatToParts(new Date(adesso)).map(x => [x.type, x.value]));
  return Number(p.hour) * 60 + Number(p.minute);
};
// Il passo 3: «Pronta entro un quarto d'ora» se la richiesta è fra le 7 e le
// 20:45 (l'ultimo giro delle 21 la prende ancora); prima delle 7 «Pronta alle
// 7»; dopo le 20:45 «Pronta domani alle 7».
export function quandoBozza(adesso = Date.now()) {
  const m = minutiDelGiorno(adesso);
  if (m >= 7 * 60 && m <= 20 * 60 + 45) return TESTI_PASSI.prontaPresto;
  if (m < 7 * 60) return TESTI_PASSI.prontaAlle7;
  return TESTI_PASSI.prontaDomani;
}
// Quando parte la mail (0.63.2, invio.js): dalle 21 «domani alle 7» (Designer);
// da mezzanotte alle 7 «alle 7».
export function quandoParte(adesso = Date.now()) {
  const h = Number(ORA_SOLA.format(new Date(adesso)));
  if (h >= 21) return 'domani alle 7';
  if (h < 7) return 'alle 7';
  return 'entro un quarto d\'ora';
}

// --- L'invio di un SAL emesso (dalla 0.63.2; regole in invio.js) -----------------------
// caso: aperta | senza_indirizzo | senza_pdf | inviato | errore | mai.
export function statoInvio(x) {
  const v = x && x.invio;
  if (!v) return null;
  if (v.richiesta && v.richiesta.aperta) return { caso: 'aperta' };
  // Dalla 0.65.0 (punti 2 e 7): la funzione dice `inviato` anche per i SAL
  // trovati nella posta (`fonte` 'posta') e per quelli della storia (`storico`).
  if (v.esito !== 'Inviato' && (v.inviato || v.storico || v.fonte === 'posta')) return { caso: 'inviato', dallaStoria: true };
  if (!String(v.a || '').trim()) return { caso: 'senza_indirizzo' };
  if (!x.pdf) return { caso: 'senza_pdf' };
  if (v.esito === 'Inviato') return { caso: 'inviato' };
  // «PDF tra 3 e 25 MB: va mandato a mano» (area SAL, 10/12/2026).
  if (v.esito === 'Errore' && /a mano/i.test(v.motivo || '')) return { caso: 'errore', aMano: true, motivo: String(v.motivo).trim() };
  if (v.esito === 'Errore' || v.esito === 'Rifiutato') return { caso: 'errore', tecnico: [v.esito, v.motivo].filter(Boolean).join(': ') };
  return { caso: 'mai' };
}
// Da inviare (0.65.1, punto 8): c'è l'invio e la mail non è partita né programmata.
export function daInviare(x) {
  const s = statoInvio(x);
  return Boolean(s) && s.caso !== 'inviato' && s.caso !== 'aperta';
}

// --- I motivi dei conteggi fermi ---------------------------------------------------------
// I motivi dei Sospeso in una frase corta (Designer, 10/12/2026 11:53): niente
// «commessa», file o voci a video. Un motivo che non si conosce dice di
// guardare il conteggio.
const MOTIVI_SOSPESO = [
  [/senza cantiere|commessa non si ricava|cantiere non (certo|indicato)/i, 'Il foglio non dice il cantiere.', 'cantiere'],
  [/due volte|doppione|duplicat/i, 'Arrivato due volte: si tiene quello buono.', 'doppio'],
];
export const MOTIVO_IGNOTO = 'Motivo da verificare nel conteggio.';
export function motivoSospeso(testo) {
  const t = String(testo || '').trim();
  if (!t) return '';
  const m = MOTIVI_SOSPESO.find(([re]) => re.test(t));
  return m ? m[1] : MOTIVO_IGNOTO;
}
const sospesoSulCantiere = testo => MOTIVI_SOSPESO[0][0].test(String(testo || ''));

// --- Il passo di un SAL -------------------------------------------------------------------
const richiestaBozza = c => (c.richiesta && c.richiesta.tipo !== 'DecisioneSospeso' ? c.richiesta : null);
const aperta = r => Boolean(r) && (r.stato === 'Nuova' || r.stato === 'Presa');
// Il SAL emesso da questo conteggio (il più recente: `emessi` li dà così).
export function emessoDi(c, emessi) {
  const sal = (emessi && emessi.sal) || [];
  return sal.find(x => x.chiaveConteggio && x.chiaveConteggio === c.chiave) || null;
}
// Le righe del conteggio con una lavorazione che il master non ha (servizio.js
// le scrive in `lavorazioniNonTrovate` leggendo l'elenco).
export const lavorazioniDaScegliere = c => (Array.isArray(c.lavorazioniNonTrovate) ? c.lavorazioniNonTrovate : []);
// Tutte le righe decise? Dove la funzione ha letto le righe vale `nonDecise`;
// altrimenti i numeri di prima (validate tutte e nessuna «Da rivedere»).
export const righeTutteDecise = c => (typeof c.nonDecise === 'number' ? c.totale > 0 && c.nonDecise === 0 : Boolean(c.validato) && daRivedereDi(c) === 0);

/**
 * Il passo di un conteggio. `ctx`: { sv (chi guarda supervisiona), idPersona,
 * emessi (la risposta di `emessi`, o null), adesso }.
 * Torna { dove: 'dafare' | 'sistemare' | 'storico', passo (1–4, 0 fuori dal
 * percorso), parola, tocca, toccaATe, azione: { testo, fa } | null, attesa,
 * motivo, avviso, x (il SAL emesso), invio (statoInvio), daPagare }.
 * `azione.fa`: 'scheda' | 'approva' | 'invia' | 'indirizzo'.
 */
export function passoDi(c, {
  sv = false, idPersona = '', emessi = null, adesso = Date.now(),
} = {}) {
  const x = emessoDi(c, emessi);
  const postaOk = Boolean(emessi && emessi.invioAttivo && !(emessi.posta && emessi.posta.letta === false));
  const invio = x && postaOk ? statoInvio(x) : null;
  const daPagare = typeof c.daPagare === 'number' ? c.daPagare
    : x && typeof x.importo === 'number' ? x.importo : (typeof c.totaleRicalcolato === 'number' ? c.totaleRicalcolato : null);
  const T = TESTI_PASSI;
  const v = (campi) => ({
    x, invio, daPagare, azione: null, attesa: '', motivo: '', avviso: '', ...campi, toccaATe: campi.tocca === T.te,
  });
  const chiTocca = sv ? T.te : T.supervisore;
  const passo4 = () => {
    if (!invio) {
      if (c.stato === 'Emesso') return v({ dove: 'storico', passo: 4 });
      return v({
        dove: 'dafare', passo: 4, parola: T.passo(4, T.bozzaPronta), tocca: chiTocca,
        azione: sv ? { testo: T.controllaInvia, fa: 'scheda' } : null, attesa: sv ? '' : T.toccaChiSupervisiona,
      });
    }
    switch (invio.caso) {
      case 'inviato': return v({ dove: 'storico', passo: 4 });
      case 'aperta': {
        const q = quandoParte(adesso);
        return v({
          dove: 'dafare', passo: 4, parola: T.passo(4, T.programmato), tocca: q === 'entro un quarto d\'ora' ? T.giro : T.giroDelle7, attesa: T.parte(q),
        });
      }
      case 'senza_indirizzo': return v({
        dove: 'dafare', passo: 4, parola: T.passo(4, T.bozzaPronta), tocca: T.te,
        avviso: T.mancaIndirizzoDove((x.invio && x.invio.nome) || c.fornitore || x.fornitore || ''), azione: { testo: T.aggiungiIndirizzo, fa: 'indirizzo' },
      });
      case 'senza_pdf': return v({
        dove: 'dafare', passo: 4, parola: T.passo(4, T.senzaPdf), tocca: T.giro, attesa: T.pdfColGiro,
      });
      case 'errore': return v({
        dove: 'dafare', passo: 4, parola: T.passo(4, T.nonPartito), tocca: T.te, azione: { testo: T.controllaInvia, fa: 'scheda' },
      });
      default: return v({
        dove: 'dafare', passo: 4, parola: T.passo(4, T.bozzaPronta), tocca: T.te, azione: { testo: T.controllaInvia, fa: 'scheda' },
      });
    }
  };
  switch (c.stato) {
    case 'Sostituito': return v({ dove: 'storico', passo: 0 });
    case 'Sospeso': return v({
      dove: 'sistemare', passo: 0, motivo: motivoSospeso(c.motivoStato), tocca: chiTocca,
      azione: sv ? { testo: sospesoSulCantiere(c.motivoStato) ? T.scegliCantiere : T.apriDecisione, fa: 'scheda' } : null,
      attesa: sv ? '' : T.toccaChiSupervisiona,
    });
    case 'Arrivato': return v({
      dove: 'dafare', passo: 1, parola: T.passo(1, T.ilGiroControlla), tocca: T.giro, attesa: T.ilGiroLeControlla,
    });
    case 'Emesso': return passo4();
    case 'Validato': return v({
      dove: 'dafare', passo: 3, parola: T.passo(3, T.inPreparazione), tocca: T.giro, attesa: quandoBozza(adesso),
    });
    default: break;
  }
  if (!STATI_LAVORABILI.includes(c.stato)) return v({ dove: 'storico', passo: 0 });
  if (c.stato === 'BozzaPronta' && statoApp(c) === 'approvato') return passo4();
  const r = richiestaBozza(c);
  if (c.stato !== 'BozzaPronta' && aperta(r)) {
    return v({
      dove: 'dafare', passo: 3, parola: T.passo(3, T.inPreparazione), tocca: T.giro, attesa: quandoBozza(adesso),
    });
  }
  // Una riga con la lavorazione non trovata: il conteggio non entra nel
  // percorso finché le Fatture non la scelgono e il giro ripassa.
  const nonTrovate = lavorazioniDaScegliere(c);
  if (nonTrovate.length) {
    return v({
      dove: 'sistemare', passo: 0, motivo: T.lavorazioneDaScegliere(nonTrovate), tocca: T.fatture, attesa: T.toccaAlleFatture,
    });
  }
  if (righeTutteDecise(c)) {
    if (c.motivoBozza === 'nessuna_da_pagare') {
      return v({
        dove: 'dafare', passo: 2, parola: T.passo(2, T.nessunaDaPagare), tocca: chiTocca,
        azione: sv ? { testo: T.rivedi, fa: 'scheda' } : null, attesa: sv ? '' : T.toccaChiSupervisiona,
      });
    }
    const rifiutata = r && (r.stato === 'Rifiutata' || r.stato === 'Errore');
    return v({
      dove: 'dafare', passo: 2, parola: T.passo(2, rifiutata ? T.bozzaNonPartita : T.tutteDecise), tocca: chiTocca,
      azione: sv ? { testo: T.approva(euroPasso(daPagare)), fa: 'approva' } : null, attesa: sv ? '' : T.toccaChiSupervisiona,
    });
  }
  const n = typeof c.daVerificareRighe === 'number' ? c.daVerificareRighe : daDecidereDi(c);
  const parola = n > 0 ? T.daVerificare(n) : typeof c.nonDecise === 'number' && c.nonDecise > 0 ? T.daConfermare(c.nonDecise) : '';
  // Chi supervisiona e l'ha girato ad altri: tocca a loro.
  const girati = c.girati || [];
  if (sv && girati.length && !girati.some(g => g.idPersona === idPersona)) {
    const nomi = girati.map(g => g.persona).filter(Boolean).join(', ');
    return v({
      dove: 'dafare', passo: 1, parola: T.passo(1, parola), tocca: nomi || T.supervisore, attesa: T.toccaA(nomi || 'chi l\'ha ricevuto'),
    });
  }
  return v({
    dove: 'dafare', passo: 1, parola: T.passo(1, parola), tocca: T.te, azione: { testo: T.verifica, fa: 'scheda' },
  });
}

const EURO = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
export const euroPasso = v => (typeof v === 'number' && Number.isFinite(v) ? EURO.format(v) : '—');

// --- «Tocca a te»: un numero solo -----------------------------------------------------------
// Dalla 0.65.1 (seconda parte) il numero «per te» della Home, del menu e del
// filtro «Tocca a te» di «Da fare» sono la stessa cosa: i SAL di «Da fare» il
// cui passo tocca alla persona. I conteggi da sistemare non contano (come nello
// schizzo: «Tocca a te · 5» con un conteggio da sistemare che tocca a te).
// `emessi`: la risposta di `emessi` (o null: senza, un SAL emesso non si vede).
export function percorso(dati, { idPersona = '', emessi = null, adesso = Date.now() } = {}) {
  const sv = Boolean(dati && dati.supervisiona);
  const conteggi = (dati && dati.conteggi) || [];
  const voci = conteggi.map(c => ({ c, ...passoDi(c, {
    sv, idPersona, emessi, adesso,
  }) }));
  // In «Da fare» prima ciò che tocca a te, poi per passo (dal primo) e dal più
  // vecchio.
  const quando = c => ((c.girati || [])[0] && c.girati[0].giratoIl) || c.giratoIl || c.arrivato || '';
  const ordine = (a, b) => (b.toccaATe - a.toccaATe) || (a.passo - b.passo) || String(quando(a.c)).localeCompare(String(quando(b.c)));
  const daFare = voci.filter(x => x.dove === 'dafare').sort(ordine);
  const sistemare = voci.filter(x => x.dove === 'sistemare');
  const storico = voci.filter(x => x.dove === 'storico');
  const tocca = daFare.filter(x => x.toccaATe);
  return {
    voci, daFare, sistemare, storico, tocca, totale: tocca.length, quando,
  };
}
// Il numero «per te» (Home, menu, filtro): `percorso(...).totale`.
export const perTe = (dati, idPersona = '', emessi = null) => percorso(dati, { idPersona, emessi });
