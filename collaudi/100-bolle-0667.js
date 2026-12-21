// Collaudo 100 — Bolle, 0.66.7: tre pezzi, alle due larghezze (390 e 1536).
//
// 1. Frecce nel visore delle Bolle inviate, SOLO DA PC. Decisione di Francesco
//    del 15/12/2026 21:57: «Si solo da PC per le frecce». Sostituisce, da PC,
//    quella del 27/10/2026 (0.41.1, niente frecce); al telefono il 27/10 resta:
//    si scorre col dito e le frecce non si vedono. Le frecce sono quelle del
//    visore unico della 0.66.6 (core/foto-vista.css): tonde, 56 px, ai lati,
//    spente ai capi; la soglia è quella di core/schermo.js (1024 px).
// 2. Percorso 4, proposta 4A (Designer, 15/12/2026): con 2 o più foto la
//    domanda «Queste 2 foto sono:» sta SOPRA le miniature, subito sotto
//    «Scegli dalla galleria»; «Invia» resta spento finché non si sceglie, e
//    nella barra la cosa si dice subito. Prima: Invia verde e la frase solo
//    dopo il tocco.
// 2bis. 4A anche in Bolle («Sì, tutte le A», Francesco, 15/12/2026): ciò che
//    manca si dice in una volta, con la forma di Foto («Per inviare manca:
//    cantiere.», «Per inviare mancano: cantiere, una bolla o 2 bolle.»), e il
//    motivo si tocca per andare al primo campo che manca (fuoco e a vista).
//    Sostituisce «Scegli il cantiere per inviare.», il cui tocco non faceva
//    niente, e «Scegli prima: una bolla o 2 bolle diverse.» da sola.
//    PREVISIONE sul codice di prima: per larghezza falliscono le 3 frasi e i
//    3 fuochi (il tocco non fa niente); i 3 «si vede» falliscono dove la
//    pagina scorre (al telefono), da PC possono passare già.
// 3. Percorso 3, proposta 3A: nel riquadro «Oggi» la prima riga è «📦 Bolle
//    arrivate in ufficio ›», riga-vai come «Bolle inviate ›», solo per chi ha
//    il Magazzino (dispositivo registrato, modulo acceso); porta a
//    #/magazzino/<cantiere>/bolle del cantiere scelto, o a #/magazzino.
// 4. Ritocchi del Designer sulle schermate (ritorno del 16/12/2026 01:48,
//    «Da correggere prima del rilascio», confermati dal Responsabile App):
//    4a (punto 2) «Invia 1 bolla» non va mai a capo, a 360 e a 390, né con
//       Invia spento (barra 2fr 1fr) né acceso: si restringe «Fotografa»;
//    4b (punto 6) il cantiere che manca tiene il bordo app-attesa anche col
//       fuoco; il fuoco è un anello staccato di 2 px (outline 2px, offset 2px,
//       colore app-bordo-azione, il fuoco dell'app in core/guscio.css);
//    4c (scelta da confermare 2) la parola della risposta alla domanda è
//       «quante bolle sono»: «Per inviare mancano: cantiere, quante bolle
//       sono.» e «Per inviare manca: quante bolle sono.». Sostituisce «una
//       bolla o 2 bolle» (0.66.7 prima delle schermate).
//    PREVISIONE sul codice di 79f873c: 4a falliscono le due righe con Invia
//    spento (a 390 «Invia 1 bolla» va su due righe, a 360 anche); con Invia
//    acceso passano già. 4b fallisce il bordo col fuoco e l'anello, alle due
//    larghezze. 4c falliscono le 2 frasi per larghezza del blocco 2.
//
// PREVISIONE, scritta prima di girarlo sul codice della 0.66.6 (fa1ff6e):
//   1 a 1536 le frecce non esistono (decisione del 27/10): falliscono tutti i
//     controlli sulle frecce da PC; a 390 «non si vedono» passa già;
//   2 la domanda sta sotto le miniature, Invia è acceso con cantiere scelto e
//     la barra è vuota: falliscono posizione, Invia spento e frase, alle due
//     larghezze;
//   3 la riga non c'è: falliscono i controlli col Magazzino; passano già quelli
//     «non c'è» senza Magazzino e su un dispositivo non registrato.
// DATI INVENTATI: lo storico è scritto direttamente nel database del telefono.
const { nuovoTelefono, configura, materiale } = require('./aiuto');
const { statoRegistrato } = require('./persona-registrata');

const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
// 4A in Bolle (Francesco, 15/12/2026): la forma di Foto (`fraseMancanti`),
// coi campi nell'ordine della pagina: cantiere, foto, risposta alla domanda.
const MANCA_CANTIERE = 'Per inviare manca: cantiere.';
// La parola della risposta (Designer, 16/12/2026, scelta 2): «quante bolle
// sono», al posto di «una bolla o 2 bolle».
const MANCANO_TUTTI = 'Per inviare mancano: cantiere, quante bolle sono.';
const MANCA_RISPOSTA = 'Per inviare manca: quante bolle sono.';
const RIGA_MAGAZZINO = 'Bolle arrivate in ufficio';

// Tre bolle di dicembre, dalla più recente, con la sola miniatura.
const RIGHE = [
  { id: '01', giorno: '2026-12-12', ora: '10:30', commessa: 'MNG', progressivo: 203 },
  { id: '02', giorno: '2026-12-11', ora: '09:15', commessa: 'MAR', progressivo: 202 },
  { id: '03', giorno: '2026-12-10', ora: '08:00', commessa: 'MNG', progressivo: 201 },
];
const idClient = id => `00000000-0000-4000-8000-0000000100${id}`;

async function semina(pagina, b64) {
  await pagina.evaluate(async ({ righe, b64 }) => {
    const blob = new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/jpeg' });
    const db = await new Promise((ok, ko) => { const r = indexedDB.open('llitalia-bolle'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const metti = (store, valore) => new Promise((ok, ko) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(valore);
      tx.oncomplete = ok;
      tx.onerror = () => ko(tx.error);
    });
    for (const r of righe) {
      const dataInvio = `${r.giorno}T${r.ora}:00+01:00`;
      const inviatoIl = Date.parse(dataInvio);
      await metti('storico', {
        idClient: r.idClient, commessa: r.commessa, fase: '', operatore: 'Operaio Uno', dataInvio, inviatoIl,
        impronta: '', progressivo: r.progressivo, idBolla: r.idClient, pagina: 1, pagine: 1,
      });
      await metti('miniature', { idClient: r.idClient, blob, inviatoIl });
    }
    db.close();
  }, { righe: RIGHE.map(r => ({ ...r, idClient: idClient(r.id) })), b64 });
}

// Bordo e anello del fuoco di un campo, coi gettoni risolti dalla pagina
// (i colori non si scrivono qui).
const fuocoStaccato = (pagina, selettore) => pagina.$eval(selettore, e => {
  const gettone = nome => {
    const c = document.createElement('span');
    c.style.color = `var(${nome})`;
    document.body.append(c);
    const v = getComputedStyle(c).color;
    c.remove();
    return v;
  };
  const s = getComputedStyle(e);
  return {
    fuoco: document.activeElement === e, bordo: s.borderTopColor, attesa: gettone('--app-attesa'),
    stile: s.outlineStyle, spessore: s.outlineWidth, offset: s.outlineOffset, colore: s.outlineColor, azione: gettone('--app-bordo-azione'),
  };
}).catch(() => ({}));

// Il testo di un pulsante sta su una riga sola? Righe del testo (rettangoli
// del Range), altezza del testo contro la sua interlinea, e niente che sbordi.
const righeDelTesto = (pagina, selettore) => pagina.$eval(selettore, e => {
  const r = document.createRange();
  r.selectNodeContents(e);
  const righe = new Set([...r.getClientRects()].filter(x => x.width > 0).map(x => Math.round(x.top))).size;
  const s = getComputedStyle(e);
  const interlinea = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.2;
  return {
    testo: e.textContent.trim(), righe, altoTesto: Math.round(r.getBoundingClientRect().height), interlinea: Math.round(interlinea),
    sborda: e.scrollWidth > e.clientWidth + 1, largo: Math.round(e.getBoundingClientRect().width),
  };
}).catch(() => null);

module.exports = {
  nome: 'Bolle 0.66.7: frecce da PC nel visore, domanda sopra le miniature, riga «Bolle arrivate in ufficio»',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const b64 = require('fs').readFileSync(materiale('bolla.jpg')).toString('base64');
    const tuttiErrori = [];

    for (const [nomeForma, forma] of [['1536', PC], ['390', TELEFONO]]) {
      const daPc = nomeForma === '1536';

      // ============================================ 1. frecce nel visore
      {
        const { contesto, pagina, errori } = await nuovoTelefono(browser, forma);
        await configura(pagina, app.indirizzo, {
          bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
        });
        await pagina.goto(app.indirizzo + '/index.html#/bolle');
        await pagina.waitForSelector('#bolle-contatori');
        await semina(pagina, b64);
        await pagina.evaluate(() => { location.hash = '#/bolle/storico'; });
        await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-riga[data-id]').length === 3, 'elenco di dicembre', 15000);

        registro.titolo(`${nomeForma} px · Bolle inviate: frecce nel visore ${daPc ? 'presenti e funzionanti' : 'assenti (si scorre col dito)'}`);
        const posizione = () => pagina.$eval('.bolle-visore-posizione', e => e.textContent.trim()).catch(() => '');
        const attendiPosizione = p => aiuto.attendi(pagina, atteso => {
          const e = document.querySelector('.bolle-visore-posizione');
          return e && e.textContent.trim() === atteso
            && !/Apertura/.test(document.querySelector('#visore-contenuto').textContent);
        }, `posizione ${p}`, 10000, p).catch(() => false);
        // Le frecce come le vede chi guarda: per testo dell'etichetta, non per id.
        const frecce = () => pagina.$$eval('#visore button[aria-label="Bolla precedente"], #visore button[aria-label="Bolla successiva"]',
          l => l.map(e => {
            const r = e.getBoundingClientRect();
            const cs = getComputedStyle(e);
            return { etichetta: e.getAttribute('aria-label'), vista: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0,
              w: Math.round(r.width), h: Math.round(r.height), spenta: e.disabled };
          }));

        await pagina.click(`.bolle-riga[data-id="${idClient('01')}"]`);
        await attendiPosizione('1 di 3');
        const f1 = await frecce();
        const viste = f1.filter(f => f.vista);
        if (daPc) {
          registro.controlla('a 1536 due frecce visibili, «Bolla precedente» e «Bolla successiva», almeno 44 × 44',
            viste.length === 2 && viste.every(f => f.w >= 44 && f.h >= 44), JSON.stringify(f1));
          registro.controlla('alla prima bolla «precedente» è spenta, «successiva» no',
            f1.length === 2 && f1[0].spenta === true && f1[1].spenta === false, JSON.stringify(f1));
          await pagina.click('#visore button[aria-label="Bolla successiva"]').catch(() => {});
          registro.controlla('clic su › : «2 di 3»', await attendiPosizione('2 di 3'), await posizione());
          await pagina.click('#visore button[aria-label="Bolla successiva"]').catch(() => {});
          await attendiPosizione('3 di 3');
          const f3 = await frecce();
          registro.controlla('clic su › ancora: «3 di 3», «successiva» spenta (ai capi ci si ferma)',
            (await posizione()) === '3 di 3' && f3.length === 2 && f3[1].spenta === true && f3[0].spenta === false, `${await posizione()} · ${JSON.stringify(f3)}`);
          await pagina.click('#visore button[aria-label="Bolla precedente"]').catch(() => {});
          registro.controlla('clic su ‹ : «2 di 3»', await attendiPosizione('2 di 3'), await posizione());
          // Le frecce non coprono la foto: stanno ai lati, fuori dal contenuto.
          const copre = await pagina.evaluate(() => {
            const img = document.querySelector('#visore-contenuto img');
            if (!img) return 'nessuna immagine';
            const a = img.getBoundingClientRect();
            return [...document.querySelectorAll('#visore button[aria-label^="Bolla "]')].some(b => {
              const r = b.getBoundingClientRect();
              return r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top;
            });
          });
          registro.controlla('le frecce non coprono la foto della bolla', copre === false, String(copre));
        } else {
          registro.controlla('a 390 nessuna freccia a schermo si vede', viste.length === 0, JSON.stringify(f1));
          // Il dito continua a funzionare.
          await pagina.evaluate(() => {
            const visore = document.querySelector('#visore');
            const t = (x, y) => new Touch({ identifier: 1, target: visore, clientX: x, clientY: y });
            const a = t(300, 400); const m = t(210, 405); const b = t(120, 410);
            visore.dispatchEvent(new TouchEvent('touchstart', { touches: [a], targetTouches: [a], changedTouches: [a], bubbles: true }));
            visore.dispatchEvent(new TouchEvent('touchmove', { touches: [m], targetTouches: [m], changedTouches: [m], bubbles: true }));
            visore.dispatchEvent(new TouchEvent('touchmove', { touches: [b], targetTouches: [b], changedTouches: [b], bubbles: true }));
            visore.dispatchEvent(new TouchEvent('touchend', { touches: [], targetTouches: [], changedTouches: [b], bubbles: true }));
          });
          registro.controlla('a 390 il dito verso sinistra porta a «2 di 3»', await attendiPosizione('2 di 3'), await posizione());
        }
        await pagina.click('#chiudi-visore');
        tuttiErrori.push(...errori);
        await contesto.close();
      }

      // ============================================ 2. domanda sopra le miniature
      {
        const { contesto, pagina, errori } = await nuovoTelefono(browser, forma);
        await configura(pagina, app.indirizzo, {
          bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
        });
        await pagina.goto(app.indirizzo + '/index.html#/bolle');
        await pagina.waitForSelector('#cantiere');
        const barra = () => pagina.$eval('#avviso-cantiere', e => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
        const attendiBarra = testo => aiuto.attendi(pagina,
          t => document.querySelector('#avviso-cantiere').textContent.replace(/\s+/g, ' ').trim() === t,
          `barra «${testo}»`, 10000, testo).catch(() => false);
        // Il fuoco come lo legge il collaudo: l'id, o la risposta della domanda.
        const attivo = () => pagina.evaluate(() => {
          const e = document.activeElement || {};
          return e.id || (e.dataset && e.dataset.scelta ? `scelta:${e.dataset.scelta}` : '');
        });
        const inVista = selettore => pagina.$eval(selettore, e => {
          const r = e.getBoundingClientRect();
          const barraComandi = document.querySelector('.barra-comandi');
          const fondo = barraComandi ? barraComandi.getBoundingClientRect().top : innerHeight;
          return r.top >= 0 && r.bottom <= fondo;
        }).catch(() => false);
        const toccaMotivo = async () => {
          // Si parte dal fondo, così il salto deve davvero portare il campo a vista.
          await pagina.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          await pagina.click('#avviso-cantiere [data-va]', { timeout: 3000 }).catch(() => {});
          await new Promise(r => setTimeout(r, 400));
        };

        // 4A (Francesco, 15/12/2026, «Sì, tutte le A»): ciò che manca si dice in
        // una volta, con le parole e la forma di Foto (`fraseMancanti`), e il
        // motivo si tocca per andare al primo campo che manca. Sostituisce
        // «Scegli il cantiere per inviare.» (tocco senza effetto) e, con due
        // foto, «Scegli prima: una bolla o 2 bolle diverse.» da sola.
        registro.titolo(`${nomeForma} px · Una foto senza cantiere: «${MANCA_CANTIERE}», e il tocco porta al cantiere`);
        await pagina.setInputFiles('#input-galleria', [materiale('bolla.jpg')]);
        await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-anteprima').length === 1, 'una anteprima', 60000);
        await attendiBarra(MANCA_CANTIERE);
        registro.controlla(`una foto, nessun cantiere: la barra dice «${MANCA_CANTIERE}»`, (await barra()) === MANCA_CANTIERE, await barra());
        registro.controlla('e Invia è spento', await pagina.$eval('#invia', e => e.disabled));
        await toccaMotivo();
        registro.controlla('toccando il motivo il cantiere ha il fuoco', (await attivo()) === 'cantiere', await attivo());
        registro.controlla('e il cantiere si vede, sopra la barra', await inVista('#cantiere'));
        // 4b (Designer, 16/12/2026, punto 6): col fuoco il bordo «manca» resta e il
        // fuoco è un anello staccato di 2 px nel colore del fuoco dell'app.
        const fuoco = await fuocoStaccato(pagina, '#cantiere');
        registro.controlla('col fuoco il cantiere tiene il bordo app-attesa', fuoco.bordo === fuoco.attesa, JSON.stringify(fuoco));
        registro.controlla('e il fuoco è un anello staccato: outline 2px app-bordo-azione, offset 2px',
          fuoco.stile === 'solid' && fuoco.spessore === '2px' && fuoco.offset === '2px' && fuoco.colore === fuoco.azione, JSON.stringify(fuoco));

        registro.titolo(`${nomeForma} px · Due foto: la domanda sopra le miniature, Invia spento con la frase`);
        await pagina.setInputFiles('#input-galleria', [materiale('bolla2.jpg')]);
        await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-anteprima').length === 2, 'due anteprime', 60000);
        const pos = await pagina.evaluate(() => {
          const r = s => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; };
          const galleria = r('label[for="input-galleria"]');
          const domanda = r('#scelta-domanda');
          const mini = r('.bolle-anteprima');
          return galleria && domanda && mini
            ? { galleriaFondo: Math.round(galleria.bottom), domanda: Math.round(domanda.top), miniature: Math.round(mini.top) } : null;
        });
        registro.dice('posizioni (px dall\'alto)', pos);
        registro.controlla('«Queste 2 foto sono:» sta sopra le miniature e sotto «Scegli dalla galleria»',
          pos && pos.domanda > pos.galleriaFondo && pos.domanda < pos.miniature, JSON.stringify(pos));
        registro.controlla('«Queste 2 foto sono:» con «Una bolla, 2 pagine» e «2 bolle diverse»',
          /Queste 2 foto sono:\s*Una bolla, 2 pagine\s*2 bolle diverse/.test(await pagina.$eval('#scelta-bolle', e => e.textContent)));
        await attendiBarra(MANCANO_TUTTI);
        registro.controlla(`due foto, né cantiere né risposta: una frase sola coi due, «${MANCANO_TUTTI}»`,
          (await barra()) === MANCANO_TUTTI, await barra());
        registro.controlla('e Invia è spento', await pagina.$eval('#invia', e => e.disabled));
        await toccaMotivo();
        registro.controlla('toccando il motivo si va al primo che manca, il cantiere', (await attivo()) === 'cantiere', await attivo());
        registro.controlla('e il cantiere si vede, sopra la barra', await inVista('#cantiere'));
        // Il riquadro di composizione vuoto non lascia una striscia sopra la domanda (schermate del 16/12/2026).
        const striscia = await pagina.$eval('#stato-bolla', e => ({ testo: e.textContent.trim(), alto: Math.round(e.getBoundingClientRect().height) })).catch(() => null);
        registro.controlla('con due foto il riquadro di composizione vuoto non si vede', Boolean(striscia) && striscia.testo === '' && striscia.alto === 0, JSON.stringify(striscia));
        await pagina.selectOption('#cantiere', 'MAR');
        await attendiBarra(MANCA_RISPOSTA);
        const spento = await pagina.$eval('#invia', e => e.disabled);
        registro.controlla(`cantiere scelto, nessuna risposta: Invia spento e nella barra «${MANCA_RISPOSTA}»`,
          spento === true && (await barra()) === MANCA_RISPOSTA, `Invia ${spento ? 'spento' : 'acceso'} · «${await barra()}»`);
        await toccaMotivo();
        registro.controlla('toccando il motivo il fuoco va alla domanda, su «Una bolla, 2 pagine»', (await attivo()) === 'scelta:una', await attivo());
        registro.controlla('e la domanda si vede, sopra la barra', await inVista('#scelta-bolle'));
        await pagina.click('[data-scelta="una"]');
        const dopo = await aiuto.attendi(pagina, () => {
          const e = document.querySelector('#invia');
          return !e.disabled && /pagine/.test(e.textContent) ? e.textContent.trim() : false;
        }, 'Invia acceso dopo la scelta', 10000).catch(() => '');
        registro.controlla('risposto e scelto: Invia acceso «Invia 1 bolla di 2 pagine» e nessuna frase nella barra',
          dopo === 'Invia 1 bolla di 2 pagine' && (await barra()) === '', `«${dopo}» · «${await barra()}»`);
        tuttiErrori.push(...errori);
        await contesto.close();
      }

      // ============================================ 3. riga «Bolle arrivate in ufficio»
      for (const caso of ['non registrato', 'senza Magazzino', 'con Magazzino']) {
        const { contesto, pagina, errori } = await nuovoTelefono(browser, forma);
        await configura(pagina, app.indirizzo, {
          bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
        });
        if (caso !== 'non registrato') {
          await statoRegistrato(pagina, 'Operaio Uno', { moduli: caso === 'con Magazzino' ? ['bolle', 'magazzino'] : ['bolle'] });
        }
        await pagina.goto(app.indirizzo + '/index.html#/bolle');
        await pagina.waitForSelector('#sezione-coda .oggi-righe');
        await aiuto.attendi(pagina, () => document.querySelector('#bolle-contatori').textContent.length > 0, 'riquadro Oggi disegnato', 10000);
        registro.titolo(`${nomeForma} px · Riquadro «Oggi», ${caso}`);
        // Dalla 0.73.0 (n. 71) la riga del Magazzino è la prima cosa della pagina, fuori da «Oggi»: la prima della lista.
        const righe = () => pagina.$$eval('.bolle-vai-magazzino, #sezione-coda .oggi-righe a', l => l.map(e => ({
          testo: e.textContent.replace(/\s+/g, ' ').trim(), href: e.getAttribute('href'), classe: e.className,
          segno: (e.querySelector('.riga-vai-segno') || {}).textContent || '',
          dopo: getComputedStyle(e, '::after').content,
          vista: getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height > 0,
        })));
        const r0 = await righe();
        registro.dice('righe', r0.map(r => `${r.segno} ${r.testo} → ${r.href}`).join(' | '));
        const magazzino = r0.filter(r => r.testo.includes(RIGA_MAGAZZINO) && r.vista);
        const inviate = r0.findIndex(r => r.testo.includes('Bolle inviate'));
        if (caso !== 'con Magazzino') {
          registro.controlla(`${caso}: la riga «${RIGA_MAGAZZINO}» non c'è, «Bolle inviate» sì`, magazzino.length === 0 && inviate >= 0,
            r0.map(r => r.testo).join(' | '));
        } else {
          const prima = r0[0] || {};
          registro.controlla(`con Magazzino: la prima riga è «📦 ${RIGA_MAGAZZINO} ›», riga-vai come «Bolle inviate»`,
            prima.testo === `📦${RIGA_MAGAZZINO}` || (prima.testo === `📦 ${RIGA_MAGAZZINO}`)
              ? prima.segno === '📦' && /\briga-vai\b/.test(prima.classe) && prima.dopo === '"›"' && inviate === 1 && prima.vista
              : false, JSON.stringify(prima));
          registro.controlla('senza cantiere scelto porta a #/magazzino', prima.href === '#/magazzino', prima.href);
          await pagina.selectOption('#cantiere', 'MAR');
          const href = await aiuto.attendi(pagina, () => {
            const a = document.querySelector('.bolle-vai-magazzino');
            return a && a.getAttribute('href') !== '#/magazzino' ? a.getAttribute('href') : false;
          }, 'indirizzo col cantiere', 5000).catch(() => '');
          registro.controlla('scelto MAR porta a #/magazzino/MAR/bolle', href === '#/magazzino/MAR/bolle', href);
          const primaDelTocco = errori.length;
          await pagina.click('.bolle-vai-magazzino').catch(() => {});
          const arrivo = await aiuto.attendi(pagina, () => (location.hash.startsWith('#/magazzino/MAR/bolle') ? location.hash : false),
            'arrivo nel Magazzino', 5000).catch(() => '');
          registro.controlla('il tocco apre le Bolle del Magazzino di MAR', arrivo === '#/magazzino/MAR/bolle', arrivo);
          // Il Magazzino, senza server, può lamentarsi in console: non è di Bolle.
          errori.splice(primaDelTocco);
        }
        tuttiErrori.push(...errori);
        await contesto.close();
      }
    }

    // ============================================ 4a. «Invia 1 bolla» su una riga
    // Designer, 16/12/2026, punto 2 (BolleCampoMancante390): il testo di Invia
    // non va a capo; si restringe «Fotografa». Con Invia spento la barra è 2fr 1fr.
    for (const larghezza of [360, 390]) {
      const { contesto, pagina, errori } = await nuovoTelefono(browser, { ...TELEFONO, viewport: { width: larghezza, height: 800 } });
      await configura(pagina, app.indirizzo, {
        bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
      });
      await pagina.goto(app.indirizzo + '/index.html#/bolle');
      await pagina.waitForSelector('#cantiere');
      await aiuto.attendi(pagina, () => [...document.styleSheets].some(s => (s.href || '').includes('/modules/bolle/')), 'stile delle Bolle', 10000).catch(() => {});
      registro.titolo(`${larghezza} px · «Invia 1 bolla» su una riga sola, spento e acceso`);
      await pagina.setInputFiles('#input-galleria', [materiale('bolla.jpg')]);
      await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-anteprima').length === 1, 'una anteprima', 60000);
      await aiuto.attendi(pagina, () => document.querySelector('#invia').textContent.trim() === 'Invia 1 bolla', 'Invia 1 bolla', 10000).catch(() => {});
      for (const stato of ['spento', 'acceso']) {
        if (stato === 'acceso') {
          await pagina.selectOption('#cantiere', 'MAR');
          await aiuto.attendi(pagina, () => !document.querySelector('#invia').disabled, 'Invia acceso', 10000).catch(() => {});
        }
        const invia = await righeDelTesto(pagina, '#invia');
        const scatto = await righeDelTesto(pagina, '#apri-fotocamera, label.btn-primario[for="input-camera"]');
        registro.dice(`Invia ${stato}`, invia);
        registro.dice('Fotografa', scatto);
        registro.controlla(`${larghezza} px, Invia ${stato}: «Invia 1 bolla» su una riga, alto quanto una riga, senza sbordare`,
          Boolean(invia) && invia.testo === 'Invia 1 bolla' && invia.righe === 1 && invia.altoTesto < invia.interlinea * 1.5 && !invia.sborda,
          JSON.stringify(invia));
        registro.controlla(`${larghezza} px, Invia ${stato}: «Fotografa» non sborda dal suo pulsante`, Boolean(scatto) && !scatto.sborda, JSON.stringify(scatto));
      }
      // Il testo più lungo con Invia spento: due foto, «Una bolla, 2 pagine», cantiere tolto.
      await pagina.setInputFiles('#input-galleria', [materiale('bolla2.jpg')]);
      await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-anteprima').length === 2, 'due anteprime', 60000);
      await pagina.click('[data-scelta="una"]').catch(() => {});
      await pagina.selectOption('#cantiere', '');
      await aiuto.attendi(pagina, () => document.querySelector('#invia').disabled && /pagine/.test(document.querySelector('#invia').textContent), 'Invia spento, 2 pagine', 10000).catch(() => {});
      const lungo = await righeDelTesto(pagina, '#invia');
      const scattoLungo = await righeDelTesto(pagina, '#apri-fotocamera, label.btn-primario[for="input-camera"]');
      registro.controlla(`${larghezza} px, Invia spento: «Invia 1 bolla di 2 pagine» su una riga, e né Invia né «Fotografa» sbordano`,
        Boolean(lungo && scattoLungo) && lungo.testo === 'Invia 1 bolla di 2 pagine' && lungo.righe === 1 && !lungo.sborda && !scattoLungo.sborda,
        `${JSON.stringify(lungo)} · ${JSON.stringify(scattoLungo)}`);
      tuttiErrori.push(...errori);
      await contesto.close();
    }

    registro.controllaConsole(tuttiErrori);
  },
};
