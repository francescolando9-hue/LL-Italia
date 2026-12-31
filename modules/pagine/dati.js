// Dalle risposte dei moduli alle righe dei riquadri (dalla 0.83.0). Solo conti e testi: niente rete e
// niente HTML. Le regole («passata», «materiale», «pronto da inviare») restano quelle dei moduli.
//
// Una riga: { titolo, cosa, meta: [pezzi che non vanno a capo], pillola, href, fuori }. `href` vuoto:
// la riga è testo. Un riquadro: { righe, quanti, genere, vuoto }; `quanti` è null se l'elenco è tagliato.
// Ordini, arrivi e fatture servono a due pagine: «Fornitore» scrive il cantiere di ogni riga, «Commessa»
// (dati-commessa.js) passa il suo `cantiere` e la riga scrive il fornitore.
import {
  passata, nonArrivate, eMateriale, perBolle, fotoDelleBolle, numeroDi, ordineHref, bollaHref, giorno, giornoDiRoma,
  NESSUN_ORDINE, NIENTE_ARRIVATO, SOLO_PRESTAZIONI, FRASI_SENZA_COLLEGAMENTO, senzaFoto,
} from '../magazzino/fornitori.js';
import { statoInvio, daInviare } from '../sal/passi.js';
import { fraseApertura } from '../stato-fatture/index.js';
import { eScaduta, scadutePrima } from '../stato-fatture/servizio.js';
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
  // Chi non supervisiona, da lì, trova solo i suoi.
  iTuoiSal: 'apri i tuoi SAL',
  // Per quando i SAL avranno il fornitore (Designer, 30/12/2026): oggi nessuno ce l'ha.
  salSenzaFornitore: 'Alcuni SAL non hanno ancora il fornitore.',
  salNonInviati: 'Ci sono SAL di questo fornitore non ancora inviati.',
  // Perché una riga non si apre, in fondo alla riga grigia.
  senzaCopia: 'senza copia',
  fotoNonLette: 'foto non lette adesso',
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

// « e un altro materiale», «, e altri 2 materiali»: la coda dopo il primo.
const eAltri = (testo, n, uno, molti) => (!n ? '' : `${testo.includes(',') ? ',' : ''} e ${n === 1 ? `un altro ${uno}` : `altri ${n} ${molti}`}`);
// La riga in fondo al riquadro. `n` null: ce ne sono altri e non si sa quanti.
export function altri(n, genere) {
  if (n === 0) return '';
  if (n === 1) return genere === 'f' ? 'e un\'altra' : 'e un altro';
  return `${genere === 'f' ? 'e altre' : 'e altri'}${n === null ? '' : ` ${n}`}`;
}
export const riquadro = (righe, genere, vuoto, tagliato) => ({ righe, quanti: tagliato ? null : righe.length, genere, vuoto });
export const perData = (a, b) => String(a || '').localeCompare(String(b || ''));

export const SENZA_FORNITORE = 'fornitore non indicato';
// «, uno con consegna prevista passata»: ciò che è in ritardo e sta oltre le prime tre righe.
// O «, senza consegna prevista», se nessuna ce l'ha.
function passateNascoste(nascoste) {
  const n = nascoste.filter(r => r.pillola === 'Passata').length;
  if (n === 0) return nascoste.every(r => r.senzaConsegna) ? ', senza consegna prevista' : '';
  const chi = nascoste.length === 1 ? '' : n === nascoste.length ? 'tutti ' : n === 1 ? 'uno ' : `${n} `;
  return `, ${chi}con consegna prevista passata`;
}
export function righeOrdini({ ordini = [], troncato = false }, oggi = oggiRoma(), cantiere = '') {
  const inFila = ordini.map(o => ({ o, tardi: passata(o, oggi), consegna: o.consegnaPrevista ? giorno(o.consegnaPrevista) : '9999' }))
    .sort((a, b) => (b.tardi - a.tardi) || perData(a.consegna, b.consegna) || perData(b.o.data, a.o.data) || b.o.id - a.o.id);
  return { eccezioni: passateNascoste, ...riquadro(inFila.map(({ o, tardi }) => {
    const prima = nonArrivate(o)[0] || o.righe[0];
    const commessa = cantiere || o.commessa;
    const primo = prima ? unitaAttaccate(prima.articolo || '—') : '';
    // Senza virgola e senza «articoli»: a 360 la misura deve starci (Designer, 31/12/2026).
    const altriArticoli = o.righe.length - 1;
    const fine = altriArticoli > 0 ? ` e ${altriArticoli === 1 ? 'un altro' : `altri ${altriArticoli}`}` : '';
    return {
      ordine: true,
      senzaConsegna: !o.consegnaPrevista,
      titolo: [quando('Ordine del', o.data, oggi) || (o.numero ? '' : 'Ordine senza numero'), o.numero ? numeroDi(o.numero) : ''].filter(Boolean).join(' · ')
        .replace(/^n\./, 'Ordine n.'),
      pillola: tardi ? 'Passata' : '',
      cosa: `${primo}${fine}`,
      fine,
      meta: [cantiere ? o.fornitore || SENZA_FORNITORE : o.commessa, o.consegnaPrevista ? `consegna ${breve(o.consegnaPrevista, oggi)}` : 'senza consegna prevista'].filter(Boolean),
      href: commessa ? ordineHref(commessa, o) : '',
    };
  }), 'm', NESSUN_ORDINE, troncato) };
}

// `lettura`: { bolle, nonLette, troncate }: le bolle in arrivo, ognuna con la sua `commessa`, e i cantieri di cui
// non si sono lette o non si sono lette tutte; null finché non si sa.
// Perché la bolla di una riga non si apre. «senza foto» solo quando è certo.
function percheSenzaFoto(b, { nonLette, troncate }) {
  const di = elenco => b.righe.some(x => elenco.includes(x.commessa));
  if (senzaFoto(b.dellaFoto)) return FRASI_SENZA_COLLEGAMENTO.senzaFoto;
  if (di(nonLette)) return FRASI.fotoNonLette;
  if (!b.dellaFoto.idClient) return FRASI_SENZA_COLLEGAMENTO.senzaFoto;
  return di(troncate) ? FRASI_SENZA_COLLEGAMENTO.nonLetta : FRASI_SENZA_COLLEGAMENTO.nonTrovata;
}
export function righeArrivi({ carichi = [], troncato = false }, oggi = oggiRoma(), lettura = null, cantiere = '') {
  // Nella pagina di un cantiere la riga non ripete il suo codice.
  const materiali = carichi.filter(eMateriale).map(c => (cantiere ? { ...c, commessa: cantiere } : c));
  const fotoDi = lettura ? fotoDelleBolle({ carichi, bolle: lettura.bolle }) : null;
  const inFila = perBolle(materiali).sort((a, b) => perData(b.arrivato, a.arrivato) || b.id - a.id);
  return { soloRecenti: true, ...riquadro(inFila.map(b => {
    const c = b.righe[0];
    const primo = unitaAttaccate(c.articolo || '—');
    const quanto = typeof c.quantita === 'number' ? `, ${conUnita(c.quantita, c.unita)}` : '';
    const foto = fotoDi ? fotoDi(b.dellaFoto).foto[0] : null;
    return {
      titolo: b.numero ? `Bolla ${numeroDi(b.numero)}` : 'Bolla senza numero',
      cosa: `${primo}${quanto}${eAltri(`${primo}${quanto}`, b.righe.length - 1, 'materiale', 'materiali')}`,
      meta: [cantiere ? b.fornitore || SENZA_FORNITORE : [...new Set(b.righe.map(x => x.commessa).filter(Boolean))].join(', '), quando('arrivata il', b.arrivato, oggi), lettura && !foto ? percheSenzaFoto(b, lettura) : ''].filter(Boolean),
      href: foto ? bollaHref(cantiere || foto.commessa, foto) : '',
    };
  }), 'f', carichi.length ? `${SOLO_PRESTAZIONI}.` : NIENTE_ARRIVATO, troncato) };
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
  const inFila = scadutePrima(righe);
  const numero = r => (r.numero ? numeroDi(r.numero) : 'senza numero');
  return { nota: viste => fraseApertura(viste.map(v => ({ fattura: v.href }))), ...riquadro(inFila.map(r => ({
    titolo: delCantiere ? r.fornitore || 'Fornitore non indicato' : `Fattura ${numero(r)}`,
    pillola: r.stato,
    cosa: '',
    meta: [delCantiere ? numero(r) : r.commesse || r.commessa || 'senza cantiere', quando('del', r.data, oggi), eScaduta(r) ? quando('scaduta il', r.scadenza, oggi) : '', copia(r.fattura) ? '' : FRASI.senzaCopia].filter(Boolean),
    href: copia(r.fattura),
    fuori: true,
  })), 'f', senzaUff ? FRASI.nessunaDiCantiere : FRASI.nessunaFattura, Boolean(continua)) };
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
  const mancano = tutti.some(x => !(x.idFornitore > 0));
  const nonInviati = suoi.length === 0 && tutti.some(x => x.idFornitore > 0 && x.idFornitore === idFornitore);
  const collegati = suoi.length > 0 || nonInviati || (!dati.troncato && !mancano);
  return {
    ...riquadro(suoi.map(x => ({
      titolo: nomeSal(x),
      cosa: '',
      meta: [x.commessa, quando('emesso il', x.data, oggi)].filter(Boolean),
      href: emessoHref(x),
    })), 'm', !collegati ? FRASI.salNonCollegati : nonInviati ? FRASI.salNonInviati : dati.supervisiona === false ? FRASI.nessunSalGirato : FRASI.nessunSal, Boolean(dati.troncato)),
    soloRecenti: true,
    collegati,
    ...(mancano ? { nota: () => FRASI.salSenzaFornitore } : {}),
    ...(collegati ? {} : { porta: { testo: dati.supervisiona === false ? FRASI.iTuoiSal : FRASI.tuttiISal, href: '#/sal/emessi' } }),
  };
}
