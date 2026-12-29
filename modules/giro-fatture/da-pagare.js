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
import { scappaHtml } from '../../core/impostazioni.js';
import { naviga } from '../../core/router.js';
import { registrato, moduloAcceso, personaDelDispositivo } from '../../core/accesso.js';
import { riquadroRiepilogo } from '../../core/home.js';
import { daPc } from '../../core/schermo.js';
import { sezioneNotifiche, attivaNotifiche } from '../segnalazioni/notifiche.js';
import {
  chiama, fraseDi, DA_RIPROVARE, rileggiConta, contaAttuale, euro, giornoIt, oraIt,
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
  if (!document.getElementById('stile-giro-fatture')) {
    const l = document.createElement('link');
    l.id = 'stile-giro-fatture';
    l.rel = 'stylesheet';
    l.href = './modules/giro-fatture/giro-fatture.css';
    document.head.appendChild(l);
  }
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
  el.innerHTML = '<div class="dp-pagina"><p class="tenue" aria-busy="true">Carico le fatture da pagare…</p></div>';
  chiama('da-pagare').then(d => {
    if (!ancora()) return;
    const operatore = (personaDelDispositivo() || {}).firma || '';
    const disegna = () => {
      const righe = societa ? d.righe.filter(r => r.societa === societa) : d.righe;
      const totale = d.perSocieta.reduce((t, s) => t + s.totale, 0);
      const pc = daPc();
      const nFatture = n => `${n} ${n === 1 ? 'fattura' : 'fatture'}`;
      const matrix = r => (r.registrataMatrix ? `<span title="Protocollo ${e(r.protocollo)}">registrata</span>` : '<span class="tenue">non ancora</span>');
      // Da PC la tabella; al telefono una scheda per fattura col PDF alto 56 (Designer, 18/12/2026).
      const tabella = () => `<table class="dp-elenco"><thead><tr><th>Società</th><th>Fornitore</th><th>Numero</th><th>Data</th><th>Scadenza</th><th class="gf-num">Totale</th><th>Commesse</th><th>In contabilità</th><th></th></tr></thead>
          <tbody>${righe.map(r => `<tr data-chiave="${e(r.chiave)}">
            <td>${e(r.societa)}</td><td>${e(r.fornitore)}</td><td>${numeroCollegato(r.numero, r.idStatoFatture)}</td><td>${e(giornoIt(r.data))}</td>
            <td>${e(giornoIt(r.scadenza)) || '—'}</td><td class="gf-num">${e(euro(r.totale))}</td><td>${commesseDi(r.commesse, r.idStatoFatture ? 1 : 2) || '—'}</td>
            <td>${matrix(r)}</td>
            <td>${r.copia ? '<button type="button" class="btn btn-secondario btn-piccolo dp-copia">PDF</button>' : '<span class="tenue" title="Copia leggibile non ancora pronta">—</span>'}</td></tr>`).join('')}</tbody></table>`;
      // Sotto il numero la commessa è a una riga di testo: due zone da 56 si coprirebbero. Resta collegata nella scheda.
      const schede = () => `<ul class="dp-schede">${righe.map(r => `<li class="dp-scheda" data-chiave="${e(r.chiave)}">
            <span class="dp-scheda-testa"><span>${e(r.fornitore)}</span><span>${e(euro(r.totale))}</span></span>
            <p class="dp-scheda-dati">${e(r.societa)} · ${numeroCollegato(r.numero, r.idStatoFatture)} del ${e(giornoIt(r.data))} · scadenza ${e(giornoIt(r.scadenza)) || '—'}<br>Commesse ${commesseDi(r.commesse, r.idStatoFatture ? 0 : 2) || '—'} · ${r.registrataMatrix ? `<span title="Protocollo ${e(r.protocollo)}">registrata in contabilità</span>` : '<span class="tenue">non ancora in contabilità</span>'}</p>
            ${r.copia ? '<button type="button" class="btn btn-secondario dp-copia">PDF</button>' : '<p class="tenue dp-scheda-dati">Copia leggibile non ancora pronta.</p>'}</li>`).join('')}</ul>`;
      el.innerHTML = `<div class="dp-pagina${pc ? ' dp-pc' : ''}">
        <header class="gf-testa"><div class="gf-testa-riga">
          <span class="gf-info tenue">${d.righe.length} ${d.righe.length === 1 ? 'fattura' : 'fatture'} · ${e(euro(totale))}</span></div>
          ${d.inRegistrazione ? `<p class="tenue" id="dp-in-registrazione">${e(TESTI.inRegistrazione(d.inRegistrazione))}</p>` : ''}
        </header>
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
