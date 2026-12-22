// Il controllo a orario dei giri automatici: ogni 15 minuti confronta i giri attesi con
// quelli arrivati e, se uno è fermo o non ha scritto l'esito, manda UNA notifica; una
// seconda quando rientra. Francesco, 22/12/2026: «Posta e notifica sull'app LL Italia»;
// «Sì, falli controllare sia al PC sia all'app». La posta la manda il controllo sul PC.
//
// Regole che non si piegano:
//   - una notifica per guasto, non a ogni controllo: la memoria è la tabella `ControlloGiri`.
//     Una seconda solo se un giro dato «senza esito» poi scrive «Fermo»: lì c'è cosa fare;
//   - una notifica che non parte resta da mandare e si ritenta al controllo dopo;
//   - ciò che non si legge non è né un guasto né un rientro: un database che non risponde
//     non fa sembrare fermi i giri, e ha la sua notifica dopo un'ora;
//   - il controllo dice come sta lui, a ogni partenza, con una riga in giri.Esiti
//     (`BATTITO`): la vede la Home e la legge il controllo sul PC. Se le notifiche non
//     possono arrivare l'esito è «Fermo».
//
// Impostazioni della Function App, nessun segreto:
//   GIRI_NOTIFICHE           `attive`; ogni altro valore, o nessuno = tutto fermo
//   GIRI_NOTIFICHE_A         a chi, i nomi dell'app separati da `;`
//   GIRI_NOTIFICHE_SILENZIO  vuota o `mai` = a qualsiasi ora; `21:00-07:00` = ciò che
//                            succede in quella fascia (ora di Roma) arriva alla fine
//
// Questo file non sa niente di Azure: riceve archivi, memoria e invio.
import crypto from 'node:crypto';
import { chiaveGiro, valuta, eGuasto } from './attese-giri.js';
import { vistaCorsa } from './giri.js';
import { causaErroreGiri } from './liste-giri.js';

export const TABELLA_CONTROLLO = 'ControlloGiri';
export const PARTIZIONE = 'giri';
export const RIGA_DATABASE = 'database';
// Riscritta a ogni controllo: dice quando è stato l'ultimo e prova che la memoria si scrive.
export const RIGA_CONTROLLO = 'controllo';
// Dopo una pausa più lunga (notifiche spente, funzione ferma) ciò che si ricorda è vecchio.
export const PAUSA_MASSIMA_MS = 24 * 3600000;
export const ATTESA_DATABASE_MS = 60 * 60000;
export const URL_NOTIFICA = '#/giri';
const FUSO = 'Europe/Rome';
const MINUTO = 60000;

export const notificheAttive = v => String(v || '').trim().toLowerCase() === 'attive';
export const destinatariDa = v => [...new Set(String(v || '').split(';').map(x => x.trim()).filter(Boolean))];

// { da, a } in minuti dalla mezzanotte, null se non c'è silenzio; `valida` falso se il
// valore non si capisce: allora si notifica a qualsiasi ora, e il battito lo dice.
export function silenzioDa(v) {
  const t = String(v || '').trim().toLowerCase();
  if (!t || t === 'mai') return { fascia: null, valida: true };
  const m = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/.exec(t);
  if (!m) return { fascia: null, valida: false };
  const da = Number(m[1]) * 60 + Number(m[2]);
  const a = Number(m[3]) * 60 + Number(m[4]);
  return da === a ? { fascia: null, valida: false } : { fascia: { da, a }, valida: true };
}

// L'ora di Roma si calcola: sul piano Flex il fuso della Function App non si imposta.
const parti = istante => Object.fromEntries(new Intl.DateTimeFormat('it-IT', {
  timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}).formatToParts(new Date(istante)).map(p => [p.type, p.value]));

export function inSilenzio(istante, fascia) {
  if (!fascia) return false;
  const p = parti(istante);
  const m = Number(p.hour) * 60 + Number(p.minute);
  return fascia.da < fascia.a ? m >= fascia.da && m < fascia.a : m >= fascia.da || m < fascia.a;
}

// «16:30 del 23/12», sempre col giorno: una notifica della notte si legge al mattino.
export function oraDi(istante) {
  const p = parti(istante);
  return `${p.hour}:${p.minute} del ${p.day}/${p.month}`;
}

const taglia = (t, max) => (t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`);

function dettaglio(v, corsa) {
  if (v.stato === 'fermo') return corsa.daFare || corsa.riepilogo || 'La corsa si è fermata con un errore.';
  if (v.stato === 'senzaProgramma') return 'Non ha più nessuna partenza in programma.';
  const entro = `L'esito doveva arrivare entro le ${oraDi(v.entro)}`;
  return v.stato === 'maiPartito' ? `${entro}. Non ha mai scritto un esito.` : `${entro} e non è arrivato.`;
}

// Le stesse parole della pagina «Giri» (core/giri.js): «Errore», «Senza esito», «Senza programma».
const TITOLO = { fermo: 'Giro in errore', nonPartito: 'Giro senza esito', maiPartito: 'Giro senza esito', senzaProgramma: 'Giro senza programma' };

const chiedono = n => (n === 1 ? 'chiede attenzione' : 'chiedono attenzione');

// Una notifica sola per controllo, qualunque sia il numero delle novità.
export function componi({ guasti, rientri, passati }) {
  const quante = guasti.length + rientri.length + passati.length;
  if (quante === 0) return null;
  if (quante === 1) {
    const r = guasti[0] || rientri[0] || passati[0];
    if (guasti.length) return { titolo: taglia(`${r.Titolo}: ${r.Nome}`, 120), testo: taglia(r.Testo, 200) };
    if (rientri.length) return { titolo: taglia(`Rientrato: ${r.Nome}`, 120), testo: r.TestoRientro };
    return { titolo: taglia(`Già rientrato: ${r.Nome}`, 120), testo: taglia(`${r.Titolo}. ${r.Testo} ${r.TestoRientro}`, 200) };
  }
  const nomi = righe => righe.map(r => r.Nome).join(', ');
  const pezzi = [
    guasti.length ? `${guasti.length === 1 ? 'Chiede' : 'Chiedono'} attenzione: ${nomi(guasti)}.` : '',
    rientri.length ? `Rientrati: ${nomi(rientri)}.` : '',
    passati.length ? `Già rientrati: ${nomi(passati)}.` : '',
  ].filter(Boolean);
  const titolo = guasti.length ? `${guasti.length === 1 ? '1 giro' : `${guasti.length} giri`} ${chiedono(guasti.length)}` : 'Giri rientrati';
  return { titolo, testo: taglia(pezzi.join(' '), 200) };
}

// `memoria` è una tabella di src/tabelle.js; `notifiche` (avvisa, attive) e `iscrizioni.elenca`
// sono quelli delle altre notifiche dell'app.
export function creaControlloGiri({
  corse, attese, memoria, notifiche, iscrizioni, impostazioni, registra = () => {}, ora = () => Date.now(),
}) {
  const rigaDi = chiave => crypto.createHash('sha256').update(chiave, 'utf8').digest('hex');

  async function controlla() {
    const imp = impostazioni();
    if (!notificheAttive(imp.attive)) return { esito: 'spento' };
    // Al minuto: una partenza a orario può arrivare qualche millesimo prima dell'ora.
    const adesso = Math.round(ora() / MINUTO) * MINUTO;
    const iso = new Date(adesso).toISOString();
    const destinatari = destinatariDa(imp.a);
    const { fascia, valida } = silenzioDa(imp.silenzio);
    const conti = { giri: 0, guasti: 0, daMandare: 0, mandate: 0 };
    const mali = []; // il controllo non fa il suo lavoro: battito «Fermo»
    const avvisi = valida ? [] : ['La fascia di silenzio non si capisce: si notifica a qualsiasi ora.'];

    // 1. Cosa dicono i giri. Se il database non si legge i giri restano come sono.
    let letti = null;
    let caso = '';
    try {
      const { righe } = await corse.corseRecenti();
      letti = { ultime: new Map(), elenco: await attese.elenco() };
      for (const r of righe) {
        const c = vistaCorsa(r);
        const k = chiaveGiro(c.area, c.giro);
        const prima = letti.ultime.get(k);
        if (c.inizio && (!prima || c.inizio > prima.inizio)) letti.ultime.set(k, c);
      }
    } catch (e) {
      registra('lettura', e);
      letti = null;
      caso = causaErroreGiri(e);
      mali.push('I giri attesi o i loro esiti non si leggono.');
    }

    // Il battito, alla fine di ogni strada: come sta il controllo, non come stanno i giri.
    async function chiudi() {
      const esito = mali.length ? 'Fermo' : (avvisi.length ? 'Con avvisi' : 'Ok');
      const battito = {
        esito,
        riepilogo: letti ? `${conti.giri === 1 ? '1 giro seguito' : `${conti.giri} giri seguiti`}, ${conti.guasti === 0 ? 'nessuno chiede attenzione' : `${conti.guasti} ${chiedono(conti.guasti)}`}.` : 'I giri non si leggono.',
        daFare: [...mali, ...avvisi].join(' '),
      };
      try {
        await attese.scriviBattito(battito);
      } catch (e) {
        registra('battito', e);
      }
      return { ...battito, ...conti };
    }

    // 2. La memoria: senza, non si sa cosa è già stato detto. Si tace e lo dice il battito.
    let ricordi;
    try {
      ricordi = new Map((await memoria.elenca(PARTIZIONE)).map(({ pk, rk, ...campi }) => [rk, campi]));
    } catch (e) {
      registra('memoria', e);
      mali.push('La memoria delle notifiche già mandate non si legge: nessuna notifica può partire.');
      return chiudi();
    }
    const ultimo = Date.parse((ricordi.get(RIGA_CONTROLLO) || {}).UltimoIl || '');
    ricordi.delete(RIGA_CONTROLLO);
    const cambiate = new Set();
    const segna = (rk, campi) => { ricordi.set(rk, { ...(ricordi.get(rk) || {}), ...campi }); cambiate.add(rk); };
    const aperto = r => Boolean(r) && !r.RientratoIl;

    const apri = (rk, campi) => {
      const r = ricordi.get(rk);
      if (aperto(r)) {
        // Il database muto tiene l'ora da cui è muto; un giro dice sempre l'ultima causa.
        if (rk === RIGA_DATABASE || r.Testo === campi.Testo) return;
        if (!r.AvvisatoIl) segna(rk, campi);
        else if (campi.Titolo === TITOLO.fermo && r.Titolo !== TITOLO.fermo) segna(rk, { ...campi, AvvisatoIl: '' });
        return;
      }
      // Di nuovo guasto prima che il rientro sia stato detto: è lo stesso guasto.
      if (r && r.AvvisatoIl && !r.RientroDettoIl) segna(rk, { RientratoIl: '' });
      else segna(rk, { ...campi, Dal: iso, AvvisatoIl: '', RientratoIl: '', RientroDettoIl: '' });
    };
    const chiudiGuasto = (rk, testoRientro, { zitto = false } = {}) => {
      if (!aperto(ricordi.get(rk))) return;
      segna(rk, { RientratoIl: iso, TestoRientro: testoRientro, ...(zitto ? { RientroDettoIl: iso } : {}) });
    };

    // Dopo una pausa lunga si riparte da adesso: niente «Rientrato» di settimane prima, e un
    // guasto di oggi non passa per quello vecchio.
    if (adesso - ultimo > PAUSA_MASSIMA_MS) {
      for (const [rk, r] of ricordi) if (!r.RientroDettoIl) segna(rk, { RientratoIl: r.RientratoIl || iso, RientroDettoIl: iso });
    }

    if (letti) {
      const seguiti = new Set();
      for (const g of letti.elenco.filter(x => x.acceso)) {
        const rk = rigaDi(g.chiave);
        seguiti.add(rk);
        conti.giri += 1;
        const corsa = letti.ultime.get(g.chiave) || null;
        const v = valuta({ giro: g, ultima: corsa, attese: g.attese, adesso });
        if (eGuasto(v.stato)) {
          conti.guasti += 1;
          apri(rk, { Nome: g.giro, Area: g.area, Titolo: TITOLO[v.stato], Testo: `${g.area}. ${dettaglio(v, corsa)}` });
        } else {
          chiudiGuasto(rk, corsa ? `${g.area}. Ultima corsa alle ${oraDi(Date.parse(corsa.inizio))}.` : `${g.area}.`);
        }
      }
      // Un giro spento o tolto dall'elenco non è rientrato: si smette di seguirlo.
      for (const [rk, r] of ricordi) if (rk !== RIGA_DATABASE && !seguiti.has(rk) && aperto(r)) chiudiGuasto(rk, '', { zitto: true });
      const db = ricordi.get(RIGA_DATABASE);
      if (aperto(db)) chiudiGuasto(RIGA_DATABASE, 'I giri si leggono di nuovo.', { zitto: !db.AvvisatoIl });
    } else {
      apri(RIGA_DATABASE, {
        Nome: 'esiti dei giri', Area: 'App', Titolo: 'Controllo cieco',
        Testo: caso === 'dato_non_disponibile'
          ? `Il database non risponde dalle ${oraDi(adesso)}: lo stato dei giri non si legge.`
          : 'L\'app non riesce a leggere i giri attesi o i loro esiti: tabella, permesso o impostazione da correggere.',
      });
    }

    // Prima si ricorda, poi si manda: se la memoria non si scrive non si manda, o la stessa
    // notifica ripartirebbe ogni 15 minuti. La riga del controllo si scrive sempre, anche
    // senza novità: è lei a provarlo quando resta da dire solo un guasto già registrato.
    async function ricorda() {
      for (const rk of [...cambiate]) {
        await memoria.scrivi(PARTIZIONE, rk, ricordi.get(rk));
        cambiate.delete(rk);
      }
    }
    try {
      await ricorda();
      await memoria.scrivi(PARTIZIONE, RIGA_CONTROLLO, { UltimoIl: iso });
    } catch (e) {
      registra('memoria', e);
      mali.push('La memoria delle notifiche già mandate non si scrive: nessuna notifica può partire.');
      return chiudi();
    }

    // 3. A chi: senza chiavi o senza nemmeno un dispositivo iscritto nessuna notifica può
    //    arrivare, e si dice subito, non al primo guasto.
    if (!notifiche.attive()) mali.push('Le chiavi delle notifiche mancano o non sono valide.');
    if (destinatari.length === 0) mali.push('Non è indicato a chi mandare le notifiche.');
    let dispositivi = 0;
    let scoperti = 0;
    let iscrizioniLette = true;
    for (const nome of destinatari) {
      try {
        const quanti = (await iscrizioni.elenca(nome)).length;
        dispositivi += quanti;
        if (quanti === 0) scoperti += 1;
      } catch (e) {
        registra('iscrizioni', e);
        mali.push('I dispositivi iscritti alle notifiche non si leggono.');
        iscrizioniLette = false;
        break;
      }
    }
    if (iscrizioniLette && scoperti > 0) {
      if (dispositivi === 0) mali.push('Nessun dispositivo è iscritto alle notifiche.');
      else avvisi.push(`Nessun dispositivo iscritto per ${scoperti} dei ${destinatari.length} destinatari.`);
    }

    // 4. Le novità non ancora dette.
    const guasti = []; const rientri = []; const passati = [];
    for (const [rk, r] of ricordi) {
      const riga = { ...r, rk };
      if (rk === RIGA_DATABASE && aperto(r) && adesso - Date.parse(r.Dal) < ATTESA_DATABASE_MS) continue;
      if (aperto(r)) { if (!r.AvvisatoIl) guasti.push(riga); } else if (!r.RientroDettoIl) (r.AvvisatoIl ? rientri : passati).push(riga);
    }
    const messaggio = componi({ guasti, rientri, passati });
    if (messaggio && !inSilenzio(adesso, fascia)) {
      conti.daMandare = 1;
      // Un'etichetta nuova ogni volta: con la stessa il telefono sostituisce la notifica
      // di prima senza suonare.
      const m = { ...messaggio, url: URL_NOTIFICA, tag: `giri-${adesso}` };
      let mancate = 0;
      for (const nome of destinatari) {
        const c = await notifiche.avvisa(nome, m);
        conti.mandate += c.mandate;
        mancate += c.iscritti - c.mandate - c.tolte;
      }
      if (conti.mandate > 0) {
        // Non si ritenta: ripartirebbe anche verso chi l'ha già avuta.
        if (mancate > 0) avvisi.push('L\'ultima notifica non è arrivata a tutti i dispositivi.');
        for (const r of guasti) segna(r.rk, { AvvisatoIl: iso });
        for (const r of rientri) segna(r.rk, { RientroDettoIl: iso });
        for (const r of passati) segna(r.rk, { AvvisatoIl: iso, RientroDettoIl: iso });
        try {
          await ricorda();
        } catch (e) {
          registra('memoria', e);
          mali.push('Una notifica è partita ma non si è potuta segnare: può arrivare due volte.');
        }
      } else if (dispositivi > 0) mali.push('L\'ultima notifica non è arrivata a nessun dispositivo: si ritenta al prossimo controllo.');
    }
    return chiudi();
  }

  return { controlla };
}
