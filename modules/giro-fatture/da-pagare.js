// Modulo «Da pagare» (dalla 0.71.0): per la contabilità, le fatture autorizzate
// e registrate dal giro che non risultano pagate. Decisione di Francesco del
// 17/12/2026 22:1x: «basta che veda il da pagare»: nessuna spunta, niente da
// scrivere; se la fattura è registrata in Matrix lo dice la lettura del PC 24/7.
// L'ordine di pagamento lo tengono le Fatture.
//
// Alla chiusura del giro arriva la notifica (sezione «Notifiche», la stessa
// delle Segnalazioni: l'iscrizione è della persona del dispositivo). La mail
// alla contabilità è decisa ma oggi non parte (28/12/2026). Totali per società
// in testa, poi l'elenco per società e scadenza, con la copia leggibile.
//
// Da PC (30/12/2026): «chi pago, quanto, entro quando». Un gruppo per società e
// scadenza, dentro una riga per fornitore; con più fatture la riga si apre. Si
// scrive solo l'eccezione («non ancora in contabilità», «senza copia»). Al
// telefono resta una scheda per fattura.
import { scappaHtml } from '../../core/impostazioni.js';
import { naviga } from '../../core/router.js';
import { registrato, moduloAcceso, personaDelDispositivo } from '../../core/accesso.js';
import { riquadroRiepilogo } from '../../core/home.js';
import { daPc } from '../../core/schermo.js';
import { sezioneNotifiche, attivaNotifiche } from '../segnalazioni/notifiche.js';
import {
  chiama, fraseDi, DA_RIPROVARE, rileggiConta, contaAttuale, euro, giornoIt, giornoScadenza, oraIt,
} from './servizio.js';
import { haModuli, numeroCollegato, commesseDi } from './index.js';

export const ROTTA = '#/da-pagare';
const e = scappaHtml;
export const TESTI = {
  titolo: 'Da pagare',
  senzaRegistrazione: '«Da pagare» si legge da un dispositivo registrato: registralo dalle Impostazioni.',
  vuoto: 'Nessuna fattura da pagare.',
  inRegistrazione: n => `${n} ${n === 1 ? 'fattura autorizzata è' : 'fatture autorizzate sono'} in registrazione: ${n === 1 ? 'compare' : 'compaiono'} qui appena il giro ${n === 1 ? 'la scrive' : 'le scrive'}.`,
};

function assicuraStile() {
  for (const nome of ['giro-fatture', 'da-pagare']) {
    if (document.getElementById(`stile-${nome}`)) continue;
    const l = document.createElement('link');
    l.id = `stile-${nome}`;
    l.rel = 'stylesheet';
    l.href = `./modules/giro-fatture/${nome}.css`;
    document.head.appendChild(l);
  }
}

// Le somme si fanno in centesimi: le somme dei gruppi devono fare la tessera al centesimo.
const somma = righe => righe.reduce((t, r) => t + Math.round((Number(r.totale) || 0) * 100), 0) / 100;
const nFatture = n => `${n} ${n === 1 ? 'fattura' : 'fatture'}`;
// Un gruppo per società e scadenza, dentro uno per fornitore, nell'ordine dell'elenco.
export function raggruppaPagamenti(righe) {
  const gruppi = new Map();
  for (const r of righe) {
    const scadenza = giornoScadenza(r.scadenza);
    const chiave = JSON.stringify([r.societa, scadenza]);
    if (!gruppi.has(chiave)) gruppi.set(chiave, { societa: r.societa, scadenza, righe: [], fornitori: new Map() });
    const g = gruppi.get(chiave);
    g.righe.push(r);
    if (!g.fornitori.has(r.fornitore)) g.fornitori.set(r.fornitore, []);
    g.fornitori.get(r.fornitore).push(r);
  }
  return [...gruppi.values()].map(g => ({
    ...g,
    totale: somma(g.righe),
    fornitori: [...g.fornitori].map(([nome, fatture]) => ({ nome, fatture, totale: somma(fatture) })),
  }));
}
// ◭, il segno di «Scaduta, autorizzata» del master (qui le fatture sono tutte autorizzate).
const SEGNO_SCADUTA = '<svg class="dp-segno" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><path d="M7 1.2V12.5H.8z" fill="currentColor"/><path d="M7 1.2l6.2 11.3H.8z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';
const commesseIn = fatture => [...new Set(fatture.flatMap(r => String(r.commesse || '').split(',').map(x => x.trim())).filter(Boolean))].join(', ');
const NON_IN_CONTABILITA = 'non ancora in contabilità';

// La tabella da PC. `aperti` sono i fornitori aperti, per società, scadenza e nome.
function tabellaPagamenti(righe, societa, aperti, oggi) {
  const titoloNumero = r => (r.registrataMatrix && r.protocollo ? ` title="Protocollo ${e(r.protocollo)}"` : '');
  const fattura = r => `<span class="dp-fattura"><span${titoloNumero(r)}>${numeroCollegato(r.numero, r.idStatoFatture)} del ${e(giornoIt(r.data))}</span>${r.copia
    ? `<button type="button" class="dp-copia" aria-label="${e(`PDF della fattura ${r.numero} di ${r.fornitore}`)}">PDF ›</button>`
    : '<span class="dp-grigio" title="Copia leggibile non ancora pronta">senza copia</span>'}</span>`;
  // Due collegamenti per riga, col PDF: se il numero apre la scheda, la commessa resta testo (è collegata lì).
  const collegata = r => (numeroCollegato(r.numero, r.idStatoFatture).startsWith('<a') ? 0 : 1);
  const eccezione = testo => `<span class="dp-eccezione">${e(testo)}</span>`;
  let n = 0;
  const fornitore = (g, f) => {
    const chiave = JSON.stringify([g.societa, g.scadenza, f.nome]);
    const mancano = f.fatture.filter(r => !r.registrataMatrix).length;
    if (f.fatture.length === 1) {
      const r = f.fatture[0];
      return `<tr class="dp-riga" data-chiave="${e(r.chiave)}">
        <td><span class="dp-chi"><span>${e(f.nome)}</span>${mancano ? eccezione(NON_IN_CONTABILITA) : ''}</span></td>
        <td>${fattura(r)}</td><td>${commesseDi(commesseIn(f.fatture), collegata(r)) || '—'}</td><td class="gf-num">${e(euro(f.totale))}</td><td></td></tr>`;
    }
    n += 1;
    const su = aperti.has(chiave);
    const ids = f.fatture.map((r, i) => `dp-f-${n}-${i}`);
    return `<tr class="dp-riga dp-gruppata${su ? ' dp-aperta' : ''}" data-fornitore="${e(chiave)}">
        <td><span class="dp-chi"><span>${e(f.nome)}</span>${mancano ? eccezione(mancano === f.fatture.length ? NON_IN_CONTABILITA : `${mancano} ${NON_IN_CONTABILITA}`) : ''}</span></td>
        <td>${nFatture(f.fatture.length)}</td><td>${commesseDi(commesseIn(f.fatture), 2) || '—'}</td><td class="gf-num">${e(euro(f.totale))}</td>
        <td><button type="button" class="dp-apri" aria-expanded="${su}" aria-controls="${ids.join(' ')}" aria-label="${e(`Fatture di ${f.nome}`)}"><span aria-hidden="true">›</span></button></td></tr>
      ${f.fatture.map((r, i) => `<tr class="dp-sotto" id="${ids[i]}" data-chiave="${e(r.chiave)}"${su ? '' : ' hidden'}>
        <td>${r.registrataMatrix ? '' : eccezione(NON_IN_CONTABILITA)}</td><td>${fattura(r)}</td><td>${commesseDi(commesseIn([r]), collegata(r)) || '—'}</td><td class="gf-num">${e(euro(r.totale))}</td><td></td></tr>`).join('')}`;
  };
  const scadenza = g => {
    if (!g.scadenza) return '<span>senza scadenza</span>';
    // Una nota di credito non scade: un gruppo di sole note non si segna, e dice solo il giorno.
    if (!g.righe.some(r => Number(r.totale) > 0)) return `<span>${e(giornoIt(g.scadenza))}</span>`;
    if (g.scadenza < oggi) return `<span class="dp-scaduta">${SEGNO_SCADUTA}scaduta il ${e(giornoIt(g.scadenza))}</span>`;
    return `<span>${societa ? 'Scade' : 'scade'} il ${e(giornoIt(g.scadenza))}</span>`;
  };
  return `<table class="dp-elenco">
    <colgroup><col class="dp-c-fornitore"><col class="dp-c-fatture"><col class="dp-c-commesse"><col class="dp-c-totale"><col class="dp-c-apri"></colgroup>
    <thead><tr><th scope="col">Fornitore</th><th scope="col">Fatture</th><th scope="col">Commesse</th><th scope="col">Totale</th><th aria-hidden="true"></th></tr></thead>
    ${raggruppaPagamenti(righe).map(g => `<tbody data-societa="${e(g.societa)}" data-scadenza="${e(g.scadenza)}">
      <tr class="dp-gruppo"><th colspan="5" scope="rowgroup"><span class="dp-gruppo-testa">
        <span class="dp-gruppo-nome">${societa ? '' : `<span>${e(g.societa)}</span><span aria-hidden="true">·</span>`}${scadenza(g)}</span>
        <span class="dp-gruppo-somma">${nFatture(g.righe.length)} · ${e(euro(g.totale))}</span></span></th></tr>
      ${g.fornitori.map(f => fornitore(g, f)).join('')}</tbody>`).join('')}</table>`;
}

const haPagare = () => registrato() && moduloAcceso('da-pagare');
let turno = 0;
let pdfUrl = '';

function vista(el, sotto, parametri) {
  assicuraStile();
  const mio = ++turno;
  const ancora = () => mio === turno && el.isConnected;
  if (sotto) { naviga(ROTTA, true); return; }
  el.classList.add('gf-vista');
  if (daPc()) el.classList.add('vista-larga', 'vista-scorre');
  if (!registrato()) {
    el.innerHTML = `<div class="avviso avviso-attenzione" data-caso="non_registrato"><span>${e(TESTI.senzaRegistrazione)}</span>
      <a class="btn btn-secondario btn-piccolo" href="#/impostazioni">Apri le impostazioni</a></div>`;
    return;
  }
  const p = parametri && parametri.get ? parametri : new URLSearchParams();
  let societa = p.get('societa') || '';
  const aperti = new Set();
  el.innerHTML = '<div class="dp-pagina"><p class="tenue" aria-busy="true">Carico le fatture da pagare…</p></div>';
  chiama('da-pagare').then(d => {
    if (!ancora()) return;
    const operatore = (personaDelDispositivo() || {}).firma || '';
    const disegna = () => {
      const righe = societa ? d.righe.filter(r => r.societa === societa) : d.righe;
      const totale = d.perSocieta.reduce((t, s) => t + s.totale, 0);
      const pc = daPc();
      // Da PC la tabella; al telefono una scheda per fattura col PDF alto 56 (Designer, 18/12/2026).
      const tabella = () => tabellaPagamenti(righe, societa, aperti, giornoScadenza(new Date().toISOString()));
      // Qui la commessa resta testo: la sua zona da 56 coprirebbe quella del numero e il pulsante PDF. È collegata nella scheda.
      const schede = () => `<ul class="dp-schede">${righe.map(r => `<li class="dp-scheda" data-chiave="${e(r.chiave)}">
            <span class="dp-scheda-testa"><span>${e(r.fornitore)}</span><span>${e(euro(r.totale))}</span></span>
            <p class="dp-scheda-dati">${e(r.societa)} · ${numeroCollegato(r.numero, r.idStatoFatture)} del ${e(giornoIt(r.data))} · scadenza ${e(giornoIt(r.scadenza)) || '—'}<br>Commesse ${e(r.commesse) || '—'} · ${r.registrataMatrix ? `<span title="Protocollo ${e(r.protocollo)}">registrata in contabilità</span>` : '<span class="tenue">non ancora in contabilità</span>'}</p>
            ${r.copia ? '<button type="button" class="btn btn-secondario dp-copia">PDF</button>' : '<p class="tenue dp-scheda-dati">Copia leggibile non ancora pronta.</p>'}</li>`).join('')}</ul>`;
      el.innerHTML = `<div class="dp-pagina${pc ? ' dp-pc' : ''}">
        ${pc && !d.inRegistrazione ? '' : `<header class="gf-testa">${pc ? '' : `<div class="gf-testa-riga">
          <span class="gf-info tenue">${d.righe.length} ${d.righe.length === 1 ? 'fattura' : 'fatture'} · ${e(euro(totale))}</span></div>`}
          ${d.inRegistrazione ? `<p class="tenue" id="dp-in-registrazione">${e(TESTI.inRegistrazione(d.inRegistrazione))}</p>` : ''}
        </header>`}
        <div class="dp-societa" role="group" aria-label="Totali per società">
          <button type="button" class="dp-tessera${societa ? '' : ' dp-scelta'}" data-societa="">Tutte <strong>${e(euro(totale))}</strong><span class="tenue">${nFatture(d.righe.length)}</span></button>
          ${d.perSocieta.map(s => `<button type="button" class="dp-tessera${societa === s.societa ? ' dp-scelta' : ''}" data-societa="${e(s.societa)}">${e(s.societa)} <strong>${e(euro(s.totale))}</strong><span class="tenue">${nFatture(s.fatture)}</span></button>`).join('')}
        </div>
        ${righe.length ? (pc ? tabella() : schede())
    : `<p class="tenue gf-vuoto">${e(TESTI.vuoto)}</p>`}
        <p class="tenue dp-piede">Letto ${e(oraIt(new Date().toISOString()))}: l'elenco si aggiorna a ogni apertura.</p>
        <div class="dp-pdf" id="dp-pdf" hidden></div>
        ${operatore ? sezioneNotifiche(operatore) : ''}
      </div>`;
      // Tutta la riga apre il fornitore; le righe si nascondono e mostrano senza ridisegnare,
      // così la copia aperta sotto resta dov'è.
      el.querySelectorAll('tr.dp-gruppata').forEach(tr => tr.addEventListener('click', ev => {
        if (ev.target.closest('a')) return;
        const bottone = tr.querySelector('.dp-apri');
        const su = bottone.getAttribute('aria-expanded') !== 'true';
        bottone.setAttribute('aria-expanded', String(su));
        tr.classList.toggle('dp-aperta', su);
        if (su) aperti.add(tr.dataset.fornitore); else aperti.delete(tr.dataset.fornitore);
        for (const id of bottone.getAttribute('aria-controls').split(' ')) el.querySelector(`#${id}`).hidden = !su;
      }));
      el.querySelectorAll('.dp-tessera').forEach(b => b.addEventListener('click', () => { societa = b.dataset.societa; disegna(); }));
      el.querySelectorAll('.dp-copia').forEach(b => b.addEventListener('click', async () => {
        const chiave = b.closest('[data-chiave]').dataset.chiave;
        const dove = el.querySelector('#dp-pdf');
        dove.hidden = false;
        dove.innerHTML = '<p class="tenue" aria-busy="true">Carico la copia leggibile…</p>';
        try {
          const blob = await chiama('copia', { chiave }, { binario: true });
          if (pdfUrl) URL.revokeObjectURL(pdfUrl);
          pdfUrl = URL.createObjectURL(blob);
          dove.innerHTML = `<div class="dp-pdf-testa"><button type="button" class="btn btn-secondario btn-piccolo" id="dp-chiudi-pdf">Chiudi</button></div><iframe class="gf-pdf-cornice" title="Copia leggibile della fattura" src="${e(pdfUrl)}#view=FitH"></iframe>`;
          dove.querySelector('#dp-chiudi-pdf').addEventListener('click', () => { dove.hidden = true; dove.innerHTML = ''; });
          dove.scrollIntoView({ block: 'start' });
        } catch (err) {
          dove.innerHTML = `<p class="avviso avviso-attenzione">${e(fraseDi(err))}</p>`;
        }
      }));
      const attiva = el.querySelector('#attiva-notifiche');
      if (attiva) attiva.addEventListener('click', async () => { attiva.disabled = true; await attivaNotifiche(operatore); if (ancora()) disegna(); });
    };
    disegna();
  }).catch(err => {
    if (!ancora()) return;
    const giallo = DA_RIPROVARE.includes(err.caso);
    el.innerHTML = `<div class="dp-pagina"><div class="avviso ${giallo ? 'avviso-attenzione' : 'avviso-errore'}" role="alert" data-caso="${e(err.caso || 'inatteso')}"><span>${e(fraseDi(err))}</span></div></div>`;
  });
}

async function inCima(el, { pc = false } = {}) {
  if (!pc || !haPagare()) { el.innerHTML = ''; return false; }
  await rileggiConta(haModuli);
  const c = contaAttuale();
  if (!el.isConnected) return true;
  if (!c.daPagare) { el.innerHTML = ''; return true; }
  el.innerHTML = riquadroRiepilogo({
    id: 'dp-home',
    titolo: 'Fatture da pagare',
    tutte: ROTTA,
    righe: [{ href: ROTTA, titolo: `${c.daPagare} ${c.daPagare === 1 ? 'fattura autorizzata' : 'fatture autorizzate'} da pagare`, attesa: ' ' }],
  });
  const conta = el.querySelector('.rie-conta');
  if (conta) conta.textContent = String(c.daPagare);
  return true;
}

export default {
  id: 'da-pagare',
  titolo: 'Da pagare',
  descrizione: 'Le fatture autorizzate da pagare',
  icona: '💶',
  visibile: haPagare,
  inCima,
  zoneDaPc: ['tocca'],
  async perBarra() {
    if (Date.now() - contaAttuale().quando > 60000) await rileggiConta(haModuli);
    return { numero: contaAttuale().daPagare || 0 };
  },
  registra(registraRotta) {
    registraRotta(ROTTA, vista);
  },
};
