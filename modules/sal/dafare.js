// SAL › «Da fare» (dalla 0.65.1, seconda parte): la prima pagina del modulo,
// da PC e al telefono. Prende il posto di Riepilogo, Conteggi, «Serve una tua
// verifica» e della colonna di destra (schizzo del Designer dell'11/12/2026,
// tavola «dafare»; scelte di Francesco dell'11/12 alle 09:4x).
//
//   - una tabella sola, un SAL per riga: fornitore e cantiere, «A che passo è»
//     (quattro punti e la parola del passo), «Tocca a», «Da pagare», «Passo
//     successivo» con UN solo pulsante secondario, o la parola o l'ora se
//     tocca ad altri;
//   - i filtri «✓ Tocca a te · N» (acceso all'ingresso) e «Tutti · M»; N è lo
//     stesso numero della Home e del menu (passi.js, `percorso`);
//   - sotto, «Conteggi da sistemare»: quello che non entra nel percorso;
//   - le linguette «Da fare» e «Storico».
// Un SAL resta qui finché non è partito. Si legge con `elenco` ed `emessi`:
// chi vede cosa lo decide il server. Nessuna copia: tutto vive nella vista.
import { scappaHtml } from '../../core/impostazioni.js';
import { naviga } from '../../core/router.js';
import { chiama, fraseDi } from './servizio.js';
import { schedeSal } from './registri.js';
import {
  percorso, euroPasso, quandoBozza, toccaInParole, numeroUnito,
} from './passi.js';

const ROTTA = '#/sal';
const e = scappaHtml;

export const TESTI_DA_FARE = {
  titolo: 'SAL',
  daFare: 'Da fare',
  inCorso: n => `${n} SAL in corso`,
  toccaATe: n => `Tocca a te · ${n}`,
  // Al telefono l'importo porta l'etichetta (Designer, 11/12/2026 12:15, punto E).
  daPagare: 'Da pagare',
  tutti: n => `Tutti · ${n}`,
  colonne: ['Fornitore · cantiere', 'A che passo è', 'Tocca a', 'Da pagare', 'Passo successivo'],
  nienteTe: 'Niente che tocchi a te nel SAL.',
  niente: 'Nessun SAL in corso.',
  sistemare: 'Conteggi da sistemare',
  sistemareSpiega: n => `${n} · non entrano nel percorso finché non si sistemano`,
  conteggioDel: d => `conteggio del ${d}`,
  approvato: quando => `Approvato: la bozza la prepara il giro. ${quando}.`,
  giaChiesta: 'Era già approvato: la bozza la prepara il giro.',
  approvatoGeneratore: '✓ Approvato',
};

// `riga`: «Correggi la riga N» porta alla riga (la pagina del SAL la mette in vista).
const hrefScheda = (chiave, riga = 0) => `${ROTTA}/scheda?chiave=${encodeURIComponent(chiave)}${riga ? `&riga=${riga}` : ''}`;
const fornitore = c => c.fornitore || 'Fornitore non indicato';
const cantiereCorto = c => c.commessa || 'cantiere non indicato';
const sotto = c => [cantiereCorto(c), c.numero ? `SAL n. ${c.numero}` : ''].filter(Boolean).join(' · ');

// I quattro punti: verde fatto, blu adesso, grigio da fare.
export function puntiPasso(passo, tuttiFatti = false) {
  return `<span class="sal-punti" aria-hidden="true">${[1, 2, 3, 4].map(i => `<span class="sal-punto ${tuttiFatti || i < passo ? 'sal-punto-fatto' : i === passo ? 'sal-punto-adesso' : ''}"></span>`).join('')}</span>`;
}

/**
 * `a` porta gli aiuti del modulo (index.js): avvisoErrore, invalidaConta,
 * ricordaConta, persona, dataIt.
 */
export function vistaDaFare(el, ancora, a, parametri = new URLSearchParams()) {
  const pc = a.pc;
  el.innerHTML = `<div class="sal-largo sal-percorso-vista">${schedeSal('dafare')}<div id="sal-corpo" aria-live="polite"><p class="sal-attesa">Sto leggendo…</p></div></div>`;
  const corpo = el.querySelector('#sal-corpo');
  // Il filtro sta nell'indirizzo (`?filtro=tutti`): ricaricando si resta lì.
  const stato = { filtro: parametri.get && parametri.get('filtro') === 'tutti' ? 'tutti' : 'te', esito: '' };
  let dati = null;
  let emessi = null;

  const esito = (testo, errore = false) => {
    stato.esito = testo ? `<div class="avviso ${errore ? 'avviso-errore' : 'avviso-info'} sal-avviso" role="${errore ? 'alert' : 'status'}" id="sal-esito"><span>${e(testo)}</span></div>` : '';
  };

  const carica = async () => {
    try {
      const [d, em] = await Promise.all([chiama('elenco'), chiama('emessi').catch(() => null)]);
      if (!ancora()) return;
      dati = d;
      emessi = em;
      if (a.ricordaConta) a.ricordaConta(dati, emessi);
      disegna();
    } catch (err) {
      if (!ancora()) return;
      corpo.innerHTML = a.avvisoErrore(err, true);
      const r = corpo.querySelector('.sal-riprova');
      if (r) r.addEventListener('click', carica);
    }
  };

  const comando = v => {
    if (v.azione && v.azione.fa === 'approva') {
      return `<button type="button" class="btn btn-secondario sal-df-azione" data-approva="${e(v.c.chiave)}">${e(v.azione.testo)}</button>`;
    }
    if (v.azione) return `<a class="btn btn-secondario sal-df-azione" href="${hrefScheda(v.c.chiave, v.azione.riga)}" data-azione="${e(v.azione.fa)}">${e(v.azione.testo)}</a>`;
    return `<span class="sal-df-attesa">${e(v.attesa || '—')}</span>`;
  };
  // Con un avviso (manca l'indirizzo) la colonna dice l'avviso al posto del
  // passo (schizzo «dopo Invia»); il passo resta per chi legge con la voce.
  // Una parola in attenzione («4 · Invia: manca l'indirizzo», Designer,
  // 11/12/2026 12:15, punto 5) tiene i quattro punti e porta il segno ▲.
  const passoHtml = v => (v.avviso
    ? `<span class="sal-df-avviso" data-passo-parola="${e(v.parola)}"><span aria-hidden="true">▲</span> ${e(v.avviso)}</span>`
    : `<span class="sal-df-passo">${puntiPasso(v.passo)}<span class="sal-df-parola${v.attenzione ? ' sal-df-attenzione' : ''}">${v.attenzione ? '<span aria-hidden="true">▲</span> ' : ''}${e(v.parola)}</span></span>`);
  const tocca = v => `<span class="sal-df-tocca${v.toccaATe ? ' sal-df-te' : ''}">${e(v.tocca)}</span>`;
  // Al telefono non c'è la colonna «Tocca a»: la frase intera («Tocca a te»,
  // «Tocca alle Fatture»), e niente doppione se l'attesa dice già la stessa
  // cosa (Designer, 11/12/2026 12:15, punto E).
  const toccaTel = v => `<span class="sal-df-tocca${v.toccaATe ? ' sal-df-te' : ''}">${e(toccaInParole(v.tocca))}</span>`;
  const comandoTel = v => (!v.azione && v.attesa === toccaInParole(v.tocca) ? '' : comando(v));

  const rigaPc = v => `<tr data-sal="${e(v.c.chiave)}" data-passo="${v.passo}" data-tocca-a-te="${v.toccaATe}">
    <td><a class="sal-tit sal-df-nome" href="${hrefScheda(v.c.chiave)}">${e(fornitore(v.c))}</a><div class="sal-sec">${numeroUnito(e(sotto(v.c)))}</div></td>
    <td>${passoHtml(v)}</td><td>${tocca(v)}</td>
    <td class="sal-num"><b>${e(euroPasso(v.daPagare))}</b></td><td class="sal-df-comando">${comando(v)}</td></tr>`;
  const rigaTel = v => `<article class="sal-df-voce" data-sal="${e(v.c.chiave)}" data-passo="${v.passo}" data-tocca-a-te="${v.toccaATe}">
    <a class="sal-tit sal-df-nome" href="${hrefScheda(v.c.chiave)}">${e(fornitore(v.c))}</a><span class="sal-sec">${numeroUnito(e(sotto(v.c)))}</span>
    ${passoHtml(v)}${toccaTel(v)}<span class="sal-df-importo"><span class="sal-sec">${e(TESTI_DA_FARE.daPagare)}</span> <b>${e(euroPasso(v.daPagare))}</b></span>${comandoTel(v) ? `<div class="sal-df-comando">${comandoTel(v)}</div>` : ''}</article>`;

  const sistemareHtml = p => {
    if (!p.sistemare.length) return '';
    const azione = v => (v.azione ? `<a class="btn btn-secondario sal-df-azione" href="${hrefScheda(v.c.chiave)}">${e(v.azione.testo)}</a>` : `<span class="sal-df-attesa">${e(v.attesa || '—')}</span>`);
    const del = v => (v.c.arrivato ? TESTI_DA_FARE.conteggioDel(a.dataIt(v.c.arrivato)) : sotto(v.c));
    const righe = p.sistemare.map(v => (pc
      ? `<tr data-sistemare="${e(v.c.chiave)}"><td><a class="sal-tit sal-df-nome" href="${hrefScheda(v.c.chiave)}">${e(fornitore(v.c))}</a><div class="sal-sec">${e(del(v))}</div></td>
        <td><span class="sal-df-motivo" data-motivo title="${e(String(v.c.motivoStato || '').trim())}">${e(v.motivo)}</span></td><td>${tocca(v)}</td><td class="sal-num">—</td><td class="sal-df-comando">${azione(v)}</td></tr>`
      : `<article class="sal-df-voce" data-sistemare="${e(v.c.chiave)}"><a class="sal-tit sal-df-nome" href="${hrefScheda(v.c.chiave)}">${e(fornitore(v.c))}</a><span class="sal-sec">${e(del(v))}</span>
        <span class="sal-df-motivo" data-motivo>${e(v.motivo)}</span>${toccaTel(v)}${comandoTel(v) ? `<div class="sal-df-comando">${azione(v)}</div>` : ''}</article>`)).join('');
    return `<section class="sal-scheda sal-df-sezione" id="sal-da-sistemare" aria-labelledby="sal-da-sistemare-titolo">
      <div class="sal-df-testa"><h2 class="sal-blocco-titolo" id="sal-da-sistemare-titolo">${e(TESTI_DA_FARE.sistemare)} <span class="sal-df-conta">· ${e(TESTI_DA_FARE.sistemareSpiega(p.sistemare.length))}</span></h2></div>
      ${pc ? `<div class="sal-tabella-scorre"><table class="sal-tabella sal-df-tabella">${colonne()}<tbody>${righe}</tbody></table></div>` : `<div class="sal-df-lista">${righe}</div>`}</section>`;
  };
  const colonne = () => `<colgroup><col class="sal-df-c1"><col class="sal-df-c2"><col class="sal-df-c3"><col class="sal-df-c4"><col class="sal-df-c5"></colgroup>`;

  const disegna = () => {
    const p = percorso(dati, { idPersona: a.persona ? a.persona.id : '', emessi });
    const mostrate = stato.filtro === 'te' ? p.tocca : p.daFare;
    const filtro = (id, testo) => `<button type="button" class="btn btn-secondario sal-filtro-btn" data-filtro="${id}" aria-pressed="${stato.filtro === id}">${stato.filtro === id ? '<span aria-hidden="true">✓ </span>' : ''}${e(testo)}</button>`;
    const vuoto = stato.filtro === 'te' ? TESTI_DA_FARE.nienteTe : TESTI_DA_FARE.niente;
    const intestazione = `<thead><tr>${TESTI_DA_FARE.colonne.map((t, i) => `<th scope="col"${i === 3 || i === 4 ? ' class="sal-num"' : ''}>${e(t)}</th>`).join('')}</tr></thead>`;
    const elenco = mostrate.length === 0 ? `<p class="sal-pad sal-sec" id="sal-df-vuoto">${e(vuoto)}</p>`
      : pc ? `<div class="sal-tabella-scorre"><table class="sal-tabella sal-df-tabella" id="sal-df-tabella">${colonne()}${intestazione}<tbody>${mostrate.map(rigaPc).join('')}</tbody></table></div>`
        : `<div class="sal-df-lista" id="sal-df-lista">${mostrate.map(rigaTel).join('')}</div>`;
    corpo.innerHTML = `${stato.esito}
      <section class="sal-scheda sal-df-sezione" id="sal-da-fare" aria-labelledby="sal-da-fare-titolo">
        <div class="sal-df-testa"><h2 class="sal-blocco-titolo" id="sal-da-fare-titolo">${e(TESTI_DA_FARE.daFare)} <span class="sal-df-conta">· ${e(TESTI_DA_FARE.inCorso(p.daFare.length))}</span></h2>
          <div class="gruppo-pulsanti sal-df-filtri" role="group" aria-label="Quali SAL">${filtro('te', TESTI_DA_FARE.toccaATe(p.totale))}${filtro('tutti', TESTI_DA_FARE.tutti(p.daFare.length))}</div></div>
        ${elenco}
        ${dati.troncato ? '<div class="sal-piede">Sono i più recenti: gli altri non si mostrano.</div>' : ''}</section>
      ${sistemareHtml(p)}`;
    collega();
  };

  const collega = () => {
    corpo.querySelectorAll('[data-filtro]').forEach(b => b.addEventListener('click', () => {
      stato.filtro = b.dataset.filtro;
      history.replaceState(history.state, '', stato.filtro === 'tutti' ? `${ROTTA}?filtro=tutti` : ROTTA);
      disegna();
    }));
    // La riga intera porta al SAL (da PC), salvo i pulsanti e i collegamenti.
    corpo.querySelectorAll('tr[data-sal], tr[data-sistemare]').forEach(tr => tr.addEventListener('click', ev => {
      if (ev.target.closest('a, button')) return;
      naviga(hrefScheda(tr.dataset.sal || tr.dataset.sistemare));
    }));
    // «Approva · N €»: la bozza la prepara il giro da solo (richiesta PreparaBozza).
    corpo.querySelectorAll('[data-approva]').forEach(b => b.addEventListener('click', async () => {
      if (b.disabled) return;
      b.disabled = true;
      b.setAttribute('aria-busy', 'true');
      try {
        const r = await chiama('bozza', { chiave: b.dataset.approva });
        esito(r.gia ? TESTI_DA_FARE.giaChiesta : TESTI_DA_FARE.approvato(quandoBozza(Date.now())));
      } catch (err) {
        if (err && err.caso === 'bozza_da_script') {
          esito(TESTI_DA_FARE.approvatoGeneratore);
          setTimeout(() => { stato.esito = ''; const x = corpo.querySelector('#sal-esito'); if (x) x.remove(); }, 3000);
        } else esito(fraseDi(err), true);
      }
      a.invalidaConta();
      carica();
    }));
  };

  carica();
}
