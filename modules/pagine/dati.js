// Dalle risposte dei moduli alle righe dei riquadri (dalla 0.83.0). Solo conti e testi: niente rete e
// niente HTML. Le regole («passata», «materiale», «pronto da inviare») restano quelle dei moduli.
//
// Una riga: { titolo, cosa, meta: [pezzi che non vanno a capo], pillola, href, fuori }. `href` vuoto:
// la riga è testo. Un riquadro: { righe, quanti, genere, vuoto }; `quanti` è null se l'elenco è tagliato.
// Ordini, arrivi e fatture servono a due pagine: «Fornitore» scrive il cantiere di ogni riga, «Commessa»
// (dati-commessa.js) passa il suo `cantiere` e la riga scrive il fornitore.
import {
  passata, nonArrivate, eMateriale, perBolle, fotoDelleBolle, numeroDi, ordineHref, bollaHref, giorno, giornoDiRoma,
  NESSUN_ORDINE, NIENTE_ARRIVATO, SOLO_PRESTAZIONI,
} from '../magazzino/fornitori.js';
import { statoInvio, daInviare } from '../sal/passi.js';
import { conUnita, unitaAttaccate } from '../../core/unita.js';
import { conData } from '../../core/parole.js';

export const oggiRoma = () => giornoDiRoma(new Date().toISOString());
export const ANCORA_DA_PAGARE = 'Ancora da pagare';
export const FRASI = {
  nessunaFattura: 'Nessuna fattura da pagare.',
  // Al telefono il server toglie le fatture tutte UFF: di quelle non si dice niente (Designer, 30/12/2026).
  nessunaDiCantiere: 'Nessuna fattura di cantiere da pagare.',
  nessunSal: 'Nessun SAL emesso.',
  // Chi non supervisiona riceve dalla funzione solo i SAL dei conteggi girati a lui.
  nessunSalGirato: 'Nessun SAL emesso di questo fornitore girato a te.',
  // Testo del Designer (30/12/2026): si preme solo la seconda parte.
  salNonCollegati: 'I SAL non si leggono ancora per fornitore:',
  tuttiISal: 'apri tutti i SAL',
};

// «18/12»; con l'anno se non è quello di adesso.
export function breve(data, oggi) {
  const g = giorno(data);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(g)) return '';
  return `${g.slice(8, 10)}/${g.slice(5, 7)}${g.slice(0, 4) === oggi.slice(0, 4) ? '' : `/${g.slice(0, 4)}`}`;
}
export const quando = (davanti, data, oggi) => { const d = breve(data, oggi); return d ? conData(davanti, d) : ''; };
// Il paese si toglie solo a quelle italiane: undici cifre si riconoscono da sole.
export const partitaIvaScritta = p => String(p || '').replace(/^IT(?=\d{11}$)/, '');

// «Colla e un altro articolo», «Lastra, sp. 13 mm, e altri 2 articoli».
function conAltri(testo, n, uno, molti) {
  if (!n) return testo;
  return `${testo}${testo.includes(',') ? ',' : ''} e ${n === 1 ? `un altro ${uno}` : `altri ${n} ${molti}`}`;
}
// La riga in fondo al riquadro. `n` null: ce ne sono altri e non si sa quanti.
export function altri(n, genere) {
  if (n === 0) return '';
  if (n === 1) return genere === 'f' ? 'e un\'altra' : 'e un altro';
  return `${genere === 'f' ? 'e altre' : 'e altri'}${n === null ? '' : ` ${n}`}`;
}
export const riquadro = (righe, genere, vuoto, tagliato) => ({ righe, quanti: tagliato ? null : righe.length, genere, vuoto });
export const perData = (a, b) => String(a || '').localeCompare(String(b || ''));

export const SENZA_FORNITORE = 'fornitore non indicato';
export function righeOrdini({ ordini = [], troncato = false }, oggi = oggiRoma(), cantiere = '') {
  const inFila = ordini.map(o => ({ o, tardi: passata(o, oggi), consegna: o.consegnaPrevista ? giorno(o.consegnaPrevista) : '9999' }))
    .sort((a, b) => (b.tardi - a.tardi) || perData(a.consegna, b.consegna) || perData(b.o.data, a.o.data) || b.o.id - a.o.id);
  return riquadro(inFila.map(({ o, tardi }) => {
    const prima = nonArrivate(o)[0] || o.righe[0];
    const commessa = cantiere || o.commessa;
    return {
      titolo: [quando('Ordine del', o.data, oggi) || (o.numero ? '' : 'Ordine senza numero'), o.numero ? numeroDi(o.numero) : ''].filter(Boolean).join(' · ')
        .replace(/^n\./, 'Ordine n.'),
      pillola: tardi ? 'Passata' : '',
      cosa: prima ? conAltri(unitaAttaccate(prima.articolo || '—'), o.righe.length - 1, 'articolo', 'articoli') : '',
      meta: [cantiere ? o.fornitore || SENZA_FORNITORE : o.commessa, o.consegnaPrevista ? `consegna prevista ${breve(o.consegnaPrevista, oggi)}` : 'senza consegna prevista'].filter(Boolean),
      href: commessa ? ordineHref(commessa, o) : '',
    };
  }), 'm', NESSUN_ORDINE, troncato);
}

// `bolle`: le bolle in arrivo delle commesse, ognuna con la sua `commessa`; null finché non sono lette.
export function righeArrivi({ carichi = [], troncato = false }, oggi = oggiRoma(), bolle = null, cantiere = '') {
  const materiali = carichi.filter(eMateriale);
  const fotoDi = bolle ? fotoDelleBolle({ carichi, bolle }) : null;
  const inFila = perBolle(materiali).sort((a, b) => perData(b.arrivato, a.arrivato) || b.id - a.id);
  return riquadro(inFila.map(b => {
    const c = b.righe[0];
    const quanto = typeof c.quantita === 'number' ? `, ${conUnita(c.quantita, c.unita)}` : '';
    const foto = fotoDi ? fotoDi(b.dellaFoto).foto[0] : null;
    return {
      titolo: b.numero ? `Bolla ${numeroDi(b.numero)}` : 'Bolla senza numero',
      cosa: conAltri(`${unitaAttaccate(c.articolo || '—')}${quanto}`, b.righe.length - 1, 'materiale', 'materiali'),
      meta: [cantiere ? b.fornitore || SENZA_FORNITORE : [...new Set(b.righe.map(x => x.commessa).filter(Boolean))].join(', '), quando('arrivata il', b.arrivato, oggi)].filter(Boolean),
      href: foto ? bollaHref(cantiere || foto.commessa, foto) : '',
    };
  }), 'f', carichi.length ? `${SOLO_PRESTAZIONI}.` : NIENTE_ARRIVATO, troncato);
}

// Il collegamento alla copia finisce in un `href`: solo http e https.
function copia(v) {
  try {
    const u = new URL(String(v || ''));
    return ['http:', 'https:'].includes(u.protocol) ? u.href : '';
  } catch {
    return '';
  }
}
export function righeFatture({ righe = [], continua = '', senzaUff = false }, oggi = oggiRoma(), delCantiere = false) {
  const scaduta = r => /^Scaduta/.test(r.stato);
  const inFila = [...righe].sort((a, b) => (scaduta(b) - scaduta(a)) || (scaduta(a) ? perData(a.scadenza || '9999', b.scadenza || '9999') : perData(b.data, a.data)));
  const numero = r => (r.numero ? numeroDi(r.numero) : 'senza numero');
  return riquadro(inFila.map(r => ({
    titolo: delCantiere ? r.fornitore || 'Fornitore non indicato' : `Fattura ${numero(r)}`,
    pillola: r.stato,
    cosa: '',
    meta: [delCantiere ? numero(r) : r.commesse || r.commessa || 'senza cantiere', quando('del', r.data, oggi), scaduta(r) ? quando('scaduta il', r.scadenza, oggi) : ''].filter(Boolean),
    href: copia(r.fattura),
    fuori: true,
  })), 'f', senzaUff ? FRASI.nessunaDiCantiere : FRASI.nessunaFattura, Boolean(continua));
}

// I pronti da inviare restano fuori; con la posta non letta non si sa, e il SAL resta.
export function partiti(dati) {
  const conInvio = dati.invioAttivo && !(dati.posta && dati.posta.letta === false);
  return (dati.sal || []).filter(x => !conInvio || !(daInviare(x) || (statoInvio(x) || {}).caso === 'aperta'));
}
export const nomeSal = x => [typeof x.numero === 'number' ? `SAL ${numeroDi(x.numero)}` : 'SAL', x.serie].filter(Boolean).join(' · ');
export const emessoHref = x => `#/sal/emesso?id=${encodeURIComponent(x.id)}`;

// Solo dal numero del fornitore, mai dal nome. «Nessuno» si dice solo se di ogni SAL si sa di chi è.
export function righeSal(dati, idFornitore, oggi = oggiRoma()) {
  const tutti = dati.sal || [];
  const suoi = partiti(dati).filter(x => x.idFornitore > 0 && x.idFornitore === idFornitore).sort((a, b) => perData(b.data, a.data));
  const collegati = suoi.length > 0 || (!dati.troncato && tutti.every(x => x.idFornitore > 0));
  return {
    ...riquadro(suoi.map(x => ({
      titolo: nomeSal(x),
      cosa: '',
      meta: [x.commessa, quando('emesso il', x.data, oggi)].filter(Boolean),
      href: emessoHref(x),
    })), 'm', !collegati ? FRASI.salNonCollegati : dati.supervisiona === false ? FRASI.nessunSalGirato : FRASI.nessunSal, Boolean(dati.troncato)),
    collegati,
    ...(collegati ? {} : { porta: { testo: FRASI.tuttiISal, href: '#/sal/emessi' } }),
  };
}
