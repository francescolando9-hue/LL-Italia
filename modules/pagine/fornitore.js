// La pagina di un fornitore (dalla 0.83.0): `#/fornitore/<numero dell'anagrafica>`. SOLA LETTURA.
//
// Francesco, 30/12/2026: «Sì, costruisci». In una pagina che cosa è aperto e che cosa è arrivato:
// ordini, arrivi, fatture da pagare, SAL emessi. Ogni riquadro chiede al suo modulo, con la sua
// funzione e il suo permesso: chi non ha un modulo non ne vede il riquadro, e un modulo che non
// risponde non ferma gli altri. Niente copie: le risposte vivono solo nella vista.
//
// Il nome, la partita IVA e il gruppo li dà la prima risposta che li porta (`fornitore`).
import { scappaHtml as e } from '../../core/impostazioni.js';
import { daPc } from '../../core/schermo.js';
import { moduliFornitore } from '../../core/pagina-fornitore.js';
import { vistaModuloNonAttivo } from '../../core/modulo-non-attivo.js';
import { chiama as chiamaMagazzino } from '../magazzino/servizio.js';
import { cercaDelFornitore } from '../stato-fatture/servizio.js';
import { chiama as chiamaSal } from '../sal/servizio.js';
import { ANCORA_DA_PAGARE, righeOrdini, righeArrivi, righeFatture, righeSal, partitaIvaScritta } from './dati.js';
import { assicuraStilePagine, titoloHtml, righeHtml, erroreHtml, ATTESA } from './riquadri.js';

const NUMERO = /^[1-9]\d{0,8}$/;
const NON_IN_ANAGRAFICA = 'Questo fornitore non è nell\'anagrafica: avvisa Francesco.';
// Il server dice che questa persona non ha il modulo: il riquadro non c'è.
const SENZA_MODULO = ['modulo_spento', 'non_abilitato'];

// Le funzioni di prima non conoscono il filtro: la loro risposta, se arriva, è di tutti i fornitori.
export function soloSuo(risposta, id) {
  if (!risposta.fornitore || risposta.fornitore.id !== id) throw Object.assign(new Error('filtro sconosciuto'), { caso: 'inatteso' });
  return risposta;
}
export const leggiOrdini = async id => soloSuo(await chiamaMagazzino('ordini', { fornitore: id }), id);
export const leggiArrivi = async id => soloSuo(await chiamaMagazzino('arrivato', { fornitore: id }), id);
// Le bolle (con la foto) delle commesse degli arrivi, ognuna con la sua commessa. Una commessa che non
// si legge si dice: le sue righe restano testo, e non perché la foto manca.
export async function leggiBolle(carichi) {
  const commesse = [...new Set(carichi.map(c => c.commessa).filter(Boolean))];
  const lette = await Promise.all(commesse.map(commessa => chiamaMagazzino('bolle', { commessa })
    .then(r => ({ commessa, troncata: Boolean(r.troncato), bolle: (r.bolle || []).map(b => ({ ...b, commessa })) }), () => ({ commessa, nonLetta: true, bolle: [] }))));
  return { bolle: lette.flatMap(l => l.bolle), nonLette: lette.filter(l => l.nonLetta).map(l => l.commessa), troncate: lette.filter(l => l.troncata).map(l => l.commessa) };
}
async function leggiFatture(id) {
  const senzaUff = !daPc();
  return { ...await cercaDelFornitore({ idFornitore: id, stato: ANCORA_DA_PAGARE, ...(senzaUff ? { senzaUff } : {}) }), senzaUff };
}

// `leggi(id)` → la risposta; `righe(risposta, id)` → il riquadro; `dopo(risposta)` → ciò che si legge
// dopo aver disegnato, da ridare a `righe`.
const RIQUADRI = [
  {
    chiave: 'ordini', modulo: 'magazzino', titolo: 'Ordini aperti', conta: true, errore: 'Gli ordini non si leggono adesso.',
    href: id => `#/magazzino/tutti/ordini?fornitore=${id}`, leggi: leggiOrdini, righe: r => righeOrdini(r),
  },
  {
    chiave: 'arrivato', modulo: 'magazzino', titolo: 'Arrivato', errore: 'Gli arrivi non si leggono adesso.',
    href: id => `#/magazzino/tutti/arrivato?fornitore=${id}`, leggi: leggiArrivi, righe: (r, id, bolle) => righeArrivi(r, undefined, bolle), dopo: r => leggiBolle(r.carichi || []),
  },
  {
    chiave: 'fatture', modulo: 'stato-fatture', titolo: 'Fatture da pagare', conta: true, errore: 'Le fatture non si leggono adesso.',
    href: id => `#/stato-fatture?${new URLSearchParams({ stato: ANCORA_DA_PAGARE, idFornitore: id })}`, leggi: leggiFatture, righe: r => righeFatture(r),
  },
  {
    // Finché i SAL non hanno il fornitore il titolo è testo: agli emessi, senza filtro, porta la frase.
    chiave: 'sal', modulo: 'sal', titolo: 'SAL emessi', errore: 'I SAL non si leggono adesso.',
    href: (id, r) => (r && r.collegati ? `#/sal/emessi?idFornitore=${id}` : ''), leggi: () => chiamaSal('emessi'), righe: (r, id) => righeSal(r, id),
  },
];

export function vistaFornitore(el, sotto) {
  assicuraStilePagine();
  el.classList.add('pu-pagina');
  const moduli = moduliFornitore();
  if (moduli.length === 0) {
    vistaModuloNonAttivo(el, { id: 'fornitore', titolo: 'Fornitore' });
    return;
  }
  const nonInAnagrafica = () => {
    el.classList.add('pu-sola');
    el.innerHTML = `<section class="pu-riquadro" data-caso="fornitore_sconosciuto"><div class="vuoto"><span class="vuoto-segno" aria-hidden="true">?</span><p class="vuoto-frase">${e(NON_IN_ANAGRAFICA)}</p></div></section>`;
  };
  if (!NUMERO.test(sotto)) {
    nonInAnagrafica();
    return;
  }
  const id = Number(sotto);
  el.innerHTML = `
    <header class="pu-testa" id="pu-testa"><h1 class="titolo-pagina">Fornitore</h1></header>
    <div class="pu-griglia" id="pu-griglia"></div>
    <p class="pu-piede" id="pu-piede"></p>`;
  const testa = el.querySelector('#pu-testa');
  const griglia = el.querySelector('#pu-griglia');
  // `el` è lo spazio condiviso del router: chi arriva tardi non disegna sulla pagina di un altro.
  const ancora = () => el.contains(griglia);

  let nome = '';
  const scriviTesta = f => {
    if (nome || !f || !f.nome) return;
    nome = f.nome;
    const altre = f.gruppo || [];
    testa.innerHTML = `<h1 class="titolo-pagina">${e(f.nome)}</h1>
      ${f.partitaIva ? `<p class="pu-piva">P. IVA <span class="pu-nb">${e(partitaIvaScritta(f.partitaIva))}</span></p>` : ''}
      ${altre.length ? `<div class="pu-gemella"><span>${altre.length === 1 ? 'Stesso gruppo, altra partita IVA:' : 'Stesso gruppo, altre partite IVA:'}</span>${altre.map(g => `<a href="#/fornitore/${g.id}">${e(g.nome)} ›</a>`).join('')}</div>` : ''}`;
  };
  const conta = () => el.classList.toggle('pu-sola', griglia.children.length === 1);

  const vivi = RIQUADRI.filter(q => moduli.includes(q.modulo)).map(q => {
    const box = document.createElement('section');
    box.className = 'pu-riquadro';
    box.dataset.riquadro = q.chiave;
    griglia.appendChild(box);
    // `letto`: il riquadro mostra dati di questo fornitore; i SAL non collegati no.
    const scrivi = (dentro, dati = null) => { box.toggleAttribute('data-letto', Boolean(dati) && dati.collegati !== false); box.innerHTML = `${titoloHtml(q.titolo, q.href(id, dati), q.conta && dati ? dati.quanti : null)}${dentro}`; };
    const carica = async () => {
      scrivi(ATTESA);
      try {
        const r = await q.leggi(id);
        if (!ancora()) return;
        scriviTesta(r.fornitore);
        const mostra = extra => { const dati = q.righe(r, id, extra); scrivi(righeHtml(dati), dati); return dati; };
        const dati = mostra();
        if (q.dopo && dati.righe.length) {
          const extra = await q.dopo(r);
          if (ancora()) mostra(extra);
        }
      } catch (err) {
        if (!ancora()) return;
        if (err.caso === 'fornitore_sconosciuto') {
          nonInAnagrafica();
          return;
        }
        if (SENZA_MODULO.includes(err.caso)) {
          box.remove();
          conta();
          if (!griglia.children.length) vistaModuloNonAttivo(el, { id: 'fornitore', titolo: 'Fornitore' });
          return;
        }
        console.warn(`Fornitore, ${q.chiave}: ${err.caso || err.message}`);
        scrivi(erroreHtml(q.errore));
        box.querySelector('.pu-riprova').addEventListener('click', () => carica().then(aggiornato));
      }
    };
    return carica;
  });
  const aggiornato = () => {
    if (!ancora() || !griglia.querySelector('.pu-riquadro[data-letto]')) return;
    const ora = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
    el.querySelector('#pu-piede').textContent = `Aggiornato alle ${ora}`;
  };
  conta();
  Promise.all(vivi.map(carica => carica())).then(aggiornato);
}
