// La pagina di un cantiere (dalla 0.84.0): `#/commessa/<codice>`. SOLA LETTURA.
//
// Francesco, 30/12/2026: «Sì, costruisci». Che cosa c'è di aperto in questo cantiere, chiunque lo debba fare, e
// che cosa è arrivato di recente. Come «Fornitore»: ogni riquadro chiede al suo modulo, con la sua funzione e il
// suo permesso; chi non ha un modulo non ne vede il riquadro, e un modulo che non risponde non ferma gli altri.
// Niente copie: le risposte vivono solo nella vista (l'elenco delle Segnalazioni lo salva il suo modulo, come sempre).
import { scappaHtml as e } from '../../core/impostazioni.js';
import { daPc } from '../../core/schermo.js';
import { naviga } from '../../core/router.js';
import { CANTIERI, etichettaCantiere } from '../../core/cantieri.js';
import { personaDelDispositivo } from '../../core/accesso.js';
import { moduliCommessa, moduloDelCantiere } from '../../core/pagina-commessa.js';
import { vistaModuloNonAttivo } from '../../core/modulo-non-attivo.js';
import { ultimeFotoCantiere, FRASI_FOTO } from '../../core/foto-server.js';
import { assicuraStileFoto, aGruppi, apriVisore, didascaliaFoto, miniaturaOErrore, MINIATURE_INSIEME } from '../../core/foto-vista.js';
import { chiama as chiamaMagazzino } from '../magazzino/servizio.js';
import { cercaFatture, FRASE_PRINCIPALE } from '../stato-fatture/servizio.js';
import { chiama as chiamaSal } from '../sal/servizio.js';
import { segnalazioniRilette } from '../segnalazioni/index.js';
import { ANCORA_DA_PAGARE } from './dati.js';
import {
  FRASI, righeSegnalazioni, righeOrdini, righeBolle, righeFatture, unisciFatture, righeArrivi, righeSalDi, ultimeFoto, leggiUltimeFoto,
} from './dati-commessa.js';
import { assicuraStilePagine, titoloHtml, righeHtml, erroreHtml, ATTESA } from './riquadri.js';

const NON_IN_ELENCO = 'Questo cantiere non è nell\'elenco.';
const PAGINA = { id: 'commessa', titolo: 'Cantiere' };
// Cinquanta fatture a pagina.
const PAGINE_SCADUTE = 4;
// Il server dice che questa persona non ha il modulo: il riquadro non c'è.
const SENZA_MODULO = ['modulo_spento', 'non_abilitato'];

async function leggiFatture(cantiere) {
  const chiedi = (stato, continua) => cercaFatture({ cantiere, stato, ...(daPc() ? {} : { senzaUff: true }), ...(continua ? { continua } : {}) });
  const leggiScadute = async () => {
    let tutte = await chiedi('Scaduta');
    for (let i = 1; i < PAGINE_SCADUTE && tutte.continua; i += 1) {
      const r = await chiedi('Scaduta', tutte.continua);
      tutte = { ...r, righe: [...tutte.righe, ...r.righe] };
    }
    return tutte;
  };
  return unisciFatture(...await Promise.all([leggiScadute(), chiedi(ANCORA_DA_PAGARE)]));
}

// Le bolle servono a due riquadri, «Bolle da registrare» e i collegamenti di «Arrivato»: una lettura sola.
function lettore(cantiere) {
  let lettura = null;
  return () => {
    if (!lettura) {
      lettura = chiamaMagazzino('bolle', { commessa: cantiere });
      lettura.catch(() => { lettura = null; });
    }
    return lettura;
  };
}

// `leggi(cantiere, bolle)` → la risposta; `dentro(risposta, cantiere, extra)` → { html, quanti }, e se cambiano
// { href, titolo }; `dopo(risposta, bolle, cantiere)` → ciò che si legge dopo aver disegnato; `monta(box, risposta, cantiere)` → i comandi.
const righe = dati => ({ html: righeHtml(dati), quanti: dati.quanti });
const APERTO = [
  {
    chiave: 'segnalazioni', modulo: 'segnalazioni', titolo: 'Segnalazioni aperte', conta: true, errore: 'Le segnalazioni non si leggono adesso.',
    href: c => moduloDelCantiere('segnalazioni', c), leggi: () => segnalazioniRilette(),
    dentro: (r, c) => righe(righeSegnalazioni(r, c, (personaDelDispositivo() || {}).firma)),
  },
  {
    chiave: 'ordini', modulo: 'magazzino', titolo: 'Ordini aperti', conta: true, errore: 'Gli ordini non si leggono adesso.',
    href: c => `#/magazzino/${encodeURIComponent(c)}/ordini`, leggi: c => chiamaMagazzino('ordini', { commessa: c }), dentro: (r, c) => righe(righeOrdini(r, c)),
  },
  {
    // Con «Tutte»: una bolla ferma da più di sette giorni, nell'elenco che si apre, altrimenti non ci sarebbe.
    chiave: 'bolle', modulo: 'magazzino', titolo: 'Bolle da registrare', conta: true, errore: 'Le bolle non si leggono adesso.',
    href: c => `#/magazzino/${encodeURIComponent(c)}/bolle?giorno=tutte`, leggi: (_c, bolle) => bolle(), dentro: (r, c) => righe(righeBolle(r, c)),
  },
  {
    chiave: 'fatture', modulo: 'stato-fatture', titolo: 'Fatture da pagare', errore: 'Le fatture non si leggono adesso.',
    href: c => `#/stato-fatture?${new URLSearchParams({ cantiere: c, stato: ANCORA_DA_PAGARE })}`, leggi: leggiFatture,
    dentro: r => ({ html: `${righeHtml(righeFatture(r))}${r.soloPrincipale ? `<p class="pu-altri">${e(FRASE_PRINCIPALE)}</p>` : ''}` }),
  },
];
const DI_RECENTE = [
  {
    chiave: 'arrivato', modulo: 'magazzino', titolo: 'Arrivato', errore: 'Gli arrivi non si leggono adesso.',
    href: c => `#/magazzino/${encodeURIComponent(c)}/arrivato`, leggi: c => chiamaMagazzino('arrivato', { commessa: c }),
    dentro: (r, c, bolle) => righe(righeArrivi(r, c, undefined, bolle)),
    // Se le bolle non si leggono le righe restano testo, e lo dicono.
    dopo: (r, bolle, c) => ((r.carichi || []).length ? bolle().then(b => ({ bolle: b.bolle || [], nonLette: [], troncate: b.troncato ? [c] : [] }), () => ({ bolle: [], nonLette: [c], troncate: [] })) : null),
  },
  {
    chiave: 'sal', modulo: 'sal', titolo: 'SAL emessi', errore: 'I SAL non si leggono adesso.',
    href: c => moduloDelCantiere('sal', c), leggi: () => chiamaSal('emessi'), dentro: (r, c) => { const dati = righeSalDi(r, c); return { ...righe(dati), href: dati.apre, titolo: dati.titolo }; },
  },
  {
    chiave: 'foto', modulo: 'foto', titolo: 'Ultime foto', larga: true, errore: 'Le foto non si leggono adesso.',
    href: c => moduloDelCantiere('foto', c), leggi: c => leggiUltimeFoto(da => ultimeFotoCantiere(c, da)), dentro: r => ({ html: fotoHtml(ultimeFoto(r)) }), monta: montaFoto,
  },
];
const PARTI = [{ titolo: 'Aperto', riquadri: APERTO }, { titolo: 'Di recente', riquadri: DI_RECENTE }];

function fotoHtml(foto) {
  if (foto.length === 0) return `<p class="pu-vuoto">${e(FRASI.nessunaFoto)}</p>`;
  return `<div class="pu-foto">${foto.map(f => `<button type="button" class="pu-scatto" data-nome="${e(f.nome)}">
    <span class="pu-quadro" aria-hidden="true">…</span><span class="pu-fase">${e(f.titolo)} ›</span><span class="pu-meta">${e(f.quando)}</span></button>`).join('')}</div>`;
}
// Il tocco apre la foto intera, e da lì si scorre fra le quattro.
function montaFoto(box, risposta, cantiere) {
  const dove = { foto: 'cantiere', commessa: cantiere };
  const foto = ultimeFoto(risposta);
  const scatti = [...box.querySelectorAll('.pu-scatto')];
  scatti.forEach((s, i) => s.addEventListener('click', () => {
    assicuraStileFoto();
    apriVisore(foto.map(f => ({ dove, nome: f.nome, didascalia: didascaliaFoto(f.riga, cantiere) })), i, cantiere);
  }));
  aGruppi(scatti, MINIATURE_INSIEME, async s => {
    if (!s.isConnected) return;
    const m = await miniaturaOErrore(dove, s.dataset.nome);
    const quadro = s.querySelector('.pu-quadro');
    if (m.src) quadro.innerHTML = `<img src="${m.src}" alt="">`;
    else {
      quadro.classList.add('pu-senza');
      quadro.removeAttribute('aria-hidden');
      quadro.textContent = FRASI_FOTO[m.errore] || FRASI_FOTO.caso_sconosciuto;
    }
  });
}

export function vistaCommessa(el, sotto) {
  assicuraStilePagine();
  const moduli = moduliCommessa();
  if (moduli.length === 0) {
    el.classList.add('pu-pagina');
    vistaModuloNonAttivo(el, PAGINA);
    return;
  }
  // Il codice com'è nell'elenco: un indirizzo scritto a mano può averlo minuscolo o rotto.
  const chiesto = (() => { try { return decodeURIComponent(sotto).toUpperCase(); } catch { return ''; } })();
  const cantiere = (CANTIERI.find(c => c.codice.toUpperCase() === chiesto) || {}).codice;
  if (!cantiere) {
    el.classList.add('pu-pagina', 'pu-sola');
    el.innerHTML = `<section class="pu-riquadro" data-caso="cantiere_sconosciuto"><div class="vuoto"><span class="vuoto-segno" aria-hidden="true">?</span><p class="vuoto-frase">${e(NON_IN_ELENCO)}</p></div></section>`;
    return;
  }
  // Con un modulo solo la pagina ripeterebbe il modulo: si apre quello, già sul cantiere.
  if (moduli.length === 1) {
    naviga(moduloDelCantiere(moduli[0], cantiere), true);
    return;
  }
  el.classList.add('pu-pagina', 'pu-commessa');
  el.innerHTML = `<header class="pu-testa"><h1 class="titolo-pagina">${e(etichettaCantiere(cantiere))}</h1></header>
    <div id="pu-parti"></div><p class="pu-piede" id="pu-piede"></p>`;
  const spazio = el.querySelector('#pu-parti');
  // `el` è lo spazio condiviso del router: chi arriva tardi non disegna sulla pagina di un altro.
  const ancora = () => el.contains(spazio);
  const aggiornato = () => {
    if (!ancora() || !spazio.querySelector('.pu-riquadro:not(:has(.pu-errore))')) return;
    const ora = new Intl.DateTimeFormat('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
    el.querySelector('#pu-piede').textContent = `Aggiornato alle ${ora}`;
  };
  const togli = box => {
    const parte = box.closest('.pu-parte');
    box.remove();
    if (!parte.querySelector('.pu-riquadro')) parte.remove();
    if (!spazio.children.length) vistaModuloNonAttivo(el, PAGINA);
  };
  const bolle = lettore(cantiere);

  const vivo = (q, griglia) => {
    const box = document.createElement('section');
    box.className = `pu-riquadro${q.larga ? ' pu-larga' : ''}`;
    box.dataset.riquadro = q.chiave;
    griglia.appendChild(box);
    const scrivi = (html, { quanti = null, href, titolo } = {}) => { box.innerHTML = `${titoloHtml(titolo || q.titolo, href || q.href(cantiere), q.conta ? quanti : null, 'h3')}${html}`; };
    const mostra = (r, extra) => { const { html, ...testa } = q.dentro(r, cantiere, extra); scrivi(html, testa); };
    const carica = async () => {
      scrivi(ATTESA);
      try {
        const r = await q.leggi(cantiere, bolle);
        if (!ancora()) return;
        mostra(r);
        if (q.monta) q.monta(box, r, cantiere);
        const extra = q.dopo ? await q.dopo(r, bolle, cantiere) : null;
        if (extra && ancora()) mostra(r, extra);
      } catch (err) {
        if (!ancora()) return;
        if (SENZA_MODULO.includes(err.caso)) {
          togli(box);
          return;
        }
        console.warn(`Commessa, ${q.chiave}: ${err.caso || err.message}`);
        scrivi(erroreHtml(q.errore));
        box.querySelector('.pu-riprova').addEventListener('click', () => carica().then(aggiornato));
      }
    };
    return carica;
  };
  const vivi = PARTI.flatMap(p => {
    const suoi = p.riquadri.filter(q => moduli.includes(q.modulo));
    if (suoi.length === 0) return [];
    const parte = document.createElement('section');
    parte.className = 'pu-parte';
    parte.innerHTML = `<h2 class="pu-parte-titolo">${e(p.titolo)}</h2><div class="pu-griglia"></div>`;
    spazio.appendChild(parte);
    return suoi.map(q => vivo(q, parte.lastElementChild));
  });
  Promise.all(vivi.map(carica => carica())).then(aggiornato);
}
