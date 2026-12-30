// Collaudo 122 — Ritocchi della terza prova: Foto, Bolle, Magazzino (0.73.0).
// Fonte: ritorno del Designer del 19/12/2026 alle 16:29 (n. 64, 40, 71, 10, 35, 36) e risposte del
// Magazzino (16:35). DATI INVENTATI.
//
// PREVISIONE, scritta prima di girarlo (sul codice di main 6d9bba7 i casi 1–6 falliscono):
//   1  Foto, foto senza data di scatto (copia-whatsapp.jpg), persona qualunque: il riquadro dice
//      «Questa foto non ha la data di scatto.» e «Scegli l’originale dall’album Fotocamera.»; due
//      comandi uno sotto l’altro, «Scegli l’originale» e poi «Aggiungi senza data», alti almeno 56 px,
//      8 px (±1) fra loro; nessuna riga di diagnosi (`.foto-perche`) e nessun «Per l’ufficio»;
//   2  stessa foto, telefono di chi amministra: c’è «Per l’ufficio», chiuso, e dentro il nome del file
//      e il tipo; la riga di diagnosi non si vede finché non si apre;
//   3  bozza: foto in bozza con SNZ2.2 e fase Cantiere, uscita dal modulo (#/bolle) e rientro: cantiere e
//      fase sono ancora quelli; tolta l’ultima foto, cantiere e fase tornano vuoti;
//   4  Bolle, dispositivo registrato con Magazzino: «Bolle arrivate in ufficio» è il primo elemento
//      della pagina (prima della scheda del cantiere), fuori da «Oggi», alto almeno 56 px, testo 16 px
//      semibold; senza Magazzino la riga non c’è;
//   5  Magazzino per fornitore: «Passata» (bordo 2 px; la stessa regola di «Ordini aperti», 30/12) solo se la consegna prevista è prima di oggi e
//      manca ancora qualcosa (oggi = 18/12: consegna 17/12 con manca 5 sì; consegna 18/12 no; manca 0 no;
//      senza data no); «40 con fase da confermare» (quantità delle sole righe con fase proposta) in
//      colore secondario e non d’errore; la pillola «Oltre l’ordinato» sulla riga con 12 arrivati su 10.
const path = require('path');
const { nuovoTelefono, configura, materiale, frecciaUfficio } = require('./aiuto');

const REGISTRATO = { registrato: true, persona: { id: 1, nome: 'Persona Prova', firma: 'Persona Prova' }, moduli: ['bolle', 'foto', 'magazzino'], ruoli: ['firma'], controllatoIl: new Date().toISOString() };
const SENZA_MAGAZZINO = { ...REGISTRATO, moduli: ['bolle', 'foto'] };

module.exports = {
  nome: 'Ritocchi terza prova: Foto senza data, bozza che resta, Bolle e Magazzino',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const apri = async accesso => {
      const t = await nuovoTelefono(browser, { timezoneId: 'Europe/Rome' });
      if (accesso) {
        await t.contesto.addInitScript(a => { localStorage.setItem('llitalia.accesso', JSON.stringify(a)); }, accesso);
      }
      await configura(t.pagina, app.indirizzo, {
        foto: { endpoint: flow.endpoint('foto'), token: 'LLI-FOTO', conservaUltime: 10, limiteMB: 20 },
        bolle: { endpoint: flow.endpoint('bolle'), token: 'LLI-BOLLE', conservaUltime: 10, limiteMB: 20 },
      });
      return t;
    };
    const vaiAFoto = async pagina => {
      await pagina.goto(app.indirizzo + '/index.html#/foto');
      await pagina.waitForSelector('#commessa');
    };
    const scegliCantiere = async pagina => {
      await pagina.selectOption('#commessa', 'SNZ2.2');
      await aiuto.attendiMarcatore(pagina, m => m.startsWith('SNZ2.2|'), 'menù della fase pronto');
    };

    registro.titolo('1 Foto senza data di scatto: titolo, una riga, due comandi (persona qualunque)');
    {
      const { contesto, pagina, errori } = await apri(null);
      await vaiAFoto(pagina);
      await scegliCantiere(pagina);
      await pagina.setInputFiles('#input-galleria', [materiale('copia-whatsapp.jpg')]);
      await pagina.waitForSelector('#senza-data-comunque', { timeout: 60000 });
      const avviso = await pagina.$eval('#avviso-senza-data', e => e.textContent.replace(/\s+/g, ' ').trim());
      registro.dice('riquadro', avviso);
      registro.controlla('titolo: «Questa foto non ha la data di scatto.»', /^Questa foto non ha la data di scatto\./.test(avviso), avviso);
      registro.controlla('riga: «Scegli l’originale dall’album Fotocamera.»', /Scegli l’originale dall’album Fotocamera\./.test(avviso), avviso);
      const m = await pagina.evaluate(() => {
        const a = document.querySelector('#senza-data-scarta').getBoundingClientRect();
        const b = document.querySelector('#senza-data-comunque').getBoundingClientRect();
        return {
          primo: document.querySelector('#senza-data-scarta').textContent.trim(),
          secondo: document.querySelector('#senza-data-comunque').textContent.trim(),
          altezze: [a.height, b.height], distanza: b.top - a.bottom,
          perche: document.querySelectorAll('.foto-perche').length, ufficio: document.querySelectorAll('.per-ufficio').length,
        };
      });
      registro.dice('comandi', JSON.stringify(m));
      registro.controlla('primo «Scegli l’originale», secondo «Aggiungi senza data»', m.primo === 'Scegli l’originale' && m.secondo === 'Aggiungi senza data', `${m.primo} | ${m.secondo}`);
      registro.controlla('alti almeno 56 px', m.altezze.every(h => h >= 55.5), m.altezze.join(' / '));
      registro.controlla('8 px fra l’uno e l’altro', Math.abs(m.distanza - 8) <= 1, String(m.distanza));
      registro.controlla('nessuna riga di diagnosi e nessun «Per l’ufficio» per chi non amministra', m.perche === 0 && m.ufficio === 0, `${m.perche} / ${m.ufficio}`);
      registro.controlla('e niente nome file, peso o tipo a video', !/copia-whatsapp|image\/jpeg|byte|EXIF/i.test(avviso), avviso);
      registro.controllaConsole(errori);
      await contesto.close();
    }

    registro.titolo('2 Stessa foto, telefono di chi amministra: «Per l’ufficio», chiuso');
    {
      const { contesto, pagina, errori } = await apri({ amministra: true });
      await vaiAFoto(pagina);
      await scegliCantiere(pagina);
      await pagina.setInputFiles('#input-galleria', [materiale('copia-whatsapp.jpg')]);
      await pagina.waitForSelector('#senza-data-comunque', { timeout: 60000 });
      const u = await pagina.evaluate(() => {
        const d = document.querySelector('details.per-ufficio');
        const perche = document.querySelector('.foto-perche');
        return { c: Boolean(d), aperto: d ? d.open : null, titolo: d ? d.querySelector('summary').textContent.trim() : '',
          visibile: perche ? perche.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }) : false, testo: perche ? perche.textContent : '' };
      });
      registro.dice('per l’ufficio', JSON.stringify(u));
      registro.controlla('«Per l’ufficio» c’è ed è chiuso', u.c && u.aperto === false && u.titolo === 'Per l’ufficio', JSON.stringify(u));
      registro.controlla('la diagnosi non si vede finché è chiuso', u.visibile === false);
      // Designer 21/12/2026: «Per l'ufficio ▸», il segno accanto alle parole, la zona su tutta la riga.
      const frFoto = await frecciaUfficio(pagina, 'details.per-ufficio > summary');
      registro.controlla('«Per l’ufficio ▸»: segno accanto alle parole, riga da toccare larga', frFoto && frFoto.accanto && frFoto.larga >= 300, JSON.stringify(frFoto));
      registro.controlla('dentro ci sono nome del file e tipo', /copia-whatsapp\.jpg/.test(u.testo) && /image\/jpeg/.test(u.testo), u.testo);
      registro.controllaConsole(errori);
      await contesto.close();
    }

    registro.titolo('3 Bozza: cantiere e fase restano finché c’è una foto in bozza');
    {
      const { contesto, pagina, errori } = await apri(null);
      await vaiAFoto(pagina);
      await scegliCantiere(pagina);
      await pagina.selectOption('#fase', 'Cantiere');
      await pagina.setInputFiles('#input-galleria', [materiale('scatto-exif.jpg')]);
      await aiuto.attendi(pagina, () => document.querySelectorAll('.foto-anteprima').length === 1, 'anteprima', 90000);
      await pagina.goto(app.indirizzo + '/index.html#/bolle');
      await pagina.waitForSelector('#cantiere');
      await vaiAFoto(pagina);
      await aiuto.attendi(pagina, () => document.querySelectorAll('.foto-anteprima').length === 1, 'bozza ancora lì', 30000);
      await aiuto.attendiMarcatore(pagina, m => m.startsWith('SNZ2.2|'), 'menù della fase pronto');
      const dopo = await pagina.evaluate(() => ({ c: document.querySelector('#commessa').value, f: document.querySelector('#fase').value }));
      registro.dice('dopo l’uscita e il rientro', JSON.stringify(dopo));
      registro.controlla('cantiere e fase sono ancora quelli', dopo.c === 'SNZ2.2' && dopo.f === 'Cantiere', JSON.stringify(dopo));
      await pagina.click('.foto-rimuovi');
      await aiuto.attendi(pagina, () => document.querySelectorAll('.foto-anteprima').length === 0, 'foto tolta', 10000);
      const vuoti = await pagina.evaluate(() => ({ c: document.querySelector('#commessa').value, f: document.querySelector('#fase').value }));
      registro.controlla('tolta l’ultima foto, cantiere e fase tornano vuoti', vuoti.c === '' && vuoti.f === '', JSON.stringify(vuoti));
      registro.controllaConsole(errori);
      await contesto.close();
    }

    registro.titolo('4 Bolle: «Bolle arrivate in ufficio» è la prima cosa della pagina (con Magazzino)');
    for (const [nome, accesso, atteso] of [['con Magazzino', REGISTRATO, true], ['senza Magazzino', SENZA_MAGAZZINO, false]]) {
      const { contesto, pagina, errori } = await apri(accesso);
      await pagina.goto(app.indirizzo + '/index.html#/bolle');
      await pagina.waitForSelector('#cantiere');
      const r = await pagina.evaluate(() => {
        const l = document.querySelector('.bolle-vai-magazzino');
        if (!l) return null;
        const scheda = document.querySelector('.scheda');
        const cs = getComputedStyle(l);
        return { alto: l.getBoundingClientRect().height, sopra: Boolean(l.compareDocumentPosition(scheda) & Node.DOCUMENT_POSITION_FOLLOWING),
          inOggi: Boolean(l.closest('#sezione-coda')), corpo: parseFloat(cs.fontSize), peso: Number(cs.fontWeight), testo: l.textContent.trim() };
      });
      registro.dice(nome, JSON.stringify(r));
      if (atteso) {
        registro.controlla('c’è, prima della scheda del cantiere e fuori da «Oggi»', Boolean(r) && r.sopra && !r.inOggi, JSON.stringify(r));
        registro.controlla('alta almeno 56 px, 16 px semibold', r.alto >= 55.5 && r.corpo === 16 && r.peso >= 600, JSON.stringify(r));
        registro.controlla('dice «Bolle arrivate in ufficio»', /Bolle arrivate in ufficio/.test(r.testo), r.testo);
      } else {
        registro.controlla('senza Magazzino la riga non c’è', r === null);
      }
      registro.controllaConsole(errori);
      await contesto.close();
    }

    registro.titolo('5 Magazzino per fornitore: «Passata», «con fase da confermare», la pillola «Oltre l’ordinato»');
    {
      const { contesto, pagina, errori } = await apri(null);
      await pagina.goto(app.indirizzo + '/index.html#/foto');
      await pagina.waitForSelector('#commessa');
      const r = await pagina.evaluate(async () => {
        const f = await import('./modules/magazzino/fornitori.js');
        const riga = (manca, arrivata = 0, ordinata = 10) => ({ articolo: 'Collante', ordinata, arrivata, manca, unita: 'sacchi' });
        const passata = (prevista, manca) => f.passata({ consegnaPrevista: prevista, righe: [riga(manca)] }, '2026-12-18');
        const blocchi = f.raggruppa({
          carichi: [
            { id: 1, fornitore: 'Fornitore Prova', articolo: 'Blocchi 30', unita: 'm²', quantita: 12, arrivato: '2026-12-08', daConfermare: false },
            { id: 2, fornitore: 'Fornitore Prova', articolo: 'Blocchi 30', unita: 'm²', quantita: 40, arrivato: '2026-12-09', daConfermare: true },
          ],
          ordini: [{ id: 7, fornitore: 'Fornitore Prova', data: '2026-12-10', numero: '1', consegnaPrevista: '2020-01-02', righe: [riga(0, 12, 10), riga(5, 5, 10)] }],
        });
        const stile = document.createElement('link');
        stile.rel = 'stylesheet'; stile.href = './modules/magazzino/magazzino.css';
        document.head.appendChild(stile);
        await new Promise(ok => { stile.onload = ok; stile.onerror = ok; });
        const nodo = document.createElement('div');
        nodo.innerHTML = f.disegnaBlocchi(blocchi, { commessa: 'MNG', aperti: new Set(), tuttiAperti: true });
        document.body.appendChild(nodo);
        const confermare = nodo.querySelector('.mg-pf-riga .mg-da-confermare');
        const pillola = nodo.querySelector('.mg-in-ritardo');
        return {
          a: passata('2026-12-17', 5), b: passata('2026-12-18', 5), c: passata('2026-12-17', 0), d: passata('', 5),
          senzaRighe: f.passata({ consegnaPrevista: '2026-12-17', righe: [] }, '2026-12-18'),
          confermare: confermare ? confermare.textContent.trim() : null,
          confermareColore: confermare ? getComputedStyle(confermare).color : '',
          bordo: pillola ? getComputedStyle(pillola).borderTopWidth : null, pillola: pillola ? pillola.textContent.trim() : null,
          eccesso: [...nodo.querySelectorAll('.mg-eccesso')].map(x => x.textContent.trim()),
        };
      });
      registro.dice('misure', JSON.stringify(r));
      registro.controlla('«Passata» solo dopo la data e se qualcosa non risulta arrivato, anche senza righe', r.a === true && r.b === false && r.c === false && r.d === false && r.senzaRighe === true, JSON.stringify([r.a, r.b, r.c, r.d, r.senzaRighe]));
      registro.controlla('pillola «Passata» col bordo da 2 px', r.pillola === 'Passata' && r.bordo === '2px', `${r.pillola} ${r.bordo}`);
      registro.controlla('«40 con fase da confermare»: la quantità delle sole righe proposte', r.confermare === '40 con fase da confermare', String(r.confermare));
      registro.controlla('e non nei colori d’errore (rosso)', r.confermareColore && !/^rgb\((1[7-9]\d|2\d\d), ?\d{1,2}, ?\d{1,2}\)$/.test(r.confermareColore), r.confermareColore);
      registro.controlla('la riga con 12 arrivati su 10 dice la pillola «Oltre l’ordinato»', r.eccesso.length === 1 && r.eccesso[0] === 'Oltre l’ordinato', JSON.stringify(r.eccesso));
      registro.controllaConsole(errori);
      await contesto.close();
    }
  },
};
