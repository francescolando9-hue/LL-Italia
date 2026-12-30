// «Ultime foto del cantiere» in Foto cantiere (dalla 0.48.0, specifica 0.48.0 §1).
//
// La stessa pagina della 0.47.0, che stava nelle Segnalazioni: foto di tutti,
// ultimi 7 giorni, 30 per volta dalla più recente, foto intera al tocco. In
// più si sceglie il cantiere qui e c'è «Solo le mie», che filtra per
// l'operatore del telefono. Il filtro lo fa il server (campo `operatore` nella
// richiesta, ripetuto nella risposta: vedi core/foto-server.js): sul telefono
// arrivano 30 righe per volta, e filtrarle qui darebbe pagine vuote e un
// totale sbagliato.
//
// Indirizzo e codice sono quelli delle segnalazioni che il telefono ha già:
// niente impostazioni nuove. Senza segnalazioni configurate la pagina lo dice.
import { impostazioniApp, scappaHtml } from '../../core/impostazioni.js';
import { naviga } from '../../core/router.js';
import { mettiComandoCaso } from '../../core/storico-server.js';
import { CANTIERI, etichettaCantiere } from '../../core/cantieri.js';
import {
  ultimeFotoCantiere, fotoServerDisponibile, FRASI_FOTO, FOTO_CANTIERE_PER_VOLTA,
} from '../../core/foto-server.js';
import {
  assicuraStileFoto, aGruppi, cellaMiniatura, apriVisore, miniaturaOErrore, rigaFotoCantiere, didascaliaFoto,
  MINIATURE_INSIEME, avvisaFotoNonCaricate,
} from '../../core/foto-vista.js';
import { puoSegnare, aggiorna as aggiornaRiunione } from '../../core/riunione-servizio.js';
import * as segni from './segni.js';
import { elencaSegni } from './coda.js';

export const ROTTA_ULTIME = '#/foto/ultime';

// La frase del pulsante quando il telefono non ha le segnalazioni configurate.
export const FRASE_SENZA_SEGNALAZIONI = 'Per vedere le ultime foto serve la configurazione delle segnalazioni su questo telefono: chiedi il QR a chi le usa già.';

// Il pulsante nella vista principale di Foto cantiere.
export function pulsanteUltime() {
  if (fotoServerDisponibile()) {
    return `<a class="riga-vai" id="ultime-foto" href="${ROTTA_ULTIME}">&#128247; Ultime foto del cantiere</a>`;
  }
  return `<button class="riga-vai" id="ultime-foto" type="button" disabled aria-describedby="ultime-foto-spiega">&#128247; Ultime foto del cantiere</button>
    <p class="tenue" id="ultime-foto-spiega">${scappaHtml(FRASE_SENZA_SEGNALAZIONI)}</p>`;
}

// `foto`: l'IdClient di una foto, che si apre intera appena letta la pagina.
export function indirizzoUltime(commessa, { mie = false, foto = '' } = {}) {
  const p = new URLSearchParams();
  if (commessa) p.set('c', commessa);
  if (mie) p.set('mie', '1');
  if (foto) p.set('foto', foto);
  const q = p.toString();
  return `${ROTTA_ULTIME}${q ? `?${q}` : ''}`;
}

// La fascia sotto la foto aperta: il segno «Per la riunione», come in «Oggi». Lo stato si
// rilegge a ogni cambio (un tocco, una risposta del server); ciò che si sta scrivendo resta.
async function apriConSegno(foto, posizione, commessa) {
  let letti = new Map();
  const rileggi = async () => { letti = new Map((await elencaSegni().catch(() => [])).map(s => [s.idFoto, s])); };
  await rileggi();
  let aperto = null;
  let visore = null;
  const fascia = ({ nome: idFoto }, v) => {
    visore = v;
    if (aperto && aperto.idFoto !== idFoto) aperto = null;
    if (!puoSegnare()) return null;
    const stato = segni.statoSegno(idFoto, letti.get(idFoto));
    const nodo = document.createElement('div');
    nodo.className = 'riu-fascia';
    if (aperto) {
      const { campo, comandi } = segni.campoSegno({
        id: 'riu-visore-riga', testo: aperto.testo, errore: aperto.errore, nuovo: !stato.segnata,
        classi: { principale: 'btn btn-primario', secondario: 'btn btn-visore', avviso: 'riu-guasto' },
      });
      nodo.innerHTML = `<div class="riu-fascia-testo campo">${campo}</div>${comandi}`;
      nodo.querySelector('input').addEventListener('input', e => { aperto.testo = e.target.value; });
    } else {
      const { righe, comando } = segni.parole(stato);
      const [prima, ...altre] = stato.segnata && stato.riga ? righe : ['', ...righe];
      const sotto = [stato.segnata ? `<i>Per la riunione</i> · <i>${scappaHtml(segni.quandoSegnata(stato))}</i>` : '', ...altre.map(scappaHtml)].filter(Boolean);
      nodo.innerHTML = `<div class="riu-fascia-testo">${prima ? `<b>${scappaHtml(prima)}</b>` : ''}${sotto.map(t => `<span>${t}</span>`).join('')}</div>${
        comando ? `<button class="btn btn-visore" type="button" data-segno="apri">${comando}</button>` : ''}`;
    }
    nodo.addEventListener('click', async evento => {
      const pulsante = evento.target.closest('[data-segno]');
      if (!pulsante) return;
      const fatto = await segni.tocca(pulsante.dataset.segno, { idFoto, commessa, stato, testo: aperto ? aperto.testo : '' });
      aperto = fatto;
      await rileggi();
      if (!v.aperto()) return;
      v.ridisegna();
      const campo = document.getElementById('riu-visore-riga');
      if (campo) campo.focus();
    });
    return nodo;
  };
  const smetti = segni.alCambiamento(async () => {
    await rileggi();
    // Mentre si scrive il campo non si rifà: il cursore resta dov'è.
    if (visore && visore.aperto() && !aperto) visore.ridisegna();
  });
  apriVisore(foto, posizione, commessa, { fascia, alChiudi: smetti });
}

export async function vistaUltime(el, _sotto, parametri) {
  if (!impostazioniApp.autore) {
    naviga('#/benvenuto', true);
    return;
  }
  assicuraStileFoto();
  const commessa = CANTIERI.some(c => c.codice === parametri.get('c')) ? parametri.get('c') : '';
  const mie = parametri.get('mie') === '1';
  let chiesta = parametri.get('foto') || '';
  const io = impostazioniApp.autore;
  const opzioni = `<option value=""${commessa ? '' : ' selected'}>— scegli il cantiere —</option>`
    + CANTIERI.map(c => `<option value="${scappaHtml(c.codice)}"${c.codice === commessa ? ' selected' : ''}>${scappaHtml(c.etichetta)}</option>`).join('');
  el.innerHTML = `
    <section class="scheda" id="segn-foto-cantiere">
      <h2>Ultime foto del cantiere</h2>
      <div class="ultime-scelte">
        <div class="campo">
          <label for="ultime-cantiere">Cantiere</label>
          <select id="ultime-cantiere">${opzioni}</select>
        </div>
        <label class="ultime-mie" for="ultime-mie"><input id="ultime-mie" type="checkbox"${mie ? ' checked' : ''}> Solo le mie</label>
      </div>
      ${commessa ? `<p class="segn-dove">${scappaHtml(etichettaCantiere(commessa))}${mie ? ` · solo le foto di ${scappaHtml(io)}` : ''}</p>` : ''}
      <p class="tenue" id="fc-esito">${commessa ? 'Lettura in corso…' : 'Scegli il cantiere per vedere le foto arrivate negli ultimi 7 giorni.'}</p>
      <ul class="segn-foto-righe" id="fc-righe"></ul>
      <button class="btn btn-secondario nascosto" type="button" id="fc-altre">Mostra altre</button>
    </section>
    <a class="btn btn-secondario" id="indietro" href="#/foto">Indietro</a>`;
  // Cantiere e interruttore riscrivono l'indirizzo (senza lasciare passi nella
  // cronologia): la pagina si ridisegna da capo e «Indietro» resta Foto.
  el.querySelector('#ultime-cantiere').addEventListener('change', evento => {
    naviga(indirizzoUltime(evento.target.value, { mie }), true);
  });
  el.querySelector('#ultime-mie').addEventListener('change', evento => {
    naviga(indirizzoUltime(commessa, { mie: evento.target.checked }), true);
  });
  const esito = el.querySelector('#fc-esito');
  const righe = el.querySelector('#fc-righe');
  const altre = el.querySelector('#fc-altre');
  const guasto = (e, riprovabile = true) => {
    esito.textContent = e.message;
    esito.className = 'avviso avviso-attenzione segn-foto-guasto';
    esito.dataset.caso = e.caso || '';
    mettiComandoCaso(esito, e.caso);
    // «Riprova» riparte da dove si era arrivati: le righe già a video restano.
    if (riprovabile) {
      altre.textContent = 'Riprova a leggere le foto';
      altre.classList.remove('nascosto');
    }
  };
  if (!fotoServerDisponibile()) {
    guasto({ message: FRASI_FOTO.non_configurato, caso: 'non_configurato' }, false);
    return;
  }
  if (!commessa) return;
  const dove = { foto: 'cantiere', commessa };
  aggiornaRiunione();
  const perId = new Map();
  const apri = idClient => {
    // Dalla 0.66.6 si scorre fra le foto dell'elenco, quelle già lette (anche
    // dopo «Mostra altre»), nell'ordine in cui stanno; i video non si aprono.
    const fotoDellElenco = [...righe.querySelectorAll('.segn-foto-riga')]
      .map(r => perId.get(r.dataset.id))
      .filter(r => r && r.genere !== 'video');
    const posizione = fotoDellElenco.findIndex(r => r.idClient === idClient);
    // Una foto chiesta dall'indirizzo e fuori da quelle lette (più vecchia, o oltre la prima pagina) si apre da sola.
    const foto = posizione < 0 ? [{ dove, nome: idClient }]
      : fotoDellElenco.map(r => ({ dove, nome: r.idClient, didascalia: didascaliaFoto(r, commessa) }));
    // A servizio spento il visore è quello di sempre.
    if (puoSegnare()) apriConSegno(foto, Math.max(0, posizione), commessa);
    else apriVisore(foto, Math.max(0, posizione), commessa);
  };
  righe.addEventListener('click', evento => {
    const cella = evento.target.closest('button.segn-mini[data-nome]');
    if (cella) apri(cella.dataset.nome);
  });
  let mostrate = 0;
  const pagina = async () => {
    let letto;
    try {
      letto = await ultimeFotoCantiere(commessa, mostrate, mie ? io : '');
    } catch (e) {
      if (righe.isConnected) guasto(e);
      return;
    }
    if (!righe.isConnected) return;
    const { totale, giorni, troncato } = letto;
    letto.righe.forEach(r => perId.set(r.idClient, r));
    righe.insertAdjacentHTML('beforeend', letto.righe.map(r => rigaFotoCantiere(r, commessa)).join(''));
    mostrate += letto.righe.length;
    if (chiesta) {
      // Aperta, il parametro si toglie: chiusa la foto si resta nell'elenco.
      history.replaceState(history.state, '', indirizzoUltime(commessa, { mie }));
      apri(chiesta);
      chiesta = '';
    }
    esito.className = 'tenue';
    delete esito.dataset.caso;
    const di = mie ? ' tue' : '';
    // Oltre il massimo che il server legge il numero è «almeno», non un totale.
    esito.textContent = totale === 0
      ? `Nessuna foto${di} arrivata negli ultimi ${giorni} giorni per questo cantiere.`
      : `${troncato ? 'Almeno ' : ''}${totale} ${totale === 1 ? `foto${di} arrivata` : `foto${di} arrivate`} negli ultimi ${giorni} giorni, dalla più recente · ne vedi ${mostrate}.`;
    altre.classList.toggle('nascosto', mostrate >= totale);
    if (mostrate < totale) altre.textContent = `Mostra altre (${Math.min(FOTO_CANTIERE_PER_VOLTA, totale - mostrate)})`;
    // Le miniature una per una, tre alla volta, solo per le foto. Cambiando
    // cantiere o interruttore la pagina si ridisegna: le richieste che restano
    // non partono.
    const daFare = letto.righe.filter(r => r.genere !== 'video');
    await aGruppi(daFare, MINIATURE_INSIEME, async r => {
      if (!righe.isConnected) return;
      const m = await miniaturaOErrore(dove, r.idClient);
      const cella = [...righe.querySelectorAll('[data-attesa]')].find(c => c.dataset.attesa === r.idClient);
      if (cella) cella.outerHTML = cellaMiniatura({ ...m, nome: r.idClient });
    });
    // Le foto che mancano: un avviso solo sopra l'elenco (Designer, 09/12 11:00).
    avvisaFotoNonCaricate(righe, dove);
  };
  altre.addEventListener('click', () => { altre.classList.add('nascosto'); pagina(); });
  await pagina();
}
