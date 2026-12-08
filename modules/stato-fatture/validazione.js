// La validazione delle fatture nell'app (dalla 0.60.0, specifica del pannello
// di validazione, §3, fase 1).
//
// Tre viste, nel modulo Stato fatture:
//   - «Da validare» (`#/stato-fatture/da-validare`): le fatture girate. A chi
//     valida le sue; a Francesco tutte, con la persona;
//   - la scheda di una fattura (`#/stato-fatture/scheda`): testa, validazione
//     (Va bene / Da rivedere / Non va bene + nota), storico, fatture precedenti
//     dello stesso fornitore; per Francesco anche «Gira a…»;
//   - le schede «Ricerca | Da validare» in testa, per Francesco.
// Chi vede cosa lo decide il server (src/validazione.js): qui si mostra quello
// che arriva. La chiave della fattura aperta sta solo in memoria, non
// nell'indirizzo: contiene la partita IVA del fornitore, e la cronologia del
// browser non la deve tenere. Ricaricando la scheda si torna all'elenco.
//
// Niente copie (§2.2): le risposte vivono solo nella vista.
//
// Spazio per la 0.61.0: `#sf-righe-fattura`, vuoto e nascosto, fra la testa e
// la validazione (righe colorate col motivo, listino, contratto, SAL).
//
// La grafica è sui componenti di oggi (layout B da PC, schede e pulsanti della
// shell): il Designer la rivede (passaggio dell'08/12/2026 14:56).

export const ESITI = ['Va bene', 'Da rivedere', 'Non va bene'];
export const NOTA_MAX = 500;
const CLASSE_ESITO = { 'Va bene': 'sf-esito-va-bene', 'Da rivedere': 'sf-esito-da-rivedere', 'Non va bene': 'sf-esito-non-va-bene' };

// La chiave della fattura aperta (in memoria, vedi sopra).
let chiaveAperta = '';
export function apriScheda(chiave, naviga) {
  chiaveAperta = String(chiave || '');
  naviga('#/stato-fatture/scheda');
}

const oraIt = iso => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const giornoIt = iso => oraIt(iso).slice(0, 10);

const nuovoId = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, ch => (ch ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (ch / 4)))).toString(16)));

// Un errore a video: la frase del caso, senza codice; il codice tecnico resta
// nell'elemento (`data-caso`), per chi diagnostica (regola della 0.59.0).
function mostraErrore(c, dove, e) {
  c.avviso(dove, c.fraseCorta(e), c.tipoAvviso(e.caso));
  const p = dove && dove.querySelector('p');
  if (p) p.dataset.caso = [e.caso, e.stato ? `HTTP ${e.stato}` : '', e.campo ? `campo ${e.campo}` : ''].filter(Boolean).join(', ');
}

// La pillola dell'esito: parola sempre scritta, il colore nel bordo.
export function pillolaEsito(c, v) {
  if (!v) return '<span class="sf-esito sf-esito-da-fare">Da fare</span>';
  return `<span class="sf-esito ${CLASSE_ESITO[v.esito] || ''}">${c.scappaHtml(v.esito)}</span>`;
}

// Le schede in testa, per chi amministra (Ricerca | Da validare).
export function schede(attiva) {
  const voce = (dove, testo, chi) => `<a class="sf-scheda-voce${attiva === chi ? ' attiva' : ''}" href="${dove}"${attiva === chi ? ' aria-current="page"' : ''}>${testo}</a>`;
  return `<nav class="sf-schede" aria-label="Stato fatture">${voce('#/stato-fatture', 'Ricerca', 'ricerca')}${voce('#/stato-fatture/da-validare', 'Da validare', 'da-validare')}</nav>`;
}

// --- «Da validare» ---------------------------------------------------------------
export function vistaDaValidare(el, c, { amministra = false, conSchede = amministra } = {}) {
  el.classList.add('vista-larga', 'vista-scorre');
  let solo = 'da-fare';
  let righe = [];
  el.innerHTML = `
    <div class="sf-pc sf-validazione" id="sf-da-validare">
      ${conSchede ? schede('da-validare') : ''}
      <section class="scheda sf-pc-fascia">
        <h2 class="sf-titolo">Da validare</h2>
        <div class="sf-filtro-giro" role="group" aria-label="Quali fatture">
          <button type="button" class="sf-etichetta" data-solo="da-fare" aria-pressed="true">Da fare</button>
          <button type="button" class="sf-etichetta" data-solo="tutte" aria-pressed="false">Tutte</button>
        </div>
        <p class="tenue sf-pc-nota">${amministra ? 'Le fatture che hai girato, con l\'esito di chi le valida.' : 'Le fatture che Francesco ti ha girato. La tua validazione è un suggerimento per lui.'}</p>
      </section>
      <div id="sf-esito"><p class="tenue">Carico le fatture&hellip;</p></div>
      <p id="sf-conta" class="sf-conta"></p>
      <div id="sf-elenco"></div>
    </div>`;
  const pagina = el.querySelector('#sf-da-validare');
  const ancora = () => el.contains(pagina);

  function disegna() {
    const mostrate = solo === 'tutte' ? righe : righe.filter(r => !r.validazione);
    el.querySelector('#sf-conta').textContent = mostrate.length === 0
      ? (solo === 'tutte' ? 'Nessuna fattura girata.' : 'Nessuna fattura da validare.')
      : `${mostrate.length} ${mostrate.length === 1 ? 'fattura' : 'fatture'}`;
    const dove = el.querySelector('#sf-elenco');
    if (mostrate.length === 0) {
      dove.innerHTML = '';
      return;
    }
    const nome = r => (r.nellaLista ? c.scappaHtml(r.fornitore) : '<span class="tenue">Non più nella lista</span>');
    if (c.daPc()) {
      dove.innerHTML = `
        <section class="scheda sf-pc-tabella-scheda">
          <table class="sf-tabella" id="sf-tabella-giro">
            <thead><tr>
              ${amministra ? '<th scope="col" class="sf-col-th">A chi</th>' : ''}
              <th scope="col" class="sf-col-th">Fornitore</th><th scope="col" class="sf-col-th">Numero</th><th scope="col" class="sf-col-th">Data</th>
              <th scope="col" class="sf-col-th sf-col-totale">Importo</th><th scope="col" class="sf-col-th">Stato</th><th scope="col" class="sf-col-th">Girata il</th>
              <th scope="col" class="sf-col-th">Validazione</th><th scope="col" class="sf-col-azione" aria-label="Scheda"></th>
            </tr></thead>
            <tbody>${mostrate.map(r => `
              <tr class="sf-pc-riga">
                ${amministra ? `<td>${c.scappaHtml(r.persona)}</td>` : ''}
                <td class="sf-col-fornitore"><span class="sf-fornitore-testo">${nome(r)}</span></td>
                <td class="sf-col-numero">${c.scappaHtml(r.numero || '—')}</td>
                <td class="sf-col-data">${c.dataIt(r.data) || '—'}</td>
                <td class="sf-col-totale">${c.euro(r.totale)}</td>
                <td class="sf-col-stato">${r.stato ? `<span class="sf-stato ${c.classeStato(r.stato)}">${c.segnoStato(r.stato)}${c.scappaHtml(r.stato)}</span>` : '—'}</td>
                <td class="sf-col-data">${giornoIt(r.giratoIl) || '—'}</td>
                <td>${pillolaEsito(c, r.validazione)}</td>
                <td class="sf-col-azione">${r.nellaLista ? `<button type="button" class="btn btn-secondario sf-apri sf-apri-scheda" data-chiave="${c.scappaHtml(r.chiave)}">Apri</button>` : ''}</td>
              </tr>`).join('')}</tbody>
          </table>
        </section>`;
    } else {
      dove.innerHTML = mostrate.map(r => `
        <article class="sf-riga">
          <div class="sf-riga-testa"><strong class="sf-fornitore">${nome(r)}</strong><span class="sf-totale">${c.euro(r.totale)}</span></div>
          <div class="sf-riga-sotto">n. ${c.scappaHtml(r.numero || '—')}${r.data ? ` del ${c.dataIt(r.data)}` : ''}${amministra ? ` · a ${c.scappaHtml(r.persona)}` : ''}</div>
          <div class="sf-riga-sotto">Girata il ${giornoIt(r.giratoIl) || '—'} · ${pillolaEsito(c, r.validazione)}</div>
          ${r.nellaLista ? `<button type="button" class="btn btn-secondario btn-piccolo sf-apri sf-apri-scheda" data-chiave="${c.scappaHtml(r.chiave)}">Apri</button>` : ''}
        </article>`).join('');
    }
    for (const b of dove.querySelectorAll('.sf-apri-scheda')) b.addEventListener('click', () => apriScheda(b.dataset.chiave, c.naviga));
  }

  for (const b of el.querySelectorAll('[data-solo]')) {
    b.addEventListener('click', () => {
      solo = b.dataset.solo;
      for (const x of el.querySelectorAll('[data-solo]')) x.setAttribute('aria-pressed', String(x === b));
      disegna();
    });
  }

  (async () => {
    try {
      const r = await c.chiama('da-validare');
      if (!ancora()) return;
      righe = r.righe || [];
      c.avviso(el.querySelector('#sf-esito'), r.oltre ? `Mostro le ${righe.length} girate più recenti; ce ne sono altre ${r.oltre}.` : '', 'tenue');
      disegna();
    } catch (e) {
      if (!ancora()) return;
      mostraErrore(c, el.querySelector('#sf-esito'), e);
    }
  })();
}

// --- La scheda della fattura -----------------------------------------------------
export function vistaScheda(el, c, { amministra = false, persona = '' } = {}) {
  el.classList.add('vista-larga', 'vista-scorre');
  const chiave = chiaveAperta;
  if (!chiave) {
    c.naviga(amministra ? '#/stato-fatture' : '#/stato-fatture/da-validare', true);
    return;
  }
  el.innerHTML = `
    <div class="sf-pc sf-validazione" id="sf-scheda-fattura">
      <div><button type="button" class="btn btn-secondario sf-indietro" id="sf-indietro">&lsaquo; Indietro</button></div>
      <div id="sf-esito"><p class="tenue">Carico la fattura&hellip;</p></div>
      <div id="sf-scheda-corpo"></div>
    </div>`;
  el.querySelector('#sf-indietro').addEventListener('click', () => {
    if (history.length > 1) history.back();
    else c.naviga(amministra ? '#/stato-fatture' : '#/stato-fatture/da-validare');
  });
  const pagina = el.querySelector('#sf-scheda-fattura');
  const ancora = () => el.contains(pagina);

  function disegna(s) {
    const f = s.fattura;
    const copia = c.copiaApribile(f.fattura);
    const precedenti = s.precedenti || [];
    el.querySelector('#sf-scheda-corpo').innerHTML = `
      <section class="scheda sf-scheda-testa" aria-labelledby="sf-scheda-fornitore">
        <h2 id="sf-scheda-fornitore">${c.scappaHtml(f.fornitore)}</h2>
        <p class="sf-scheda-dati">n. ${c.scappaHtml(f.numero || '—')}${f.data ? ` del ${c.dataIt(f.data)}` : ''} · ${c.scappaHtml(f.commesse || f.commessa || 'senza cantiere')}</p>
        <p class="sf-scheda-importo">${c.euro(f.totale)} ${f.stato ? `<span class="sf-stato ${c.classeStato(f.stato)}">${c.segnoStato(f.stato)}${c.scappaHtml(f.stato)}</span>` : ''}</p>
        ${copia ? `<a class="btn btn-secondario sf-apri" href="${c.scappaHtml(copia)}" target="_blank" rel="noopener noreferrer">Apri la fattura</a>` : '<p class="tenue">Copia leggibile non disponibile.</p>'}
      </section>
      <section class="scheda nascosto" id="sf-righe-fattura" aria-hidden="true"></section>
      ${amministra ? `
      <section class="scheda" id="sf-girate" aria-labelledby="sf-girate-titolo">
        <h3 id="sf-girate-titolo">Girata a</h3>
        ${(s.girate || []).length === 0 ? '<p class="tenue">Non è girata a nessuno.</p>' : `<ul class="sf-elenco-semplice">${s.girate.map(g => `<li><strong>${c.scappaHtml(g.persona)}</strong> il ${giornoIt(g.giratoIl)} · ${pillolaEsito(c, g.validazione)}${g.validazione && g.validazione.nota ? `<span class="sf-nota-riga">${c.scappaHtml(g.validazione.nota)}</span>` : ''}</li>`).join('')}</ul>`}
        ${c.daPc() ? `<form id="sf-gira" class="sf-modulo-riga">
          <div class="campo"><label for="sf-gira-persona">Gira a</label><select id="sf-gira-persona" disabled><option value="">Carico le persone&hellip;</option></select></div>
          <div class="campo"><label for="sf-gira-nota">Nota per chi valida (facoltativa)</label><textarea id="sf-gira-nota" rows="2" maxlength="${NOTA_MAX}"></textarea></div>
          <button class="btn btn-primario" id="sf-gira-invia" type="submit" disabled>Gira</button>
          <div id="sf-gira-esito" aria-live="polite"></div>
        </form>` : '<p class="tenue">Le fatture si girano dal PC.</p>'}
      </section>` : (s.girate || []).map(g => (g.notaGiro ? `<section class="scheda"><h3>Nota di ${c.scappaHtml(g.giratoDa)}</h3><p>${c.scappaHtml(g.notaGiro)}</p></section>` : '')).join('')}
      ${persona ? `
      <section class="scheda" id="sf-valida-scheda" aria-labelledby="sf-valida-titolo">
        <h3 id="sf-valida-titolo">La tua validazione</h3>
        <form id="sf-valida">
          <fieldset class="sf-esiti">
            <legend class="nascosto">Esito</legend>
            ${ESITI.map((e, i) => `<label class="sf-esito-scelta ${CLASSE_ESITO[e]}"><input type="radio" name="sf-esito" value="${e}" id="sf-esito-${i}"><span>${e}</span></label>`).join('')}
          </fieldset>
          <div class="campo"><label for="sf-valida-nota">Nota (facoltativa)</label><textarea id="sf-valida-nota" rows="3" maxlength="${NOTA_MAX}"></textarea><p class="tenue sf-conta-nota" id="sf-conta-nota">0 / ${NOTA_MAX}</p></div>
          <button class="btn btn-primario" id="sf-valida-invia" type="submit">Valida</button>
          <div id="sf-valida-esito" aria-live="polite"></div>
        </form>
        <p class="tenue">La validazione è un suggerimento per Francesco: non cambia lo stato della fattura. Conta l'ultima.</p>
      </section>` : ''}
      <section class="scheda" id="sf-storico" aria-labelledby="sf-storico-titolo">
        <h3 id="sf-storico-titolo">${amministra ? 'Validazioni' : 'Le tue validazioni'}</h3>
        ${(s.storico || []).length === 0 ? '<p class="tenue">Nessuna validazione.</p>' : `<ul class="sf-elenco-semplice">${s.storico.map(v => `<li>${pillolaEsito(c, v)} ${amministra ? `<strong>${c.scappaHtml(v.persona)}</strong> ` : ''}il ${oraIt(v.quando)}${v.nota ? `<span class="sf-nota-riga">${c.scappaHtml(v.nota)}</span>` : ''}</li>`).join('')}</ul>`}
      </section>
      <section class="scheda" id="sf-precedenti" aria-labelledby="sf-precedenti-titolo">
        <h3 id="sf-precedenti-titolo">Fatture precedenti dello stesso fornitore</h3>
        <p class="tenue">${precedenti.length === 0 ? 'Nessuna nella lista.' : `${precedenti.length === 1 ? '1 fattura' : `${precedenti.length} fatture`}, dalla più recente.`} La lista copre gli ultimi due anni e le fatture aperte.</p>
        ${precedenti.length ? `<ul class="sf-elenco-semplice sf-precedenti">${precedenti.map(p => {
    const link = c.copiaApribile(p.fattura);
    return `<li><span class="sf-prec-dati">n. ${c.scappaHtml(p.numero || '—')}${p.data ? ` del ${c.dataIt(p.data)}` : ''} · <strong>${c.euro(p.totale)}</strong> ${p.stato ? `<span class="sf-stato ${c.classeStato(p.stato)}">${c.segnoStato(p.stato)}${c.scappaHtml(p.stato)}</span>` : ''}</span>${link ? `<a class="btn btn-secondario sf-apri" href="${c.scappaHtml(link)}" target="_blank" rel="noopener noreferrer">Apri</a>` : ''}</li>`;
  }).join('')}</ul>` : ''}
      </section>`;
    if (persona) collegaValida(s);
    // «Gira a…» solo da PC (Designer, 08/12/2026 15:1x: «V3 resta solo da PC»).
    if (amministra && el.querySelector('#sf-gira')) collegaGira();
  }

  // Lo stesso idEvento finché la richiesta non riesce: un secondo clic dopo un
  // errore di rete non scrive una riga in più (il server la riconosce).
  function collegaValida() {
    const modulo = el.querySelector('#sf-valida');
    const nota = el.querySelector('#sf-valida-nota');
    let idEvento = nuovoId();
    const nuovo = () => { idEvento = nuovoId(); };
    modulo.addEventListener('change', nuovo);
    nota.addEventListener('input', () => {
      el.querySelector('#sf-conta-nota').textContent = `${nota.value.length} / ${NOTA_MAX}`;
      nuovo();
    });
    modulo.addEventListener('submit', async evento => {
      evento.preventDefault();
      const esitoEl = el.querySelector('#sf-valida-esito');
      const scelta = modulo.querySelector('input[name="sf-esito"]:checked');
      if (!scelta) {
        c.avviso(esitoEl, c.FRASI.esito_mancante, 'attenzione');
        return;
      }
      const pulsante = el.querySelector('#sf-valida-invia');
      pulsante.disabled = true;
      c.avviso(esitoEl, '');
      try {
        await c.chiama('valida', { chiave, esito: scelta.value, nota: nota.value.trim(), idEvento });
        if (!ancora()) return;
        nuovo();
        await carica('Validazione salvata. Conta l\'ultima.');
      } catch (e) {
        if (!ancora()) return;
        mostraErrore(c, esitoEl, e);
      } finally {
        if (pulsante.isConnected) pulsante.disabled = false;
      }
    });
  }

  function collegaGira() {
    const scelta = el.querySelector('#sf-gira-persona');
    const nota = el.querySelector('#sf-gira-nota');
    const pulsante = el.querySelector('#sf-gira-invia');
    let idEvento = nuovoId();
    const nuovo = () => { idEvento = nuovoId(); };
    scelta.addEventListener('change', nuovo);
    nota.addEventListener('input', nuovo);
    c.chiama('validatori').then(r => {
      if (!ancora()) return;
      const persone = r.persone || [];
      scelta.innerHTML = persone.length === 0 ? '<option value="">Nessuno ha la validazione accesa</option>'
        : `<option value="">Scegli la persona</option>${persone.map(p => `<option value="${c.scappaHtml(p.id)}">${c.scappaHtml(p.firma)}</option>`).join('')}`;
      scelta.disabled = persone.length === 0;
      pulsante.disabled = persone.length === 0;
    }).catch(e => {
      if (!ancora()) return;
      scelta.innerHTML = '<option value="">Elenco non disponibile</option>';
      mostraErrore(c, el.querySelector('#sf-gira-esito'), e);
    });
    el.querySelector('#sf-gira').addEventListener('submit', async evento => {
      evento.preventDefault();
      const esitoEl = el.querySelector('#sf-gira-esito');
      if (!scelta.value) {
        c.avviso(esitoEl, 'Scegli a chi girarla.', 'attenzione');
        return;
      }
      pulsante.disabled = true;
      c.avviso(esitoEl, '');
      try {
        const r = await c.chiama('gira', { chiave, persona: scelta.value, nota: nota.value.trim(), idEvento });
        if (!ancora()) return;
        nuovo();
        await carica(`Girata a ${r.persona}.`);
      } catch (e) {
        if (!ancora()) return;
        mostraErrore(c, esitoEl, e);
      } finally {
        if (pulsante.isConnected) pulsante.disabled = false;
      }
    });
  }

  async function carica(fatto = '') {
    try {
      const s = await c.chiama('scheda', { chiave });
      if (!ancora()) return;
      c.avviso(el.querySelector('#sf-esito'), fatto, 'info');
      disegna(s);
    } catch (e) {
      if (!ancora()) return;
      mostraErrore(c, el.querySelector('#sf-esito'), e);
    }
  }
  carica();
}
