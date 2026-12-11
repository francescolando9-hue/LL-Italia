// La pagina del SAL come centro (dalla 0.64.1): «Riepilogo», la prima pagina
// del modulo da PC. Decisione di Francesco del 10/12/2026 10:35 («A · Home
// allargata»); schizzo e testi del Designer del 10/12/2026 10:32, con le
// correzioni del suo passaggio delle 10:35. Al telefono resta l'elenco.
//
// Quattro parti:
//   1. «Giro dei conteggi»: le quattro celle Arrivati, Da validare, Con la bozza
//      pronta, Sospesi; l'ora dell'ultimo giro dai conteggi (l'esito del giro
//      arriverà dalla lista degli esiti dei giri).
//   2. «Da fare per te»: Da validare (dalla 0.65.0 tutti chiusi all'ingresso;
//      ognuno si apre con la linguetta e mostra le righe da rivedere,
//      validabili qui), Bozze pronte da emettere, Sospesi.
//   3. «Documenti» (dalla 0.65.0) dell'ultimo SAL aperto: PDF, conteggio del
//      fornitore, il nostro SAL e la mail d'invio (revisione di Francesco del
//      10/12/2026, punti 5 e 6; forma in DESIGN.md, «SAL da PC»).
//   4. «Pronti da inviare» (dalla 0.65.0, Designer 10/12/2026 19:15, punto 1):
//      solo i SAL emessi e non ancora mandati, per cantiere, con «Invia al
//      fornitore»; gli inviati stanno nella linguetta «SAL emessi», sotto «Emessi».
//
// Si legge con le stesse azioni del modulo (elenco, emessi, scheda): chi vede
// cosa lo decide il server. Nessuna copia: tutto vive nella vista.
import { scappaHtml } from '../../core/impostazioni.js';
import { etichettaCantiere } from '../../core/cantieri.js';
import { giorniDa } from '../../core/home.js';
import { chiama, fraseDi } from './servizio.js';
import {
  schedeSal, collegaCopia, linkExcel, TESTI, bottoneApriPdf, collegaApriPdf,
} from './registri.js';
import { comandoRiga, daInviare, TESTI_INVIO } from './invio.js';
import {
  NOMI_STATO, statoApp, statoInParole, perTe, daDecidereDi, daRivedereDi, esitoVisto, verdeDaValidare,
} from './stati.js';
import { testoVaBene } from './importi.js';

const ROTTA = '#/sal';
const e = scappaHtml;

export const TESTI_CENTRO = {
  // «tutti i fornitori»: le celle contano i conteggi di tutti; sotto il numero
  // «N per te» quando non coincide (Francesco, 10/12/2026 alle 19:3x); «0 per te»
  // non si scrive (master, voce «SAL da PC»).
  giro: 'Giro dei conteggi · tutti i fornitori',
  perTe: n => `${n} per te`,
  // «aggiornato»: l'ora viene dai conteggi, non dalla fine del giro (Designer, 10/12 11:53).
  ultimoGiro: 'aggiornato',
  // Le celle e i gruppi coi nomi degli stati (0.65.0, stati.js).
  celle: { nuovo: NOMI_STATO.nuovo, verifica: NOMI_STATO.verifica, 'da-approvare': NOMI_STATO['da-approvare'], approvato: NOMI_STATO.approvato },
  daFare: 'Da fare per te',
  verifica: NOMI_STATO.verifica,
  daApprovare: NOMI_STATO['da-approvare'],
  // «Da verificare» ovunque (Francesco, 10/12/2026 alle 19:2x): «Da rivedere»
  // resta solo come esito della persona, nel pulsante.
  daRivedere: 'Da verificare',
  // Dalla 0.65.1 (punti 1 e 3) le righe segnate «Da rivedere» dalla persona
  // stanno in un gruppo loro: non sono «da verificare», sono da decidere da
  // chi approva. E una riga non ancora validata non si dice «da verificare».
  rivedute: 'Da rivedere',
  righeDaVerificare: n => `${n} da verificare`,
  righeDaRivedere: n => `${n} da rivedere`,
  nonValidate: n => `${n} ${n === 1 ? 'non ancora validata' : 'non ancora validate'}`,
  bozze: 'Bozze pronte da emettere',
  emessi: 'Pronti da inviare',
  documenti: 'Documenti',
  niente: 'Niente da fare per te nel SAL.',
  nessunEmesso: 'Nessun SAL emesso.',
  nessunoDaInviare: 'Nessun SAL da inviare: quelli emessi sono partiti tutti.',
  nienteDaInviare: 'Nessun SAL da inviare.',
  vediTutti: 'Vedi tutti i SAL emessi',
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
  // «Documenti» dalla 0.65.0 (DESIGN.md, «SAL da PC»): segue l'ultimo SAL
  // aperto in «Da fare per te», tre righe fisse e la mail quando c'è.
  pdf: 'SAL in PDF',
  bozza: 'Il nostro SAL',
  conteggio: 'Conteggio del fornitore',
  documentiDel: 'Documenti del',
  apriUnSal: 'Apri un SAL per vedere i suoi documenti.',
  nonCreato: 'Non ancora creato',
  creatoIl: d => `creato il ${d}`,
  apri: 'Apri',
  mail: d => `Mail al fornitore · inviata il ${d}`,
  comeAprirePdf: 'Il browser non apre i file di L:: copia il percorso e incollalo in Esplora file.',
  comeAprireExcel: 'Da qui non si apre: copia il percorso e incollalo in Esplora file.',
  // Dalla 0.65.1: il PDF mandato al fornitore si apre dentro l'app («Apri il PDF»).
  pdfInviato: 'Si apre come è partito al fornitore.',
  // Fase, attività e lavorazione assegnate dal giro (punto 1 della revisione del 10/12).
  faseAttivita: 'Fase · attività · lavorazione',
  // Il certificato sta dentro il PDF del SAL (area SAL, 10/12/2026): niente file a
  // parte, una riga sola col PDF (Designer, 10/12/2026: due «Copia il percorso»
  // dello stesso file sembravano due file).
  certificato: 'Contiene il certificato di pagamento',
  motivoIgnoto: 'Motivo da verificare nel conteggio.',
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
// «Cantiere › Magazzino › Contributo magazzino»: fase, attività e, se c'è,
// lavorazione, come le scrive il giro (punto 1, 10/12/2026). Vuoto se il giro
// non ha assegnato niente.
export function faseAttivitaDi(r) {
  const parti = [pieno(r.fase), pieno(r.attivita), pieno(r.lavorazione)];
  if (!parti[0] && !parti[1]) return parti[2];
  return parti.map((x, i) => (x || (i < 2 ? '—' : ''))).filter(Boolean).join(' › ');
}
// «08/12/2026» dalle prime otto cifre del nome del file (AAAAMMGG…), se ci sono.
export function dataDalNome(percorso) {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(String(percorso || '').replace(/^.*[\\/]/, ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}
// `attr`: per il gruppo «Da rivedere», che è l'esito dato dalla persona (data-validazione).
const titoloGruppo = (testo, n, id, attr = '') => `<h3 class="sal-gruppo-titolo" id="${id}"${attr}>${e(testo)} · ${n}</h3>`;

// I conteggi della pagina, divisi nelle parti. Per chi supervisiona «Da
// validare» sono quelli da guardare (non ancora girati) e quelli girati a sé;
// per gli altri i conteggi girati a loro e non ancora validati. Prima quelli
// con più righe da rivedere: il primo si apre qui.
// Dalla 0.65.1 (punto 7) «Da fare per te» e i numeri «per te» vengono da una
// funzione sola, `perTe` (stati.js), la stessa della Home e del menu.
// `lavorabili` resta per i chiamanti di prima: la regola sta in stati.js.
export function partiDelCentro(dati, lavorabili, idPersona = '') {
  const conteggi = (dati && dati.conteggi) || [];
  const p = perTe(dati, idPersona);
  const conta = id => conteggi.filter(c => statoApp(c) === id).length;
  const celle = {
    nuovo: conta('nuovo'), verifica: conta('verifica'), 'da-approvare': conta('da-approvare'), approvato: conta('approvato'),
  };
  const giri = conteggi.map(c => c.ultimoGiro).filter(x => Number.isFinite(Date.parse(x))).sort();
  return {
    daValidare: p.aperti, bozze: p.bozze, sospesi: p.sospesi, celle, celleMie: p.celle, totale: p.totale,
    ultimoGiro: giri.length ? giri[giri.length - 1] : '', quando: p.quando,
  };
}

// I SAL pronti da inviare: emessi, col PDF, e la mail né partita né
// programmata (`daInviare`, 0.65.1). Senza l'invio attivo o con la posta
// inviata che non si legge nessuno, come nella linguetta «SAL emessi».
export function prontiDaInviare(emessi) {
  if (!emessi || !emessi.invioAttivo || (emessi.posta && emessi.posta.letta === false)) return [];
  return (emessi.sal || []).filter(daInviare);
}

// I SAL raggruppati per cantiere nell'ordine in cui arrivano.
export function emessiPerCantiere(sal, quanti = Infinity) {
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
 * persona (chi usa il dispositivo), ricordaConta (il numero del menu).
 */
export function vistaRiepilogo(el, ancora, a, parametri = new URLSearchParams()) {
  el.innerHTML = `<div class="sal-largo sal-centro">${schedeSal('riepilogo')}<div id="sal-corpo" aria-live="polite"><p class="sal-attesa">Sto leggendo…</p></div></div>`;
  const corpo = el.querySelector('#sal-corpo');
  const stato = { esito: '' };
  let dati = null;
  let emessi = null;
  // «Da fare per te» compatto (0.65.0): all'ingresso tutti chiusi; si apre e si
  // chiude con la linguetta, più d'uno insieme. `ordine` tiene l'ordine di
  // apertura: l'ultimo comanda «Documenti». `schede` le schede lette
  // (chiave → scheda, null mentre legge, 'errore' se la lettura non riesce).
  // L'indirizzo li ricorda (`?aperto=…`), così ricaricando si resta lì.
  const ordine = parametri.getAll ? parametri.getAll('aperto').filter(Boolean) : [];
  const schede = new Map();
  const ultimo = () => ordine[ordine.length - 1] || '';
  const ricordaAperti = () => {
    const q = ordine.map(k => `aperto=${encodeURIComponent(k)}`).join('&');
    history.replaceState(history.state, '', q ? `${ROTTA}?${q}` : ROTTA);
  };

  const esito = (testo, errore = false) => {
    stato.esito = `<div class="avviso ${errore ? 'avviso-errore' : 'avviso-info'} sal-avviso" role="${errore ? 'alert' : 'status'}" id="sal-esito"><span>${e(testo)}</span></div>`;
  };

  const leggiScheda = async chiave => {
    try {
      schede.set(chiave, await chiama('scheda', { chiave }));
    } catch {
      schede.set(chiave, 'errore'); // la riga resta, con «Apri il conteggio»
    }
  };

  const carica = async () => {
    try {
      const [d, em] = await Promise.all([chiama('elenco'), chiama('emessi').catch(() => null)]);
      if (!ancora()) return;
      dati = d;
      emessi = em;
      // Il numero del menu dagli stessi dati (0.65.1, punto 7).
      if (a.ricordaConta) a.ricordaConta(dati);
      // Un SAL che non è più fra quelli da validare si chiude da sé.
      const p = partiDelCentro(dati, a.STATI_LAVORABILI, a.persona ? a.persona.id : '');
      const ci = new Set(p.daValidare.map(c => c.chiave));
      for (let i = ordine.length - 1; i >= 0; i -= 1) if (!ci.has(ordine[i])) ordine.splice(i, 1);
      ricordaAperti();
      await Promise.all(ordine.map(leggiScheda));
      if (!ancora()) return;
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
    const cella = (id, n, href, azione) => {
      const mie = p.celleMie[id];
      return `<a class="sal-cella" href="${href}" data-cella="${id}" data-per-te="${mie}">
      <span class="sal-cella-nome">${e(TESTI_CENTRO.celle[id])}</span><b class="sal-cifra${azione && n > 0 ? ' sal-cifra-azione' : ''}">${n}</b>${mie !== n && mie > 0 ? `<span class="sal-per-te">${e(TESTI_CENTRO.perTe(mie))}</span>` : ''}</a>`;
    };
    const quando = quandoGiro(p.ultimoGiro, a.dataOraIt);
    return `<section class="sal-scheda sal-pad sal-giro" id="sal-giro" aria-labelledby="sal-giro-titolo">
      <div class="sal-giro-testa"><h2 class="sal-blocco-titolo" id="sal-giro-titolo">${e(TESTI_CENTRO.giro)}</h2>
        ${quando ? `<span class="sal-sec" id="sal-giro-quando">${e(TESTI_CENTRO.ultimoGiro)} ${e(quando)}</span>` : ''}</div>
      <div class="sal-celle">
        ${cella('nuovo', p.celle.nuovo, `${ROTTA}/conteggi?stato=nuovo`, false)}
        ${cella('verifica', p.celle.verifica, `${ROTTA}/conteggi?stato=verifica`, true)}
        ${cella('da-approvare', p.celle['da-approvare'], `${ROTTA}/conteggi?stato=da-approvare`, true)}
        ${cella('approvato', p.celle.approvato, `${ROTTA}/conteggi?stato=approvato`, false)}
      </div></section>`;
  };

  // --- 2 Da fare per te ----------------------------------------------------------------
  const sottoConteggio = c => [cantiere(c.commessa), c.numero ? `SAL n. ${c.numero}` : '', c.arrivato ? `conteggio del ${a.dataIt(c.arrivato)}` : ''].filter(Boolean).join(' · ');
  // «N da verificare» sono le righe gialle o rosse non ancora decise (0.65.1,
  // punto 3), dalla stessa regola che sceglie il gruppo: un SAL «Da approvare»
  // non dice mai «da verificare». Prima era il numero delle gialle del giro.
  const esitiInParole = c => {
    const p = [];
    p.push(`<span class="sal-pallino sal-c-verde">${c.verdi} ${c.verdi === 1 ? 'torna' : 'tornano'}</span>`);
    if (statoApp(c) === 'verifica' && daDecidereDi(c) > 0) p.push(`<span class="sal-pallino sal-c-giallo">${e(TESTI_CENTRO.righeDaVerificare(daDecidereDi(c)))}</span>`);
    // «Da rivedere» è l'esito dato dalla persona: lo dice `data-validazione`.
    if (daRivedereDi(c)) p.push(`<span class="sal-pallino sal-c-giallo" data-validazione="Da rivedere">${e(TESTI_CENTRO.righeDaRivedere(daRivedereDi(c)))}</span>`);
    if (c.rosse) p.push(`<span class="sal-pallino sal-c-rosso">${c.rosse} ${c.rosse === 1 ? 'non torna' : 'non tornano'}</span>`);
    return `<span class="sal-righe-parole">${p.join('')}</span>`;
  };
  // Il riassunto del SAL chiuso coi quadrati d'esito: «✓ 12 tornano · ! 3 da verificare».
  const esitiBrevi = c => {
    const p = [`<span class="sal-esito-breve sal-esito-ok"><span class="sal-quadro" aria-hidden="true">✓</span> ${c.verdi} ${c.verdi === 1 ? 'torna' : 'tornano'}</span>`];
    if (statoApp(c) === 'verifica' && daDecidereDi(c) > 0) p.push(`<span class="sal-esito-breve sal-esito-attesa"><span class="sal-quadro" aria-hidden="true">!</span> ${e(TESTI_CENTRO.righeDaVerificare(daDecidereDi(c)))}</span>`);
    if (daRivedereDi(c)) p.push(`<span class="sal-esito-breve sal-esito-attesa" data-validazione="Da rivedere"><span class="sal-quadro" aria-hidden="true">!</span> ${e(TESTI_CENTRO.righeDaRivedere(daRivedereDi(c)))}</span>`);
    if (c.rosse) p.push(`<span class="sal-esito-breve sal-esito-errore"><span class="sal-quadro" aria-hidden="true">✕</span> ${c.rosse} ${c.rosse === 1 ? 'non torna' : 'non tornano'}</span>`);
    return p.join('<span class="sal-sec" aria-hidden="true"> · </span>');
  };
  // Un SAL di «Da fare per te»: la riga intera si tocca e apre o chiude.
  const voceSal = (c, p, i) => {
    const aperto = ordine.includes(c.chiave);
    const id = `sal-dettaglio-${i}`;
    return `<article class="sal-sal${aperto ? ' sal-sal-aperto' : ''}${aperto && ultimo() === c.chiave ? ' sal-ultimo' : ''}" data-sal="${e(c.chiave)}">
      <button type="button" class="sal-sal-testa" aria-expanded="${aperto}"${aperto ? ` aria-controls="${id}"` : ''} data-linguetta="${e(c.chiave)}">
        <span class="sal-corpo-voce"><span class="sal-tit">${e(fornitore(c))}</span><span class="sal-sec">${e([c.commessa || '', c.numero ? `SAL n. ${c.numero}` : ''].filter(Boolean).join(' · ') || cantiere(c.commessa))}</span></span>
        <span class="sal-sal-esiti">${esitiBrevi(c)}</span>
        <span class="sal-linguetta" aria-hidden="true">${aperto ? '▾' : '▸'}</span></button>
      ${aperto ? `<div class="sal-sal-corpo" id="${id}">${dettaglio(c, p, i)}</div>` : ''}</article>`;
  };

  const rigaAperta = (r, validabile, i) => {
    const colore = { Verde: 'verde', Giallo: 'giallo', Rosso: 'rosso' }[esitoVisto(r)] || 'neutro';
    const v = r.validazione;
    const importo = Number.isFinite(r.importoRicalcolato) ? r.importoRicalcolato : r.importoDichiarato;
    const prezzo = Number.isFinite(r.prezzoRiferimento) ? r.prezzoRiferimento : r.prezzoDichiarato;
    const qp = [Number.isFinite(r.quantitaDichiarata) ? `${new Intl.NumberFormat('it-IT', { maximumFractionDigits: 3 }).format(r.quantitaDichiarata)}${pieno(r.um) ? ` ${pieno(r.um)}` : ''}` : '', Number.isFinite(prezzo) ? a.euro(prezzo) : ''].filter(Boolean).join(' · ');
    const posizione = [pieno(r.scala) ? `Scala ${pieno(r.scala)}` : '', pieno(r.piano) ? `piano ${pieno(r.piano)}` : '', pieno(r.unita) ? `alloggio ${pieno(r.unita)}` : ''].filter(Boolean).join(' · ') || pieno(r.posizione);
    const coppia = (k, val, id) => (val ? `<div class="sal-coppia-centro" data-campo="${id}"><span class="sal-k">${e(k)}</span> <span>${e(val)}</span></div>` : '');
    return `<article class="sal-riga-centro sal-c-${colore}" data-riga="${r.n}" data-esito="${e(r.esito)}">
      <div class="sal-riga-centro-testa"><span class="sal-riga-n">Riga ${r.n}</span><span class="sal-pillola sal-c-${colore}">${e(a.PAROLE_ESITO[esitoVisto(r)] || 'Senza esito')}</span>
        <span class="sal-tit sal-riga-centro-voce">${e(pieno(r.lavorazione) || pieno(r.voceDizionario) || pieno(r.voceFornitore) || '—')}</span><b class="sal-riga-centro-importo">${e(a.euro(importo))}</b></div>
      <div class="sal-riga-centro-campi">
        ${coppia('Motivo', a.motivoInParole(r.motivoEsito), 'motivo')}${coppia('Fonte del prezzo', a.fontePrezzoTesto(r.fontePrezzo, r.documentoPrezzo), 'fonte')}
        ${coppia('Posizione', posizione, 'posizione')}${coppia(TESTI_CENTRO.faseAttivita, faseAttivitaDi(r), 'fase')}${coppia('Quantità e prezzo', qp, 'quantita')}</div>
      ${validabile ? `<div class="sal-azioni sal-azioni-esito gruppo-pulsanti" role="group" aria-label="Validazione della riga ${r.n}">
        ${ESITI.map(([esitoV, classe]) => {
          const scelto = v && v.esito === esitoV;
          // «Va bene · si paga 435,00 €» (0.65.1, punto 5).
          const parola = esitoV === 'Va bene' ? testoVaBene(r) : esitoV;
          return `<button type="button" class="btn sal-scelta btn-esito-${classe}${scelto ? ' btn-esito-pieno' : ''}" data-esito="${esitoV}"${scelto ? ' aria-pressed="true"' : ''}>${e(parola)}</button>`;
        }).join('')}</div>
        <label class="sal-k sal-nota-titolo" for="sal-nota-centro-${i}-${r.n}">${e(TESTI_CENTRO.nota)}</label>
        <textarea class="sal-nota" id="sal-nota-centro-${i}-${r.n}" maxlength="500" rows="1" placeholder="${e(TESTI_CENTRO.scriviNota)}">${v && v.nota ? e(v.nota) : ''}</textarea>` : ''}
      ${v ? `<p class="sal-sec sal-ultima" data-validazione>Ultima validazione: ${e(v.esito)} · ${v.mia ? 'tu' : e(v.persona)} · ${e(a.dataOraIt(v.quando))}</p>` : ''}
    </article>`;
  };

  const dettaglio = (c, p, i) => {
    const letta = schede.get(c.chiave);
    if (letta === undefined || letta === null) return '<p class="sal-attesa">Sto leggendo…</p>';
    const s = letta !== 'errore' && letta.conteggio && letta.conteggio.chiave === c.chiave ? letta : null;
    const validabile = Boolean(s) && a.STATI_LAVORABILI.includes(c.stato);
    const grande = r => !r.sospesa && (r.validazione ? r.validazione.esito === 'Da rivedere' : r.esito !== 'Verde');
    // In alto due gruppi (0.65.1): «Da verificare» (gialle e rosse non ancora
    // decise) e «Da rivedere» (segnate così dalla persona).
    const grandi = s ? s.righe.filter(r => grande(r) && !r.validazione) : [];
    const rivedute = s ? s.righe.filter(r => grande(r) && r.validazione) : [];
    const altre = s ? s.righe.filter(r => !grande(r)) : [];
    const verdi = s ? s.righe.filter(verdeDaValidare) : [];
    const validateAltre = altre.filter(r => r.validazione).length;
    const sv = dati.supervisiona;
    return `<div class="sal-aperto" data-chiave="${e(c.chiave)}">
      <div class="sal-aperto-testa"><span class="sal-pillola sal-c-${statoInParole(c).colore}" data-stato-app="${e(statoApp(c))}">${e(statoInParole(c).testo)}</span>
        <span class="sal-sec sal-da-quando">${e(daQuando(p.quando(c)))}</span></div>
      <p class="sal-sec">${e([cantiere(c.commessa), c.numero ? `SAL n. ${c.numero}` : '', c.periodoDa || c.periodoA ? `periodo ${a.dataIt(c.periodoDa) || '…'} – ${a.dataIt(c.periodoA) || '…'}` : '', c.arrivato ? `conteggio del ${a.dataIt(c.arrivato)}` : ''].filter(Boolean).join(' · '))}</p>
      <div class="sal-aperto-numeri">
        <div><span class="sal-k">Dichiarato</span><b>${e(a.euro(c.totaleDichiarato))}</b></div>
        <div><span class="sal-k">Ricalcolato</span><b>${e(a.euro(c.totaleRicalcolato))}</b></div>
        <div><span class="sal-k">Righe</span>${esitiInParole(c)}</div></div>
      <div class="sal-comandi gruppo-pulsanti sal-aperto-comandi">
        ${sv ? `<a class="btn btn-secondario sal-centro-gira" href="${hrefScheda(c.chiave, '&gira=1')}">${e(TESTI_CENTRO.giraA)}</a>` : ''}
        <a class="btn btn-secondario sal-centro-apri" href="${hrefScheda(c.chiave)}">${e(TESTI_CENTRO.apriConteggio)}</a></div>
      ${grandi.length ? `${titoloGruppo(TESTI_CENTRO.daRivedere, grandi.length, `sal-centro-da-rivedere-${i}`)}<div class="sal-righe-centro">${grandi.map(r => rigaAperta(r, validabile, i)).join('')}</div>` : ''}
      ${rivedute.length ? `${titoloGruppo(TESTI_CENTRO.rivedute, rivedute.length, `sal-centro-rivedute-${i}`, ' data-validazione="Da rivedere"')}<div class="sal-righe-centro">${rivedute.map(r => rigaAperta(r, validabile, i)).join('')}</div>` : ''}
      ${altre.length ? `<div class="sal-altre-centro"><span><b>${e(TESTI_CENTRO.altreRighe)} · ${altre.length}</b>
        <span class="sal-sec">${plurale(altre.filter(r => esitoVisto(r) === 'Verde').length, 'torna', 'tornano')}${altre.length - validateAltre ? ` · ${e(TESTI_CENTRO.nonValidate(altre.length - validateAltre))}` : ''}</span></span>
        ${validabile && verdi.length ? `<button type="button" class="btn btn-secondario sal-centro-verdi">${e(TESTI_CENTRO.vaBeneVerdi(verdi.length))}</button>` : ''}</div>` : ''}
    </div>`;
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
    // Il numero «per te» da perTe (0.65.1, punto 7): lo stesso della Home e del menu.
    const n = p.totale;
    const parti = [];
    // Due gruppi coi nomi degli stati (0.65.0): «Serve una tua verifica» (righe
    // da decidere e conteggi fermi in attesa di una decisione) e «Da approvare».
    // Dalla 0.65.1 (punto 3) ognuno prende solo i SAL del suo stato.
    // L'indice di voceSal resta quello di p.daValidare: id unici nella pagina.
    const conIndice = p.daValidare.map((c, i) => [c, i]);
    const verifica = conIndice.filter(([c]) => statoApp(c) === 'verifica');
    const approvare = conIndice.filter(([c]) => statoApp(c) === 'da-approvare');
    if (verifica.length || p.sospesi.length) {
      parti.push(`<div class="sal-gruppo" id="sal-gruppo-verifica">${titoloGruppo(TESTI_CENTRO.verifica, verifica.length + p.sospesi.length, 'sal-centro-verifica')}
        ${verifica.map(([c, i]) => voceSal(c, p, i)).join('')}${p.sospesi.map(sospesoRiga).join('')}</div>`);
    }
    if (approvare.length) {
      parti.push(`<div class="sal-gruppo" id="sal-gruppo-da-approvare">${titoloGruppo(TESTI_CENTRO.daApprovare, approvare.length, 'sal-centro-da-approvare')}
        ${approvare.map(([c, i]) => voceSal(c, p, i)).join('')}</div>`);
    }
    if (p.bozze.length) parti.push(`<div class="sal-gruppo" id="sal-gruppo-bozze">${titoloGruppo(TESTI_CENTRO.bozze, p.bozze.length, 'sal-centro-bozze')}${p.bozze.map(bozzaRiga).join('')}</div>`);
    return `<section class="sal-scheda sal-da-fare" id="sal-da-fare" aria-labelledby="sal-da-fare-titolo">
      <h2 class="sal-blocco-titolo sal-pad-testa" id="sal-da-fare-titolo">${e(TESTI_CENTRO.daFare)} · ${n}</h2>
      ${n ? parti.join('') : `<p class="sal-pad sal-sec" id="sal-niente">${e(TESTI_CENTRO.niente)}</p>`}</section>`;
  };

  // --- 3 Pronti da inviare e 4 Documenti ------------------------------------------------
  // Dalla 0.65.0 un SAL emesso non comanda più «Documenti» (lo comanda il SAL
  // aperto in «Da fare per te»): la riga porta alla sua scheda.
  const emessiHtml = () => {
    if (!emessi) return '';
    const tutti = emessi.sal || [];
    const sal = prontiDaInviare(emessi);
    const gruppi = emessiPerCantiere(sal);
    const posta = emessi.invioAttivo && emessi.posta && emessi.posta.letta === false;
    const vuoto = !tutti.length ? TESTI_CENTRO.nessunEmesso : posta ? TESTI_INVIO.postaNonLetta
      : emessi.invioAttivo ? TESTI_CENTRO.nessunoDaInviare : TESTI_CENTRO.nienteDaInviare;
    const voce = x => `<div class="sal-emesso-recente" data-emesso="${e(x.id)}">
      <a class="sal-emesso-scegli" href="${hrefEmesso(x.id)}">
        <span class="sal-tit">${e([x.numero ? `SAL n. ${x.numero}` : 'SAL', Number.isFinite(x.importo) ? a.euro(x.importo) : ''].filter(Boolean).join(' · '))}</span>
        <span class="sal-sec">${e([fornitore(x), x.periodoDa || x.periodoA ? `${a.dataIt(x.periodoDa) || '…'} – ${a.dataIt(x.periodoA) || '…'}` : ''].filter(Boolean).join(' · '))}</span></a>
      ${emessi.invioAttivo && x.invio ? `<div class="sal-emesso-invio">${comandoRiga(x, hrefEmesso(x.id))}</div>` : ''}</div>`;
    return `<section class="sal-scheda" id="sal-emessi-recenti" aria-labelledby="sal-emessi-titolo">
      <h2 class="sal-blocco-titolo sal-pad-testa" id="sal-emessi-titolo">${e(TESTI_CENTRO.emessi)} · ${sal.length}</h2>
      ${sal.length ? gruppi.map(([k, xs]) => `<div class="sal-emessi-cantiere"><h3 class="sal-gruppo-titolo">${e(cantiere(k))}</h3>${xs.map(voce).join('')}</div>`).join('')
        : `<p class="sal-pad sal-sec" id="sal-pronti-vuoto">${e(vuoto)}</p>`}
      ${tutti.length ? `<a class="sal-vedi-tutti vedi-tutti" href="${ROTTA}/emessi" id="sal-vedi-emessi">${e(TESTI_CENTRO.vediTutti)}</a>` : ''}</section>`;
  };
  // «Documenti del SAL n. 19 · fornitore · MNG» (punto 5, forma del Designer):
  // segue l'ultimo SAL aperto. Tre righe sempre, in quest'ordine; un file che
  // non c'è dice «Non ancora creato», senza pulsante. Il PDF dal browser non si
  // apre (è su L:): «Copia il percorso» e la riga che dice come. L'Excel si apre
  // con «Apri» come dalla 0.63.1 (`ms-excel:`), solo da PC. Quarta riga, la mail
  // al fornitore, quando il SAL è stato mandato.
  // Dalla 0.65.1: il PDF già mandato al fornitore (la funzione dice
  // `pdfInviato`) si apre con «Apri il PDF», dentro l'app (registri.js,
  // apriPdfInviato); «Copia il percorso» resta accanto. E ogni file col
  // percorso lo scrive intero a schermo, testo vero da selezionare, che va a
  // capo sulle barre (`<wbr>` dopo ogni barra; il testo copiato non cambia).
  const percorsoAVideo = p => e(p).replace(/([\\/])/g, '$1<wbr>');
  const documentiHtml = () => {
    const testa = t => `<h2 class="sal-blocco-titolo sal-pad-testa" id="sal-documenti-titolo">${e(t)}</h2>`;
    const c = ultimo() ? (dati.conteggi || []).find(k => k.chiave === ultimo()) : null;
    if (!c) {
      return `<section class="sal-scheda" id="sal-documenti" aria-labelledby="sal-documenti-titolo">${testa(TESTI_CENTRO.documenti)}
        <p class="sal-pad sal-sec" id="sal-documenti-vuoto">${e(TESTI_CENTRO.apriUnSal)}</p></section>`;
    }
    const x = emessi ? (emessi.sal || []).find(k => k.chiaveConteggio && k.chiaveConteggio === c.chiave) || null : null;
    const excel = percorso => (dati.apriExcel ? linkExcel(percorso, dati.apriExcel) : '');
    // `apriPdf`: l'id del SAL emesso, se il suo PDF è partito al fornitore.
    const doc = ({ id, icona, titolo, percorso, data, sotto = [], comeAprire = '', apri = '', apriPdf = '' }) => {
      const esiste = Boolean(percorso || apriPdf);
      const righe = [esiste ? (data ? TESTI_CENTRO.creatoIl(data) : '') : TESTI_CENTRO.nonCreato, ...(esiste ? sotto : [])].filter(Boolean);
      const comandi = esiste ? `<div class="gruppo-pulsanti sal-file" data-percorso="doc-${id}">
          ${apriPdf ? bottoneApriPdf(apriPdf) : ''}
          ${apri ? `<a class="btn btn-secondario btn-piccolo sal-apri-doc" href="${e(apri)}">${e(TESTI_CENTRO.apri)}</a>` : ''}
          ${percorso ? `<button type="button" class="btn btn-secondario btn-piccolo sal-copia-percorso" data-testo="${e(percorso)}">${e(TESTI.copiaPercorso)}</button>` : ''}
          <span class="sal-sec sal-copia-esito" role="status"></span>${apriPdf ? '<span class="sal-sec sal-pdf-esito" role="status"></span>' : ''}</div>` : '';
      const come = apriPdf ? TESTI_CENTRO.pdfInviato : percorso && !apri ? comeAprire : '';
      return `<div class="sal-documento${esiste ? '' : ' sal-documento-manca'}" data-documento="${id}">
        <span class="sal-doc-icona" aria-hidden="true">${icona}</span>
        <span class="sal-corpo-voce"><span class="sal-tit">${e(titolo)}</span>${righe.map(t => `<span class="sal-sec">${e(t)}</span>`).join('')}
          ${percorso ? `<span class="sal-percorso" data-percorso-intero>${percorsoAVideo(percorso)}</span>` : ''}
          ${come ? `<span class="sal-sec sal-come-aprire">${e(come)}</span>` : ''}</span>
        ${comandi}</div>`;
    };
    const titolo = [`${TESTI_CENTRO.documentiDel} ${c.numero ? `SAL n. ${c.numero}` : 'SAL'}`, fornitore(c), c.commessa || ''].filter(Boolean).join(' · ');
    const inviato = x && x.invio && Number.isFinite(Date.parse(x.invio.inviatoIl)) ? x.invio.inviatoIl : '';
    return `<section class="sal-scheda" id="sal-documenti" aria-labelledby="sal-documenti-titolo">${testa(titolo)}
      ${doc({ id: 'pdf', icona: '📄', titolo: TESTI_CENTRO.pdf, percorso: x ? x.pdf : '', data: x && x.emessoIl ? a.dataIt(x.emessoIl) : '',
        sotto: x ? [TESTI_CENTRO.certificato, numeriCertificato(x, a.euro)] : [], comeAprire: TESTI_CENTRO.comeAprirePdf, apriPdf: x && x.pdfInviato === true ? x.id : '' })}
      ${doc({ id: 'conteggio', icona: '📊', titolo: TESTI_CENTRO.conteggio, percorso: c.file, data: c.arrivato ? a.dataIt(c.arrivato) : dataDalNome(c.file),
        comeAprire: TESTI_CENTRO.comeAprireExcel, apri: excel(c.file) })}
      ${doc({ id: 'bozza', icona: '📊', titolo: TESTI_CENTRO.bozza, percorso: c.bozza, data: dataDalNome(c.bozza),
        comeAprire: TESTI_CENTRO.comeAprireExcel, apri: excel(c.bozza) })}
      ${inviato ? `<div class="sal-documento" data-documento="mail"><span class="sal-doc-icona" aria-hidden="true">✉️</span>
        <span class="sal-corpo-voce"><span class="sal-tit">${e(TESTI_CENTRO.mail(a.dataIt(inviato)))}</span></span></div>` : ''}</section>`;
  };
  const destra = () => `${documentiHtml()}${emessiHtml()}`;

  const disegna = () => {
    const p = partiDelCentro(dati, a.STATI_LAVORABILI, a.persona ? a.persona.id : '');
    corpo.innerHTML = `${stato.esito}${giro(p)}
      <div class="sal-centro-griglia"><div class="sal-centro-sinistra">${daFare(p)}</div>
        <div class="sal-centro-destra" id="sal-centro-destra">${destra()}</div></div>`;
    collega();
  };

  // La linguetta: apre (e legge la scheda) o chiude. Aperto diventa l'ultimo.
  const linguetta = async chiave => {
    const i = ordine.indexOf(chiave);
    if (i >= 0) {
      ordine.splice(i, 1);
      ricordaAperti();
      disegna();
      return;
    }
    ordine.push(chiave);
    ricordaAperti();
    const giaLetta = schede.has(chiave) && schede.get(chiave) !== 'errore';
    disegna();
    const b = corpo.querySelector(`[data-linguetta="${CSS.escape(chiave)}"]`);
    if (b) b.focus();
    if (giaLetta) return;
    schede.set(chiave, null);
    await leggiScheda(chiave);
    if (!ancora() || !ordine.includes(chiave)) return;
    disegna();
    const b2 = corpo.querySelector(`[data-linguetta="${CSS.escape(chiave)}"]`);
    if (b2) b2.focus({ preventScroll: true });
  };

  const collega = () => {
    collegaCopia(corpo.querySelector('#sal-centro-destra'));
    collegaApriPdf(corpo.querySelector('#sal-centro-destra'));
    corpo.querySelectorAll('[data-linguetta]').forEach(b => b.addEventListener('click', () => linguetta(b.dataset.linguetta)));
    corpo.querySelectorAll('.sal-aperto[data-chiave]').forEach(art => {
      const s = schede.get(art.dataset.chiave);
      if (s && s !== 'errore') collegaAperto(art, s);
    });
  };

  const collegaAperto = (art, aperto) => {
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
    const verdiB = art.querySelector('.sal-centro-verdi');
    if (verdiB) verdiB.addEventListener('click', async () => {
      if (verdiB.disabled) return;
      verdiB.disabled = true;
      verdiB.setAttribute('aria-busy', 'true');
      const verdi = aperto.righe.filter(verdeDaValidare);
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
