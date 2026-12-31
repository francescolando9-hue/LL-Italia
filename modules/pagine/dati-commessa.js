// Le righe dei riquadri di «Commessa» (dalla 0.84.0): solo conti e testi, come dati.js. Le regole («ferma da»,
// «da registrare», «passata», «materiale») restano quelle dei moduli.
//
// Fatture, arrivi e SAL dicono che ce ne sono altri, mai quanti: dal conteggio ci si avvicina al costo
// (Designer, 30/12/2026).
import { bollaHref, giornoDiRoma } from '../magazzino/fornitori.js';
import { DA_REGISTRARE, giornoMeseOra, dataOraIt } from '../magazzino/index.js';
import { parolaStato } from '../magazzino/stati.js';
import { SOLO_PRESTAZIONI_ARRIVATE } from '../magazzino/materiali.js';
import { titoloDi, luogo, urgenzaDi, fraseAttesa } from '../segnalazioni/index.js';
import { quandoFoto } from '../../core/foto-vista.js';
import { etichettaFaseOLotto } from '../../core/anagrafica.js';
import { conData } from '../../core/parole.js';
import * as base from './dati.js';

const { oggiRoma, perData, quando, riquadro } = base;

export const FRASI = {
  nessunaSegnalazione: 'Nessuna segnalazione aperta.',
  nessunOrdine: 'Nessun ordine aperto per questo cantiere.',
  nessunaBolla: 'Nessuna bolla da registrare.',
  // Il server legge le ultime 500 bolle del cantiere: oltre, delle più vecchie non si sa.
  nessunaBollaRecente: 'Nessuna bolla da registrare fra le più recenti.',
  // Non «niente di arrivato»: accanto, «Bolle da registrare» può averne (Designer, 30/12/2026).
  nessunMateriale: 'Nessun materiale ancora registrato in questo cantiere.',
  nessunSalGirato: 'Nessun SAL emesso di questo cantiere girato a te.',
  nessunSalRecente: 'Nessun SAL di questo cantiere fra i più recenti.',
  // I non partiti non sono righe del riquadro, ma nello Storico o in «Da fare» ci sono.
  salNonInviati: 'Ci sono SAL di questo cantiere non ancora inviati.',
  nessunaFoto: 'Nessuna foto arrivata negli ultimi 7 giorni per questo cantiere.',
};

const TONI = { ferma: 'rosso', attenzione: 'attesa' };
export function righeSegnalazioni(segnalazioni, cantiere, io, adesso = new Date()) {
  const inFila = segnalazioni.filter(s => s.stato === 'Aperta' && s.commessa === cantiere)
    .map(s => ({ s, u: urgenzaDi(s, adesso) }))
    .sort((a, b) => (b.u.giorni ?? -1) - (a.u.giorni ?? -1) || titoloDi(a.s).localeCompare(titoloDi(b.s), 'it'));
  return riquadro(inFila.map(({ s, u }) => ({
    titolo: titoloDi(s),
    pillola: u.livello === 'normale' ? '' : fraseAttesa(u),
    tono: TONI[u.livello] || '',
    cosa: '',
    meta: [luogo(s), s.toccaA === io ? { testo: 'tocca a te', forte: true } : s.toccaA ? `tocca a ${s.toccaA}` : ''].filter(Boolean),
    href: `#/segnalazioni/scheda?id=${encodeURIComponent(s.idSegnalazione)}`,
  })), 'f', FRASI.nessunaSegnalazione, false);
}

// «, uno con consegna prevista passata»: ciò che è in ritardo e sta oltre le prime tre righe.
// O «, senza consegna prevista», se nessuna ce l'ha.
function passateNascoste(nascoste) {
  const n = nascoste.filter(r => r.pillola === 'Passata').length;
  if (n === 0) return nascoste.every(r => r.senzaConsegna) ? ', senza consegna prevista' : '';
  const chi = nascoste.length === 1 ? '' : n === nascoste.length ? 'tutti ' : n === 1 ? 'uno ' : `${n} `;
  return `, ${chi}con consegna prevista passata`;
}
export function righeOrdini(risposta, cantiere, oggi = oggiRoma()) {
  return { ...base.righeOrdini(risposta, oggi, cantiere), vuoto: FRASI.nessunOrdine, eccezioni: passateNascoste };
}

// Dalla più vecchia: è quella che aspetta di più.
export function righeBolle({ bolle = [], troncato = false }, cantiere, oggi = oggiRoma()) {
  const inFila = bolle.filter(b => DA_REGISTRARE.includes(b.stato)).sort((a, b) => (Date.parse(a.scattata) || 0) - (Date.parse(b.scattata) || 0) || a.id - b.id);
  return { soloRecenti: true, ...riquadro(inFila.map(b => {
    const diAdesso = giornoDiRoma(b.scattata).slice(0, 4) === oggi.slice(0, 4);
    const data = diAdesso ? giornoMeseOra(b.scattata) : dataOraIt(b.scattata);
    return {
      titolo: data ? conData('Bolla del', data) : 'Bolla senza data',
      pillola: parolaStato(b.stato),
      bolla: b.stato,
      cosa: '',
      meta: b.da ? [`mandata da ${b.da}`] : [],
      href: bollaHref(cantiere, b),
    };
  }), 'f', troncato ? FRASI.nessunaBollaRecente : FRASI.nessunaBolla, troncato) };
}

// Le scadute si leggono a parte: sono le prime a vedersi, e in un cantiere con molte fatture le più vecchie
// starebbero oltre la prima pagina. La stessa fattura arriva da tutte e due le letture.
const chiaveFattura = r => r.id || r.chiave || JSON.stringify([r.fornitore, r.numero, r.data]);
export function unisciFatture(scadute, tutte) {
  return {
    righe: [...new Map([...scadute.righe, ...tutte.righe].map(r => [chiaveFattura(r), r])).values()],
    continua: scadute.continua || tutte.continua,
    soloPrincipale: [scadute, tutte].some(r => r.soloPrincipale !== false),
  };
}
export const righeFatture = (risposta, oggi = oggiRoma()) => ({ ...base.righeFatture(risposta, oggi, true), senzaQuanti: true });

export function righeArrivi(risposta, cantiere, oggi = oggiRoma(), lettura = null) {
  return { ...base.righeArrivi(risposta, oggi, lettura, cantiere), vuoto: (risposta.carichi || []).length ? SOLO_PRESTAZIONI_ARRIVATE : FRASI.nessunMateriale, senzaQuanti: true };
}

export function righeSalDi(dati, cantiere, oggi = oggiRoma()) {
  const delCantiere = x => x.commessa === cantiere;
  const suoi = base.partiti(dati).filter(delCantiere).sort((a, b) => perData(b.data, a.data));
  const nonInviati = suoi.length === 0 && (dati.sal || []).some(delCantiere);
  const vuoto = nonInviati ? FRASI.salNonInviati
    : dati.supervisiona === false ? FRASI.nessunSalGirato
      : dati.troncato ? FRASI.nessunSalRecente : base.FRASI.nessunSal;
  return {
    ...riquadro(suoi.map(x => ({
      titolo: x.fornitore || 'Fornitore non indicato',
      cosa: '',
      meta: [base.nomeSal(x), quando('emesso il', x.data, oggi)].filter(Boolean),
      href: base.emessoHref(x),
    })), 'm', vuoto, Boolean(dati.troncato)),
    soloRecenti: true,
    senzaQuanti: true,
    ...(dati.supervisiona === false ? { titolo: 'I tuoi SAL' } : {}),
    // Lo Storico i SAL da inviare li nasconde: stanno in «Da fare».
    ...(nonInviati ? { apre: '#/sal' } : {}),
  };
}

export const FOTO_IN_VISTA = 4;
// I video non hanno un'anteprima: restano nelle «Ultime foto» del modulo.
const fotoVere = righe => righe.filter(r => r.genere !== 'video');
// Il server dà l'elenco a parti, dall'ultima arrivata. Qui contano gli scatti, e molte foto vecchie caricate insieme
// starebbero davanti: si leggono tutte le parti, quattro insieme, fino a dieci (trecento foto in sette giorni).
const PARTI_FOTO = 10;
const INSIEME = 4;
export async function leggiUltimeFoto(chiedi) {
  const prima = await chiedi(0);
  const passo = prima.righe.length;
  const altre = [];
  for (let da = passo; passo > 0 && da < prima.totale && altre.length < PARTI_FOTO - 1; da += passo) altre.push(da);
  const righe = [...prima.righe];
  for (let i = 0; i < altre.length; i += INSIEME) {
    for (const parte of await Promise.all(altre.slice(i, i + INSIEME).map(da => chiedi(da)))) righe.push(...parte.righe);
  }
  // Una foto arrivata fra una parte e l'altra sposta l'elenco: la stessa può tornare due volte.
  return { ...prima, righe: [...new Map(righe.map(r => [r.idClient, r])).values()] };
}
export function ultimeFoto({ righe = [] }, oggi = oggiRoma()) {
  // «26/12/2026 alle 15:20» → l'ordine è per anno, mese, giorno e ora.
  const ordine = r => quandoFoto(r).replace(/^(\d{2})\/(\d{2})\/(\d{4})/, '$3$2$1');
  return fotoVere(righe).sort((a, b) => ordine(b).localeCompare(ordine(a))).slice(0, FOTO_IN_VISTA).map(r => ({
    nome: r.idClient,
    titolo: etichettaFaseOLotto(r.fase) || r.fase || 'Fase non indicata',
    quando: quandoFoto(r).replace(`/${oggi.slice(0, 4)} `, ' '),
    riga: r,
  }));
}
