// «Invia al fornitore» (dalla 0.63.2): il PDF di un SAL emesso parte dalla
// casella dell'assistente verso il fornitore. Francesco, voce 14 (D3,
// 09/12/2026); contratto con il lanciatore del SAL:
// AppPassaggioModelloMailInviaSalDaSal202612101027Claude.md (passaggi dell'area App).
// Testi: ritorno del Designer del 10/12/2026 10:46
// (AppRitornoTestiInviaAlFornitore0632DaGrafica202612101046Claude.md) e stati
// del §3 dello schizzo «SAL come centro» del 10/12/2026 10:32.
//
// L'app non invia niente: scrive una richiesta (RichiesteGiroSal, Tipo
// «InviaSal», Title = Title del SAL emesso) e il lanciatore la prende entro un
// quarto d'ora (dalle 7 alle 21). Lo stato si legge da SalEmessiSal (InviatoIl,
// InviatoA, EsitoInvio, MotivoInvio) e dall'ultima richiesta InviaSal.
//
// Solo chi supervisiona il SAL vede il blocco: il server toglie `invio` agli
// altri, e finché le colonne non ci sono (`invioAttivo` falso) non c'è per
// nessuno. Gli stati dello schizzo:
//   1 «Invia al fornitore» → 2 anteprima (A, Cc, oggetto, testo, nota) con
//   «Invia il PDF» → 3 rotellina mentre il server controlla SENZA scrivere
//   (`controlla`) → 4 «Parte domani alle 7 · Annulla» per 5 secondi (dalla
//   0.65.1; prima «Invio richiesto…» col conto dei secondi), sotto la riga →
//   5 allo scadere la richiesta si scrive, e resta «Parte domani alle 7.»;
//   6 errore «PDF non inviato: riprova tra poco.» con «Riprova» (il motivo nel
//   title); 7 «Invio annullato: il PDF non è partito.»; 8 senza indirizzo,
//   pulsante spento e «Manca l'indirizzo di …: invia il PDF a mano.».
// Chiudendo o nascondendo la pagina prima dei 5 secondi la richiesta (già firmata) parte subito con
// `keepalive` (dalla 0.71.2, guasto n. 46 della terza prova). Se il browser la perde, alla riapertura il riquadro
// dice che l'invio non è partito (invio-sospeso.js). Un doppio tocco
// non scrive due volte: il pulsante si spegne al primo tocco e il server, con
// una richiesta aperta, risponde `gia`.
import { scappaHtml } from '../../core/impostazioni.js';
import { nascondiTecnico } from '../../core/tecnico.js';
import { chiama, prepara, invia as inviaPreparata, fraseDi } from './servizio.js';
import { ricorda, dimentica, esitoSospeso, arrivatoIntanto, conNotaSospesa, rifiutato } from './invio-sospeso.js';
import {
  quandoParte, fraseParte, statoInvio, daInviare, TESTI_PASSI, numeroUnito,
} from './passi.js';
import { conNumeroDiverso, contaVoci, leggiDaGuardare, NOTA_CORREZIONI } from './motivobozza.js';

const e = scappaHtml;
export const SECONDI_ANNULLA_INVIO = 5;

export const TESTI_INVIO = {
  titolo: 'Invia al fornitore',
  titoloStoria: 'Mail al fornitore',
  invia: 'Invia al fornitore',
  inviaDiNuovo: 'Invia di nuovo',
  riprova: 'Riprova',
  inviaPdf: 'Invia il PDF',
  chiudi: 'Chiudi',
  annulla: 'Annulla',
  da: 'casella dell\'assistente (LL Italia)',
  mai: 'Non ancora inviato al fornitore.',
  nota: 'Nota per il fornitore (facoltativa)',
  notaEsempio: 'Va nel testo della mail',
  annullato: 'Invio annullato: il PDF non è partito.',
  tardi: 'Troppo tardi per annullare: l\'invio è già richiesto.',
  nonInviato: 'PDF non inviato: riprova tra poco.',
  // La pagina si è chiusa e la richiesta non è arrivata. La nota non resta sul dispositivo: va riscritta.
  nonPartito: 'L\'invio non è partito: premi di nuovo.',
  nonPartitoNota: 'L\'invio non è partito e la nota si è persa: riscrivila e premi di nuovo.',
  mancaPdf: 'Manca il PDF del SAL: il pulsante si accende quando c\'è.',
  // Dalla 0.65.1 (punto 8): un SAL programmato dice solo quando parte, «Parte
  // domani alle 7 · Annulla», senza il conto dei secondi né «in corso» accanto
  // a «domani»; e non sta più fra i «Pronti da inviare».
  parte: quando => `Parte ${quando}`,
  programmato: quando => `Parte ${quando}.`,
  // Dalla prova d'uso N2: la frase di una mail programmata guarda anche quando
  // è stata chiesta («Parte entro un quarto d'ora» o «Chiesta il …: il giro non
  // l'ha ancora presa»), col punto in fondo.
  programmatoDa: richiesta => `${fraseParte(Date.now(), richiesta)}.`,
  // Dalla 0.65.1 (Designer, 11/12/2026 12:15, punto A): nello Storico un SAL
  // non partito e fuori dal percorso (senza conteggio) non ha pulsanti.
  daInviareStorico: 'Da inviare',
  inviato: (nome, il) => `Inviato a ${nome} il ${il}.`,
  // «Tutti inviati, data se c'è» (Francesco, 10/12/2026): un SAL della storia
  // o trovato nella posta senza data è «Inviato, data non registrata».
  inviatoSenzaData: nome => `Inviato a ${nome}, data non registrata.`,
  postaNonLetta: 'La posta inviata non si legge: «Invia al fornitore» torna quando si legge.',
  // Dalla 0.65.1 (seconda parte, schizzo «dopo Invia»): la frase del Designer.
  mancaIndirizzo: nome => TESTI_PASSI.mancaIndirizzoDove(nome),
  // Il riquadro «Invio» al passo 4 (schizzo del Designer): a chi, cosa si
  // allega, quando parte.
  a: 'A',
  allegato: 'Allegato',
  quando: 'Parte',
  allegatoPdf: x => `PDF del SAL n. ${Number.isFinite(x.numero) ? x.numero : ''}${x.commessa ? ` di ${x.commessa}` : ''}`,
  vediMail: 'Vedi il testo della mail',
  giaInviato: il => `Questo SAL è già stato inviato il ${il}: con «Invia di nuovo» il fornitore lo riceve una seconda volta.`,
  // Prima di mandarlo (Designer, 22/12/2026, 22:03 e 22:05): il titolo è «Da guardare · N», con una voce sola sta su
  // una riga con la voce; si vedono le prime tre, le altre si aprono sul posto.
  daGuardare: 'Da guardare',
  // Con una sola nascosta «Un'altra ›» (come «Un altro SAL» nella Home).
  altre: n => (n === 1 ? 'Un\'altra ›' : `Altre ${n} ›`),
  // La scheda del SAL emesso non è riuscita a leggere il conteggio.
  nonLetto: 'Non leggo cosa c\'è da guardare prima di inviare.',
};
const VOCI_A_VISTA = 3;
const conMaiuscola = t => t.charAt(0).toUpperCase() + t.slice(1);
const segno = '<span class="sal-avviso-segno" aria-hidden="true">▲</span>';
// Il ▲ sta fuori dallo span del testo: le righe che vanno a capo restano allineate, come in «Da guardare».
const avvisoSemplice = (id, frase) => `<div class="avviso avviso-attenzione sal-avviso sal-avviso-invio" role="status" id="${id}">${segno}<span>${e(frase)}</span></div>`;

// Il conteggio non si è letto: la frase, poi il caso preciso (il codice tecnico va nel `title`, `core/tecnico.js`) e
// «Riprova», salvo quando il caso dice di avvisare qualcuno.
function htmlNonLetto(perche) {
  const riprova = !/avvisa Francesco|chiedi a Francesco/i.test(perche);
  return `<div class="avviso avviso-attenzione sal-avviso sal-avviso-invio" role="status" id="sal-dg-non-letto">${segno}<div class="sal-dg-corpo">
    <p class="sal-dg-testo">${e(TESTI_INVIO.nonLetto)}</p><p class="sal-dg-testo" id="sal-dg-perche">${e(perche)}</p>
    ${riprova ? `<button type="button" class="sal-dg-altre" id="sal-dg-riprova">${e(TESTI_INVIO.riprova)}</button>` : ''}</div></div>`;
}

// «Da guardare»: le voci del giro, sopra il pulsante. Non lo spegne: dice cosa controllare.
function htmlDaGuardare(voci, aperte) {
  if (!voci.length) return '';
  // I numeri a video contano anche le voci che il giro riassume in «e altre N voci» (sempre in fondo).
  const totale = contaVoci(voci);
  const una = totale === 1;
  const nascoste = aperte ? 0 : Math.max(0, voci.length - VOCI_A_VISTA);
  const corpo = una
    ? `<p class="sal-dg-testo"><b>${e(TESTI_INVIO.daGuardare)}:</b> <span class="sal-dg-voce">${numeroUnito(e(voci[0]))}</span></p>`
    : `<p class="sal-dg-testo"><b>${e(TESTI_INVIO.daGuardare)} · ${totale}</b></p>
      <ul class="sal-dg-voci" tabindex="-1">${voci.map((v, i) => `<li class="sal-dg-voce"${nascoste && i >= VOCI_A_VISTA ? ' hidden' : ''}>${numeroUnito(e(conMaiuscola(v)))}</li>`).join('')}</ul>
      ${nascoste ? `<button type="button" class="sal-dg-altre" id="sal-dg-altre">${e(TESTI_INVIO.altre(totale - VOCI_A_VISTA))}</button>` : ''}`;
  return `<div class="avviso avviso-attenzione sal-avviso sal-avviso-invio sal-da-guardare" role="status" id="sal-da-guardare">${segno}<div class="sal-dg-corpo">${corpo}</div></div>`;
}
// I casi della funzione che hanno una frase loro (servizio.js); gli altri
// errori della scrittura sono «PDF non inviato: riprova tra poco.».
const CASI_DETTI = ['invio_non_attivo', 'sal_non_trovato', 'manca_indirizzo', 'manca_pdf', 'gia_inviato', 'non_supervisore', 'nota_lunga'];

const ROMA = { timeZone: 'Europe/Rome' };
const GIORNO = new Intl.DateTimeFormat('it-IT', { ...ROMA, day: '2-digit', month: '2-digit', year: 'numeric' });
const ORA = new Intl.DateTimeFormat('it-IT', { ...ROMA, hour: '2-digit', minute: '2-digit' });
const valida = iso => Number.isFinite(Date.parse(iso));
const dataIt = iso => (valida(iso) ? GIORNO.format(new Date(iso)) : '');
const dataOraIt = iso => (valida(iso) ? `${GIORNO.format(new Date(iso))} alle ${ORA.format(new Date(iso))}` : '');
// «✓ Inviato il 11/12/2026 alle 09:30» (dalla 0.65.1, seconda parte).
export const inviatoIl = iso => (valida(iso) ? TESTI_PASSI.inviatoIl(GIORNO.format(new Date(iso)), ORA.format(new Date(iso))) : TESTI_PASSI.inviatoSenzaData);

// Quando parte, a che punto è l'invio e se è da inviare: dalla 0.65.1 (seconda
// parte) in passi.js, modulo puro che usano anche «Da fare» e la Home.
export { quandoParte, statoInvio, daInviare };

// «A: x@y.it; z@y.it | Cc: w@y.it» → { a: [...], cc: [...] }.
export function indirizzi(testo) {
  const r = { a: [], cc: [] };
  for (const pezzo of String(testo || '').split('|')) {
    const m = /^\s*(A|Cc)\s*:\s*(.*)$/i.exec(pezzo);
    if (!m) continue;
    r[m[1].toLowerCase() === 'a' ? 'a' : 'cc'].push(...m[2].split(/[;,]/).map(x => x.trim()).filter(Boolean));
  }
  return r;
}

const nomeDi = x => (x.invio && x.invio.nome) || x.fornitore || 'il fornitore';

// Oggetto e testo come li scrive il lanciatore (contratto §1).
export function mailDi(x, nota = '') {
  const n = Number.isFinite(x.numero) ? x.numero : '';
  const data = dataIt(x.data);
  const nome = (x.invio && x.invio.nome) || '';
  const oggetto = [`SAL n. ${n} del ${data}`, `cantiere ${x.commessa || ''}`, nome].filter(Boolean).join(' — ');
  const periodo = dataIt(x.periodoDa) && dataIt(x.periodoA) ? `, periodo dal ${dataIt(x.periodoDa)} al ${dataIt(x.periodoA)}` : '';
  const rigaNota = String(nota || '').trim() ? `${String(nota).trim()}\n\n` : '';
  const testo = `Buongiorno,\n\nin allegato il SAL n. ${n} del ${data} per il cantiere ${x.commessa || ''}${periodo}.\n\n${rigaNota}Cordiali saluti\nLL Italia`;
  return { oggetto, testo };
}


// La frase breve per la colonna da PC e la riga al telefono: un esito ha
// sempre il segno e la parola nel suo colore (Designer, 10/12/2026 dopo le
// 10:52); «Da inviare» resta senza segno, lo dice già il pulsante.
const BREVE = {
  aperta: { segno: '◷', tono: 'neutro' }, senza_indirizzo: { segno: '▲', tono: 'attesa' }, senza_pdf: { segno: '▲', tono: 'attesa' },
  inviato: { segno: '✓', tono: 'ok' }, errore: { segno: '×', tono: 'errore' }, mai: { segno: '', tono: 'mai' },
};
export function fraseBreve(x) {
  const s = statoInvio(x);
  if (!s) return '';
  return {
    aperta: fraseParte(Date.now(), x.invio.richiesta), senza_indirizzo: 'Manca l\'indirizzo', senza_pdf: 'Manca il PDF',
    inviato: inviatoIl(x.invio.inviatoIl), errore: 'Non inviato', mai: 'Da inviare',
  }[s.caso];
}

// La frase breve e il pulsante che porta alla scheda con l'anteprima aperta.
// `senzaPulsante` (Storico, dalla 0.65.1): solo la frase; «Da inviare» col
// segno ▲ nel colore dell'attesa, perché lì non c'è il pulsante a dirlo.
// `senzaSpunta` («Emessi» da PC, Designer 28/12/2026): mandato è il caso normale, senza segno.
export function comandoRiga(x, href, { senzaPulsante = false, senzaSpunta = false } = {}) {
  const s = statoInvio(x);
  if (!s) return '';
  const parola = senzaPulsante ? '' : s.caso === 'errore' && !s.aMano ? TESTI_INVIO.riprova : s.caso === 'mai' ? TESTI_INVIO.invia : '';
  const base = senzaPulsante && s.caso === 'mai' ? { segno: '▲', tono: 'attesa' } : BREVE[s.caso];
  const b = senzaSpunta && s.caso === 'inviato' ? { ...base, segno: '' } : base;
  const intera = senzaPulsante && s.caso === 'mai' ? TESTI_INVIO.daInviareStorico : fraseBreve(x);
  // In «Emessi» da PC si va a capo prima di «alle», mai fra «alle» e l'ora (Designer, 29/12/2026).
  const frase = senzaSpunta ? intera.replace(/ alle (?=\d)/, ' alle\u00a0') : intera;
  return `<span class="sal-invio-riga" data-invio="${e(s.caso)}"><span class="sal-invio-breve sal-invio-${b.tono}">${b.segno ? `<span class="sal-invio-segno" aria-hidden="true">${b.segno}</span>` : ''}${e(frase)}</span>${parola
    ? `<a class="btn btn-secondario btn-piccolo sal-manda-riga" href="${href}&manda=1">${e(parola)}</a>` : ''}</span>`;
}

// Il blocco nella scheda del SAL emesso. `apri`: anteprima subito aperta
// (dall'elenco con `&manda=1`). `ridisegna`: rilegge la pagina. `copia`:
// { html, collega } di «Copia il percorso» del PDF (da registri.js).
// `passo4` (dalla 0.65.1, seconda parte, pagina del SAL al passo 4): a riposo
// il riquadro dice a chi, cosa si allega e quando parte, con «Invia al
// fornitore» pieno verde che va subito al controllo e ai 5 secondi di
// «Annulla» (l'anteprima intera resta dietro «Vedi il testo della mail»).
// `motivo`: il `MotivoStato` del conteggio del SAL, da cui si leggono la nota
// sulle correzioni (resta anche a SAL mandato) e «Da guardare» (sparisce a SAL
// mandato e torna nell'anteprima di «Invia di nuovo»); `nonLetto`: la frase del
// caso per cui il conteggio non si è letto, e il riquadro lo dice.
// `numeroConteggio`: il nostro numero scritto nel conteggio agganciato (al
// controllo, o a bozza pronta); se è diverso da quello del SAL emesso è una voce
// di «Da guardare» in più.
export function bloccoInvio(sezione, x, {
  apri = false, ridisegna = () => {}, copia = null, passo4 = false, motivo = '', nonLetto = '', numeroConteggio = null,
} = {}) {
  let s = statoInvio(x);
  if (!s) { sezione.remove(); return; }
  const guarda = conNumeroDiverso(leggiDaGuardare(motivo), numeroConteggio, x.numero);
  // Le voci oltre la terza, una volta aperte, restano aperte anche quando il riquadro si ridisegna.
  let altreAperte = false;
  // fase: riposo | anteprima | controllo | annullabile | scrittura
  let fase = 'riposo';
  let notaScritta = '';
  let avviso = null; // { frase, tecnico, tipo: 'errore' | 'info' }
  let timer = null;
  // La richiesta firmata durante i 5 secondi di «Annulla», e chi ascolta la chiusura della pagina.
  let preparata = null;
  let pronta = null;
  let ascolta = null;
  // L'invio ricordato sul dispositivo, finché il server non risponde o si annulla.
  let sospeso = null;
  // La persona sa che fine ha fatto la nota di un invio in sospeso: gliel'ha detto la frase, o l'ha scritta in questo riquadro.
  let notaSaputa = false;
  const parametriInvio = () => ({ id: x.id, ...(notaScritta.trim() ? { nota: notaScritta.trim() } : {}), ...(s.caso === 'inviato' ? { ancora: true } : {}) });
  const smettiDiAscoltare = () => { if (ascolta) { ascolta(); ascolta = null; } };

  const pulsantePrincipale = () => {
    if (s.caso === 'inviato') return s.dallaStoria ? '' : `<button type="button" class="btn btn-secondario" id="sal-manda">${e(TESTI_INVIO.inviaDiNuovo)}</button>`;
    if (s.aMano) return copia ? copia.html : '';
    const spento = ['aperta', 'senza_indirizzo', 'senza_pdf'].includes(s.caso);
    const parola = s.caso === 'errore' ? TESTI_INVIO.riprova : TESTI_INVIO.invia;
    return `<button type="button" class="btn btn-primario" id="sal-manda"${spento ? ' disabled aria-describedby="sal-invio-stato"' : ''}>${e(parola)}</button>`;
  };
  const fraseStato = () => {
    if (s.caso === 'aperta') return { testo: TESTI_INVIO.programmatoDa(x.invio.richiesta), forte: true };
    if (s.caso === 'senza_indirizzo') return { testo: TESTI_INVIO.mancaIndirizzo(nomeDi(x)) };
    if (s.caso === 'senza_pdf') return { testo: TESTI_INVIO.mancaPdf };
    if (s.caso === 'inviato') {
      return { testo: x.invio.inviatoIl ? TESTI_INVIO.inviato(nomeDi(x), dataOraIt(x.invio.inviatoIl) || '—') : TESTI_INVIO.inviatoSenzaData(nomeDi(x)), spunta: true };
    }
    if (s.caso === 'errore' && s.aMano) return { testo: s.motivo, forte: true, rosso: true };
    if (s.caso === 'errore') return { testo: TESTI_INVIO.nonInviato, tecnico: s.tecnico, forte: true, rosso: true };
    return { testo: TESTI_INVIO.mai };
  };

  // Il riquadro del passo 4 a riposo: A, Allegato, Parte e il pulsante verde.
  const riassunto = () => {
    const i = indirizzi(x.invio.a);
    return `<dl class="sal-ant-testa sal-invio-riassunto" id="sal-invio-riassunto">
      <dt>${e(TESTI_INVIO.a)}</dt><dd id="sal-invio-a">${e(i.a.join(', ') || x.invio.a)}${i.cc.length ? `<span class="sal-sec"> · Cc ${e(i.cc.join(', '))}</span>` : ''}</dd>
      <dt>${e(TESTI_INVIO.allegato)}</dt><dd id="sal-invio-allegato">${numeroUnito(e(TESTI_INVIO.allegatoPdf(x)))}</dd>
      <dt>${e(TESTI_INVIO.quando)}</dt><dd id="sal-invio-quando">${e(quandoParte())}</dd></dl>
      <div class="sal-comandi"><button type="button" class="btn btn-successo" id="sal-manda-subito">${e(s.caso === 'errore' ? TESTI_INVIO.riprova : TESTI_INVIO.invia)}</button>
        <button type="button" class="btn btn-secondario" id="sal-manda">${e(TESTI_INVIO.vediMail)}</button></div>`;
  };
  const compatto = () => passo4 && (s.caso === 'mai' || (s.caso === 'errore' && !s.aMano));
  // In testa al riquadro, sopra il pulsante: la nota, il testo che non si riconosce, «Da guardare».
  const avvisiPrima = () => {
    // Già mandato o programmato, e niente in corso: non c'è più niente da decidere.
    // Senza indirizzo, alla pagina del SAL, il pulsante d'invio non c'è: «Da guardare» sta dove c'è il pulsante
    // (Designer, 22/12/2026).
    const daDecidere = fase !== 'riposo'
      || (!['inviato', 'aperta'].includes(s.caso) && !(passo4 && s.caso === 'senza_indirizzo'));
    return [
      nonLetto && s.caso !== 'aperta' && !s.dallaStoria ? htmlNonLetto(nonLetto) : '',
      guarda.correzioni ? avvisoSemplice('sal-nota-correzioni', NOTA_CORREZIONI) : '',
      guarda.altro ? avvisoSemplice('sal-nota-altro', guarda.altro) : '',
      daDecidere ? htmlDaGuardare(guarda.voci, altreAperte) : '',
    ].join('');
  };

  const disegna = () => {
    // Un SAL della storia non si manda: il blocco dice com'è andata, non «Invia».
    const titolo = `<h3 class="sal-blocco-titolo">${e(s.dallaStoria ? TESTI_INVIO.titoloStoria : TESTI_INVIO.titolo)}</h3>`;
    const st = fraseStato();
    let stato = `<p class="${st.forte || st.spunta ? 'sal-esito-testo' : 'sal-sec'}${st.rosso ? ' sal-invio-errore' : ''}" id="sal-invio-stato" data-invio="${e(s.caso)}"${st.tecnico ? ` title="${e(st.tecnico)}"` : ''}>${st.spunta ? '<span class="sal-invio-spunta" aria-hidden="true">✓</span> ' : ''}${e(st.testo)}</p>`;
    // Al passo 4 «Manca l'indirizzo» è l'avviso giallo col segno (schizzo «dopo Invia»).
    if (passo4 && s.caso === 'senza_indirizzo') {
      stato = `<div class="avviso avviso-attenzione sal-avviso" role="status" id="sal-invio-stato" data-invio="senza_indirizzo"><span><span class="sal-avviso-segno" aria-hidden="true">▲</span> ${e(st.testo)}</span></div>`;
    }
    if (passo4 && s.caso === 'mai') stato = '';
    const msg = avviso ? `<div class="avviso ${avviso.tipo === 'errore' ? 'avviso-errore' : 'avviso-info'} sal-avviso" role="${avviso.tipo === 'errore' ? 'alert' : 'status'}" id="sal-invio-avviso"${avviso.tecnico ? ` title="${e(avviso.tecnico)}"` : ''}><span>${e(avviso.frase)}</span></div>` : '';
    let corpo;
    if (fase === 'riposo' && compatto()) corpo = riassunto();
    else if (fase === 'riposo') corpo = passo4 && ['aperta', 'senza_indirizzo'].includes(s.caso) ? '' : `<div class="sal-comandi">${pulsantePrincipale()}</div>`;
    else if (fase === 'annullabile' || fase === 'scrittura') {
      // «Parte domani alle 7 · Annulla» (0.65.1, punto 8): niente numero che scende.
      corpo = `<div class="sal-invio-annullabile" id="sal-invio-annullabile" role="status"><span class="sal-esito-testo">${e(TESTI_INVIO.parte(quandoParte()))}</span>
        <span class="sal-sec" aria-hidden="true">·</span>
        <button type="button" class="btn btn-secondario" id="sal-invio-annulla"${fase === 'scrittura' ? ' disabled' : ''}>${e(TESTI_INVIO.annulla)}</button></div>`;
    } else corpo = htmlAnteprima(x, s.caso === 'inviato', notaScritta, fase);
    sezione.innerHTML = `${titolo}${avvisiPrima()}${fase === 'annullabile' || fase === 'scrittura' ? '' : stato}${msg}${corpo}`;
    collega();
    if (copia && s.aMano) copia.collega(sezione);
  };

  const collega = () => {
    const riprova = sezione.querySelector('#sal-dg-riprova');
    if (riprova) riprova.addEventListener('click', () => ridisegna());
    const altre = sezione.querySelector('#sal-dg-altre');
    if (altre) {
      altre.addEventListener('click', () => {
        altreAperte = true;
        sezione.querySelectorAll('.sal-dg-voce[hidden]').forEach(v => { v.hidden = false; });
        altre.remove();
        sezione.querySelector('.sal-dg-voci').focus({ preventScroll: true });
      });
    }
    const manda = sezione.querySelector('#sal-manda:not([disabled])');
    if (manda) manda.addEventListener('click', () => { fase = 'anteprima'; avviso = null; disegna(); const n = sezione.querySelector('#sal-invio-nota'); if (n) n.focus(); });
    // «Invia al fornitore» del passo 4: subito il controllo, poi i 5 secondi di «Annulla».
    const subito = sezione.querySelector('#sal-manda-subito');
    if (subito) subito.addEventListener('click', () => { if (fase !== 'riposo') return; fase = 'anteprima'; avviso = null; controlla(); });
    const nota = sezione.querySelector('#sal-invio-nota');
    if (nota) nota.addEventListener('input', () => { notaScritta = nota.value; sezione.querySelector('#sal-ant-testo').textContent = mailDi(x, nota.value).testo; });
    const chiudi = sezione.querySelector('#sal-ant-chiudi');
    if (chiudi) chiudi.addEventListener('click', () => { fase = 'riposo'; avviso = null; disegna(); });
    const vai = sezione.querySelector('#sal-ant-manda');
    if (vai) vai.addEventListener('click', controlla);
    const annulla = sezione.querySelector('#sal-invio-annulla');
    if (annulla) annulla.addEventListener('click', ritira);
  };

  const errore = err => {
    const tecnico = [err && err.caso, err && err.stato ? `HTTP ${err.stato}` : ''].filter(Boolean).join(', ');
    avviso = CASI_DETTI.includes(err && err.caso)
      ? { frase: fraseDi(err), tipo: 'errore' }
      : { frase: TESTI_INVIO.nonInviato, tecnico, tipo: 'errore' };
  };

  // Stato 3: rotellina mentre il server controlla, senza scrivere.
  const controlla = async () => {
    if (fase !== 'anteprima') return;
    fase = 'controllo';
    disegna();
    let gia = false;
    try {
      gia = await arrivatoIntanto(x);
      // L'invio di prima aveva una nota, e chi preme non sa ancora che fine ha fatto: non si manda senza. Si aspettano i
      // 15 secondi, poi si dice che si è persa; se intanto l'invio è partito o è stato annullato si mostra com'è.
      if (!gia && !notaSaputa && !notaScritta.trim() && await conNotaSospesa(x)) {
        const r = await esitoSospeso(x, () => sezione.isConnected);
        if (r && !r.invio) {
          notaSaputa = true;
          fase = 'anteprima';
          avviso = { frase: TESTI_INVIO.nonPartitoNota, tipo: 'errore' };
          if (sezione.isConnected) disegna();
          return;
        }
        if (r) dimentica(r.segno);
        gia = true;
      }
      if (!gia) gia = (await chiama('invia', { id: x.id, controlla: true, ...(s.caso === 'inviato' ? { ancora: true } : {}) })).gia === true;
    } catch (err) {
      fase = 'anteprima';
      errore(err);
      if (sezione.isConnected) disegna();
      if (['gia_inviato', 'sal_non_trovato'].includes(err && err.caso)) ridisegna();
      return;
    }
    if (!sezione.isConnected) return;
    // L'invio è già richiesto: non c'è niente da annullare, si rilegge e si mostra com'è. Fino ad allora resta la
    // rotellina: la verifica a tempo non deve dire «PDF non inviato».
    if (gia) { ridisegna(); return; }
    sospeso = await ricorda(x, { ancora: s.caso === 'inviato', conNota: Boolean(notaScritta.trim()) });
    if (!sezione.isConnected) { dimentica(sospeso); return; }
    notaSaputa = true;
    // Stato 4: «Parte … · Annulla» per 5 secondi; niente è scritto.
    fase = 'annullabile';
    avviso = null;
    disegna();
    timer = setTimeout(() => scrivi(), SECONDI_ANNULLA_INVIO * 1000);
    // Si firma subito: se la pagina si chiude o si nasconde (telefono bloccato) prima dei 5 secondi,
    // la richiesta parte adesso con `keepalive` e il browser la porta a termine (0.71.2, guasto n. 46).
    pronta = null;
    preparata = prepara('invia', parametriInvio()).then(r => { pronta = r; return r; }, () => null);
    const chiusura = () => scrivi({ keepalive: true });
    const nascosta = () => { if (document.visibilityState === 'hidden') chiusura(); };
    window.addEventListener('pagehide', chiusura);
    document.addEventListener('visibilitychange', nascosta);
    ascolta = () => { window.removeEventListener('pagehide', chiusura); document.removeEventListener('visibilitychange', nascosta); };
  };

  // Stato 7: «Annulla» entro i 5 secondi.
  const ritira = () => {
    if (fase !== 'annullabile') return;
    clearTimeout(timer);
    smettiDiAscoltare();
    dimentica(sospeso);
    preparata = null;
    pronta = null;
    fase = 'riposo';
    avviso = { frase: TESTI_INVIO.annullato, tipo: 'info' };
    disegna();
  };

  // Stato 5 (o 6): allo scadere si scrive la richiesta.
  const scrivi = async ({ keepalive = false } = {}) => {
    if (fase !== 'annullabile') return;
    fase = 'scrittura';
    clearTimeout(timer);
    smettiDiAscoltare();
    const firmata = pronta;
    const inFirma = preparata;
    preparata = null;
    pronta = null;
    if (sezione.isConnected) disegna();
    try {
      // La richiesta già firmata, se c'è; se la firma non è riuscita si firma di nuovo qui.
      // Se è già firmata fetch parte subito, senza nessuna attesa (serve alla pagina che si chiude).
      const richiesta = firmata || (inFirma ? await inFirma : null);
      if (richiesta) await inviaPreparata(richiesta, { keepalive });
      else await chiama('invia', parametriInvio());
      dimentica(sospeso);
      x.invio.richiesta = { stato: 'Nuova', aperta: true };
      s = statoInvio(x);
      notaScritta = '';
      avviso = null;
      fase = 'riposo';
    } catch (err) {
      // Senza un no del server non si sa se è arrivata: resta ricordata, e chi rilegge lo dice.
      errore(err);
      fase = 'anteprima';
      // In chiusura, senza risposta, si aspetta la rilettura prima di dire com'è andata; se non si legge, si dice l'errore.
      let taciuto = null;
      if (keepalive && !(err && err.stato) && !notaScritta.trim()) { taciuto = avviso; avviso = null; fase = 'riposo'; }
      if (rifiutato(err)) dimentica(sospeso);
      else verificaSospeso(taciuto);
      if (['gia_inviato', 'sal_non_trovato'].includes(err && err.caso)) ridisegna();
    }
    if (sezione.isConnected) disegna();
  };

  // Un invio rimasto in sospeso: passati i 15 secondi si rilegge lo stato e si aggiorna solo questo riquadro, mai la
  // pagina, e solo se intanto non si sta facendo altro. Se no, lo ricontrolla chi preme (`arrivatoIntanto`).
  const verifica = async () => {
    const mandata = notaScritta;
    const r = await esitoSospeso(x, () => sezione.isConnected);
    // Non era ricordato (memoria piena), o il SAL non c'è più: non si sa, come quando non si legge.
    if (!r) throw new Error('esito non saputo');
    if (!sezione.isConnected || !['riposo', 'anteprima'].includes(fase) || notaScritta !== mandata) return;
    if (r.invio) {
      dimentica(r.segno);
      x.invio = r.invio;
      s = statoInvio(x);
      notaScritta = '';
      fase = 'riposo';
      avviso = null;
    } else if (avviso) return; // l'errore è già a video, con la nota ancora scritta
    else {
      // Persa la nota si apre l'anteprima, col campo vuoto: al passo 4 il verde manderebbe la mail senza (Designer,
      // 30/12/2026). Se la pagina non si è ricaricata la nota c'è ancora.
      const notaPersa = r.conNota && !notaSaputa && !notaScritta.trim();
      if (notaPersa) { notaSaputa = true; fase = 'anteprima'; }
      avviso = { frase: notaPersa ? TESTI_INVIO.nonPartitoNota : TESTI_INVIO.nonPartito, tipo: 'errore' };
    }
    // Chi è già nella nota, ancora vuota, ci resta.
    const nellaNota = sezione.querySelector('#sal-invio-nota') === document.activeElement;
    disegna();
    const nota = sezione.querySelector('#sal-invio-nota');
    if (nellaNota && nota) nota.focus();
  };
  // Se lo stato non si legge non si sa com'è andata: si dice solo l'errore `taciuto` in attesa della rilettura.
  const verificaSospeso = (taciuto = null) => {
    verifica().catch(() => {
      if (!taciuto || !sezione.isConnected || fase !== 'riposo' || avviso || s.caso === 'aperta') return;
      avviso = taciuto;
      disegna();
    });
  };
  verificaSospeso();

  if (apri && (s.caso === 'mai' || (s.caso === 'errore' && !s.aMano))) fase = 'anteprima';
  disegna();
}

function htmlAnteprima(x, diNuovo, nota, fase) {
  const i = indirizzi(x.invio.a);
  const m = mailDi(x, nota);
  const spento = fase === 'controllo' ? ' disabled' : '';
  return `<div class="sal-anteprima" id="sal-anteprima" role="group" aria-label="Anteprima della mail">
    ${diNuovo ? `<div class="avviso avviso-attenzione sal-avviso" role="status" id="sal-ant-di-nuovo"><span>${e(TESTI_INVIO.giaInviato(dataIt(x.invio.inviatoIl) || '—'))}</span></div>` : ''}
    <dl class="sal-ant-testa">
      <dt>Da</dt><dd id="sal-ant-da">${e(TESTI_INVIO.da)}</dd>
      <dt>A</dt><dd id="sal-ant-a">${e(i.a.join(', ') || x.invio.a)}</dd>
      ${i.cc.length ? `<dt>Cc</dt><dd id="sal-ant-cc">${e(i.cc.join(', '))}</dd>` : ''}
      <dt>Oggetto</dt><dd id="sal-ant-oggetto">${numeroUnito(e(m.oggetto))}</dd>
      <dt>Allegato</dt><dd id="sal-ant-allegato">${numeroUnito(e(TESTI_INVIO.allegatoPdf(x)))}</dd>
    </dl>
    <pre class="sal-ant-testo" id="sal-ant-testo">${e(m.testo)}</pre>
    <label class="sal-sec" for="sal-invio-nota">${e(TESTI_INVIO.nota)}</label>
    <textarea class="sal-nota" id="sal-invio-nota" maxlength="500" placeholder="${e(TESTI_INVIO.notaEsempio)}"${spento}>${e(nota)}</textarea>
    <div class="sal-comandi"><button type="button" class="btn btn-successo" id="sal-ant-manda"${fase === 'controllo' ? ' disabled aria-busy="true"' : ''}>${e(diNuovo ? TESTI_INVIO.inviaDiNuovo : TESTI_INVIO.inviaPdf)}</button>
      <button type="button" class="btn btn-secondario" id="sal-ant-chiudi"${spento}>${e(TESTI_INVIO.chiudi)}</button></div>
  </div>`;
}
