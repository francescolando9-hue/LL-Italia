// Collaudo 102 — Foto cantiere, 0.66.7: Percorso 4, proposta 4A del Designer
// (ritorno del 15/12/2026 23:25), approvata da Francesco il 15/12/2026: «Sì,
// tutte le A». Alle due larghezze (390 e 1536): la forma è una sola, colonna di
// 640 da PC, stessi campi e stesso ordine.
//
// 1. «Piano e alloggio» (era «Unità») c'è da subito, sotto la fase. Finché la
//    fase non c'è è spento, con «Scegli prima la fase».
// 2. Le voci sono «1A · primo piano», col piano dall'anagrafica (era «1A», o
//    «1A — Quadrilocale»). Il dato che viaggia NON cambia: piano «P1», unità «1A».
// 3. Se la fase chiede solo il piano il campo si chiama «Piano»; se non chiede
//    niente il campo sparisce.
// 4. Barra: il motivo dice in una volta tutto ciò che manca, con la parola a
//    schermo: «Per inviare mancano: fase, piano e alloggio.», e con un solo
//    campo «Per inviare manca: piano e alloggio.» (era «Scegli … per inviare.»,
//    solo per i campi già comparsi, e solo con una foto pronta).
// 5. Il campo che manca ha il bordo `app-attesa`; toccando il motivo si va al
//    primo campo che manca (scorre e gli dà il fuoco).
//
// Non cambia: la riga «Per le parti comuni usa la fase …» sotto il menù delle
// fasi gemelle. È una decisione di Francesco del 10/10/2026 (master
// dell'anagrafica, rev. 16, regola 8): la proposta la toglieva per la regola
// «niente righe di spiegazione», ma una decisione non si scavalca con una
// tavola. Resta finché Francesco non dice altro, e qui si controlla che resti.
//
// PREVISIONE, scritta prima di girarlo sul codice della 0.66.6 (fa1ff6e): a
// tutte e due le larghezze falliscono campo presente e spento, voci, «Piano»
// (il campo dell'unità c'è già nascosto, «Piano» c'è già: quel controllo passa),
// motivo in una volta e al singolare, bordo e salto; passano già «sparisce»
// con Bonifica, il dato che viaggia e la riga delle parti comuni.
//
// 6. Ritocco del Designer sulle schermate (ritorno del 16/12/2026 01:48,
//    punto 6): il campo che manca tiene il bordo app-attesa ANCHE col fuoco
//    (prima col fuoco valeva il bordo dell'azione e l'arancione spariva); il
//    fuoco va fuori, anello staccato di 2 px (outline 2px, offset 2px, colore
//    app-bordo-azione, il fuoco dell'app in core/guscio.css).
//    PREVISIONE sul codice di 79f873c: falliscono bordo e anello dopo i due
//    salti (fase, «Piano e alloggio»), alle due larghezze.
// DATI INVENTATI: autore e foto sono quelli di prova del banco.
const { nuovoTelefono, configura, materiale } = require('./aiuto');

const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

module.exports = {
  nome: 'Foto 0.66.7: «Piano e alloggio» da subito, voci col piano, tutto ciò che manca in una volta',

  async esegui({ browser, app, flow, registro, aiuto }) {
    for (const [nomeForma, forma] of [['390', TELEFONO], ['1536', PC]]) {
      const { contesto, pagina, errori } = await nuovoTelefono(browser, forma);
      await configura(pagina, app.indirizzo, {
        foto: { endpoint: flow.endpoint('foto'), token: 'PROVA', conservaUltime: 10, limiteMB: 20 },
      });
      await pagina.goto(app.indirizzo + '/index.html#/foto');
      await pagina.waitForSelector('#fase');
      await aiuto.attendiMarcatore(pagina, m => m === '|', 'menù pronti senza cantiere');

      // Ciò che l'operatore LEGGE: le etichette dei campi visibili, in ordine.
      const etichetteVisibili = () => pagina.$$eval('section.scheda .campo', campi => campi
        .filter(c => c.offsetParent !== null && getComputedStyle(c).display !== 'none')
        .map(c => (c.querySelector('label') || {}).textContent || '').map(t => t.trim()));
      const motivo = () => pagina.$eval('#avviso-invio', e => e.textContent.replace(/\s+/g, ' ').trim());
      const attendiMotivo = (testo, descrizione) => aiuto.attendi(pagina,
        t => document.querySelector('#avviso-invio').textContent.replace(/\s+/g, ' ').trim() === t,
        descrizione, 10000, testo).catch(() => false);
      // Il bordo `app-attesa`: il colore si risolve dal gettone, non si scrive qui.
      const conBordoAttesa = selettore => pagina.$eval(selettore, e => {
        const campione = document.createElement('span');
        campione.style.color = 'var(--app-attesa)';
        document.body.append(campione);
        const atteso = getComputedStyle(campione).color;
        campione.remove();
        return getComputedStyle(e).borderTopColor === atteso;
      });
      const inVista = selettore => pagina.$eval(selettore, e => {
        const r = e.getBoundingClientRect();
        const barra = document.querySelector('.barra-comandi');
        const fondo = barra ? barra.getBoundingClientRect().top : innerHeight;
        return r.top >= 0 && r.bottom <= fondo;
      });
      const attivo = () => pagina.evaluate(() => (document.activeElement || {}).id || '');
      // 6: bordo e anello del fuoco, coi gettoni risolti dalla pagina.
      const fuocoStaccato = selettore => pagina.$eval(selettore, e => {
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
      const controllaFuoco = async (selettore, nome) => {
        const f = await fuocoStaccato(selettore);
        registro.controlla(`col fuoco ${nome} tiene il bordo app-attesa`, f.fuoco === true && f.bordo === f.attesa, JSON.stringify(f));
        registro.controlla('e il fuoco è un anello staccato: outline 2px app-bordo-azione, offset 2px',
          f.stile === 'solid' && f.spessore === '2px' && f.offset === '2px' && f.colore === f.azione, JSON.stringify(f));
      };
      const toccaMotivo = async () => {
        await pagina.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        // Senza motivo da toccare il controllo dopo fallisce da sé: non si esplode qui.
        await pagina.click('#avviso-invio .avviso', { timeout: 3000 }).catch(() => {});
        await new Promise(r => setTimeout(r, 400));
      };

      // ============================================ 1. campo presente e spento
      registro.titolo(`${nomeForma} px · all'apertura «Piano e alloggio» c'è, sotto la fase, spento`);
      const all = await etichetteVisibili();
      registro.dice('campi a video', all.join(' · '));
      const iFase = all.indexOf('Fase di lavoro');
      registro.controlla('subito sotto «Fase di lavoro» si legge «Piano e alloggio»',
        iFase >= 0 && all[iFase + 1] === 'Piano e alloggio', all.join(' · '));
      registro.controlla('«Unità» non si legge più fra i campi', !all.includes('Unità'), all.join(' · '));
      const spento = await pagina.$eval('#unita', e => ({ spento: e.disabled, testo: e.options[e.selectedIndex] ? e.options[e.selectedIndex].textContent.trim() : '' }));
      registro.controlla('finché la fase non c\'è il menù è spento, con «Scegli prima la fase»',
        spento.spento === true && spento.testo === 'Scegli prima la fase', JSON.stringify(spento));

      // ============================================ 2. tutto ciò che manca, in una volta
      registro.titolo(`${nomeForma} px · con una foto e il cantiere, la barra dice tutto ciò che manca`);
      await pagina.selectOption('#commessa', 'SNZ2.2');
      await aiuto.attendiMarcatore(pagina, m => m === 'SNZ2.2|', 'menù di SNZ2.2');
      await pagina.setInputFiles('#input-galleria', [materiale('foto-cantiere.jpg')]);
      await aiuto.attendi(pagina, () => document.querySelectorAll('.foto-anteprima').length === 1, 'anteprima', 90000);
      const plurale = 'Per inviare mancano: fase, piano e alloggio.';
      await attendiMotivo(plurale, 'motivo al plurale');
      registro.controlla(`la barra dice «${plurale}»`, (await motivo()) === plurale, await motivo());
      registro.controlla('e Invia è spento', await pagina.$eval('#invia', e => e.disabled));
      registro.controlla('il menù della fase, che manca, ha il bordo app-attesa', await conBordoAttesa('#fase'));
      registro.controlla('il cantiere, scelto, non ce l\'ha', !(await conBordoAttesa('#commessa')));
      await toccaMotivo();
      registro.controlla('toccando il motivo si va alla fase: ha il fuoco', (await attivo()) === 'fase', await attivo());
      registro.controlla('e la fase si vede, sopra la barra', await inVista('#fase'));
      await controllaFuoco('#fase', 'la fase');

      // ============================================ 3. voci col piano, singolare
      registro.titolo(`${nomeForma} px · scelta una fase per alloggio: voci «1A · primo piano», «manca» al singolare`);
      await pagina.selectOption('#fase', 'FinituraAlloggi');
      await aiuto.attendiMarcatore(pagina, m => m === 'SNZ2.2|FinituraAlloggi', 'menù di FinituraAlloggi');
      const acceso = await pagina.$eval('#unita', e => !e.disabled);
      registro.controlla('«Piano e alloggio» ora è acceso', acceso);
      registro.controlla('e l\'etichetta resta «Piano e alloggio»',
        (await pagina.$eval('label[for="unita"]', e => e.textContent.trim())) === 'Piano e alloggio');
      const voci = await pagina.$$eval('#unita option', o => Object.fromEntries(o.map(e => [e.value, e.textContent.trim()])));
      registro.dice('voci di esempio', [voci['0A'], voci['1A'], voci['12B'], voci.Tutti].join(' | '));
      registro.controlla('«1A · primo piano»', voci['1A'] === '1A · primo piano', voci['1A']);
      registro.controlla('«0A · piano terra»', voci['0A'] === '0A · piano terra', voci['0A']);
      registro.controlla('«12B · dodicesimo piano»', voci['12B'] === '12B · dodicesimo piano', voci['12B']);
      registro.controlla('«Tutti gli alloggi» resta com\'è', voci.Tutti === 'Tutti gli alloggi', voci.Tutti);
      const singolare = 'Per inviare manca: piano e alloggio.';
      await attendiMotivo(singolare, 'motivo al singolare');
      registro.controlla(`la barra dice «${singolare}»`, (await motivo()) === singolare, await motivo());
      registro.controlla('«Piano e alloggio» ha il bordo app-attesa', await conBordoAttesa('#unita'));
      registro.controlla('la fase, scelta, non ce l\'ha più', !(await conBordoAttesa('#fase')));
      await toccaMotivo();
      registro.controlla('toccando il motivo si va a «Piano e alloggio»: ha il fuoco', (await attivo()) === 'unita', await attivo());
      registro.controlla('e si vede, sopra la barra', await inVista('#unita'));
      await controllaFuoco('#unita', '«Piano e alloggio»');
      const gemella = await pagina.$eval('#gemella-unita', e => e.textContent.trim());
      registro.controlla('la riga delle parti comuni resta (decisione di Francesco del 10/10/2026)',
        gemella === 'Per le parti comuni usa la fase Finitura parti comuni interne.', gemella);

      // ============================================ 4. il dato che viaggia non cambia
      registro.titolo(`${nomeForma} px · il dato che viaggia è quello di prima`);
      await pagina.selectOption('#unita', '1A');
      await aiuto.attendi(pagina, () => !document.querySelector('#invia').disabled, 'Invia acceso', 10000);
      registro.controlla('scelto l\'alloggio la barra è vuota', (await motivo()) === '', await motivo());
      registro.controlla('e nessun campo ha più il bordo', !(await conBordoAttesa('#unita')));
      const prima = flow.stato.ricevuti.length;
      await pagina.click('#invia');
      await aiuto.attendi(pagina, () => document.querySelectorAll('#lista-coda .badge-inviata').length >= 1, 'foto Inviata', 90000);
      const payload = flow.stato.ricevuti.slice(prima).find(r => r && 'tipo' in r) || {};
      registro.controlla('piano «P1» e unità «1A», come prima', payload.piano === 'P1' && payload.unita === '1A',
        JSON.stringify({ piano: payload.piano, unita: payload.unita }));

      // ============================================ 5. «Piano» e campo che sparisce
      registro.titolo(`${nomeForma} px · fase per piano: il campo si chiama «Piano»; fase senza livelli: sparisce`);
      await pagina.setInputFiles('#input-galleria', [materiale('foto-cantiere.jpg')]);
      await aiuto.attendi(pagina, () => document.querySelectorAll('.foto-anteprima').length === 1, 'anteprima', 90000);
      await pagina.selectOption('#commessa', 'SNZ2.2');
      await aiuto.attendiMarcatore(pagina, m => m.startsWith('SNZ2.2|'), 'menù di SNZ2.2');
      await pagina.selectOption('#fase', 'Strutture');
      await aiuto.attendiMarcatore(pagina, m => m === 'SNZ2.2|Strutture', 'menù di Strutture');
      const conPiano = await etichetteVisibili();
      registro.dice('campi a video', conPiano.join(' · '));
      const iF = conPiano.indexOf('Fase di lavoro');
      registro.controlla('sotto la fase il campo si chiama «Piano»', conPiano[iF + 1] === 'Piano', conPiano.join(' · '));
      registro.controlla('e «Piano e alloggio» non si legge', !conPiano.includes('Piano e alloggio'), conPiano.join(' · '));
      await attendiMotivo('Per inviare manca: piano.', 'motivo col piano');
      registro.controlla('la barra dice «Per inviare manca: piano.»', (await motivo()) === 'Per inviare manca: piano.', await motivo());
      registro.controlla('il «Piano» ha il bordo app-attesa', await conBordoAttesa('#piano'));
      await pagina.selectOption('#fase', 'Bonifica');
      await aiuto.attendiMarcatore(pagina, m => m === 'SNZ2.2|Bonifica', 'menù di Bonifica');
      const senza = await etichetteVisibili();
      registro.dice('campi a video', senza.join(' · '));
      registro.controlla('con Bonifica né «Piano» né «Piano e alloggio»: il campo è sparito',
        !senza.includes('Piano') && !senza.includes('Piano e alloggio'), senza.join(' · '));
      await aiuto.attendi(pagina, () => !document.querySelector('#invia').disabled, 'Invia acceso', 10000).catch(() => false);
      registro.controlla('e Invia è acceso, la barra vuota',
        !(await pagina.$eval('#invia', e => e.disabled)) && (await motivo()) === '', await motivo());
      await pagina.click('#invia');
      await aiuto.attendi(pagina, () => document.querySelectorAll('#lista-coda .badge-inviata').length >= 2, 'seconda foto Inviata', 90000);

      // ============================================ 6. anche il cantiere e la foto
      registro.titolo(`${nomeForma} px · senza cantiere e senza foto: si dicono anche quelli`);
      await pagina.selectOption('#fase', 'FinituraAlloggi');
      const tutto = 'Per inviare mancano: cantiere, piano e alloggio, foto.';
      await attendiMotivo(tutto, 'motivo senza cantiere e foto');
      registro.controlla(`scelta solo la fase, la barra dice «${tutto}»`, (await motivo()) === tutto, await motivo());
      registro.controlla('il cantiere ha il bordo app-attesa', await conBordoAttesa('#commessa'));
      await toccaMotivo();
      registro.controlla('toccando il motivo si va al cantiere: ha il fuoco', (await attivo()) === 'commessa', await attivo());

      registro.controllaConsole(errori);
      await contesto.close();
    }
  },
};
