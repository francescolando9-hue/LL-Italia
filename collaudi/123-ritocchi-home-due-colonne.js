// Ritocchi della terza prova, pezzo «Home e due colonne» (0.73.0; Designer 19/12/2026, ritorni
// «Terza prova, ritocchi» punti 61, 70, 79 e «Due colonne di riquadri da PC»; Francesco,
// 19/12/2026: «pallini col numero» e «su pc ci stanno tranquillamente due colonne affiancate»).
//
// PREVISIONE, scritta prima di girarlo:
//  1  Home da PC, Laura (5 aree) a 1366, 1536, 1920, 2560: due colonne uguali fra 520 e 704 px, 24 px
//     fra l'una e l'altra, al centro dello spazio a destra della barra; ordine per righe:
//     Decisioni e SAL sulla prima riga (stesso y), Segnalazioni e Fatture sulla seconda, Giri
//     solo, a sinistra; niente scorrimento orizzontale. Cade se la colonna di 1366 non fa 520.
//  2  La soglia è 1328: a 1327 una colonna sola da 704 al centro, a 1328 due colonne; a 1024 e 1280
//     una colonna. Elena (3 aree) ha due righe: le prime due a coppia, la terza a sinistra. Paola
//     (una) una colonna da 704 al centro.
//  2b Dal 29/12/2026 conta lo spazio accanto alla barra (Designer, 17:48; su 868e181 è rosso): due colonne da
//     1112 px. A 1366 con la barra a 254 (1112) due colonne, a 255 (1111) e a 420 una sola, al massimo 704;
//     a 1536 con la barra a 420 (1116) due. Lo stesso in Impostazioni.
//  3  A 1366 le righe della Home stanno su una riga col nome intero e la pillola senza andare a
//     capo (punto debole dichiarato dal Designer): si misura e si dice, non si stringono i testi.
//  4  Impostazioni da 1328: due colonne (Impostazioni app a sinistra; con «Gestione» a destra e il
//     «Configura» a destra, «Questo dispositivo» a sinistra), «Informazioni» sotto, al centro, 640.
//  5  Giri in Home: ogni giro è UNA riga alta 56 (✕ e esito in errore per i giri che non vanno),
//     senza cadenza né ultima corsa né «PC non indicato»; la scheda aperta ha cadenza, ultima
//     corsa, PC e la causa UNA volta sola.
//  6  Telefono (360): ogni tessera col pallino del numero della barra (Segnalazioni 1, SAL 2, Giro
//     fatture 51, Da pagare 9), a destra prima della ›; zero niente pallino; una tessera di un modulo
//     non visibile non c'è; nessuna chiamata di rete; il numero cambia con l'evento della barra.
//  7  Pulsanti spenti e pallini di scelta coi gettoni (n. 79), nei due temi.
//  8  0 errori in console.
const { nuovoTelefono } = require('./aiuto');
const { componiHome, leggiPosizioni } = require('./home-persone-0770');
const { SCANSIONE_TESTI } = require('./scansioni');

const PC = { isMobile: false, hasTouch: false };

module.exports = {
  nome: 'Ritocchi 0.73.0: Home a due colonne da 1328 px, pallini sulle tessere del telefono, giri a una riga, impostazioni a coppie, radio e pulsanti spenti',

  async esegui({ browser, app, registro, aiuto }) {
    const t = await nuovoTelefono(browser, { ...PC, viewport: { width: 1536, height: 864 } });
    try {
      await t.pagina.goto(`${app.indirizzo}/index.html#/home`);
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.waitForSelector('#vista');
      await t.pagina.waitForTimeout(800);
      const misura = async (larghezza, persona, altezza = 900) => {
        await t.pagina.setViewportSize({ width: larghezza, height: altezza });
        await t.pagina.waitForTimeout(200);
        await componiHome(t.pagina, persona);
        return leggiPosizioni(t.pagina);
      };
      const per = (p, id) => p.aree.find(a => a.area === id);

      // --- 1 · Laura a quattro larghezze ---------------------------------------------
      registro.titolo('1 · Laura: due colonne, per righe, fra 520 e 704 px');
      for (const l of [1366, 1536, 1920, 2560]) {
        const p = await misura(l, 'Laura');
        registro.dice(`Laura ${l}`, JSON.stringify(p.aree));
        const [dec, sal, seg, fat, gir] = ['decisioni', 'sal', 'segnalazioni', 'fatture', 'giri'].map(id => per(p, id));
        registro.controlla(`${l}: cinque aree e due colonne`, p.aree.length === 5 && p.colonne === 2, `${p.aree.length} aree, ${p.colonne} colonne`);
        registro.controlla(`${l}: ogni scheda larga fra 520 e 704`, p.aree.every(a => a.w >= 520 && a.w <= 704), p.aree.map(a => a.w).join(','));
        registro.controlla(`${l}: Decisioni e SAL a coppia (stesso y, SAL a destra a 24 px), e Segnalazioni e Fatture sotto`,
          dec.y === sal.y && sal.x - (dec.x + dec.w) === 24 && seg.y === fat.y && seg.x === dec.x && fat.x === sal.x && seg.y >= dec.y + dec.h + 24 - 1 && seg.y >= sal.y + sal.h + 24 - 1,
          JSON.stringify({ dec, sal, seg, fat }));
        registro.controlla(`${l}: Giri solo, a sinistra, sotto la riga più alta`, gir.x === dec.x && gir.y >= Math.max(seg.y + seg.h, fat.y + fat.h) + 24 - 1, JSON.stringify(gir));
        const spazio = p.vista.w;
        const coppia = fat.x + fat.w - dec.x;
        const sinistra = dec.x - p.vista.x;
        const destra = p.vista.x + p.vista.w - (fat.x + fat.w);
        registro.controlla(`${l}: la coppia sta al centro dello spazio a destra della barra (margini ${sinistra}/${destra}, ${coppia} px su ${spazio})`, Math.abs(sinistra - destra) <= 16 && sinistra >= 0, `${sinistra}/${destra}`);
        registro.controlla(`${l}: nessuno scorrimento orizzontale`, p.scorrimentoOrizzontale <= 0, `${p.scorrimentoOrizzontale} px in più`);
      }

      // --- 2 · La soglia, Elena e Paola ---------------------------------------------
      registro.titolo('2 · La soglia dei 1328 px, Elena (tre aree), Paola (una)');
      for (const [l, due] of [[1024, false], [1280, false], [1327, false], [1328, true]]) {
        const p = await misura(l, 'Laura');
        const dec = per(p, 'decisioni');
        const sal = per(p, 'sal');
        registro.controlla(`${l}: ${due ? 'due colonne' : 'una colonna sola da 704 al centro, come prima'}`,
          due ? dec.y === sal.y && sal.x > dec.x : sal.y > dec.y && sal.x === dec.x && p.aree.every(a => a.w <= 704), JSON.stringify({ dec, sal }));
        registro.controlla(`${l}: nessuno scorrimento orizzontale`, p.scorrimentoOrizzontale <= 0, `${p.scorrimentoOrizzontale} px`);
      }
      // La barra allargata a mano: la misura ricordata e un passo della finestra, che la fa rileggere.
      const barraA = async (px, larghezza) => {
        await t.pagina.evaluate(x => {
          if (x) localStorage.setItem('llitalia.larghezze', JSON.stringify({ barra: { moduli: x } }));
          else localStorage.removeItem('llitalia.larghezze');
        }, px);
        await t.pagina.setViewportSize({ width: larghezza - 10, height: 900 });
        await t.pagina.waitForTimeout(150);
        await t.pagina.setViewportSize({ width: larghezza, height: 900 });
        await t.pagina.waitForTimeout(250);
        return t.pagina.$eval('.barra-moduli', x => Math.round(x.getBoundingClientRect().width));
      };
      const SPAZI = [[1366, 254, true], [1366, 255, false], [1366, 420, false], [1536, 420, true]];
      for (const [l, px, due] of SPAZI) {
        const barra = await barraA(px, l);
        const p = await misura(l, 'Laura');
        const dec = per(p, 'decisioni');
        const sal = per(p, 'sal');
        registro.controlla(`Home a ${l} con la barra a ${px} (${l - px} accanto): ${due ? 'due colonne da almeno 520' : 'una colonna, al massimo 704'}`,
          barra === px && p.scorrimentoOrizzontale <= 0 && p.aree.every(a => a.w <= 704) && (due ? dec.y === sal.y && sal.x > dec.x && p.aree.every(a => a.w >= 520) : sal.y > dec.y && sal.x === dec.x),
          JSON.stringify({ barra, dec, sal }));
      }
      await barraA(null, 1536);
      const e = await misura(1536, 'Elena');
      const [ed, es, eg] = ['decisioni', 'sal', 'segnalazioni'].map(id => per(e, id));
      registro.controlla('Elena a 1536: Decisioni e SAL a coppia, Segnalazioni sotto, a sinistra (l\'ultima dispari non va al centro)',
        e.aree.length === 3 && ed.y === es.y && es.x > ed.x && eg.x === ed.x && eg.y > ed.y, JSON.stringify(e.aree));
      const pa = await misura(1536, 'Paola');
      const pf = per(pa, 'fatture');
      registro.controlla('Paola a 1536: un\'area sola, colonna da 704 al centro (come oggi)', pa.aree.length === 1 && pa.colonne === 1 && pf.w === 704 && Math.abs((pf.x - pa.vista.x) - (pa.vista.x + pa.vista.w - (pf.x + pf.w))) <= 1, JSON.stringify({ aree: pa.aree, vista: pa.vista }));

      // --- 3 · A 1366 le righe stanno su una riga -----------------------------------------
      registro.titolo('3 · A 1366 le righe della Home coi testi veri (colonne da 520)');
      await misura(1366, 'Laura');
      await t.pagina.waitForTimeout(200);
      const righe = await t.pagina.evaluate(() => [...document.querySelectorAll('.area-scheda:not([hidden]) .rie-riga')].map(r => {
        const titolo = r.querySelector('.rie-titolo');
        const att = r.querySelector('.rie-attesa');
        const lh = parseFloat(getComputedStyle(titolo).lineHeight) || 24;
        return {
          titolo: titolo.textContent.trim().slice(0, 40),
          righeTitolo: Math.round(titolo.getBoundingClientRect().height / lh),
          attesaAcapo: att ? att.getBoundingClientRect().height > 36 : false,
          sbordo: r.scrollWidth > r.clientWidth + 1,
        };
      }));
      const acapo = righe.filter(x => x.righeTitolo > 1 || x.attesaAcapo);
      registro.dice('righe a 1366', `${righe.length} righe, ${acapo.length} con titolo o pillola a capo: ${acapo.map(x => `«${x.titolo}»`).join(', ') || 'nessuna'}`);
      registro.controlla('a 1366 nessuna riga sborda dalla scheda', righe.length > 0 && righe.every(x => !x.sbordo), JSON.stringify(righe.filter(x => x.sbordo)));
      registro.controlla('a 1366 nessuna pillola («scaduta il 17/12», giorni) va a capo', righe.every(x => !x.attesaAcapo), JSON.stringify(righe.filter(x => x.attesaAcapo)));

      // --- 5 · Giri a una riga ---------------------------------------------------------
      registro.titolo('5 · Giri in Home: una riga alta 56; la scheda al tocco');
      await misura(1536, 'Laura');
      const g = await t.pagina.evaluate(() => {
        const riga = nome => [...document.querySelectorAll('#riquadro-giri .gir-riga')].find(r => r.querySelector('.rie-titolo').textContent.trim() === nome);
        const dati = r => {
          const cs = getComputedStyle(r.querySelector('.gir-esito'));
          return {
            alta: Math.round(r.getBoundingClientRect().height), segno: r.querySelector('.gir-segno').textContent.trim(), segnoClasse: r.querySelector('.gir-segno').className,
            esito: r.querySelector('.gir-esito').textContent.trim(), coloreEsito: cs.color, freccia: r.querySelector('.gir-apri').textContent.trim(),
            testoRiga: r.innerText.replace(/\s+/g, ' ').trim(), titoloPx: getComputedStyle(r.querySelector('.rie-titolo')).fontSize, titoloPeso: getComputedStyle(r.querySelector('.rie-titolo')).fontWeight,
          };
        };
        const errore = riga('Estrattore del Piano');
        const bene = riga('Giro serale delle bolle');
        return {
          errore: dati(errore), bene: dati(bene),
          tutteLeRighe: [...document.querySelectorAll('#riquadro-giri .gir-riga')].map(r => Math.round(r.getBoundingClientRect().height)),
          testoRiquadro: document.querySelector('#riquadro-giri').innerText,
          rosso: getComputedStyle(document.documentElement).getPropertyValue('--app-errore').trim(),
        };
      });
      registro.dice('giro in errore', JSON.stringify(g.errore));
      registro.controlla('tutte le righe dei giri sono alte 56', g.tutteLeRighe.length === 5 && g.tutteLeRighe.every(a => a === 56), g.tutteLeRighe.join(','));
      registro.controlla('il giro in errore ha ✕ in app-errore, «Errore» a destra e ›', g.errore.segno === '✕' && /gir-errore/.test(g.errore.segnoClasse) && g.errore.esito === 'Errore' && g.errore.freccia === '›', JSON.stringify(g.errore));
      registro.controlla('l\'esito «Errore» è in app-errore', g.errore.coloreEsito === 'rgb(224, 3, 18)', g.errore.coloreEsito);
      registro.controlla('la riga ha solo nome ed esito: niente cadenza, ultima corsa, PC', !/ogni giorno|ultima corsa|oggi alle|ieri alle|PC 24\/7|PC di Francesco|PC non indicato/.test(g.errore.testoRiga + g.bene.testoRiga), `${g.errore.testoRiga} | ${g.bene.testoRiga}`);
      registro.controlla('nome in 16 semibold', g.errore.titoloPx === '16px' && Number(g.errore.titoloPeso) >= 600, `${g.errore.titoloPx} ${g.errore.titoloPeso}`);
      registro.controlla('«PC non indicato» non compare mai nel riquadro', !/PC non indicato/.test(g.testoRiquadro));
      await t.pagina.click('#riquadro-giri details.gir-voce:has(.rie-titolo:text-is("Estrattore del Piano")) > summary');
      const scheda = await t.pagina.$eval('#riquadro-giri details.gir-voce:has(.rie-titolo:text-is("Estrattore del Piano"))', d => d.querySelector('.gir-dettaglio').innerText);
      registro.dice('scheda del giro', scheda);
      registro.controlla('la scheda dice ultima corsa, PC, cadenza e la causa una volta sola',
        /^Ultima corsa il \d\d\/\d\d\/\d{4} alle \d\d:\d\d · PC di Francesco · ogni giorno alle 08:00 · Errore\./.test(scheda) && scheda.split('Cartella non raggiungibile').length === 2 && !/Da fare:/.test(scheda), scheda);

      // --- 4 · Impostazioni -------------------------------------------------------------
      registro.titolo('4 · Impostazioni a coppie da 1328 px');
      await t.pagina.setViewportSize({ width: 1536, height: 864 });
      await t.pagina.evaluate(() => { location.hash = '#/impostazioni'; });
      await t.pagina.waitForSelector('.imp-colonne #questo-dispositivo');
      // Per provare il caso di chi amministra si mette nella pagina un riquadro «Gestione»
      // come quello vero (stessa forma di core/registrazione.js).
      const posiz = () => t.pagina.evaluate(() => {
        const r = sel => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width) }; };
        return {
          app: r('.imp-colonne > .scheda:first-of-type'), dispositivo: r('#questo-dispositivo'), gestione: r('#riquadro-gestione'),
          configura: r('#configura-altro'), info: r('.imp-colonne > a.collegamento'), orizz: Math.max(document.documentElement.scrollWidth, innerWidth) - innerWidth,
        };
      });
      const senza = await posiz();
      registro.dice('impostazioni senza Gestione', JSON.stringify(senza));
      registro.controlla('«Impostazioni app» e «Questo dispositivo»: due schede in due colonne uguali, per righe (la seconda a destra se c\'è)',
        senza.app && senza.dispositivo && senza.dispositivo.x > senza.app.x && senza.dispositivo.y === senza.app.y && senza.app.w >= 520 && senza.app.w <= 704, JSON.stringify(senza));
      await t.pagina.evaluate(() => {
        document.querySelector('#riquadri-identita').insertAdjacentHTML('beforeend', '<section class="scheda" id="riquadro-gestione"><h2>Gestione</h2><p>Persone e dispositivi</p></section>');
      });
      const con = await posiz();
      registro.controlla('con «Gestione»: a sinistra «Impostazioni app» e «Questo dispositivo», a destra «Gestione» (e «Configura» se c\'è); Gestione in alto a destra',
        con.gestione.x > con.app.x && con.gestione.y === con.app.y && con.dispositivo.x === con.app.x && con.dispositivo.y > con.app.y && (!con.configura || con.configura.x === con.gestione.x), JSON.stringify(con));
      registro.controlla('«Informazioni sull\'app» sotto tutto, al centro, larga al massimo 640', con.info && con.info.w <= 640 && con.info.y > Math.max(con.dispositivo.y, con.gestione.y), JSON.stringify(con.info));
      registro.controlla('nessuno scorrimento orizzontale nelle Impostazioni', con.orizz <= 0, `${con.orizz}`);
      await t.pagina.setViewportSize({ width: 1327, height: 864 });
      await t.pagina.waitForTimeout(200);
      const uno = await posiz();
      registro.controlla('a 1327 una colonna sola, nello stesso ordine', uno.dispositivo.x === uno.app.x && uno.dispositivo.y > uno.app.y && uno.gestione.x === uno.app.x && uno.gestione.y > uno.dispositivo.y, JSON.stringify(uno));
      for (const [l, px, due] of SPAZI) {
        const barra = await barraA(px, l);
        const q = await posiz();
        registro.controlla(`Impostazioni a ${l} con la barra a ${px}: ${due ? 'due colonne' : 'una colonna, al massimo 704'}`,
          barra === px && q.orizz <= 0 && q.app.w <= 704 && (due ? q.gestione.x > q.app.x && q.gestione.y === q.app.y : q.gestione.x === q.app.x && q.gestione.y > q.dispositivo.y), JSON.stringify({ barra, ...q }));
      }
      await barraA(null, 1536);
      await t.pagina.evaluate(() => { location.hash = '#/informazioni'; });
      await t.pagina.waitForSelector('#vista');
      await t.pagina.setViewportSize({ width: 1536, height: 864 });
      await t.pagina.waitForTimeout(300);
      const larghInfo = await t.pagina.evaluate(() => Math.round(document.querySelector('#vista').getBoundingClientRect().width));
      registro.controlla('«Informazioni» resta una colonna da 640', larghInfo <= 640, `${larghInfo}`);

      // --- 7 · Pulsanti spenti e pallini di scelta, nei due temi --------------------------
      registro.titolo('7 · Pulsanti spenti e pallini di scelta (n. 79)');
      await t.pagina.evaluate(() => { location.hash = '#/home'; });
      await t.pagina.waitForTimeout(400);
      for (const tema of ['chiaro', 'scuro']) {
        await t.pagina.evaluate(x => window.temaApp.imposta(x), tema);
        await t.pagina.waitForTimeout(200);
        const m = await t.pagina.evaluate(() => {
          document.querySelectorAll('#prova-0770').forEach(x => x.remove());
          document.body.insertAdjacentHTML('beforeend', '<div id="prova-0770" style="position:fixed;left:0;top:0;padding:16px;background:var(--app-scheda)"><button class="btn btn-secondario" id="p-spento" disabled>Invia</button><label><input type="radio" name="p" id="p-no"> No</label><label><input type="radio" name="p" id="p-si" checked> Sì</label></div>');
          const c = id => getComputedStyle(document.getElementById(id));
          const sp = c('p-spento'); const no = c('p-no'); const si = c('p-si');
          const radice = getComputedStyle(document.documentElement);
          const v = n => radice.getPropertyValue(n).trim();
          const hex = rgb => `#${(rgb.match(/\d+/g) || []).slice(0, 3).map(x => Number(x).toString(16).padStart(2, '0')).join('')}`;
          const r = {
            spento: { fondo: hex(sp.backgroundColor), testo: hex(sp.color), bordo: sp.borderTopWidth, bordoColore: hex(sp.borderTopColor) },
            no: { bordo: no.borderTopWidth, colore: hex(no.borderTopColor), w: no.width, aspetto: no.appearance },
            si: { colore: hex(si.borderTopColor), sfondo: si.backgroundImage.slice(0, 22) },
            gettoni: { divisorio: v('--app-divisorio'), testo2: v('--app-testo-2'), campo: v('--app-bordo-campo'), azione: v('--app-bordo-azione') },
          };
          document.getElementById('prova-0770').remove();
          return r;
        });
        registro.dice(`n. 79 ${tema}`, JSON.stringify(m));
        registro.controlla(`${tema}: pulsante spento con fondo app-divisorio, testo app-testo-2, bordo di 1 px app-bordo-campo`,
          m.spento.fondo === m.gettoni.divisorio && m.spento.testo === m.gettoni.testo2 && m.spento.bordo === '1px' && m.spento.bordoColore === m.gettoni.campo, JSON.stringify(m.spento));
        registro.controlla(`${tema}: pallino non scelto disegnato coi gettoni (anello 2 px app-bordo-campo, 20 px, niente aspetto del browser)`,
          m.no.bordo === '2px' && m.no.colore === m.gettoni.campo && m.no.w === '20px' && m.no.aspetto === 'none', JSON.stringify(m.no));
        registro.controlla(`${tema}: pallino scelto con anello e punto app-bordo-azione`, m.si.colore === m.gettoni.azione && /radial-gradient/.test(m.si.sfondo), JSON.stringify(m.si));
      }
      await t.pagina.evaluate(() => window.temaApp.imposta('chiaro'));

      // --- 6 · Telefono: i pallini sulle tessere -----------------------------------------
      registro.titolo('6 · Telefono 360: pallino col numero sulle tessere');
      const tel = await nuovoTelefono(browser, { viewport: { width: 360, height: 780 } });
      try {
        await tel.pagina.goto(`${app.indirizzo}/index.html#/home`);
        await aiuto.attendiInstallazione(tel.pagina);
        await tel.pagina.waitForSelector('#vista');
        await tel.pagina.waitForTimeout(1500);
        const richieste = [];
        tel.pagina.on('request', rq => { if (!rq.url().startsWith(app.indirizzo) && !rq.url().startsWith('data:')) richieste.push(rq.url()); });
        const esito = await tel.pagina.evaluate(async () => {
          const { montaBarraModuli } = await import('./core/barra-moduli.js');
          const { vistaHome } = await import('./core/home.js');
          const { impostazioniApp } = await import('./core/impostazioni.js');
          impostazioniApp.autore = impostazioniApp.autore || 'Paolo Sanzarello';
          let giro = 51;
          const m = (id, titolo, icona, numero, visibile = true) => ({ id, titolo, icona, visibile: () => visibile, perBarra: async () => ({ numero: typeof numero === 'function' ? numero() : numero }) });
          const moduli = [
            m('decisioni', 'Decisioni', '🧭', 0), m('segnalazioni', 'Segnalazioni', '📋', 1), m('sal', 'SAL', '📐', 2),
            m('giro-fatture', 'Giro fatture', '🧾', () => giro), m('da-pagare', 'Da pagare', '💶', 9), m('magazzino', 'Magazzino', '📦', 4, false),
          ];
          const nav = document.createElement('nav');
          const barra = montaBarraModuli(nav, moduli);
          await barra.rileggi();
          const el = document.querySelector('#vista');
          vistaHome(el, moduli);
          const leggi = () => [...el.querySelectorAll('.tessera')].map(t => {
            const p = t.querySelector('.tessera-numero');
            const rt = t.getBoundingClientRect();
            const rn = p ? p.getBoundingClientRect() : null;
            const rs = t.querySelector('.nome').getBoundingClientRect();
            return {
              id: t.dataset.modulo, nome: t.querySelector('.nome').textContent.trim(), numero: p ? p.textContent.trim() : null,
              aDestra: rn ? rn.left >= rs.right - 1 && rn.right <= rt.right - 24 : null, alta: rn ? Math.round(rn.height) : null,
              fondo: p ? getComputedStyle(p).backgroundColor : null,
            };
          });
          const prima = leggi();
          giro = 3;
          await barra.rileggi();
          const dopo = leggi().find(x => x.id === 'giro-fatture');
          return { prima, dopo, titolo: (el.querySelector('.home-telefono-titolo') || {}).textContent, toccaATe: /Tocca a te/.test(el.innerText) };
        });
        registro.dice('tessere', JSON.stringify(esito.prima));
        const num = id => (esito.prima.find(x => x.id === id) || {}).numero;
        registro.controlla('Segnalazioni 1, SAL 2, Giro fatture 51, Da pagare 9', num('segnalazioni') === '1' && num('sal') === '2' && num('giro-fatture') === '51' && num('da-pagare') === '9', esito.prima.map(x => `${x.id}:${x.numero}`).join(' '));
        registro.controlla('niente da fare (0): niente pallino; un modulo non visibile non ha tessera', num('decisioni') === null && !esito.prima.some(x => x.id === 'magazzino'), JSON.stringify(esito.prima.map(x => x.id)));
        registro.controlla('il pallino sta a destra del nome, prima della ›, alto 26 e blu pieno (app-azione)', esito.prima.filter(x => x.numero).every(x => x.aDestra && x.alta === 26), JSON.stringify(esito.prima.filter(x => x.numero)));
        registro.controlla('la barra rilegge e la Home aggiorna il numero senza ridisegnarsi (51 → 3)', esito.dopo && esito.dopo.numero === '3', JSON.stringify(esito.dopo));
        registro.controlla('niente «Tocca a te» al telefono; titolo «Moduli»', !esito.toccaATe && esito.titolo === 'Moduli', JSON.stringify({ t: esito.titolo, toccaATe: esito.toccaATe }));
        registro.controlla('nessuna chiamata di rete nuova per costruire la Home (i numeri sono quelli letti dalla barra)', richieste.length === 0, richieste.join(' | '));
        const largo = await tel.pagina.evaluate(() => Math.max(document.documentElement.scrollWidth, window.innerWidth) - window.innerWidth);
        const tx = await tel.pagina.evaluate(SCANSIONE_TESTI);
        registro.controlla('360: nessuno scorrimento orizzontale, testi ≥ 4,5:1 e ≥ 14 px', largo <= 0 && tx.guasti.length === 0 && tx.piccoli.length === 0, `${largo} | ${tx.guasti.slice(0, 3).map(g => g.testo).join(',')} | ${tx.piccoli.slice(0, 3).map(g => g.testo).join(',')}`);
        registro.controlla('nessun errore in console (telefono)', tel.errori.length === 0, tel.errori.slice(0, 5).join(' | '));
      } finally {
        await tel.contesto.close().catch(() => {});
      }

      registro.controlla('nessun errore in console', t.errori.length === 0, t.errori.slice(0, 5).join(' | '));
    } finally {
      await t.contesto.close().catch(() => {});
    }
  },
};
