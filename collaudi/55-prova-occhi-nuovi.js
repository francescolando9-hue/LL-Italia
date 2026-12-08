// Collaudo 55 — correzioni della prova «a occhi nuovi» (0.62.0, parte A).
//
// Fonte: ritorno della prova dell'08/12/2026 (75 rilievi) e riparto del
// Designer (49 all'App). Ogni caso porta il numero del rilievo. Dati inventati:
// la persona «Carla Neri», indirizzi del server finto, token di collaudo.
//
// Lo stato «registrato» è scritto come lo scrive l'app dopo il controllo col
// server (`llitalia.accesso`, controllato adesso: nessun ricontrollo
// all'avvio); la registrazione vera la provano il 49 e il 51.
//
// PREVISIONE, scritta prima di girarlo (sul codice della 0.61.0 i casi marcati
// «nuovo» falliscono):
//  66  registrato con le sole Segnalazioni: `#/bolle`, `#/bolle/impostazioni`,
//      `#/foto` e `#/stato-fatture` mostrano «Questo modulo non è attivo per
//      te.» e nessun comando del modulo (nuovo); `#/segnalazioni` si apre; un
//      dispositivo NON registrato apre `#/bolle` come prima;
//  17  dispositivo nuovo (niente salvato): il campo Token di Bolle e di Foto è
//      vuoto (nuovo); un dispositivo col vecchio «collaudo» salvato lo vede
//      vuoto (nuovo);
//  18  «Salva» con l'indirizzo vuoto, senza ponte: la conferma dice che le
//      bolle non partono, tono «attenzione» (nuovo);
//  19  dopo un salvataggio riuscito, indirizzo «abc» e «Salva»: il browser
//      blocca; a video NON resta «Impostazioni salvate.», c'è «Non salvato:
//      controlla …» (nuovo); lo stesso con «conserva» a -5;
//  12  il tipo del dispositivo: telefono 390 a tocco → «telefono» (nuovo: il
//      browser di prova non dice «Mobile»); PC 1536 col mouse → «pc»;
//  43  il menù «deve passare» non offre chi agisce né chi ce l'ha in carico (nuovo);
//  46  cambio data del to do: 01/01/2020 → «La data è già passata…» senza
//      richiesta (nuovo); data vuota → «Scegli la nuova data.»;
//   1  benvenuto da PC, «Salva e continua» senza nome: la pagina dice «Scegli il
//      tuo nome dall'elenco.» (nuovo);
//   2  prima del nome la barra a sinistra non ha voci (nuovo); dopo sì;
//   9  la registrazione dice «Almeno 3 lettere.» (nuovo);
//  14  «Cerca aggiornamenti» con la stessa versione sul server: «Sei aggiornato:
//      … (0.x.y).» (nuovo: diceva la regola, non l'esito);
//  31  «Ricarica dal server» con 0 bolle sul server e 2 nello storico: la frase
//      dice che qui ce ne sono 2 (nuovo: diceva «non ci sono bolle»);
//  16  «Riparti col conteggio di oggi» senza «SharePoint» e «server» (nuovo);
//  50  notifiche negate: «tocca «Attiva le notifiche»», non «di nuovo» (nuovo);
//  48  elenco vuoto coi filtri di partenza: «Nessuna segnalazione aperta.»
//      (nuovo: la funzione non c'era); con un cantiere: «… con questi filtri.»;
//  45  to do «— per Nome»: «per conto di Nome», «non ancora in Planner» (nuovo);
//  25  coda vuota: accanto a «Invia» spento il perché (nuovo);
//  44  sotto il testo «Scrivi l'alloggio, non il nome del cliente.»: lo tiene il Designer (S9, 08/12 23:38), che protegge i dati dei clienti;
//  23  indirizzi delle Segnalazioni con aria-label (nuovo);
//   7  «non configurato»: «il link o il QR» (nuovo: solo il QR, che un PC non inquadra);
//  10  attesa della registrazione: il codice si scrive nella pagina Gestione (nuovo);
//  29  doppio tocco su «Invia»: «scattate» 2 e numeri 1, 2 per 2 bolle (nuovo:
//      la seconda conferma riservava un numero in più e contava una foto in più);
//  M2  non registrato: «Collega questo dispositivo» apre #/collega (nuovo);
//      un testo qualunque → frase sotto il campo; il link → #/invito (nuovo);
//  §3  «Deve passare a»: registrato → i nomi letti dal server (`destinatari`);
//      non registrato → l'elenco fisso; frase di destinatario_non_ammesso (nuovo);
//   0  nessun errore in console.
const { nuovoTelefono, materiale } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0620';
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

module.exports = {
  nome: 'Correzioni della prova a occhi nuovi (0.62.0)',

  async esegui({ browser, app, flow, registro }) {
    const tutti = [];
    const apri = async ({ registrato = false, moduli = ['bolle', 'foto', 'segnalazioni'], pc = false, extra = {}, autore = 'Carla Neri', conSegn = true, ruoli = ['firma', 'apre'] } = {}) => {
      const t = await nuovoTelefono(browser, pc ? { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false } : {});
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await t.pagina.evaluate(d => {
        localStorage.clear();
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: d.autore }));
        if (d.conSegn) localStorage.setItem('llitalia.segnalazioni', JSON.stringify(d.segn));
        for (const [k, v] of Object.entries(d.extra)) localStorage.setItem(k, JSON.stringify(v));
        if (d.registrato) {
          localStorage.setItem('llitalia.accesso', JSON.stringify({
            registrato: true, controllatoIl: new Date().toISOString(),
            persona: { id: 'carla-neri', nome: 'Carla Neri', ufficio: '', tipo: 'persona', firma: 'Carla Neri' },
            moduli: d.moduli, ruoli: d.ruoli,
            dispositivo: { nome: 'Telefono di Carla', tipo: 'telefono', abilitato: '2026-12-01T08:00:00.000Z' },
          }));
        }
      }, {
        registrato, moduli, extra, autore, conSegn, ruoli,
        segn: { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN },
      });
      return t;
    };
    const vai = async (p, hash) => {
      await p.goto(`${app.indirizzo}/index.html${hash}`);
      await p.waitForSelector('#vista > *', { state: 'attached' });
      await p.waitForTimeout(300);
    };

    // --- 66 Moduli non assegnati --------------------------------------------------------
    registro.titolo('66 Registrato con le sole Segnalazioni: le pagine degli altri moduli non si aprono');
    const R = await apri({ registrato: true, moduli: ['segnalazioni'] });
    const r = R.pagina;
    for (const hash of ['#/bolle', '#/bolle/impostazioni', '#/foto']) {
      await vai(r, hash);
      const chiuso = await testo(r, '#modulo-non-attivo');
      const comandi = await r.$$eval('#invia, #scatta, #fotografa, input[type=file], #modulo-imp-bolle', l => l.length);
      registro.controlla(`${hash}: «Questo modulo non è attivo per te.» e 0 comandi del modulo`, chiuso.includes('Questo modulo non è attivo per te.') && comandi === 0, `${comandi} comandi; ${chiuso.slice(0, 80)}`);
    }
    // Lo Stato fatture spento lo dice il modulo, con la sua frase (collaudo 49).
    await vai(r, '#/stato-fatture');
    await r.waitForTimeout(1500);
    const sfSpento = await testo(r, '#vista');
    registro.controlla('#/stato-fatture: niente ricerca, la frase del modulo «spento per te»', !(await r.$('#sf-cerca')) && /spento per te/.test(sfSpento), sfSpento.slice(0, 120));
    await vai(r, '#/segnalazioni');
    registro.controlla('#/segnalazioni (assegnato) si apre', !(await r.$('#modulo-non-attivo')));
    // Non registrato: la firma viene dall'elenco chiuso dei nomi (core/operatori.js).
    const N = await apri({ registrato: false, autore: 'Paolo Sanzarello' });
    await vai(N.pagina, '#/bolle');
    registro.controlla('non registrato: #/bolle si apre come prima', !(await N.pagina.$('#modulo-non-attivo')) && Boolean(await N.pagina.$('#invia')));

    // --- 17 Token predefinito ----------------------------------------------------------------
    registro.titolo('17 Dispositivo nuovo: il Token di Bolle e di Foto è vuoto');
    const V = await apri({ autore: 'Paolo Sanzarello', conSegn: false });
    const v = V.pagina;
    for (const modulo of ['bolle', 'foto']) {
      await vai(v, `#/${modulo}/impostazioni`);
      const token = await v.$eval('#token', e => e.value).catch(() => 'assente');
      registro.controlla(`${modulo}: Token vuoto su un dispositivo nuovo`, token === '', `«${token}»`);
    }
    const W = await apri({ autore: 'Paolo Sanzarello', conSegn: false, extra: { 'llitalia.bolle': { endpoint: '', token: 'collaudo', conservaUltime: 20 }, 'llitalia.foto': { endpoint: '', token: 'collaudo', conservaUltime: 10 } } });
    for (const modulo of ['bolle', 'foto']) {
      await vai(W.pagina, `#/${modulo}/impostazioni`);
      const token = await W.pagina.$eval('#token', e => e.value).catch(() => 'assente');
      registro.controlla(`${modulo}: il vecchio «collaudo» salvato si legge vuoto`, token === '', `«${token}»`);
    }

    // --- 18 e 19 Conferma del salvataggio -----------------------------------------------------
    // La conferma si svuota prima del tocco: si legge solo quella che il tocco produce.
    const salvaBolle = async p => {
      await p.$eval('#conferma', e => { e.textContent = ''; e.classList.add('nascosto'); });
      await p.click('#modulo-imp-bolle button[type=submit]');
      await p.waitForSelector('#conferma:not(.nascosto)', { timeout: 5000 }).catch(() => {});
    };
    registro.titolo('18 «Salva» senza indirizzo: la conferma dice che le bolle non partono');
    await vai(v, '#/bolle/impostazioni');
    await salvaBolle(v);
    const c18 = await v.$eval('#conferma', e => ({ t: e.innerText, tono: e.dataset.tono || '', vis: !e.classList.contains('nascosto') }));
    registro.controlla('conferma visibile, tono «attenzione», dice che non partono', c18.vis && c18.tono === 'attenzione' && /non partono/.test(c18.t), JSON.stringify(c18));

    registro.titolo('19 Salvataggio bloccato dal browser: a video non resta «Impostazioni salvate.»');
    await v.fill('#endpoint', flow.endpoint('flow-bolle-19'));
    await salvaBolle(v);
    const salvata = await v.$eval('#conferma', e => e.innerText);
    registro.controlla('primo salvataggio riuscito: «Impostazioni salvate.»', salvata.startsWith('Impostazioni salvate.'), salvata);
    for (const [campo, valore] of [['#endpoint', 'abc'], ['#conserva', '-5']]) {
      await vai(v, '#/bolle/impostazioni');
      await v.fill('#endpoint', flow.endpoint('flow-bolle-19'));
      await salvaBolle(v);
      await v.fill(campo, valore);
      await v.click('#modulo-imp-bolle button[type=submit]'); // senza svuotare: è il caso del rilievo
      await v.waitForTimeout(200);
      const c = await v.$eval('#conferma', e => ({ t: e.innerText, vis: !e.classList.contains('nascosto') }));
      const salvato = await v.evaluate(() => JSON.parse(localStorage.getItem('llitalia.bolle') || '{}'));
      registro.controlla(`${campo} = ${valore}: niente «Impostazioni salvate.», c'è «Non salvato: controlla …»`, c.vis && !/Impostazioni salvate/.test(c.t) && /^Non salvato: controlla/.test(c.t), JSON.stringify(c));
      registro.controlla(`${campo} = ${valore}: il valore sbagliato non è salvato`, salvato.endpoint !== 'abc' && salvato.conservaUltime !== -5, JSON.stringify(salvato));
    }

    // --- 12 Telefono o PC ---------------------------------------------------------------------
    registro.titolo('12 Il tipo del dispositivo: telefono a tocco e stretto, PC largo');
    const tipo = p => p.evaluate(async () => (await import('./core/accesso.js')).tipoDispositivo());
    registro.controlla('telefono 390×844 a tocco (user agent senza «Mobile»): «telefono»', (await tipo(v)) === 'telefono', await tipo(v));
    const P = await apri({ pc: true, autore: 'Paolo Sanzarello' });
    registro.controlla('PC 1536×864 col mouse: «pc»', (await tipo(P.pagina)) === 'pc', await tipo(P.pagina));

    // --- 43 e 46 Segnalazioni ------------------------------------------------------------------
    registro.titolo('43 Il menù «deve passare» non offre chi la tiene già; 46 la data passata del to do');
    const menu = await v.evaluate(async () => {
      const m = await import('./modules/segnalazioni/index.js');
      if (typeof m.opzioniPassaggio !== 'function') return null;
      const d = document.createElement('select');
      d.innerHTML = m.opzioniPassaggio(['Paolo Sanzarello', 'Riccardo Zaccaro'], '— scegli chi —');
      return [...d.options].map(o => o.value).filter(Boolean);
    }).catch(() => null);
    registro.controlla('43: né chi agisce né chi ce l\'ha in carico fra le scelte', Array.isArray(menu) && menu.length > 0 && !menu.includes('Paolo Sanzarello') && !menu.includes('Riccardo Zaccaro'), JSON.stringify(menu));
    const date = await v.evaluate(async () => {
      const t = await import('./modules/segnalazioni/todo.js');
      const passata = await t.cambiaScadenza({ idTask: 'T-prova', operatore: 'Paolo Sanzarello', scadenzaPrima: '', scadenza: '20200101' });
      const vuota = await t.cambiaScadenza({ idTask: 'T-prova', operatore: 'Paolo Sanzarello', scadenzaPrima: '', scadenza: '' });
      return { passata, vuota };
    });
    registro.controlla('46: data del 01/01/2020 → «La data è già passata…», niente richiesta', date.passata.caso === 'passata' && /già passata/.test(date.passata.frase), JSON.stringify(date.passata));
    registro.controlla('46: data vuota → «Scegli la nuova data.»', date.vuota.caso === 'vuota', JSON.stringify(date.vuota));

    // --- 1, 2 e 9 Primo avvio ------------------------------------------------------------------
    registro.titolo('1, 2, 9 Primo avvio da PC: nome mancante detto, barra senza voci, «Almeno 3 lettere.»');
    const B = await apri({ pc: true, autore: '', conSegn: false });
    const b = B.pagina;
    await vai(b, '#/');
    await b.waitForSelector('#modulo-benvenuto');
    await b.click('#modulo-benvenuto button[type=submit]');
    await b.waitForTimeout(200);
    const errore1 = await b.$eval('#benvenuto-errore', e => (e.classList.contains('nascosto') ? '' : e.innerText)).catch(() => '');
    registro.controlla('1: «Salva e continua» senza nome → «Scegli il tuo nome dall\'elenco.» nella pagina', errore1 === 'Scegli il tuo nome dall\'elenco.', `«${errore1}»`);
    const vociPrima = await b.$$eval('#barra-moduli .voce-moduli', x => x.length);
    registro.controlla('2: prima del nome la barra non ha voci da toccare', vociPrima === 0, `${vociPrima} voci`);
    await b.selectOption('#autore', 'Paolo Sanzarello');
    await b.click('#modulo-benvenuto button[type=submit]');
    await b.waitForSelector('#barra-moduli .voce-moduli', { timeout: 5000 }).catch(() => {});
    const vociDopo = await b.$$eval('#barra-moduli .voce-moduli', x => x.length);
    registro.controlla('2: scelto il nome, le voci ci sono', vociDopo > 0, `${vociDopo} voci`);
    await vai(N.pagina, '#/registrazione');
    registro.controlla('9: la registrazione dice «Almeno 3 lettere.» accanto al nome', (await testo(N.pagina, '#registrazione')).includes('Almeno 3 lettere.'), (await testo(N.pagina, '#registrazione')).slice(0, 120));

    // --- 14 Cerca aggiornamenti ------------------------------------------------------------------
    registro.titolo('14 «Cerca aggiornamenti» dice l\'esito');
    await vai(N.pagina, '#/informazioni');
    await N.pagina.click('#cerca-aggiornamenti');
    await N.pagina.waitForFunction(() => !/in corso/.test(document.querySelector('#esito-aggiornamento').innerText), null, { timeout: 15000 }).catch(() => {});
    const esito14 = await testo(N.pagina, '#esito-aggiornamento');
    registro.controlla('stessa versione sul server: «Sei aggiornato…» con il numero', /^Sei aggiornato: .*\(\d+\.\d+\.\d+\)\.$/.test(esito14), esito14);

    // --- 31 Ricarica dal server senza contraddire lo storico ------------------------------------
    registro.titolo('31 «Ricarica dal server» con 0 bolle sul server e 2 qui: la frase non contraddice l\'elenco');
    await N.pagina.evaluate(async () => {
      const c = await import('./modules/bolle/coda.js');
      for (const n of [1, 2]) {
        await c.registraInvio({ id: `prova-31-${n}`, cantiere: 'MAR', autore: 'Paolo Sanzarello', timestampDispositivo: new Date().toISOString(), inviatoIl: Date.now(), progressivo: n });
      }
    });
    flow.stato.risposte = async (dati, _n, url) => (url.startsWith('/segnalazioni-elenco') && dati && dati.storico ? { stato: 200, corpo: { modalita: 'storico', righe: [], giorni: 60 } } : 202);
    await vai(N.pagina, '#/bolle/storico');
    await N.pagina.click('#ricarica-server');
    await N.pagina.waitForFunction(() => !/in corso/.test(document.querySelector('#esito-server').innerText), null, { timeout: 15000 }).catch(() => {});
    const esito31 = await testo(N.pagina, '#esito-server');
    flow.stato.risposte = null;
    registro.controlla('non dice «non ci sono bolle» con 2 bolle a video: dice che qui ce ne sono 2', !/^Sul server non ci sono/.test(esito31) && /qui ce ne sono 2/.test(esito31), esito31);

    // --- 11 Registrato: perché il campo del nome non c'è più --------------------------------
    registro.titolo('11 Registrato: la riga dice che il nome viene dal gestionale');
    const R11 = await apri({ registrato: true, moduli: ['segnalazioni'], conSegn: false });
    await vai(R11.pagina, '#/impostazioni');
    await R11.pagina.waitForSelector('#dispositivo-di', { timeout: 5000 }).catch(() => {});
    const riga11 = await testo(R11.pagina, '#nome-dal-gestionale');
    registro.controlla('«L\'app usa questo nome al posto di quello scelto prima. Lo cambia Francesco dal gestionale.»',
      /^L'app usa questo nome al posto di quello scelto prima\. Lo cambia Francesco dal gestionale\.$/.test(riga11) && !(await R11.pagina.$('#autore')), `«${riga11}»`);

    // --- 21 Gli stessi nomi dei campi in Bolle, Foto e Segnalazioni ---------------------------
    // Le Segnalazioni collegate alle funzioni portano il ponte: Bolle e Foto dicono «di riserva».
    registro.titolo('21 «Indirizzo di invio» e «Codice di accesso» in tutti i moduli');
    const P21 = await apri({ pc: true, autore: 'Paolo Sanzarello' });
    const etichette21 = [];
    for (const hash of ['#/bolle/impostazioni', '#/foto/impostazioni', '#/segnalazioni/impostazioni']) {
      await vai(P21.pagina, hash);
      etichette21.push(await P21.pagina.$$eval('label[for="endpoint"], label[for="token"]', l => l.map(e => e.textContent.trim()).join(' + ')).catch(() => ''));
    }
    registro.controlla('«Indirizzo di invio (URL)» (di riserva col ponte) + «Codice di accesso», nei tre moduli',
      etichette21.every(e => /^Indirizzo di invio \(URL\)(, di riserva)? \+ Codice di accesso$/.test(e)), JSON.stringify(etichette21));

    // --- Frasi della prova: 16, 25, 44, 45, 48, 50, 23 -------------------------------------
    registro.titolo('16, 25, 44, 45, 48, 50, 23 Le frasi che non si capivano');
    const frasi = await v.evaluate(async () => {
      const bolle = (await import('./modules/bolle/index.js')).default;
      const noti = await import('./modules/segnalazioni/notifiche.js');
      const pc = await import('./modules/segnalazioni/da-pc.js');
      const todo = await import('./modules/segnalazioni/todo.js');
      const d = document.createElement('ul');
      d.innerHTML = todo.righeTodo([{ idTask: 'T-45', assegnatario: 'paolo.sanzarello@esempio.it', stato: 'Pending', titolo: 'Perdita in bagno — per Riccardo Zaccaro', scadenza: '' }], false);
      return {
        azzera: bolle.azzeraGiorno.spiegazione.join(' '),
        negate: noti.FRASI_NOTIFICHE.negate,
        vuoto: typeof pc.fraseVuoto === 'function' ? pc.fraseVuoto({ commessa: '', stato: 'Aperta', tocca: '', alloggio: '' }) : 'assente',
        vuotoFiltri: typeof pc.fraseVuoto === 'function' ? pc.fraseVuoto({ commessa: 'MAR', stato: 'Aperta', tocca: '', alloggio: '' }) : 'assente',
        todo: d.innerText.replace(/\s+/g, ' ').trim(),
      };
    });
    registro.controlla('16: «Riparti col conteggio» senza «SharePoint» né «server»', !/SharePoint|server/.test(frasi.azzera), frasi.azzera.slice(0, 120));
    registro.controlla('50: notifiche negate: dice quale pulsante toccare, non «di nuovo»', !/di nuovo/.test(frasi.negate) && /«Attiva le notifiche»/.test(frasi.negate), frasi.negate);
    registro.controlla('48: elenco vuoto coi filtri di partenza → «Nessuna segnalazione aperta.»', frasi.vuoto === 'Nessuna segnalazione aperta.', frasi.vuoto);
    registro.controlla('48: con un cantiere scelto → «… con questi filtri.»', frasi.vuotoFiltri === 'Nessuna segnalazione con questi filtri.', frasi.vuotoFiltri);
    registro.controlla('45: il to do dice per conto di chi, e cosa aspetta «in preparazione»', /To do per Paolo Sanzarello per conto di Riccardo Zaccaro/.test(frasi.todo) && /non ancora in Planner/.test(frasi.todo) && !/— per /.test(frasi.todo), frasi.todo);
    await vai(v, '#/bolle');
    const perche = await testo(v, '#avviso-cantiere');
    registro.controlla('25: a coda vuota «Invia» spento si spiega', (await v.$eval('#invia', e => e.disabled)) && /fotografa la bolla/.test(perche), `«${perche}»`);
    await vai(v, '#/segnalazioni/nuova');
    const detta = await testo(v, '#avviso-detta');
    registro.controlla('44: sotto il testo la frase tenuta dal Designer (S9): «Scrivi l\'alloggio, non il nome del cliente.»', detta === 'Scrivi l\'alloggio, non il nome del cliente.', `«${detta}»`);
    await vai(v, '#/segnalazioni/impostazioni');
    const nomi = await v.$$eval('#endpoint, #endpoint-elenco', l => l.map(e => e.getAttribute('aria-label') || ''));
    registro.controlla('23: i due indirizzi hanno un nome per il lettore di schermo', nomi.length === 2 && nomi.every(n => /Indirizzo/.test(n)), JSON.stringify(nomi));

    registro.titolo('7, 10 La registrazione da PC: link oltre al QR, il codice a distanza');
    const reg = await v.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const r = await import('./core/registrazione.js');
      const sf = await import('./modules/stato-fatture/servizio.js').catch(() => ({}));
      return { acc: a.FRASI_ACCESSO.non_configurato, codice: r.FRASE_CODICE_A_DISTANZA || '', sf: (sf.FRASI || sf.FRASI_SERVIZIO || {}).non_configurato || '' };
    });
    registro.controlla('7: «non configurato» offre il link, non solo il QR', /il link o il QR/.test(reg.acc), reg.acc);
    registro.controlla('10: la pagina d\'attesa dice dove si usa il codice', /pagina Gestione/.test(reg.codice), reg.codice);

    // --- §3 «Deve passare a» dal gestionale (decisione di Francesco dell'08/12/2026) ---------
    registro.titolo('§3 «Deve passare a»: registrato → nomi del gestionale; non registrato → elenco fisso');
    flow.stato.risposte = async (dati, _n, url) => (url.startsWith('/segnalazioni-elenco') && dati && dati.destinatari
      ? { stato: 200, corpo: { esito: 'ok', modalita: 'destinatari', nomi: ['Mario Inventato', 'Riunione'] } } : 202);
    const letti = await N.pagina.evaluate(async () => (await import('./modules/segnalazioni/invio.js')).leggiDestinatari().catch(e => `errore ${e.message}`));
    flow.stato.risposte = null;
    registro.controlla('la lettura `destinatari` salva i nomi del server', JSON.stringify(letti) === '["Mario Inventato","Riunione"]', JSON.stringify(letti));
    const menuDi = p => p.evaluate(async () => {
      const m = await import('./modules/segnalazioni/index.js');
      const d = document.createElement('select');
      d.innerHTML = m.opzioniPassaggio(['Carla Neri'], '— scegli chi —');
      return [...d.options].map(o => o.value).filter(Boolean);
    });
    const menuNonReg = await menuDi(N.pagina);
    registro.controlla('non registrato: l\'elenco fisso, anche coi nomi del server salvati', menuNonReg.includes('Enzo Santovito') && !menuNonReg.includes('Mario Inventato'), JSON.stringify(menuNonReg));
    // Un registrato senza letture (niente indirizzo): la firma mancante del finto
    // registrato lo farebbe tornare «non registrato» alla prima lettura.
    const R3 = await apri({ registrato: true, moduli: ['segnalazioni'], conSegn: false });
    const r3 = R3.pagina;
    await vai(r3, '#/informazioni');
    await r3.evaluate(() => localStorage.setItem('llitalia.segnalazioni.destinatari', JSON.stringify(['Carla Neri', 'Mario Inventato', 'Riunione'])));
    const menuReg = await menuDi(r3);
    registro.controlla('registrato: i nomi del gestionale, senza chi la tiene', JSON.stringify(menuReg) === '["Mario Inventato","Riunione"]', JSON.stringify(menuReg));
    const fraseRifiuto = await r3.evaluate(async () => (await import('./modules/segnalazioni/invio.js')).RIFIUTI_DEFINITIVI.destinatario_non_ammesso || '');
    registro.controlla('il rifiuto «destinatario_non_ammesso» ha la sua frase', /^Non registrato: la persona scelta non riceve segnalazioni/.test(fraseRifiuto), fraseRifiuto);

    // --- Momento 2 «Collega questo dispositivo» ---------------------------------------------
    registro.titolo('Momento 2 «Collega questo dispositivo»: il link incollato, anche da PC');
    const C = await apri({ pc: true, autore: 'Paolo Sanzarello', conSegn: false });
    const cp = C.pagina;
    await vai(cp, '#/impostazioni');
    const vaiCollega = await cp.$eval('#vai-collega', a => a.getAttribute('href')).catch(() => '');
    registro.controlla('impostazioni: «Collega questo dispositivo» verso #/collega; senza configurazione niente «Configura un altro telefono»',
      vaiCollega === '#/collega' && !(await cp.$('#configura-altro')), `«${vaiCollega}»`);
    await vai(cp, '#/collega');
    await cp.waitForSelector('#collega', { timeout: 5000 }).catch(() => {});
    const collega = await testo(cp, '#collega');
    registro.controlla('pagina: «Collega questo dispositivo», i tre passi, «Collega» unico pieno e la riga per la registrazione',
      /Collega questo dispositivo/.test(collega) && (await cp.$$eval('#collega ol li', l => l.length).catch(() => 0)) === 3
      && (await cp.$$eval('#vista .btn-primario', l => l.map(b => b.id))).join() === 'collega-vai'
      && (await cp.$eval('#vai-registrazione', a => a.getAttribute('href')).catch(() => '')) === '#/registrazione', collega.slice(0, 160));
    registro.controlla('da PC niente «Inquadra il QR»', !(await cp.$('#collega-qr')));
    if (await cp.$('#collega-link')) {
      await cp.fill('#collega-link', 'ciao, ecco il link');
      await cp.click('#collega-vai');
      const errLink = await testo(cp, '#collega-errore');
      registro.controlla('un testo che non è un invito: la frase sotto il campo, si resta qui', /^Questo non è un link d'invito/.test(errLink) && (await cp.evaluate(() => location.hash)) === '#/collega', `«${errLink}»`);
      await cp.fill('#collega-link', `https://esempio.it/app/index.html#/invito?i=${'A'.repeat(43)}&n=Mario%20Rossi`);
      registro.controlla('modificato il campo, l\'errore sparisce', (await testo(cp, '#collega-errore')) === '');
      await cp.click('#collega-vai');
      await cp.waitForFunction(() => location.hash.startsWith('#/invito'), null, { timeout: 5000 }).catch(() => {});
      registro.controlla('un link d\'invito incollato porta alla pagina dell\'invito', /^#\/invito/.test(await cp.evaluate(() => location.hash)), await cp.evaluate(() => location.hash));
    }

    // --- 29, 30 Doppio tocco su Invia ------------------------------------------------------
    // Sequenza della prova: una bozza, cantiere, doppio clic su «Invia»; poi una
    // seconda bozza e un clic. Prima: scattate 3, numeri con un buco.
    registro.titolo('29, 30 Doppio tocco su «Invia»: un numero per bolla, «scattate» giuste');
    const D = await apri({ autore: 'Paolo Sanzarello', conSegn: false });
    const d = D.pagina;
    const unaBozzaEInvia = async doppio => {
      await vai(d, '#/bolle');
      await d.setInputFiles('#input-galleria', [materiale('bolla.jpg')]);
      await d.waitForFunction(() => document.querySelectorAll('.bolle-anteprima').length === 1, null, { timeout: 60000 });
      await d.selectOption('#cantiere', 'MAR');
      await d.waitForFunction(() => !document.querySelector('#invia').disabled, null, { timeout: 5000 });
      if (doppio) await d.dblclick('#invia'); else await d.click('#invia');
      await d.waitForTimeout(1500);
    };
    await unaBozzaEInvia(true);
    await unaBozzaEInvia(false);
    const dopo = await d.evaluate(async () => {
      const c = await import('./modules/bolle/coda.js');
      const righe = (await c.elenca()).filter(r => r.stato !== 'bozza');
      return { scattate: c.contatoriOggi().scattate, numeri: righe.map(r => r.progressivo).sort((a, b) => a - b) };
    });
    registro.controlla('2 bolle (una col doppio tocco): «scattate» 2 e numeri 1, 2 senza buchi', dopo.scattate === 2 && JSON.stringify(dopo.numeri) === '[1,2]', JSON.stringify(dopo));

    // --- 4 Chi non firma non vede Bolle e Foto ----------------------------------------------
    // La «Riunione» non firma: prima della 0.62.0 aveva le due tessere, e toccandole
    // trovava solo il riquadro «non firma». Le pagine, aperte da un indirizzo, lo dicono ancora.
    registro.titolo('4 La «Riunione» non vede le tessere di Bolle e Foto');
    const R4 = await apri({ autore: 'Riunione', conSegn: false });
    const r4 = R4.pagina;
    await vai(r4, '#/');
    await r4.waitForSelector('.tessera', { timeout: 10000 }).catch(() => {});
    const tessere4 = await r4.$$eval('.tessera', l => l.map(a => a.getAttribute('href')));
    registro.controlla('home della Riunione: niente #/bolle né #/foto, Segnalazioni sì',
      !tessere4.includes('#/bolle') && !tessere4.includes('#/foto') && tessere4.includes('#/segnalazioni'), JSON.stringify(tessere4));
    await vai(r4, '#/bolle');
    await r4.waitForSelector('#senza-firma', { timeout: 10000 }).catch(() => {});
    registro.controlla('#/bolle aperto da indirizzo: il riquadro «non firma» resta', Boolean(await r4.$('#senza-firma')));
    // Revisore 0.62.0: un registrato con Bolle acceso ma senza «firma» apre la
    // pagina e legge «non firma», non «Questo modulo non è attivo per te».
    const R4b = await apri({ registrato: true, moduli: ['bolle', 'segnalazioni'], ruoli: ['apre'], conSegn: false });
    await vai(R4b.pagina, '#/bolle');
    await R4b.pagina.waitForSelector('#senza-firma, #modulo-non-attivo', { timeout: 10000 }).catch(() => {});
    const caso4b = { senzaFirma: Boolean(await R4b.pagina.$('#senza-firma')), nonAttivo: Boolean(await R4b.pagina.$('#modulo-non-attivo')) };
    registro.controlla('registrato con Bolle acceso e senza «firma»: #/bolle dice «non firma», non «modulo non attivo»', caso4b.senzaFirma && !caso4b.nonAttivo, JSON.stringify(caso4b));
    const P4 = await apri({ autore: 'Paolo Sanzarello', conSegn: false });
    await vai(P4.pagina, '#/');
    await P4.pagina.waitForSelector('.tessera', { timeout: 10000 }).catch(() => {});
    const tessereP = await P4.pagina.$$eval('.tessera', l => l.map(a => a.getAttribute('href')));
    registro.controlla('home di chi firma: Bolle e Foto ci sono', tessereP.includes('#/bolle') && tessereP.includes('#/foto'), JSON.stringify(tessereP));

    // --- 42 «Risolto, chiudi» solo per chi la tiene e chi amministra -------------------------
    // Francesco, 08/12/2026 23:40. Paolo coordina: su una segnalazione che tocca a
    // Riccardo vede «Passa», non «Risolto, chiudi»; su una sua, sì. Senza rete
    // (elenco salvato): la scheda non chiede niente al server.
    registro.titolo('42 «Risolto, chiudi» solo a chi la tiene e a chi amministra');
    const S42 = await nuovoTelefono(browser);
    tutti.push(S42);
    await S42.contesto.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => false }); });
    await S42.pagina.goto(app.indirizzo + '/index.html');
    const seg42 = (n, toccaA) => ({
      id: n, idSegnalazione: `00000000-0000-4000-8000-0000000004${n}0`, titolo: `Prova ${n}`, commessa: 'MAR', ambito: 'Alloggio', piano: '', unita: '1A', parteComune: '',
      testo: `Prova ${n}`, apertaDa: 'Enzo Santovito', apertaIl: '20261208100000', stato: 'Aperta', toccaA,
      ultimoIntervento: '20261208100000', ultimoOperatore: 'Enzo Santovito', ultimaNota: '', chiusaDa: '', chiusaIl: '', numeroFoto: 0,
    });
    await S42.pagina.evaluate(el => {
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Paolo Sanzarello' }));
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify({ endpoint: 'http://127.0.0.1:9/segnalazioni-ricevitore', endpointElenco: 'http://127.0.0.1:9/segnalazioni-elenco', token: 'PROVA' }));
      localStorage.setItem('llitalia.segnalazioni.elenco', JSON.stringify({ lettoIl: Date.now(), segnalazioni: el }));
    }, [seg42(1, 'Riccardo Zaccaro'), seg42(2, 'Paolo Sanzarello')]);
    const comandi42 = async n => {
      await S42.pagina.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=00000000-0000-4000-8000-0000000004${n}0`);
      await S42.pagina.waitForSelector('#passa', { timeout: 10000 }).catch(() => {});
      return { passa: Boolean(await S42.pagina.$('#passa')), chiudi: Boolean(await S42.pagina.$('#chiudi')) };
    };
    const altrui42 = await comandi42(1);
    const mia42 = await comandi42(2);
    registro.controlla('tocca a Riccardo: Paolo (coordina) vede «Passa» ma non «Risolto, chiudi»', altrui42.passa && !altrui42.chiudi, JSON.stringify(altrui42));
    registro.controlla('tocca a Paolo: «Risolto, chiudi» c\'è', mia42.passa && mia42.chiudi, JSON.stringify(mia42));
    const frase42 = await S42.pagina.evaluate(async () => (await import('./modules/segnalazioni/invio.js')).RIFIUTI_DEFINITIVI.chiusura_non_ammessa || '');
    registro.controlla('il rifiuto «chiusura_non_ammessa» del server ha la sua frase', /^Non chiusa: la chiude solo chi la tiene o chi amministra/.test(frase42), frase42);

    // --- «Annulla» per 5 secondi dopo «Passa» e «Risolto, chiudi» ----------------------------
    // Francesco, 08/12/2026 23:40. Il passo è salvato subito con `partireDopo`;
    // il motore lo lascia fermo, «Annulla» lo ritira. Numeri: arrivi al flow finto
    // per idSegnalazione, elementi in coda, contatore «fatti».
    registro.titolo('«Annulla»: ritirato entro 5 s → 0 arrivi; allo scadere → 1; pagina chiusa prima → 1');
    const A5 = await apri({ autore: 'Paolo Sanzarello' });
    const a5 = A5.pagina;
    await vai(a5, '#/segnalazioni');
    const arrivi5 = id => flow.stato.ricevuti.filter(r => r && r.idSegnalazione === id && (r.azione === 'passaggio' || r.azione === 'chiusura')).length;
    const accoda5 = (id, azione, ms) => a5.evaluate(async ({ id, azione, ms }) => {
      const c = await import('./modules/segnalazioni/coda.js');
      if (typeof c.ritira !== 'function') return null;
      const i = await import('./modules/segnalazioni/invio.js');
      const prima = c.contatoriOggi().scattate;
      const p = await c.accoda({ idSegnalazione: id, autore: 'Paolo Sanzarello', commessa: 'MAR', azione, passaA: azione === 'passaggio' ? 'Riunione' : '', testo: 'prova', partireDopo: Date.now() + ms, foto: [] });
      i.avvia();
      return { idPasso: p.id, prima };
    }, { id, azione, ms });
    const id1 = '00000000-0000-4000-8000-000000005001';
    const p1 = await accoda5(id1, 'passaggio', 5000);
    await a5.waitForTimeout(1000);
    const r1 = p1 && await a5.evaluate(async ({ idPasso, prima }) => {
      const c = await import('./modules/segnalazioni/coda.js');
      const r = await c.ritira(idPasso);
      return { esito: r.esito, restano: (await c.elenca()).filter(x => x.id === idPasso).length, fatti: c.contatoriOggi().scattate - prima };
    }, p1);
    await a5.waitForTimeout(5500);
    registro.controlla('ritirato dopo 1 s: esito «ritirato», 0 in coda, «fatti» +0, 0 arrivi dopo 6,5 s',
      Boolean(r1) && r1.esito === 'ritirato' && r1.restano === 0 && r1.fatti === 0 && arrivi5(id1) === 0, `${JSON.stringify(r1)} · arrivi ${arrivi5(id1)}`);
    const id2 = '00000000-0000-4000-8000-000000005002';
    const p2 = await accoda5(id2, 'chiusura', 2000);
    await a5.waitForTimeout(500);
    const prima2 = arrivi5(id2);
    await a5.waitForTimeout(3500);
    const tardi2 = p2 && await a5.evaluate(async ({ idPasso }) => (await (await import('./modules/segnalazioni/coda.js')).ritira(idPasso)).esito, p2);
    registro.controlla('non ritirato: 0 arrivi prima dei 2 s, 1 dopo; «Annulla» dopo dice «partito»',
      Boolean(p2) && prima2 === 0 && arrivi5(id2) === 1 && tardi2 === 'partito', `prima ${prima2} · dopo ${arrivi5(id2)} · ${tardi2}`);
    const id3 = '00000000-0000-4000-8000-000000005003';
    const p3 = await accoda5(id3, 'passaggio', 3000);
    await a5.reload();
    await a5.waitForTimeout(6000);
    registro.controlla('pagina ricaricata prima dello scadere: il passo parte una volta (1 arrivo)', Boolean(p3) && arrivi5(id3) === 1, `arrivi ${arrivi5(id3)}`);
    const frasi5 = await a5.evaluate(async () => {
      const m = await import('./modules/segnalazioni/annulla.js').catch(() => ({}));
      return m.FRASI_ANNULLA ? [m.FRASI_ANNULLA.passaggio('Riunione'), m.FRASI_ANNULLA.chiusura(), m.FRASI_ANNULLA.ritirato, m.FRASI_ANNULLA.partito] : [];
    });
    registro.controlla('una frase per caso: passata, chiusa, annullato, troppo tardi', frasi5.length === 4 && new Set(frasi5).size === 4, frasi5.join(' | '));

    // --- 24 «Fotografa» in tutta l'app (Francesco, 08/12/2026 23:40) -------------------------
    registro.titolo('24 «Fotografa» al posto di «Scatta» e «Scatta foto»');
    await vai(P4.pagina, '#/foto');
    await P4.pagina.waitForSelector('#apri-fotocamera, label.btn-primario[for="input-camera"]', { timeout: 10000 }).catch(() => {});
    const foto24 = (await P4.pagina.$eval('#apri-fotocamera, label.btn-primario[for="input-camera"]', e => e.textContent.trim()).catch(() => ''));
    const frasi24 = await P4.pagina.evaluate(async () => {
      const e = await import('./core/errori.js');
      return JSON.stringify(e);
    });
    registro.controlla('Foto: il pulsante dice «📷 Fotografa»', foto24 === '📷 Fotografa', `«${foto24}»`);
    registro.controlla('nelle frasi d\'errore nessun «Scatta foto»', !/Scatta foto/.test(frasi24) && /Fotografa/.test(frasi24));

    // --- Momento 8, revisore: la pagina corretta non si unisce alla bolla di prima --------
    registro.titolo('Momento 8: una bolla mandata su MNG e corretta su MAR sono due righe');
    const gruppi8 = await P4.pagina.evaluate(async () => {
      const s = await import('./modules/bolle/storico.js');
      const r = (idClient, commessa, progressivo) => ({ idClient, idBolla: 'b-prova-1', pagina: 1, pagine: 1, commessa, fase: '', progressivo });
      return s.raggruppaPerBolla([r('c1', 'MNG', 4), r('c2', 'MAR', 9)]).map(g => g.map(x => x.commessa).join('+'));
    });
    registro.controlla('2 gruppi: «MNG» e «MAR»', JSON.stringify(gruppi8) === '["MNG","MAR"]', JSON.stringify(gruppi8));

    // --- 15 «Funzionamento offline»: una frase per caso --------------------------------------
    registro.titolo('15 «Funzionamento offline»: senza service worker, scavalcato, in installazione, attivo');
    const casi15 = await P4.pagina.evaluate(async () => {
      const m = await import('./core/informazioni.js').catch(() => ({}));
      if (!m.casoOffline) return null;
      const casi = await Promise.all([
        {},
        { serviceWorker: { controller: {}, getRegistration: async () => ({ active: {} }) } },
        { serviceWorker: { controller: null, getRegistration: async () => ({ active: {} }) } },
        { serviceWorker: { controller: null, getRegistration: async () => undefined } },
      ].map(n => m.casoOffline(n)));
      return { casi, frasi: casi.map(c => m.FRASI_OFFLINE[c] || '') };
    });
    registro.controlla('4 casi → non_supportato, attivo, scavalcato, in_installazione, ognuno con la sua frase',
      Boolean(casi15) && casi15.casi.join() === 'non_supportato,attivo,scavalcato,in_installazione' && new Set(casi15.frasi.filter(Boolean)).size === 4, JSON.stringify(casi15));

    // --- Testi decisi dal Designer (GraficaDecisioneTesti…2338, §2) --------------------------
    registro.titolo('Testi decisi: C25, S6, S9, S10, F4, A4, A6, A7');
    const R25 = await apri({ registrato: true, moduli: ['segnalazioni'] });
    await vai(R25.pagina, '#/bolle');
    await R25.pagina.waitForSelector('#modulo-non-attivo', { timeout: 10000 }).catch(() => {});
    const c25 = await testo(R25.pagina, '#vista');
    registro.controlla('C25: «Questo modulo non è attivo per te.» con «Torna alla Home», senza la riga di spiegazione',
      /Questo modulo non è attivo per te\./.test(c25) && /Torna alla Home/.test(c25) && !/chiedi a chi amministra/.test(c25), c25.slice(0, 120));
    const n = N.pagina;
    await vai(n, '#/segnalazioni/nuova');
    await n.waitForSelector('#passa-a', { timeout: 10000 }).catch(() => {});
    const s9 = await n.evaluate(() => ({
      foto: [...document.querySelectorAll('.campo > label')].map(l => l.textContent.trim()).find(t => /^Foto/.test(t)) || '',
      galleria: (document.querySelector('label[for="galleria"]') || {}).textContent || '',
      passa: (document.querySelector('label[for="passa-a"]') || {}).textContent || '',
      conta: (document.querySelector('#titolo-conta') || {}).parentElement ? document.querySelector('#titolo-conta').parentElement.textContent.trim() : '',
      clienti: (document.querySelector('#avviso-detta') || {}).textContent || '',
      spiega: /Se scegli un nome/.test(document.body.textContent),
    }));
    registro.controlla('S9: etichette «Foto» e «Deve passare»; «0/40» da solo; «Scrivi l\'alloggio, non il nome del cliente.»; niente «Se scegli un nome»',
      s9.foto === 'Foto' && s9.passa.trim() === 'Deve passare' && /^0\/\d+$/.test(s9.conta) && s9.clienti.trim() === 'Scrivi l\'alloggio, non il nome del cliente.' && !s9.spiega, JSON.stringify(s9));
    registro.controlla('S6: «🖼️ Scegli dalla galleria», come in Bolle', s9.galleria.trim() === '🖼️ Scegli dalla galleria', s9.galleria);
    const s10 = await n.evaluate(async () => {
      const m = await import('./modules/segnalazioni/index.js');
      if (!m.eAncoraApertura) return null;
      const base = { apertaDa: 'Carla Neri', apertaIl: '20261208090000', testo: 'Perde il sifone' };
      return [
        m.eAncoraApertura({ ...base, ultimoOperatore: 'Carla Neri', ultimoIntervento: '20261208090000', ultimaNota: 'Perde il sifone' }),
        m.eAncoraApertura({ ...base, ultimoOperatore: 'Carla Neri', ultimoIntervento: '20261208110000', ultimaNota: 'Passa a Riccardo' }),
        m.eAncoraApertura({ ...base, ultimoOperatore: 'Riccardo Bianchi', ultimoIntervento: '20261208110000', ultimaNota: 'Fatto' }),
      ];
    });
    registro.controlla('S10: aperta da (apertura) · passata da (passo dopo, anche di chi l\'ha aperta)', JSON.stringify(s10) === '[true,false,false]', JSON.stringify(s10));
    await vai(n, '#/foto');
    const f4 = await n.evaluate(() => ({ etichetta: (document.querySelector('label[for="nota"]') || {}).textContent || '', segnaposto: (document.querySelector('#nota') || {}).placeholder || '' }));
    registro.controlla('F4: etichetta «Nota», segnaposto «Facoltativa»', f4.etichetta.trim() === 'Nota' && f4.segnaposto === 'Facoltativa', JSON.stringify(f4));
    await vai(n, '#/informazioni');
    await n.waitForSelector('#id-dispositivo', { timeout: 10000 }).catch(() => {});
    const info = await testo(n, '#vista');
    registro.controlla('A6: «Azzera i contatori di oggi. Storico e numeri restano.»', /Azzera i contatori di oggi\. Storico e numeri restano\./.test(info), info.match(/Riparti col conteggio di oggi.{0,120}/s)?.[0] || '');
    registro.controlla('A4: Informazioni dice «dispositivo», non «telefono», dove l\'app non lo sa', /Identificativo del dispositivo/.test(info) && /Spazio usato sul dispositivo/.test(info) && !/del telefono|sul telefono|questo telefono/.test(info));
    const a7 = await n.evaluate(async () => (await (await fetch('./modules/segnalazioni/index.js')).text()));
    registro.controlla('A7: nessun «SharePoint» nei testi a video di Segnalazioni', !/solo in SharePoint/.test(a7));

    // --- Console ---------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controllaConsole(tutti.flatMap(t => t.errori));
    for (const t of tutti) await t.contesto.close();
  },
};
