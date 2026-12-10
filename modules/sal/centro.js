// La pagina del SAL come centro (dalla 0.64.1): «Riepilogo», la prima pagina
// del modulo da PC. Decisione di Francesco del 10/12/2026 10:35 («A · Home
// allargata»); schizzo e testi del Designer del 10/12/2026 10:32, con le
// correzioni del suo passaggio delle 10:35. Al telefono resta l'elenco.
//
// Quattro parti:
//   1. «Giro dei conteggi»: le quattro celle Arrivati, Da validare, Con la bozza
//      pronta, Sospesi; l'ora dell'ultimo giro dai conteggi (l'esito del giro
//      arriverà dalla lista degli esiti dei giri).
//   2. «Da fare per te»: Da validare (il primo conteggio aperto, con le righe da
//      rivedere validabili qui), Bozze pronte da emettere, Sospesi.
//   3. «Emessi di recente»: gli ultimi quattro, per cantiere, con l'invio.
//   4. «Documenti» del SAL scelto negli emessi: il PDF vero, la bozza e il
//      conteggio, con «Copia il percorso» e «Apri in Excel» (A9 ancora aperta).
//
// Si legge con le stesse azioni del modulo (elenco, emessi, scheda): chi vede
// cosa lo decide il server. Nessuna copia: tutto vive nella vista.
import { scappaHtml } from '../../core/impostazioni.js';
import { etichettaCantiere } from '../../core/cantieri.js';
import { giorniDa } from '../../core/home.js';
import { chiama, fraseDi } from './servizio.js';
import { schedeSal, bloccoPercorso, collegaCopia, linkExcel } from './registri.js';
import { comandoRiga } from './invio.js';

const ROTTA = '#/sal';
const e = scappaHtml;

export const TESTI_CENTRO = {
  giro: 'Giro dei conteggi',
  // «aggiornato»: l'ora viene dai conteggi, non dalla fine del giro (Designer, 10/12 11:53).
  ultimoGiro: 'aggiornato',
  celle: { arrivati: 'Arrivati', daValidare: 'Da validare', bozza: 'Con la bozza pronta', sospesi: 'Sospesi' },
  daFare: 'Da fare per te',
  daValidare: 'Da validare',
  daRivedere: 'Da rivedere',
  bozze: 'Bozze pronte da emettere',
  sospesi: 'Sospesi',
  emessi: 'Emessi di recente',
  documenti: 'Documenti',
  niente: 'Niente da fare per te nel SAL.',
  nessunEmesso: 'Nessun SAL emesso.',
  vediTutti: 'Vedi tutti',
  giraA: 'Gira a…',
  apriConteggio: 'Apri il conteggio',
  apriBozza: 'Apri la bozza',
  apriDecisione: 'Apri la decisione',
  decisioneDaPrendere: 'Decisione: da prendere',
  altreRighe: 'Tutte le altre righe',
  vaBeneVerdi: n => `Va bene per ${n === 1 ? 'la riga che torna' : `le ${n} righe che tornano`}`,
  nota: 'Nota (facoltativa)',
  scriviNota: 'Scrivi una nota',
  scriviCosaNonTorna: 'Scrivi cosa non torna',
  pdf: 'PDF del SAL',
  bozza: 'Bozza del SAL',
  foglio: 'foglio di calcolo',
  conteggio: 'Conteggio del fornitore',
  // Il certificato sta dentro il PDF del SAL (area SAL, 10/12/2026): niente file a
  // parte, una riga sola col PDF (Designer, 10/12/2026: due «Copia il percorso»
  // dello stesso file sembravano due file).
  certificato: 'Contiene il certificato di pagamento',
  motivoIgnoto: 'Motivo da guardare nel conteggio.',
};

// I motivi dei Sospeso in una frase corta, dal motivo e non dal testo del giro
// (Designer, 10/12/2026 11:53): niente «commessa», file o voci a video. Un
// motivo che non si conosce dice di guardare il conteggio; il testo del giro
// va nel `title`.
const MOTIVI_SOSPESO = [
  [/senza cantiere|commessa non si ricava|cantiere non (certo|indicato)/i, 'Il foglio non dice il cantiere.'],
  [/due volte|doppione|duplicat/i, 'Arrivato due volte: si tiene quello buono.'],
];
export function motivoSospeso(testo) {
  const t = String(testo || '').trim();
  if (!t) return '';
  const m = MOTIVI_SOSPESO.find(([re]) => re.test(t));
  return m ? m[1] : TESTI_CENTRO.motivoIgnoto;
}

// Le parole della decisione sul Sospeso, come le pillole della scheda.
const DECISIONE = { Nuova: 'inviata', Presa: 'in corso', Fatta: 'applicata', Rifiutata: 'non applicata', Errore: 'non applicata' };
const ESITI = [['Va bene', 'ok'], ['Da rivedere', 'attesa'], ['Non va bene', 'errore']];
const EMESSI_MAX = 4;
const BLOCCO_VERDI = 300;

// «N/D» e «—» sono campi vuoti scritti dal giro: a video non vanno.
const pieno = v => (typeof v === 'string' && !/^(n\/?d|—|-)?$/i.test(v.trim()) ? v.trim() : '');
const plurale = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;
const hrefScheda = (chiave, coda = '') => `${ROTTA}/scheda?chiave=${encodeURIComponent(chiave)}${coda}`;
const hrefEmesso = id => `${ROTTA}/emesso?id=${encodeURIComponent(id)}`;
const fornitore = c => c.fornitore || 'Fornitore non indicato';
const cantiere = c => (c ? etichettaCantiere(c) || c : 'Cantiere non indicato');
const daQuando = data => {
  const g = giorniDa(data);
  if (g === null) return '';
  return g === 0 ? 'da oggi' : g === 1 ? 'da ieri' : `da ${g} giorni`;
};
// Le cifre nell'ordine in cui si calcolano (Designer, 10/12/2026): importo del
// SAL, ritenuta, da pagare (Credito). Un numero vuoto non si scrive, mai uno
// zero al suo posto (SAL non nati dal modello; area SAL, 10/12).
export function numeriCertificato(x, euro) {
  const n = v => typeof v === 'number' && Number.isFinite(v);
  return [n(x.importo) ? `importo del SAL ${euro(x.importo)}` : '', n(x.ritenuta) ? `ritenuta ${euro(x.ritenuta)}` : '', n(x.credito) ? `da pagare ${euro(x.credito)}` : '']
    // Ogni voce resta intera (spazi che non vanno a capo): si va a capo solo al «·».
    .filter(Boolean).map(t => t.replace(/ /g, ' ')).join(' · ');
}
const titoloGruppo = (testo, n, id) => `<h3 class="sal-gruppo-titolo" id="${id}">${e(testo)} · ${n}</h3>`;

// I conteggi della pagina, divisi nelle parti. Per chi supervisiona «Da
// validare» sono quelli da guardare (non ancora girati) e quelli girati a sé;
// per gli altri i conteggi girati a loro e non ancora validati. Prima quelli
// con più righe da rivedere: il primo si apre qui.
export function partiDelCentro(dati, lavorabili, idPersona = '') {
  const conteggi = (dati && dati.conteggi) || [];
  // La bozza pronta è già oltre la validazione: sta fra le bozze, non qui.
  const aperto = c => !c.validato && lavorabili.includes(c.stato) && c.stato !== 'BozzaPronta';
  const mio = c => !dati.supervisiona || c.daGuardare || (c.girati || []).some(g => g.idPersona === idPersona);
  const quando = c => (c.girati && c.girati[0] && c.girati[0].giratoIl) || c.giratoIl || c.arrivato || '';
  const daValidare = conteggi.filter(c => aperto(c) && mio(c))
    .sort((a, b) => (b.daGuardare === true) - (a.daGuardare === true) || (b.gialle + b.rosse) - (a.gialle + a.rosse)
      || String(quando(a)).localeCompare(String(quando(b))));
  const bozze = conteggi.filter(c => c.stato === 'BozzaPronta');
  const sospesi = conteggi.filter(c => c.stato === 'Sospeso');
  const celle = {
    arrivati: conteggi.filter(c => c.stato === 'Arrivato').length,
    daValidare: conteggi.filter(aperto).length,
    bozza: bozze.length,
    sospesi: sospesi.length,
  };
  const giri = conteggi.map(c => c.ultimoGiro).filter(x => Number.isFinite(Date.parse(x))).sort();
  return { daValidare, bozze, sospesi, celle, ultimoGiro: giri.length ? giri[giri.length - 1] : '', quando };
}

// I SAL emessi di recente, raggruppati per cantiere nell'ordine in cui arrivano.
export function emessiPerCantiere(sal, quanti = EMESSI_MAX) {
  const gruppi = new Map();
  for (const x of (sal || []).slice(0, quanti)) {
    const k = x.commessa || '';
    if (!gruppi.has(k)) gruppi.set(k, []);
    gruppi.get(k).push(x);
  }
  return [...gruppi];
}

// «oggi alle 07:42», «ieri alle 19:58», altrimenti «il 09/12/2026 alle 19:58».
export function quandoGiro(iso, dataOraIt, ora = new Date()) {
  if (!Number.isFinite(Date.parse(iso))) return '';
  const g = giorniDa(iso, ora);
  const testo = dataOraIt(iso);
  const alle = testo.split(' alle ')[1] || '';
  if (g === 0) return `oggi alle ${alle}`;
  if (g === 1) return `ieri alle ${alle}`;
  return `il ${testo}`;
}

/**
 * La pagina. `a` porta gli aiuti del modulo (index.js), per non legare i due
 * file in un giro di import: euro, dataIt, dataOraIt, fontePrezzoTesto,
 * PAROLE_ESITO, STATI_LAVORABILI, avvisoErrore, invalidaConta, idPer, risposto,
 * persona (chi usa il dispositivo).
 */
export function vistaRiepilogo(el, ancora, a, parametri = new URLSearchParams()) {
  el.innerHTML = `<div class="sal-largo sal-centro">${schedeSal('riepilogo')}<div id="sal-corpo" aria-live="polite"><p class="sal-attesa">Sto leggendo…</p></div></div>`;
  const corpo = el.querySelector('#sal-corpo');
  const stato = { esito: '', scelto: parametri.get('emesso') || '' };
  let dati = null;
  let emessi = null;
  let aperto = null; // la scheda del primo conteggio da validare

  const esito = (testo, errore = false) => {
    stato.esito = `<div class="avviso ${errore ? 'avviso-errore' : 'avviso-info'} sal-avviso" role="${errore ? 'alert' : 'status'}" id="sal-esito"><span>${e(testo)}</span></div>`;
  };

  const carica = async () => {
    try {
      const [d, em] = await Promise.all([chiama('elenco'), chiama('emessi').catch(() => null)]);
      if (!ancora()) return;
      dati = d;
      emessi = em;
      const p = partiDelCentro(dati, a.STATI_LAVORABILI, a.persona ? a.persona.id : '');
      aperto = null;
      if (p.daValidare.length) {
        try {
          aperto = await chiama('scheda', { chiave: p.daValidare[0].chiave });
        } catch {
          aperto = null; // la riga resta chiusa: si apre il conteggio
        }
        if (!ancora()) return;
      }
      disegna();
    } catch (err) {
      if (!ancora()) return;
      corpo.innerHTML = a.avvisoErrore(err, true);
      const r = corpo.querySelector('.sal-riprova');
      if (r) r.addEventListener('click', carica);
    }
  };

  // --- 1 Il giro -----------------------------------------------------------------------
  const giro = p => {
    const cella = (id, n, href, azione) => `<a class="sal-cella" href="${href}" data-cella="${id}">
      <span class="sal-cella-nome">${e(TESTI_CENTRO.celle[id])}</span><b class="sal-cifra${azione && n > 0 ? ' sal-cifra-azione' : ''}">${n}</b></a>`;
    const quando = quandoGiro(p.ultimoGiro, a.dataOraIt);
    return `<section class="sal-scheda sal-pad sal-giro" id="sal-giro" aria-labelledby="sal-giro-titolo">
      <div class="sal-giro-testa"><h2 class="sal-blocco-titolo" id="sal-giro-titolo">${e(TESTI_CENTRO.giro)}</h2>
        ${quando ? `<span class="sal-sec" id="sal-giro-quando">${e(TESTI_CENTRO.ultimoGiro)} ${e(quando)}</span>` : ''}</div>
      <div class="sal-celle">
        ${cella('arrivati', p.celle.arrivati, `${ROTTA}/conteggi`, false)}
        ${cella('daValidare', p.celle.daValidare, `${ROTTA}/conteggi?stato=da-validare`, true)}
        ${cella('bozza', p.celle.bozza, `${ROTTA}/conteggi?stato=bozza`, true)}
        ${cella('sospesi', p.celle.sospesi, `${ROTTA}/conteggi?stato=fermi`, true)}
      </div></section>`;
  };

  // --- 2 Da fare per te ----------------------------------------------------------------
  const sottoConteggio = c => [cantiere(c.commessa), c.numero ? `SAL n. ${c.numero}` : '', c.arrivato ? `conteggio del ${a.dataIt(c.arrivato)}` : ''].filter(Boolean).join(' · ');
  const esitiInParole = c => {
    const p = [];
    p.push(`<span class="sal-pallino sal-c-verde">${c.verdi} ${c.verdi === 1 ? 'torna' : 'tornano'}</span>`);
    if (c.gialle) p.push(`<span class="sal-pallino sal-c-giallo">${c.gialle} da guardare</span>`);
    if (c.rosse) p.push(`<span class="sal-pallino sal-c-rosso">${c.rosse} ${c.rosse === 1 ? 'non torna' : 'non tornano'}</span>`);
    return `<span class="sal-righe-parole">${p.join('')}</span>`;
  };
  const vocePiccola = (c, p) => `<a class="sal-voce sal-voce-centro" href="${hrefScheda(c.chiave)}" data-chiave="${e(c.chiave)}">
    <span class="sal-corpo-voce"><span class="sal-tit">${e(fornitore(c))}</span><span class="sal-sec">${e(sottoConteggio(c))}</span>${esitiInParole(c)}</span>
    <span class="sal-sec sal-da-quando">${e(daQuando(p.quando(c)))}</span><span class="sal-va" aria-hidden="true">›</span></a>`;

  const rigaAperta = (r, validabile) => {
    const colore = { Verde: 'verde', Giallo: 'giallo', Rosso: 'rosso' }[r.esito] || 'neutro';
    const v = r.validazione;
    const importo = Number.isFinite(r.importoRicalcolato) ? r.importoRicalcolato : r.importoDichiarato;
    const prezzo = Number.isFinite(r.prezzoRiferimento) ? r.prezzoRiferimento : r.prezzoDichiarato;
    const qp = [Number.isFinite(r.quantitaDichiarata) ? `${new Intl.NumberFormat('it-IT', { maximumFractionDigits: 3 }).format(r.quantitaDichiarata)}${pieno(r.um) ? ` ${pieno(r.um)}` : ''}` : '', Number.isFinite(prezzo) ? a.euro(prezzo) : ''].filter(Boolean).join(' · ');
    const posizione = [pieno(r.scala) ? `Scala ${pieno(r.scala)}` : '', pieno(r.piano) ? `piano ${pieno(r.piano)}` : '', pieno(r.unita) ? `alloggio ${pieno(r.unita)}` : ''].filter(Boolean).join(' · ') || pieno(r.posizione);
    const coppia = (k, val, id) => (val ? `<div class="sal-coppia-centro" data-campo="${id}"><span class="sal-k">${e(k)}</span> <span>${e(val)}</span></div>` : '');
    return `<article class="sal-riga-centro sal-c-${colore}" data-riga="${r.n}" data-esito="${e(r.esito)}">
      <div class="sal-riga-centro-testa"><span class="sal-riga-n">Riga ${r.n}</span><span class="sal-pillola sal-c-${colore}">${e(a.PAROLE_ESITO[r.esito] || 'Senza esito')}</span>
        <span class="sal-tit sal-riga-centro-voce">${e(pieno(r.lavorazione) || pieno(r.voceDizionario) || pieno(r.voceFornitore) || '—')}</span><b class="sal-riga-centro-importo">${e(a.euro(importo))}</b></div>
      <div class="sal-riga-centro-campi">
        ${coppia('Motivo', r.motivoEsito, 'motivo')}${coppia('Fonte del prezzo', a.fontePrezzoTesto(r.fontePrezzo, r.documentoPrezzo), 'fonte')}
        ${coppia('Posizione', posizione, 'posizione')}${coppia('Quantità e prezzo', qp, 'quantita')}</div>
      ${validabile ? `<div class="sal-azioni sal-azioni-esito gruppo-pulsanti" role="group" aria-label="Validazione della riga ${r.n}">
        ${ESITI.map(([esitoV, classe]) => {
          const scelto = v && v.esito === esitoV;
          return `<button type="button" class="btn sal-scelta btn-esito-${classe}${scelto ? ' btn-esito-pieno' : ''}" data-esito="${esitoV}"${scelto ? ' aria-pressed="true"' : ''}>${esitoV}</button>`;
        }).join('')}</div>
        <label class="sal-k sal-nota-titolo" for="sal-nota-centro-${r.n}">${e(TESTI_CENTRO.nota)}</label>
        <textarea class="sal-nota" id="sal-nota-centro-${r.n}" maxlength="500" rows="1" placeholder="${e(TESTI_CENTRO.scriviNota)}">${v && v.nota ? e(v.nota) : ''}</textarea>` : ''}
      ${v ? `<p class="sal-sec sal-ultima" data-validazione>Ultima validazione: ${e(v.esito)} · ${v.mia ? 'tu' : e(v.persona)} · ${e(a.dataOraIt(v.quando))}</p>` : ''}
    </article>`;
  };

  const primoAperto = (c, p) => {
    const s = aperto && aperto.conteggio && aperto.conteggio.chiave === c.chiave ? aperto : null;
    const validabile = Boolean(s) && a.STATI_LAVORABILI.includes(c.stato);
    const grande = r => !r.sospesa && (r.validazione ? r.validazione.esito === 'Da rivedere' : r.esito !== 'Verde');
    const grandi = s ? s.righe.filter(grande) : [];
    const altre = s ? s.righe.filter(r => !grande(r)) : [];
    const verdi = s ? s.righe.filter(r => r.esito === 'Verde' && !r.sospesa && !r.validazione) : [];
    const validateAltre = altre.filter(r => r.validazione).length;
    const sv = dati.supervisiona;
    return `<article class="sal-aperto" id="sal-aperto" data-chiave="${e(c.chiave)}">
      <div class="sal-aperto-testa"><span class="sal-tit">${e(fornitore(c))}</span><span class="sal-pillola sal-c-giallo">${e(TESTI_CENTRO.daValidare)}</span>
        <span class="sal-sec sal-da-quando">${e(daQuando(p.quando(c)))}</span></div>
      <p class="sal-sec">${e([cantiere(c.commessa), c.numero ? `SAL n. ${c.numero}` : '', c.periodoDa || c.periodoA ? `periodo ${a.dataIt(c.periodoDa) || '…'} – ${a.dataIt(c.periodoA) || '…'}` : '', c.arrivato ? `conteggio del ${a.dataIt(c.arrivato)}` : ''].filter(Boolean).join(' · '))}</p>
      <div class="sal-aperto-numeri">
        <div><span class="sal-k">Dichiarato</span><b>${e(a.euro(c.totaleDichiarato))}</b></div>
        <div><span class="sal-k">Ricalcolato</span><b>${e(a.euro(c.totaleRicalcolato))}</b></div>
        <div><span class="sal-k">Righe</span>${esitiInParole(c)}</div></div>
      <div class="sal-comandi gruppo-pulsanti sal-aperto-comandi">
        ${sv ? `<a class="btn btn-secondario" href="${hrefScheda(c.chiave, '&gira=1')}" id="sal-centro-gira">${e(TESTI_CENTRO.giraA)}</a>` : ''}
        <a class="btn btn-secondario" href="${hrefScheda(c.chiave)}" id="sal-centro-apri">${e(TESTI_CENTRO.apriConteggio)}</a></div>
      ${grandi.length ? `${titoloGruppo(TESTI_CENTRO.daRivedere, grandi.length, 'sal-centro-da-rivedere')}<div class="sal-righe-centro">${grandi.map(r => rigaAperta(r, validabile)).join('')}</div>` : ''}
      ${altre.length ? `<div class="sal-altre-centro" id="sal-centro-altre"><span><b>${e(TESTI_CENTRO.altreRighe)} · ${altre.length}</b>
        <span class="sal-sec">${plurale(altre.filter(r => r.esito === 'Verde').length, 'torna', 'tornano')} · ${altre.length - validateAltre} da validare</span></span>
        ${validabile && verdi.length ? `<button type="button" class="btn btn-secondario" id="sal-centro-verdi">${e(TESTI_CENTRO.vaBeneVerdi(verdi.length))}</button>` : ''}</div>` : ''}
    </article>`;
  };

  const bozzaRiga = c => `<div class="sal-voce sal-voce-centro sal-voce-azione" data-bozza="${e(c.chiave)}">
    <span class="sal-corpo-voce"><span class="sal-tit">${e([cantiere(c.commessa), c.numero ? `SAL n. ${c.numero}` : ''].filter(Boolean).join(' · '))}</span>
      <span class="sal-sec">${e([fornitore(c), c.periodoDa || c.periodoA ? `periodo ${a.dataIt(c.periodoDa) || '…'} – ${a.dataIt(c.periodoA) || '…'}` : '', Number.isFinite(c.totaleRicalcolato) ? a.euro(c.totaleRicalcolato) : ''].filter(Boolean).join(' · '))}</span></span>
    <a class="btn btn-secondario" href="${hrefScheda(c.chiave, '&vista=nostro')}">${e(TESTI_CENTRO.apriBozza)}</a></div>`;

  const sospesoRiga = c => {
    const r = c.richiesta && c.richiesta.tipo === 'DecisioneSospeso' ? c.richiesta : null;
    const motivo = motivoSospeso(c.motivoStato);
    const corpoVoce = `<span class="sal-corpo-voce"><span class="sal-tit">${e(fornitore(c))}</span>
      <span class="sal-sec">${e([cantiere(c.commessa), c.arrivato ? `conteggio del ${a.dataIt(c.arrivato)}` : ''].filter(Boolean).join(' · '))}</span>
      ${motivo ? `<span class="sal-motivo-centro" data-motivo-sospeso title="${e(String(c.motivoStato || '').trim())}">${e(motivo)}</span>` : ''}</span>`;
    if (r) {
      return `<a class="sal-voce sal-voce-centro" href="${hrefScheda(c.chiave)}" data-sospeso="${e(c.chiave)}">${corpoVoce}
        <span class="sal-pillola sal-c-neutro">Decisione: ${e(DECISIONE[r.stato] || String(r.stato || '').toLowerCase())}</span><span class="sal-va" aria-hidden="true">›</span></a>`;
    }
    return `<div class="sal-voce sal-voce-centro sal-voce-azione" data-sospeso="${e(c.chiave)}">${corpoVoce}
      <span class="sal-pillola sal-c-giallo">${e(TESTI_CENTRO.decisioneDaPrendere)}</span>
      <a class="btn btn-secondario" href="${hrefScheda(c.chiave)}">${e(TESTI_CENTRO.apriDecisione)}</a></div>`;
  };

  const daFare = p => {
    const n = p.daValidare.length + p.bozze.length + p.sospesi.length;
    const parti = [];
    if (p.daValidare.length) {
      parti.push(`<div class="sal-gruppo" id="sal-gruppo-da-validare">${titoloGruppo(TESTI_CENTRO.daValidare, p.daValidare.length, 'sal-centro-da-validare')}
        ${primoAperto(p.daValidare[0], p)}${p.daValidare.slice(1).map(c => vocePiccola(c, p)).join('')}</div>`);
    }
    if (p.bozze.length) parti.push(`<div class="sal-gruppo" id="sal-gruppo-bozze">${titoloGruppo(TESTI_CENTRO.bozze, p.bozze.length, 'sal-centro-bozze')}${p.bozze.map(bozzaRiga).join('')}</div>`);
    if (p.sospesi.length) parti.push(`<div class="sal-gruppo" id="sal-gruppo-sospesi">${titoloGruppo(TESTI_CENTRO.sospesi, p.sospesi.length, 'sal-centro-sospesi')}${p.sospesi.map(sospesoRiga).join('')}</div>`);
    return `<section class="sal-scheda sal-da-fare" id="sal-da-fare" aria-labelledby="sal-da-fare-titolo">
      <h2 class="sal-blocco-titolo sal-pad-testa" id="sal-da-fare-titolo">${e(TESTI_CENTRO.daFare)} · ${n}</h2>
      ${n ? parti.join('') : `<p class="sal-pad sal-sec" id="sal-niente">${e(TESTI_CENTRO.niente)}</p>`}</section>`;
  };

  // --- 3 Emessi di recente e 4 Documenti -------------------------------------------------
  const sceltoDi = sal => sal.find(x => x.id === stato.scelto) || sal[0] || null;
  const emessiHtml = () => {
    if (!emessi) return '';
    const sal = emessi.sal || [];
    const scelto = sceltoDi(sal);
    const gruppi = emessiPerCantiere(sal);
    const voce = x => `<div class="sal-emesso-recente${scelto && x.id === scelto.id ? ' sal-scelto' : ''}" data-emesso="${e(x.id)}"${scelto && x.id === scelto.id ? ' aria-current="true"' : ''}>
      <button type="button" class="sal-emesso-scegli" data-scegli="${e(x.id)}">
        <span class="sal-tit">${e([x.numero ? `SAL n. ${x.numero}` : 'SAL', Number.isFinite(x.importo) ? a.euro(x.importo) : ''].filter(Boolean).join(' · '))}</span>
        <span class="sal-sec">${e([fornitore(x), x.periodoDa || x.periodoA ? `${a.dataIt(x.periodoDa) || '…'} – ${a.dataIt(x.periodoA) || '…'}` : ''].filter(Boolean).join(' · '))}</span></button>
      ${emessi.invioAttivo && x.invio ? `<div class="sal-emesso-invio">${comandoRiga(x, hrefEmesso(x.id))}</div>` : ''}</div>`;
    return `<section class="sal-scheda" id="sal-emessi-recenti" aria-labelledby="sal-emessi-titolo">
      <h2 class="sal-blocco-titolo sal-pad-testa" id="sal-emessi-titolo">${e(TESTI_CENTRO.emessi)} · ${Math.min(sal.length, EMESSI_MAX)}</h2>
      ${sal.length ? gruppi.map(([k, xs]) => `<div class="sal-emessi-cantiere"><h3 class="sal-gruppo-titolo">${e(cantiere(k))}</h3>${xs.map(voce).join('')}</div>`).join('')
        : `<p class="sal-pad sal-sec">${e(TESTI_CENTRO.nessunEmesso)}</p>`}
      ${sal.length ? `<a class="sal-vedi-tutti vedi-tutti" href="${ROTTA}/emessi" id="sal-vedi-emessi">${e(TESTI_CENTRO.vediTutti)}</a>` : ''}</section>`;
  };
  const documentiHtml = () => {
    if (!emessi) return '';
    const x = sceltoDi(emessi.sal || []);
    if (!x) return '';
    const c = x.chiaveConteggio ? (dati.conteggi || []).find(k => k.chiave === x.chiaveConteggio) : null;
    const xl = percorso => (dati.apriExcel ? linkExcel(percorso, dati.apriExcel) : '');
    const doc = (titolo, sotto, percorso, id) => (percorso ? `<div class="sal-documento" data-documento="${id}">
      <span class="sal-corpo-voce"><span class="sal-tit">${e(titolo)}</span>${[].concat(sotto || []).filter(Boolean).map(t => `<span class="sal-sec">${e(t)}</span>`).join('')}</span>
      ${bloccoPercorso('', percorso, `doc-${id}`, xl(percorso))}</div>` : '');
    const titolo = [x.numero ? `SAL n. ${x.numero}` : 'SAL', x.commessa ? `di ${x.commessa}` : ''].filter(Boolean).join(' ');
    return `<section class="sal-scheda" id="sal-documenti" aria-labelledby="sal-documenti-titolo">
      <h2 class="sal-blocco-titolo sal-pad-testa" id="sal-documenti-titolo">${e(TESTI_CENTRO.documenti)} · ${e(titolo)}</h2>
      ${doc(TESTI_CENTRO.pdf, [x.emessoIl ? `emesso il ${a.dataIt(x.emessoIl)}` : '', TESTI_CENTRO.certificato, numeriCertificato(x, a.euro)], x.pdf, 'pdf')}
      ${c ? doc(TESTI_CENTRO.bozza, TESTI_CENTRO.foglio, c.bozza, 'bozza') : ''}
      ${c ? doc(TESTI_CENTRO.conteggio, c.arrivato ? `conteggio del ${a.dataIt(c.arrivato)}` : '', c.file, 'conteggio') : ''}</section>`;
  };
  const destra = () => `${emessiHtml()}${documentiHtml()}`;

  const disegna = () => {
    const p = partiDelCentro(dati, a.STATI_LAVORABILI, a.persona ? a.persona.id : '');
    corpo.innerHTML = `${stato.esito}${giro(p)}
      <div class="sal-centro-griglia"><div class="sal-centro-sinistra">${daFare(p)}</div>
        <div class="sal-centro-destra" id="sal-centro-destra">${destra()}</div></div>`;
    collega();
  };

  const collegaDestra = () => {
    const d = corpo.querySelector('#sal-centro-destra');
    collegaCopia(d);
    d.querySelectorAll('[data-scegli]').forEach(b => b.addEventListener('click', () => {
      stato.scelto = b.dataset.scegli;
      history.replaceState(history.state, '', `${ROTTA}?emesso=${encodeURIComponent(stato.scelto)}`);
      d.innerHTML = destra();
      collegaDestra();
    }));
  };

  const collega = () => {
    collegaDestra();
    const art = corpo.querySelector('#sal-aperto');
    if (!art || !aperto) return;
    const chiave = art.dataset.chiave;
    art.querySelectorAll('.sal-riga-centro').forEach(riga => {
      const n = Number(riga.dataset.riga);
      const r = aperto.righe.find(x => x.n === n);
      const nota = riga.querySelector('textarea');
      riga.querySelectorAll('.sal-scelta').forEach(b => b.addEventListener('click', async () => {
        if (riga.dataset.invio) return; // un secondo tocco non manda niente
        const esitoScelto = b.dataset.esito;
        const testoNota = nota ? nota.value.trim() : '';
        if (esitoScelto === 'Non va bene' && !testoNota) {
          nota.setAttribute('aria-invalid', 'true');
          nota.placeholder = TESTI_CENTRO.scriviCosaNonTorna;
          nota.focus();
          return;
        }
        riga.dataset.invio = '1';
        riga.querySelectorAll('button, textarea').forEach(x => { x.disabled = true; });
        b.setAttribute('aria-busy', 'true');
        const tentativo = `valida|${r.chiave}|${esitoScelto}|${testoNota}`;
        try {
          let risposta;
          try {
            risposta = await chiama('valida', { chiave: r.chiave, esito: esitoScelto, nota: testoNota, idEvento: a.idPer(tentativo) });
            a.risposto(tentativo);
          } catch (err) { a.risposto(tentativo, err); throw err; }
          esito(risposta && risposta.gia ? `Riga ${n} era già «${esitoScelto}».` : `Riga ${n} segnata «${esitoScelto}».`);
        } catch (err) {
          esito(`Riga ${n}: ${fraseDi(err)}`, true);
        }
        a.invalidaConta();
        carica();
      }));
    });
    const verdiB = art.querySelector('#sal-centro-verdi');
    if (verdiB) verdiB.addEventListener('click', async () => {
      if (verdiB.disabled) return;
      verdiB.disabled = true;
      verdiB.setAttribute('aria-busy', 'true');
      const verdi = aperto.righe.filter(r => r.esito === 'Verde' && !r.sospesa && !r.validazione);
      try {
        let scritte = 0;
        for (let i = 0; i < verdi.length; i += BLOCCO_VERDI) {
          const blocco = verdi.slice(i, i + BLOCCO_VERDI);
          const eventi = blocco.map(x => ({ chiaveRiga: x.chiave, idEvento: a.idPer(`verdi|${x.chiave}`) }));
          let parte;
          try {
            parte = await chiama('valida-verdi', { chiave, eventi });
          } catch (err) { blocco.forEach(x => a.risposto(`verdi|${x.chiave}`, err)); throw err; }
          blocco.forEach(x => a.risposto(`verdi|${x.chiave}`));
          scritte += parte.scritte || 0;
        }
        esito(`${plurale(scritte, 'riga che torna segnata', 'righe che tornano segnate')} «Va bene».`);
      } catch (err) {
        esito(fraseDi(err), true);
      }
      a.invalidaConta();
      carica();
    });
  };

  carica();
}
