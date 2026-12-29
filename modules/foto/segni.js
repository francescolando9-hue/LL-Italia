// Il segno «Per la riunione» sulle foto già mandate, e la sua coda.
//
// È una coda a parte da quella delle foto (`invio.js`): il segno va alla funzione `riunione`,
// la foto al suo flusso, e nessuno dei due aspetta l'altro. Il segno può arrivare prima: il
// server lo tiene e in riunione la foto risulta «non ancora arrivata».
//
// Esce con 200 (fatto), 400 e 409 (rifiutato: riprovare non serve). Resta con 5xx, 401, 403,
// senza rete e a servizio spento: riparte da solo.
import * as coda from './coda.js';
import { impostazioniApp, scappaHtml } from '../../core/impostazioni.js';
import { giornoEOra } from '../../core/orario.js';
import { fraseModificaNonSalvata } from '../../core/errori.js';
import {
  chiama, aggiorna, elencoInMemoria, puoSegnare, RIGA_MASSIMA, EVENTO_RIUNIONE,
} from '../../core/riunione-servizio.js';

const ATTESA_PRIMA_MS = 5000;
const ATTESA_MASSIMA_MS = 5 * 60 * 1000;
// Senza una risposta del servizio anche il segno dopo non passerebbe: il giro si ferma.
const SENZA_RISPOSTA = ['rete', 'non_raggiungibile', 'scaduta', 'spento', 'funzione_assente'];

let inCorso = false;
let daRifare = false;
let timer = null;
let attesa = ATTESA_PRIMA_MS;
const ascoltatori = new Set();

export const alCambiamento = f => { ascoltatori.add(f); return () => ascoltatori.delete(f); };
const notifica = () => { for (const f of ascoltatori) f(); };

export const testoRiga = testo => String(testo || '').replace(/\s+/g, ' ').trim().slice(0, RIGA_MASSIMA);

// Una richiesta: `null` se va lasciata in coda, se no come si chiude.
async function manda(segno) {
  const { idFoto, commessa, operazione: o } = segno;
  let r;
  if (o.azione === 'togli') {
    r = await chiama('togli', { idFoto, idRichiesta: o.idRichiesta });
  } else {
    if (o.idTogli) {
      r = await chiama('togli', { idFoto, idRichiesta: o.idTogli });
      if (r.stato !== 200 && r.corpo.esito !== 'foto_non_segnata') return esitoDi(r);
    }
    r = await chiama('segna', { idFoto, commessa, riga: o.riga, dataSegno: o.dataSegno, idRichiesta: o.idRichiesta });
  }
  // Togliere un segno che non c'è: ciò che si voleva c'è già.
  if (o.azione === 'togli' && r.stato === 409 && r.corpo.esito === 'foto_non_segnata') return '';
  return esitoDi(r);
}
const esitoDi = ({ stato, corpo }) => (stato === 200 ? '' : stato === 400 || stato === 409 ? corpo.esito : null);

async function giro() {
  const daMandare = (await coda.elencaSegni()).filter(s => s.operazione);
  let resta = false;
  let confermati = 0;
  // Senza rete non si comincia: un segno mai partito si può ancora levare senza dirlo al server.
  if (navigator.onLine === false) return { resta: daMandare.length > 0, confermati };
  for (const segno of daMandare) {
    const { idFoto, operazione: { azione, idRichiesta, rigaDiPrima } } = segno;
    // Prima di partire: da qui in poi il server può saperlo.
    const viva = await coda.aggiornaSegno(idFoto, idRichiesta, { tentata: true });
    if (!viva) continue;
    let rifiuto;
    try {
      rifiuto = await manda(viva);
    } catch (e) {
      resta = true;
      if (SENZA_RISPOSTA.includes(e.caso)) break;
      continue;
    }
    if (rifiuto === null) { resta = true; continue; }
    await coda.aggiornaSegno(idFoto, idRichiesta, {
      operazione: null, confermataIl: Date.now(), rifiuto,
      // Un segno rifiutato non c'è; uno che non si è potuto togliere è rimasto.
      ...(rifiuto ? { segnata: azione === 'togli' || rifiuto === 'gia_vista' } : {}),
      // La frase rifiutata non resta a video: in riunione hanno visto quella di prima.
      ...(rifiuto && azione === 'segna' ? { riga: rigaDiPrima } : {}),
    });
    confermati += 1;
    notifica();
  }
  return { resta, confermati };
}

export async function avvia() {
  clearTimeout(timer);
  timer = null;
  if (inCorso) { daRifare = true; return; }
  if (!puoSegnare()) return;
  inCorso = true;
  let esito = { resta: false, confermati: 0 };
  try {
    do {
      daRifare = false;
      esito = await giro();
    } while (daRifare);
  } catch {
    esito.resta = true;
  } finally {
    inCorso = false;
  }
  notifica();
  if (esito.confermati > 0) aggiorna();
  if (!esito.resta) { attesa = ATTESA_PRIMA_MS; return; }
  // A servizio spento non si riprova a tempo: riparte quando si riaccende.
  if (!puoSegnare()) return;
  timer = setTimeout(avvia, attesa);
  attesa = Math.min(attesa * 2, ATTESA_MASSIMA_MS);
}

function riparti() {
  attesa = ATTESA_PRIMA_MS;
  return avvia();
}

// Il tocco: si scrive, poi parte. La persona non aspetta la risposta.
async function cambia(idFoto, commessa, cambio) {
  await coda.cambiaSegno(idFoto, commessa, cambio);
  riparti();
  notifica();
}

let montato = false;
export function monta() {
  if (montato) return;
  montato = true;
  window.addEventListener('online', riparti);
  let acceso = puoSegnare();
  window.addEventListener(EVENTO_RIUNIONE, () => {
    const adesso = puoSegnare();
    if (adesso && !acceso) riparti();
    acceso = adesso;
    notifica();
  });
  coda.pulisciSegni().catch(() => {});
  avvia();
}

// --- Ciò che si vede ------------------------------------------------------------------------
// Il segno di una foto: la riga del telefono finché aspetta, poi il più recente fra lei e
// l'elenco del server. `nonPiu`: il server l'aveva e non è più fra le foto da vedere (vista, o
// tolta da qualcun altro: da qui non si distinguono). `commessa`: il cantiere del segno, che il
// server non lascia cambiare; quello della foto può averlo corretto l'ufficio.
export function statoSegno(idFoto, locale) {
  const elenco = elencoInMemoria();
  const s = locale || null;
  const aspetta = Boolean(s && s.operazione);
  const daServer = elenco && elenco.perId.get(idFoto);
  const piuNuovo = elenco && (!s || elenco.quando > s.confermataIl);
  const base = {
    aspetta, segnata: Boolean(s && s.segnata), riga: s ? s.riga : '', rifiuto: s ? s.rifiuto : '', da: impostazioniApp.firma, il: s ? s.segnataIl : '', nonPiu: false,
    sulServer: Boolean(daServer), commessa: daServer ? daServer.commessa : s ? s.commessa : '',
  };
  if (aspetta || !piuNuovo) return base;
  if (daServer) return { ...base, segnata: true, riga: daServer.riga, rifiuto: '', da: daServer.segnataDa, il: daServer.segnataIl };
  if (base.segnata && !base.rifiuto && !elenco.corpo.troncato) return { ...base, segnata: false, nonPiu: true };
  return base;
}

const RIFIUTI = {
  gia_vista: 'Già vista in riunione: non si cambia più.',
  cantiere_sconosciuto: 'Il cantiere non è nell’elenco: avvisa Francesco.',
};
export const fraseRifiuto = caso => (caso ? RIFIUTI[caso] || 'Il servizio non ha accettato la modifica: avvisa Francesco.' : '');

export const SEGNO = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 1.5h9v13L8 11l-4.5 3.5z"/></svg>';
const PARTE_DA_SOLO = 'Parte da solo quando c’è rete.';
const NON_PIU = 'Non è più fra le foto da vedere.';

// Le parole di uno stato, uguali in «Oggi» e nel visore. `comando`: '' quando non c'è niente
// da toccare.
export function parole(stato) {
  const righe = [];
  if (stato.segnata && stato.riga) righe.push(stato.riga);
  // Mentre il giro è in corso non si dice: di solito dura un attimo.
  if (stato.aspetta && stato.segnata && (!inCorso || navigator.onLine === false)) righe.push(PARTE_DA_SOLO);
  if (stato.rifiuto) righe.push(fraseRifiuto(stato.rifiuto));
  if (stato.nonPiu) righe.push(NON_PIU);
  const comando = stato.rifiuto === 'gia_vista' ? '' : stato.segnata ? 'Cambia o togli' : 'Per la riunione';
  return { righe, comando };
}

export function quandoSegnata(stato) {
  const chi = stato.da && stato.da !== impostazioniApp.firma ? stato.da : 'te';
  const quando = giornoEOra(stato.il);
  return `segnata da ${chi}${quando ? ` ${quando}` : ''}`;
}

// Il campo con i suoi due comandi, uguale nei due posti. `nuovo`: la foto non è segnata.
// `errore`: il tocco di prima non si è salvato.
export function campoSegno({ id, testo, errore = '', nuovo, classi: { principale, secondario, avviso } }) {
  return {
    campo: `${errore ? `<p class="${avviso}" role="alert">${scappaHtml(errore)}</p>` : ''}<label for="${id}">Cosa guardare</label><input id="${id}" type="text" maxlength="${RIGA_MASSIMA}" placeholder="Facoltativo" autocomplete="off" value="${scappaHtml(testo)}">`,
    comandi: `<button class="${principale}" type="button" data-segno="salva">${nuovo ? 'Segna per la riunione' : 'Salva'}</button>
      <button class="${secondario}" type="button" data-segno="${nuovo ? 'annulla' : 'togli'}">${nuovo ? 'Annulla' : 'Togli dalla riunione'}</button>`,
  };
}

// Il tocco su uno dei comandi. Torna il campo rimasto aperto, { idFoto, testo, errore? }, o null:
// se il telefono non riesce a scrivere (memoria piena) resta aperto con ciò che c'era scritto.
export async function tocca(azione, { idFoto, commessa: dellaPagina, stato, testo }) {
  const commessa = stato.commessa || dellaPagina;
  const { sulServer } = stato;
  if (azione === 'apri') return { idFoto, testo: stato.segnata ? stato.riga : '' };
  try {
    if (azione === 'togli') await cambia(idFoto, commessa, { azione: 'togli', sulServer });
    if (azione === 'salva') {
      const riga = testoRiga(testo);
      // «Salva» senza cambiare niente chiude e basta.
      if (!stato.segnata || riga !== stato.riga) {
        await cambia(idFoto, commessa, { azione: 'segna', riga, rigaDiPrima: stato.segnata ? stato.riga : '', sulServer });
      }
    }
  } catch (e) {
    return { idFoto, testo, errore: fraseModificaNonSalvata(e) };
  }
  return null;
}
