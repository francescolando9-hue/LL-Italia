// Modulo «Riunione» (29/12/2026, disegno del Designer dello stesso giorno): le foto segnate
// «Per la riunione» da chi scatta. In riunione si guardano e si tocca «Vista».
//
//   #/riunione         «Da vedere», per cantiere
//   #/riunione/viste   «Viste», per giorno
//   ?c=<cantiere>      un cantiere solo, chiesto al server (l'elenco si ferma a 120)
//   ?foto=<IdClient>   apre quella foto; aperta, il parametro si toglie
//
// La foto è una sola e resta dov'è: qui si legge dalla funzione `riunione`, che dà solo le
// foto segnate. A servizio spento, o senza la funzione, il modulo non c'è: né la voce, né la
// tessera, né la pagina.
//
// «Vista» non si ritenta da sola: chi è in riunione guarda lo schermo, e se non è passata lo
// legge lì.
import { impostazioniApp, scappaHtml } from '../../core/impostazioni.js';
import { naviga, ridisegnaRotta } from '../../core/router.js';
import { daPc } from '../../core/schermo.js';
import { CANTIERI, etichettaCantiere } from '../../core/cantieri.js';
import { etichettaFaseOLotto } from '../../core/anagrafica.js';
import { giornoEOra } from '../../core/orario.js';
import { vistaModuloNonAttivo } from '../../core/modulo-non-attivo.js';
import { assicuraStileFoto, apriVisore, aGruppi, postoFoto, MINIATURE_INSIEME } from '../../core/foto-vista.js';
import {
  servizioAcceso, puoVedere, puoTogliere, leggiElenco, leggiStorico, aggiorna, elencoInMemoria, numeroDaVedere,
  togliDallElenco, chiama, fraseRiunione, miniaturaRiunione, interaRiunione, EVENTO_RIUNIONE,
} from '../../core/riunione-servizio.js';

const ROTTA = '#/riunione';
const ROTTA_VISTE = '#/riunione/viste';
const CONTROLLO_MS = 5 * 60 * 1000;
const CONTROLLO_APERTA_MS = 60 * 1000;

const SPUNTA = '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M2 9.5 7 14 16 4"/></svg>';
const TESTI = {
  vuoto: 'Nessuna foto da vedere',
  comeSiSegna: 'Si segnano da Foto cantiere, con «Per la riunione».',
  vuotoViste: 'Nessuna foto vista negli ultimi 60 giorni',
  nonSegnata: 'Non è stata segnata vista. Riprova.',
  nonAnnullata: 'Non è tornata fra le da vedere. Riprova.',
  nonTolta: 'Non è stata tolta. Riprova.',
  giaVista: 'Già vista in riunione: non si cambia più.',
  nonPiu: 'Non è più fra le foto della riunione.',
  nonDaVedere: 'Non è più fra le foto da vedere.',
  nonFraViste: 'Non è fra le foto viste.',
};

const visibile = () => servizioAcceso() && puoVedere();
const opzioniCantiere = scelto => `<option value="">Tutti i cantieri</option>${CANTIERI.map(c => `<option value="${scappaHtml(c.codice)}"${c.codice === scelto ? ' selected' : ''}>${scappaHtml(c.etichetta)}</option>`).join('')}`;
const inElenco = pezzi => pezzi.filter(Boolean).map(x => `<i>${scappaHtml(x)}</i>`).join(' · ');
const quante = n => `${n} foto`;

function assicuraStile() {
  assicuraStileFoto();
  if (document.getElementById('stile-riunione')) return;
  const link = document.createElement('link');
  link.id = 'stile-riunione';
  link.rel = 'stylesheet';
  link.href = './modules/riunione/riunione.css';
  document.head.appendChild(link);
}

// --- Le parole di una foto -------------------------------------------------------------------
// L'ora dello scatto: 14 cifre nella raccolta. Senza, quella in cui è arrivata.
function scattata(foto) {
  const c = String(foto.dataScatto || '').replace(/\D/g, '');
  return c.length >= 12
    ? new Date(+c.slice(0, 4), +c.slice(4, 6) - 1, +c.slice(6, 8), +c.slice(8, 10), +c.slice(10, 12)).toISOString()
    : foto.arrivatoIl;
}

const oraDi = istante => giornoEOra(istante).split(' alle ')[1] || '';

function pezziFoto(f, { viste = false, intera = false } = {}) {
  if (f.foto.stato !== 'arrivata') {
    return [`segnata da ${f.segnataDa}`, viste ? `vista alle ${oraDi(f.vistaIl)}` : giornoEOra(f.segnataIl)];
  }
  const { fase, operatore, commessa } = f.foto;
  return [
    etichettaFaseOLotto(fase) || fase, postoFoto(f.foto, commessa || f.commessa),
    // L'ufficio l'ha spostata di cantiere dopo il segno: si dice dov'è.
    commessa ? `spostata in ${commessa}` : '',
    operatore,
    viste ? (intera ? `vista da ${f.vistaDa} ${giornoEOra(f.vistaIl, { conIl: true })}` : `vista alle ${oraDi(f.vistaIl)}`) : giornoEOra(scattata(f.foto)),
  ];
}

const siApre = f => f.foto.stato === 'arrivata' && f.foto.genere !== 'video';

// --- Le miniature: tre per volta, tenute finché l'app è aperta -------------------------------
const miniature = new Map();

function quadro(f) {
  if (f.foto.stato === 'non_arrivata') {
    return '<span class="riu-quadro riu-quadro-vuoto">La foto non è ancora arrivata<small>È sul telefono di chi l’ha scattata.</small></span>';
  }
  const m = miniature.get(f.idFoto);
  if (f.foto.stato === 'non_letta' || (m && m.errore)) return '<span class="riu-quadro riu-quadro-vuoto riu-quadro-errore">Foto non caricata</span>';
  return `<span class="riu-quadro">${m ? `<img src="${m.src}" alt="">` : siApre(f) ? '…' : 'Video'}</span>`;
}

// Un collegamento: dall'indirizzo e dal testo (già HTML) al suo HTML.
const legame = (href, html, classe = '') => `<a${classe ? ` class="${classe}"` : ''} href="${scappaHtml(href)}">${html}</a>`;

function carta(f, { viste, commessa }) {
  const dentro = `${quadro(f)}<span class="riu-sotto">${viste ? `<span class="riu-meta"><i>${scappaHtml(f.commessa)}</i></span>` : ''}${
    f.riga ? `<span class="riu-scritta">${scappaHtml(f.riga)}</span>` : ''}<span class="riu-meta">${inElenco(pezziFoto(f, { viste }))}</span></span>`;
  const togli = f.foto.stato === 'non_arrivata' && !viste && puoTogliere();
  return `<li class="riu-foto" data-id="${scappaHtml(f.idFoto)}">${siApre(f)
    ? legame(indirizzo(viste, commessa, f.idFoto), dentro, 'riu-apri') : `<div class="riu-apri">${dentro}</div>`}${
    togli ? '<button class="btn btn-secondario" type="button" data-togli>Togli dalla riunione</button>' : ''}</li>`;
}

// --- La pagina ----------------------------------------------------------------------------------
// Una sola aperta: { el, viste, commessa, dati, errore, fatto }.
let pagina = null;

const gruppiDi = p => (!p.dati ? [] : p.viste
  ? p.dati.giorni.map(g => ({ titolo: giornoPerEsteso(g.giorno), foto: g.foto }))
  : p.dati.cantieri.map(c => ({ titolo: etichettaCantiere(c.commessa), href: p.commessa ? '' : indirizzo(false, c.commessa), foto: c.foto })));
const tutteLeFoto = p => gruppiDi(p).flatMap(g => g.foto);

function giornoPerEsteso(giorno) {
  const testo = new Date(`${giorno}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return testo.charAt(0).toUpperCase() + testo.slice(1);
}

function indirizzo(viste, commessa, foto = '') {
  const parametri = [commessa && `c=${encodeURIComponent(commessa)}`, foto && `foto=${encodeURIComponent(foto)}`].filter(Boolean).join('&');
  return `${viste ? ROTTA_VISTE : ROTTA}${parametri ? `?${parametri}` : ''}`;
}

function avvisoHtml(p, foto) {
  if (p.errore) return avviso(fraseRiunione(p.errore));
  const ferme = foto.filter(f => f.foto.stato === 'non_letta' || (miniature.get(f.idFoto) || {}).errore);
  if (ferme.length === 0) return '';
  const caso = (miniature.get(ferme[0].idFoto) || {}).errore || '';
  if (['rete', 'non_raggiungibile', 'scaduta'].includes(caso)) return avviso(fraseRiunione({ caso }));
  return avviso(ferme.length === 1
    ? '1 foto non si è caricata per un errore del servizio. Riprova tra poco.'
    : `${ferme.length} foto non si sono caricate per un errore del servizio. Riprova tra poco.`);
}
const avviso = frase => `<div class="avviso avviso-attenzione segn-foto-avviso riu-avviso" role="alert"><span>${scappaHtml(frase)}</span><button type="button" class="btn btn-secondario btn-piccolo" id="riu-riprova">Riprova</button></div>`;

function tagliatoHtml(p, foto) {
  if (!p.dati || !p.dati.troncato) return '';
  const { totale } = p.dati;
  const quanteSono = !p.viste && totale > foto.length ? ` di ${totale}` : '';
  return `<p class="avviso avviso-info riu-avviso">Ne vedi ${foto.length}${quanteSono}, le più nuove.${
    p.viste ? ' Per vedere le altre scegli un cantiere.' : ' Le altre arrivano quando segni «Vista» su queste.'}</p>`;
}

function corpoHtml(p) {
  const foto = tutteLeFoto(p);
  if (!p.dati) return p.errore ? avvisoHtml(p, foto) : '<p class="tenue">Lettura in corso…</p>';
  const gruppi = gruppiDi(p).map(g => `<section class="riu-gruppo"><h2>${g.href ? legame(g.href, scappaHtml(g.titolo)) : scappaHtml(g.titolo)}<span>${quante(g.foto.length)}</span></h2><ul class="riu-griglia">${g.foto.map(f => carta(f, p)).join('')}</ul></section>`).join('');
  const vuota = p.viste
    ? `<section class="scheda riu-vuota"><h2>${TESTI.vuotoViste}</h2></section>`
    : `<section class="scheda riu-vuota"><h2>${TESTI.vuoto}</h2><p>${TESTI.comeSiSegna}</p></section>`;
  return `${avvisoHtml(p, foto)}${tagliatoHtml(p, foto)}${foto.length === 0 ? vuota : p.viste ? `<div class="riu-viste">${gruppi}</div>` : gruppi}`;
}

const viva = p => pagina === p && p.el.isConnected && Boolean(p.el.querySelector('#riu-corpo'));

function disegna(p) {
  if (!viva(p)) return;
  const n = numeroDaVedere();
  const numero = p.el.querySelector('#riu-numero');
  numero.textContent = n > 0 ? ` · ${n}` : '';
  const corpo = p.el.querySelector('#riu-corpo');
  const html = corpoHtml(p);
  if (html !== p.disegnato) {
    p.disegnato = html;
    corpo.innerHTML = html;
  }
  caricaMiniature(p);
}

// Una alla volta la cella giusta, senza rifare la pagina sotto il dito.
async function caricaMiniature(p) {
  const mancano = tutteLeFoto(p).filter(f => siApre(f) && !miniature.has(f.idFoto));
  if (p.inCarico || mancano.length === 0) return;
  p.inCarico = true;
  await aGruppi(mancano, MINIATURE_INSIEME, async f => {
    if (!viva(p) || miniature.has(f.idFoto)) return;
    const m = await miniaturaRiunione(f.idFoto);
    miniature.set(f.idFoto, m);
    const cella = viva(p) && p.el.querySelector(`.riu-foto[data-id="${CSS.escape(f.idFoto)}"] .riu-quadro`);
    if (cella) cella.outerHTML = quadro(f);
  });
  p.inCarico = false;
  // L'avviso delle foto non caricate, e ciò che è arrivato nel frattempo.
  disegna(p);
}

async function leggi(p) {
  try {
    p.dati = await (p.viste ? leggiStorico(p.commessa) : leggiElenco(p.commessa));
    p.errore = null;
  } catch (e) {
    p.errore = e;
  }
  disegna(p);
}

function riprova(p) {
  for (const [id, m] of miniature) if (m.errore) miniature.delete(id);
  p.errore = null;
  p.disegnato = '';
  leggi(p).then(() => apriChiesta(p));
}

// --- «Togli dalla riunione» su una foto mai arrivata ----------------------------------------------
// Dalla pagina si chiede subito, e l'identificativo resta lo stesso finché non riesce.
const richieste = new Map();
const richiestaPer = chiave => {
  if (!richieste.has(chiave)) richieste.set(chiave, crypto.randomUUID());
  return richieste.get(chiave);
};

async function togliNonArrivata(p, pulsante) {
  const riga = pulsante.closest('.riu-foto');
  const idFoto = riga.dataset.id;
  const vecchio = riga.querySelector('.avviso');
  if (vecchio) vecchio.remove();
  pulsante.disabled = true;
  let frase = TESTI.nonTolta;
  try {
    const { stato, corpo } = await chiama('togli', { idFoto, idRichiesta: richiestaPer(`togli:${idFoto}`) });
    if (stato === 200 || corpo.esito === 'foto_non_segnata') {
      richieste.delete(`togli:${idFoto}`);
      togliFoto(p, idFoto);
      return;
    }
    if (corpo.esito === 'gia_vista') frase = TESTI.giaVista;
  } catch { /* la frase è quella qui sopra */ }
  pulsante.disabled = false;
  pulsante.insertAdjacentHTML('beforebegin', `<p class="avviso avviso-attenzione" role="alert">${frase}</p>`);
}

// Via una foto da ciò che è a video, senza aspettare la lettura dopo.
function togliFoto(p, idFoto) {
  const senza = gruppi => gruppi.map(g => ({ ...g, foto: g.foto.filter(f => f.idFoto !== idFoto) })).filter(g => g.foto.length > 0);
  if (p.dati) {
    p.dati = p.viste
      ? { ...p.dati, giorni: senza(p.dati.giorni) }
      : { ...p.dati, cantieri: senza(p.dati.cantieri), totale: Math.max(0, p.dati.totale - 1) };
  }
  if (!p.viste) togliDallElenco(idFoto);
  disegna(p);
}

// --- La foto intera, con «Vista» ---------------------------------------------------------------------
function rigaFatto(f, alTocco) {
  const nodo = document.createElement('div');
  nodo.className = 'riu-fatto';
  nodo.setAttribute('role', 'status');
  nodo.innerHTML = `${SPUNTA}<span>${f.riga ? `«${scappaHtml(f.riga)}» segnata vista` : 'Foto segnata vista'}</span><button type="button">Annulla</button>`;
  nodo.querySelector('button').addEventListener('click', alTocco);
  return nodo;
}

function mettiFatto(p, nodo) {
  const posto = viva(p) && p.el.querySelector('#riu-fatto-pagina');
  if (posto) posto.replaceChildren(...(nodo ? [nodo] : []));
}

// «Annulla» e «Rimetti fra le da vedere»: `true` se è tornata fra le da vedere.
async function rimetti(idFoto) {
  try {
    const { stato, corpo } = await chiama('rimetti', { idFoto, idRichiesta: richiestaPer(`rimetti:${idFoto}`) });
    if (stato !== 200) return corpo.esito === 'foto_non_segnata' ? TESTI.nonPiu : TESTI.nonAnnullata;
    richieste.delete(`rimetti:${idFoto}`);
    return '';
  } catch {
    return TESTI.nonAnnullata;
  }
}

function apri(p, idFoto) {
  const lista = tutteLeFoto(p).filter(siApre).map(f => ({ f, didascalia: etichettaCantiere(f.commessa), carica: () => interaRiunione(f.idFoto) }));
  const inizio = Math.max(0, lista.findIndex(e => e.f.idFoto === idFoto));
  mettiFatto(p, null);
  // Per foto: { guasto, gia: { da, il }, provata, occupata }.
  const stati = new Map();
  let ultima = null;

  const vista = async (e, visore) => {
    const s = stati.get(e.f.idFoto) || {};
    if (s.occupata) return;
    stati.set(e.f.idFoto, { ...s, occupata: true, guasto: '' });
    visore.ridisegna();
    let dopo;
    try {
      const { stato, corpo } = await chiama('vista', { idFoto: e.f.idFoto });
      // Un tocco senza risposta, o con un guasto, può essere arrivato: se l'ha vista chi la
      // sta guardando, vale come fatto adesso.
      const mia = corpo.esito === 'gia_vista' && s.provata && corpo.vistaDa === impostazioniApp.autore;
      if (stato === 200 && (corpo.esito === 'ok' || mia)) dopo = 'fatta';
      else if (stato === 200 && corpo.esito === 'gia_vista') dopo = { gia: { da: corpo.vistaDa, il: corpo.vistaIl } };
      else if (corpo.esito === 'foto_non_segnata') dopo = { guasto: TESTI.nonPiu, via: true };
      else dopo = { guasto: TESTI.nonSegnata, provata: true };
    } catch {
      dopo = { guasto: TESTI.nonSegnata, provata: true };
    }
    if (dopo !== 'fatta') {
      stati.set(e.f.idFoto, dopo);
      visore.ridisegna();
      return;
    }
    stati.delete(e.f.idFoto);
    fatta(e, visore);
  };

  const fatta = (e, visore) => {
    const posizione = visore.posizione();
    const annulla = async evento => {
      const pulsante = evento.currentTarget;
      pulsante.disabled = true;
      const frase = await rimetti(e.f.idFoto);
      if (frase) {
        pulsante.disabled = false;
        pulsante.previousElementSibling.textContent = frase;
        return;
      }
      ultima = null;
      if (visore.aperto()) { visore.avviso(null); visore.rimetti(e, posizione); }
      mettiFatto(p, null);
      leggi(p);
      if (p.commessa) aggiorna();
    };
    ultima = { e, annulla };
    togliFoto(p, e.f.idFoto);
    if (!visore.aperto()) return;
    visore.avviso(rigaFatto(e.f, annulla));
    visore.togli(e);
  };

  const rimettiDaViste = async (e, visore) => {
    stati.set(e.f.idFoto, { occupata: true });
    visore.ridisegna();
    const guasto = await rimetti(e.f.idFoto);
    stati.set(e.f.idFoto, { guasto });
    if (guasto) { visore.ridisegna(); return; }
    togliFoto(p, e.f.idFoto);
    aggiorna();
    if (visore.aperto()) visore.togli(e);
  };

  let mostrata = null;
  const fascia = (e, visore) => {
    // La riga «segnata vista» resta fino al tocco dopo: cambiando foto se ne va.
    if (mostrata && mostrata !== e && ultima && ultima.e !== mostrata) { ultima = null; visore.avviso(null); }
    mostrata = e;
    const s = stati.get(e.f.idFoto) || {};
    const meta = s.gia ? inElenco([`Già vista da ${s.gia.da} ${giornoEOra(s.gia.il)}`]) : inElenco(pezziFoto(e.f, { viste: p.viste, intera: true }));
    const nodo = document.createElement('div');
    nodo.className = 'riu-fascia';
    nodo.innerHTML = `<div class="riu-fascia-testo">${e.f.riga ? `<b>${scappaHtml(e.f.riga)}</b>` : ''}<span>${meta}</span>${
      s.guasto ? `<span class="riu-guasto" role="alert">${s.guasto}</span>` : ''}</div>${
      s.gia || s.via ? '<button class="btn btn-visore" type="button">Avanti</button>'
        : p.viste ? '<button class="btn btn-visore" type="button">Rimetti fra le da vedere</button>'
          : '<button class="btn btn-successo" type="button">Vista</button>'}`;
    const pulsante = nodo.querySelector('button');
    pulsante.disabled = Boolean(s.occupata);
    pulsante.addEventListener('click', () => {
      if (s.gia || s.via) { togliFoto(p, e.f.idFoto); visore.togli(e); } else if (p.viste) rimettiDaViste(e, visore);
      else vista(e, visore);
    });
    return nodo;
  };

  apriVisore(lista, inizio, '', {
    fascia,
    alChiudi: finite => {
      // Dopo l'ultima foto si torna all'elenco, con la stessa riga in testa.
      if (finite && ultima) mettiFatto(p, rigaFatto(ultima.e.f, ultima.annulla));
      if (viva(p)) leggi(p);
    },
  });
}

// La foto dell'indirizzo. Si toglie il parametro solo adesso: una pagina ridisegnata mentre
// l'elenco arriva la apre lo stesso.
function apriChiesta(p) {
  const idFoto = p.chiesta;
  if (!idFoto || !viva(p) || p.errore) return;
  p.chiesta = '';
  history.replaceState(history.state, '', indirizzo(p.viste, p.commessa));
  const f = tutteLeFoto(p).find(x => x.idFoto === idFoto);
  if (f) {
    // Se intanto se ne è aperta una a mano, resta quella.
    if (siApre(f) && !document.querySelector('.segn-intera')) apri(p, idFoto);
    return;
  }
  // Con l'elenco tagliato non si sa: lo dice già la riga «Ne vedi 120».
  if (p.dati.troncato) return;
  const nodo = document.createElement('p');
  nodo.className = 'avviso avviso-info riu-avviso';
  nodo.setAttribute('role', 'status');
  nodo.textContent = p.viste ? TESTI.nonFraViste : TESTI.nonDaVedere;
  mettiFatto(p, nodo);
}

async function vistaPagina(el, sotto, parametri) {
  if (!impostazioniApp.autore) {
    naviga('#/benvenuto', true);
    return;
  }
  if (!visibile()) {
    vistaModuloNonAttivo(el, modulo);
    return;
  }
  assicuraStile();
  const viste = (location.hash || '').split('?')[0] === ROTTA_VISTE;
  const commessa = CANTIERI.some(c => c.codice === parametri.get('c')) ? parametri.get('c') : '';
  if (daPc()) el.classList.add('vista-larga', 'vista-scorre');
  const inMemoria = !viste && !commessa && elencoInMemoria();
  const p = { el, viste, commessa, dati: inMemoria ? inMemoria.corpo : null, errore: null, disegnato: '', inCarico: false };
  pagina = p;
  el.innerHTML = `
    <div class="riu-testa"><h1 class="titolo-pagina">Riunione</h1>
      <nav class="segmenti" aria-label="Foto della riunione">
        <a href="${indirizzo(false, commessa)}"${viste ? '' : ' aria-current="page"'}>Da vedere<span class="segmenti-numero" id="riu-numero"></span></a>
        <a href="${indirizzo(true, commessa)}"${viste ? ' aria-current="page"' : ''}>Viste</a>
      </nav>
      <div class="riu-filtro campo"><select id="riu-cantiere" aria-label="Cantiere">${opzioniCantiere(commessa)}</select></div>
    </div>
    <div id="riu-fatto-pagina"></div>
    <div id="riu-corpo"></div>`;
  el.querySelector('#riu-cantiere').addEventListener('change', evento => { naviga(indirizzo(viste, evento.target.value), true); });
  el.querySelector('#riu-corpo').addEventListener('click', evento => {
    if (evento.target.closest('#riu-riprova')) { riprova(p); return; }
    const togli = evento.target.closest('[data-togli]');
    if (togli) { togliNonArrivata(p, togli); return; }
    const apriQuesta = evento.target.closest('a.riu-apri');
    // Con un tasto premuto (altra scheda, altra finestra) lo apre il browser.
    if (!apriQuesta || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
    evento.preventDefault();
    apri(p, apriQuesta.closest('.riu-foto').dataset.id);
  });
  disegna(p);
  p.chiesta = parametri.get('foto') || '';
  await leggi(p);
  apriChiesta(p);
  // Il numero di «Da vedere» viene dall'elenco intero.
  if (viste || commessa) aggiorna();
}

// --- La voce, la tessera e i controlli da soli --------------------------------------------------------
let vedevaPrima = visibile();
let numeroPrima = 0;
let ultimoControllo = 0;

function alCambio() {
  const adesso = visibile();
  const n = adesso ? numeroDaVedere() : 0;
  const comparsa = adesso !== vedevaPrima;
  if (comparsa || n !== numeroPrima) {
    vedevaPrima = adesso;
    numeroPrima = n;
    window.dispatchEvent(new CustomEvent('llitalia:elenco'));
  }
  const hash = (location.hash || '#/').split('?')[0];
  if (comparsa) {
    if (['#/', '#/home', ROTTA, ROTTA_VISTE].includes(hash)) ridisegnaRotta();
    return;
  }
  // Senza un filtro la pagina aperta segue l'elenco appena letto.
  const elenco = elencoInMemoria();
  if (pagina && viva(pagina)) {
    if (!pagina.viste && !pagina.commessa && elenco) { pagina.dati = elenco.corpo; pagina.errore = null; }
    disegna(pagina);
  }
}

function controlla() {
  ultimoControllo = Date.now();
  return aggiorna();
}

if (typeof window !== 'undefined' && !window.__riunioneAvviata) {
  window.__riunioneAvviata = true;
  window.addEventListener(EVENTO_RIUNIONE, alCambio);
  setTimeout(controlla, 1500);
  // Con la pagina aperta ogni minuto: in riunione le foto arrivano mentre si guarda.
  setInterval(() => {
    if (document.visibilityState === 'hidden') return;
    if (Date.now() - ultimoControllo >= (pagina && viva(pagina) ? CONTROLLO_APERTA_MS : CONTROLLO_MS)) controlla();
  }, 30 * 1000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'hidden' && Date.now() - ultimoControllo > 60000) controlla(); });
  // Registrato adesso, o cambiato di persona: si richiede.
  window.addEventListener('llitalia:accesso', () => { if (Date.now() - ultimoControllo > 10000) setTimeout(controlla, 0); });
}

const modulo = {
  id: 'riunione',
  titolo: 'Riunione',
  descrizione: 'Le foto segnate da guardare insieme',
  icona: '📌',
  visibile,
  async perBarra() {
    return { numero: numeroDaVedere() };
  },
  registra(registraRotta) {
    registraRotta(ROTTA, vistaPagina);
    registraRotta(ROTTA_VISTE, vistaPagina);
  },
};

export default modulo;
