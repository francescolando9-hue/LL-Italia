// Identità per dispositivo, lato app (dalla 0.57.0, specifica «identità per
// dispositivo e gestionale»). La parte senza grafica: firma unica, stato
// dell'accesso, moduli per persona, autore dalla persona, firma degli invii.
//
// Il flow finto risponde con le funzioni VERE (funzioni/src/identita.js,
// accesso.js, regole.js) su tabelle in memoria. Le chiavi sono quelle di
// WebCrypto dei browser del collaudo; nessuna chiave su disco. Dati inventati.
//
// Dispositivi: P (non registrato, impostato come Paolo Sanzarello), F
// (amministratore di scorta), R (registrato e assegnato a «Roberta
// (Contabilità)»).
//
// PREVISIONE, scritta prima di girarlo:
//  1  la stringa firmata è uguale in core/firma.js e in funzioni/src/identita.js
//     (4 casi); ogni esito di rifiuto di `accesso` e dell'identità ha la sua
//     frase in FRASI_ACCESSO; ogni rifiuto di un invio firmato ha la sua frase
//     in RIFIUTI_IDENTITA;
//  2  interruttore spento, P non registrato: home con 3 tessere come oggi, 0
//     richieste ad `accesso` all'avvio, nessun database del dispositivo aperto,
//     tendina del nome in Impostazioni; un'apertura di P arriva SENZA firma e,
//     dalla 0.63.0, è rifiutata (403 operatore_non_ammesso: chi non è
//     registrato non apre); P è fra chi usa l'app senza registrazione;
//  3  R chiede la registrazione (codice di 6), F abilita assegnando
//     «Roberta (Contabilità)»; R ricaricata: lo stato dice registrata, home con
//     Bolle, Segnalazioni e Stato fatture e SENZA Foto (spenta per lei), autore
//     «Roberta (Contabilità)», niente tendina in Impostazioni ma «Questo
//     dispositivo è di Roberta (Contabilità)»; firma per bolle sì (ruolo firma);
//  4  un'apertura di R con `operatore` falso nel corpo («Paolo Sanzarello») e la
//     firma: in archivio l'operatore è «Roberta (Contabilità)»; la lettura
//     dell'elenco firmata risponde 200;
//  5  Francesco spegne le Segnalazioni a Roberta: l'apertura firmata → 403
//     `modulo_spento` con la sua frase; ricontrollato l'accesso, la tessera
//     Segnalazioni sparisce;
//  6  interruttore acceso: P senza firma → 401 `solo_registrati`; spento di
//     nuovo, P non è più fermato dall'interruttore (dalla 0.63.0 l'apertura
//     senza firma è 403 operatore_non_ammesso, non 401);
//  7  Francesco revoca R: l'invio firmato → 403 `dispositivo_non_registrato`, R
//     si segna non registrata e il tentativo dopo parte senza firma (dalla
//     0.63.0 rifiutato: 403 operatore_non_ammesso);
//     senza registrazione R torna a vedere tutti i moduli (come oggi);
//  8  0 errori in console.
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0570';

async function apri(browser, app, flow, { autore = '' } = {}) {
  const t = await nuovoTelefono(browser);
  await t.pagina.goto(app.indirizzo + '/index.html');
  await t.pagina.evaluate(({ autore: a, segn }) => {
    if (a) localStorage.setItem('llitalia.app', JSON.stringify({ autore: a }));
    localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
  }, { autore, segn: { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN } });
  return t;
}

const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

// Si ricarica: con lo stesso indirizzo la home resterebbe quella disegnata
// prima, e si conterebbero le tessere vecchie.
async function tessere(p, app) {
  await p.goto(app.indirizzo + '/index.html#/home');
  await p.reload();
  await p.waitForSelector('.griglia-moduli');
  return p.$$eval('.griglia-moduli .tessera', t => t.map(a => a.getAttribute('href')));
}

// Un'apertura costruita a mano (i campi che il ricevitore controlla) e mandata
// come la manda l'app: `conFirma` decide se firmarla.
async function apertura(p, numero, operatore) {
  return p.evaluate(async ({ n, op }) => {
    const a = await import('./core/accesso.js');
    const s = JSON.parse(localStorage.getItem('llitalia.segnalazioni'));
    const corpo = await a.conFirma({
      token: s.token, azione: 'apertura', idClient: `cli-${n}-0570`, idSegnalazione: `seg-${n}-0570`, operatore: op, passaA: '', titolo: 'Prova',
      testo: 'Segnalazione inventata', commessa: 'MNG', ambito: '', piano: '', unita: '', parteComune: '', dataIntervento: new Date().toISOString(),
      idDispositivo: 'dispositivo-prova-0570', versioneApp: '0.57.0', foto: [],
    }, 'segnalazioni');
    const r = await fetch(s.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    let esito = '';
    try { esito = (await r.json()).esito || ''; } catch { esito = ''; }
    const mod = await import('./modules/segnalazioni/invio.js');
    const frase = mod.rifiutoIdentita(esito, Boolean(corpo.firmaDispositivo));
    return { stato: r.status, esito, firmato: Boolean(corpo.firmaDispositivo), frase, registrato: a.registrato() };
  }, { n: numero, op: operatore });
}

module.exports = {
  nome: 'Identità per dispositivo: firma unica, persona dalla firma, moduli per persona, interruttore spento = come oggi',

  async esegui({ browser, app, flow, registro }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const fs = require('fs');
    const archivio = creaMemoria();
    const dispositivi = creaTelefoniInMemoria();
    const identita = idMod.creaIdentita({
    personeIniziali: (await import(require('url').pathToFileURL(require('path').join(__dirname, '..', 'funzioni', 'collaudi', 'persone-della-semina.js')).href)).PERSONE_DELLA_SEMINA,
      dispositivi, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    });
    const accesso = creaAccesso({ identita, token: TOKEN });
    const chiamateAccesso = [];
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/accesso')) {
        chiamateAccesso.push(dati && dati.azione);
        return accesso.gestisci(dati);
      }
      if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const tuttiGliErrori = [];
    const conErrori = t => { tuttiGliErrori.push(t.errori); return t; };

    // --- 1 Le due copie e le frasi ------------------------------------------------
    registro.titolo('1 Stringa firmata uguale in app e funzioni; ogni esito ha la sua frase');
    const P = conErrori(await apri(browser, app, flow, { autore: 'Paolo Sanzarello' }));
    const casi = [
      { azione: 'segnalazioni', impronta: 'x'.repeat(43), istante: 1, nonce: 'n'.repeat(16), parametri: { operatore: 'Roberta (Contabilità)', foto: [{ nome: 'a.jpg' }], z: 1, a: { y: 2, b: 3 } } },
      { azione: 'chiedi', impronta: 'y'.repeat(43), istante: 1764800000000, nonce: 'm'.repeat(20), parametri: { nome: 'PC ufficio', tipo: 'pc', idDispositivo: 'abc-12345' } },
      { azione: 'stato', impronta: 'z'.repeat(43), istante: 2, nonce: 'o'.repeat(16) },
      { azione: 'segnalazioni-elenco', impronta: 'x'.repeat(43), istante: 3, nonce: 'p'.repeat(16), parametri: { storico: 'bolle', idDispositivo: 'è-unicode-✓' } },
    ];
    const nellApp = await P.pagina.evaluate(async c => { const f = await import('./core/firma.js'); return c.map(x => f.testoDaFirmare(x)); }, casi);
    const nelleFunzioni = casi.map(x => idMod.testoDaFirmare(x));
    registro.controlla(`stringa firmata uguale in app e funzioni (${casi.length} casi)`, JSON.stringify(nellApp) === JSON.stringify(nelleFunzioni), nellApp[0].slice(0, 40));
    const sorgenti = ['src/accesso.js', 'src/identita.js'].map(f => fs.readFileSync(path.join(base, f), 'utf8')).join('\n');
    const esitiAccesso = [...new Set([...sorgenti.matchAll(/esito: '([a-z_]+)'/g)].map(m => m[1]))]
      .filter(e => !['ok', 'in_attesa'].includes(e) && !e.startsWith('gia_'));
    const frasiApp = await P.pagina.evaluate(async () => ({
      accesso: Object.keys((await import('./core/accesso.js')).FRASI_ACCESSO),
      invii: Object.keys((await import('./modules/segnalazioni/invio.js')).RIFIUTI_IDENTITA),
      letture: Object.keys((await import('./core/accesso.js')).RIFIUTI_LETTURA),
    }));
    // Quelli che arrivano a un invio firmato (perInvio): solo_registrati,
    // dispositivo_non_registrato, modulo_spento e le serrature della firma.
    const DEGLI_INVII = ['solo_registrati', 'dispositivo_non_registrato', 'modulo_spento', 'telefono_sconosciuto', 'firma_non_valida', 'istante_fuori_finestra', 'nonce_ripetuto'];
    // Questi due arrivano solo a un invio (perInvio), mai alla funzione `accesso`.
    const SOLO_INVII = ['solo_registrati', 'dispositivo_non_registrato'];
    const senzaFrase = esitiAccesso.filter(e => !SOLO_INVII.includes(e) && !frasiApp.accesso.includes(e));
    registro.controlla(`${esitiAccesso.length} esiti di rifiuto di accesso e identità, tutti con la loro frase`, esitiAccesso.length >= 20 && senzaFrase.length === 0, senzaFrase.join(', '));
    const senzaFraseInvio = DEGLI_INVII.filter(e => !frasiApp.invii.includes(e));
    registro.controlla(`${DEGLI_INVII.length} rifiuti dell'identità di un invio, tutti con la loro frase`, DEGLI_INVII.every(e => esitiAccesso.includes(e) || e === 'modulo_spento') && senzaFraseInvio.length === 0, senzaFraseInvio.join(', '));
    // Il gestionale (scelta A del Responsabile, 07/12/2026): «Non salvato: » più
    // la frase del caso; una frase per caso, mai la stessa per due casi; senza
    // rete la frase della connessione. Dalla C19 (Francesco, 09/12/2026) il
    // codice non è a video: sta nel title e in console (core/tecnico.js).
    const gestione = await P.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const g = await import('./core/gestione.js');
      const t = await import('./core/tecnico.js');
      const casi = Object.keys(a.FRASI_ACCESSO).filter(c => c !== 'rete');
      return {
        frasi: casi.map(c => { const f = g.fraseGestione({ caso: c, stato: 500 }); return [c, f, t.tecnicoDi(f)]; }),
        rete: g.fraseGestione({ caso: 'rete' }),
      };
    });
    const maleGestione = gestione.frasi.filter(([c, f, tec]) => !f.startsWith('Non salvato: ') || /HTTP|\(/.test(f) || !String(tec || '').includes(c));
    const testiGestione = gestione.frasi.map(([, f]) => f);
    registro.controlla(`gestionale: ${gestione.frasi.length} casi, ognuno «Non salvato: …» con una frase diversa e il codice solo nel tecnico; senza rete «serve la connessione»`,
      gestione.frasi.length >= 20 && maleGestione.length === 0 && new Set(testiGestione).size === testiGestione.length && gestione.rete === 'Non salvato: serve la connessione. Riprova.',
      JSON.stringify({ maleGestione, doppie: testiGestione.filter((x, i) => testiGestione.indexOf(x) !== i), rete: gestione.rete }));
    const senzaFraseLettura = DEGLI_INVII.filter(e => !frasiApp.letture.includes(e));
    registro.controlla(`${DEGLI_INVII.length} rifiuti dell'identità di una lettura, tutti con la loro frase`, senzaFraseLettura.length === 0, senzaFraseLettura.join(', '));

    // --- 2 Interruttore spento, P non registrato: come oggi ----------------------
    registro.titolo('2 Interruttore spento: chi non è registrato lavora come oggi');
    const tP = await tessere(P.pagina, app);
    registro.controlla('home di P: 3 tessere (Bolle, Foto, Segnalazioni)', tP.length === 3 && ['#/bolle', '#/foto', '#/segnalazioni'].every(h => tP.includes(h)), tP.join(' '));
    await P.pagina.goto(app.indirizzo + '/index.html#/impostazioni');
    await P.pagina.waitForSelector('#modulo-impostazioni');
    registro.controlla('impostazioni di P: c\'è la tendina del nome, su Paolo Sanzarello', await P.pagina.$eval('#autore', s => s.value).catch(() => '') === 'Paolo Sanzarello');
    registro.controlla('all\'avvio di P: 0 richieste ad «accesso»', chiamateAccesso.length === 0, chiamateAccesso.join(','));
    const dbP = await P.pagina.evaluate(async () => (await indexedDB.databases()).map(d => d.name));
    registro.controlla('P: database del dispositivo non aperto (nessuna chiave)', !dbP.includes('llitalia-dispositivo'), dbP.join(', '));
    const aP = await apertura(P.pagina, 1, 'Paolo Sanzarello');
    const intP = await archivio.cercaIntervento('cli-1-0570');
    // Dalla 0.63.0 chi non è registrato non apre (Responsabile App, 09/12/2026).
    registro.controlla('apertura di P: senza firma, 403 operatore_non_ammesso, niente in archivio', !aP.firmato && aP.stato === 403 && aP.esito === 'operatore_non_ammesso' && !intP, `${JSON.stringify(aP)} ${intP && intP.Operatore}`);
    const senzaReg = await identita.elencoSenzaRegistrazione();
    registro.controlla('P è fra chi usa l\'app senza registrazione', senzaReg.some(r => r.nome === 'Paolo Sanzarello'), JSON.stringify(senzaReg));

    // --- 3 Registrazione e persona ----------------------------------------------
    registro.titolo('3 R si registra, F abilita come «Roberta (Contabilità)»');
    const F = conErrori(await apri(browser, app, flow, { autore: 'Francesco Lando' }));
    const chiestaF = await F.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const { idDispositivo } = await import('./core/dispositivo.js');
      const r = await a.chiamaAccesso('chiedi', { nome: 'Telefono di prova F', tipo: 'telefono', idDispositivo: await idDispositivo() });
      const k = await import('./core/chiave-telefono.js');
      return { esito: r.esito, impronta: (await k.chiaveTelefono()).impronta };
    });
    identita.scorta.add(chiestaF.impronta);
    const R = conErrori(await apri(browser, app, flow, { autore: 'Paolo Sanzarello' }));
    const chiestaR = await R.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const r = await a.chiediRegistrazione('PC di prova R', 'pc');
      const k = await import('./core/chiave-telefono.js');
      return { esito: r.esito, codice: r.codice, impronta: (await k.chiaveTelefono()).impronta };
    });
    registro.controlla('R: richiesta in attesa con un codice di 6', chiestaR.esito === 'in_attesa' && /^[A-Z2-9]{6}$/.test(chiestaR.codice), chiestaR.esito);
    const abilita = await F.pagina.evaluate(async p => {
      const a = await import('./core/accesso.js');
      try { return (await a.chiamaAccesso('abilita', p)).esito; } catch (e) { return a.fraseAccesso(e); }
    }, { dispositivo: chiestaR.impronta, codice: chiestaR.codice, persona: 'roberta-contabilita' });
    registro.controlla('F abilita R come Roberta (Contabilità)', abilita === 'ok', abilita);
    // Ricaricata: il ricontrollo all'avvio (ha chiesto, mai controllato) la scopre registrata.
    await R.pagina.goto(app.indirizzo + '/index.html#/home');
    await R.pagina.reload();
    const statoR = await R.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const fine = Date.now() + 15000;
      while (Date.now() < fine && !a.registrato()) await new Promise(r => setTimeout(r, 200));
      return a.statoAccesso();
    });
    registro.controlla('R ricaricata: lo stato dice registrata, persona Roberta (Contabilità)', statoR && statoR.registrato === true && statoR.persona && statoR.persona.firma === 'Roberta (Contabilità)', JSON.stringify(statoR && statoR.persona));
    const tR = await tessere(R.pagina, app);
    // Dalla 0.62.0 il Magazzino è acceso per tutte le persone («Tutti tutto»).
    registro.controlla('home di R: Bolle, Segnalazioni, Stato fatture, Magazzino; Foto spenta e nascosta', tR.length === 4 && ['#/bolle', '#/segnalazioni', '#/stato-fatture', '#/magazzino'].every(h => tR.includes(h)) && !tR.includes('#/foto'), tR.join(' '));
    const autoreR = await R.pagina.evaluate(async () => { const i = await import('./core/impostazioni.js'); return { autore: i.impostazioniApp.autore, firma: i.impostazioniApp.firma }; });
    registro.controlla('autore e firma di R: Roberta (Contabilità), non il «Paolo Sanzarello» della tendina', autoreR.autore === 'Roberta (Contabilità)' && autoreR.firma === 'Roberta (Contabilità)', JSON.stringify(autoreR));
    await R.pagina.goto(app.indirizzo + '/index.html#/impostazioni');
    await R.pagina.waitForSelector('#modulo-impostazioni');
    registro.controlla('impostazioni di R: niente tendina, «Questo dispositivo è di Roberta (Contabilità)»', !(await R.pagina.$('#autore')) && /Questo dispositivo è di Roberta \(Contabilità\)/.test(await testo(R.pagina, '#dispositivo-di')), await testo(R.pagina, '#dispositivo-di'));

    // --- 4 La persona dalla firma -------------------------------------------------
    registro.titolo('4 Un invio firmato prende la persona dalla firma, non dal corpo');
    const aR = await apertura(R.pagina, 2, 'Paolo Sanzarello');
    const intR = await archivio.cercaIntervento('cli-2-0570');
    registro.controlla('apertura di R con «Paolo Sanzarello» nel corpo: firmata, 200, in archivio «Roberta (Contabilità)»', aR.firmato && aR.stato === 200 && intR && intR.Operatore === 'Roberta (Contabilità)', `${JSON.stringify(aR)} ${intR && intR.Operatore}`);
    const elencoR = await R.pagina.evaluate(async () => {
      const i = await import('./modules/segnalazioni/invio.js');
      try { return (await i.leggiElenco()).segnalazioni.length; } catch (e) { return e.message; }
    });
    registro.controlla('lettura dell\'elenco firmata: risponde, con la segnalazione di R', typeof elencoR === 'number' && elencoR >= 1, String(elencoR));

    // --- 5 Modulo spento ----------------------------------------------------------
    registro.titolo('5 Segnalazioni spente a Roberta: invio rifiutato, tessera nascosta');
    const spegni = await F.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const e = await a.chiamaAccesso('elenco');
      const r = e.persone.find(p => p.id === 'roberta-contabilita');
      try { return (await a.chiamaAccesso('persona', { id: r.id, nome: r.nome, ufficio: r.ufficio, tipo: r.tipo, moduli: r.moduli.filter(m => m !== 'segnalazioni'), ruoli: r.ruoli, attiva: true })).esito; } catch (er) { return a.fraseAccesso(er); }
    });
    registro.controlla('F spegne le Segnalazioni a Roberta', spegni === 'ok', spegni);
    const aR3 = await apertura(R.pagina, 3, 'Roberta (Contabilità)');
    registro.controlla('apertura firmata di R: 403 modulo_spento, con la sua frase', aR3.stato === 403 && aR3.esito === 'modulo_spento' && /spente per te/.test(aR3.frase), JSON.stringify(aR3));
    await R.pagina.evaluate(async () => { const a = await import('./core/accesso.js'); await a.ricontrollaAccesso({ forza: true }); });
    const tR2 = await tessere(R.pagina, app);
    registro.controlla('ricontrollato l\'accesso: la tessera Segnalazioni sparisce', !tR2.includes('#/segnalazioni') && tR2.includes('#/bolle'), tR2.join(' '));
    // Lo Stato fatture spento a una persona registrata (rilievo del revisore):
    // il link non porta alla registrazione, che direbbe «Fatto», ma alla frase
    // del modulo spento. Prima con lo stato vecchio sul dispositivo (il server
    // rifiuta e si ricontrolla), poi con lo stato già aggiornato.
    const spegniSf = await F.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const e = await a.chiamaAccesso('elenco');
      const r = e.persone.find(p => p.id === 'roberta-contabilita');
      try { return (await a.chiamaAccesso('persona', { id: r.id, nome: r.nome, ufficio: r.ufficio, tipo: r.tipo, moduli: r.moduli.filter(m => m !== 'stato-fatture'), ruoli: r.ruoli, attiva: true })).esito; } catch (er) { return a.fraseAccesso(er); }
    });
    const frasiSf = [];
    for (let giro = 0; giro < 2; giro += 1) {
      await R.pagina.goto(`${app.indirizzo}/index.html#/home`);
      await R.pagina.goto(`${app.indirizzo}/index.html#/stato-fatture`);
      await R.pagina.waitForFunction(() => /spento per te|Fatto/.test((document.querySelector('main') || document.body).innerText) || location.hash.startsWith('#/registrazione'), null, { timeout: 20000 }).catch(() => null);
      frasiSf.push({ hash: await R.pagina.evaluate(() => location.hash), frase: await testo(R.pagina, '#sf-frase') });
    }
    registro.controlla('Stato fatture spento a Roberta: il link mostra «spento per te» (stato vecchio e aggiornato), non la registrazione',
      spegniSf === 'ok' && frasiSf.every(x => x.hash === '#/stato-fatture' && /Lo Stato fatture è spento per te/.test(x.frase)), JSON.stringify({ spegniSf, frasiSf }));

    // --- 6 Interruttore acceso ------------------------------------------------------
    registro.titolo('6 Interruttore acceso: le richieste senza firma si rifiutano');
    const acceso = await F.pagina.evaluate(async () => (await (await import('./core/accesso.js')).chiamaAccesso('interruttore', { acceso: true })).soloRegistrati);
    const aP4 = await apertura(P.pagina, 4, 'Paolo Sanzarello');
    registro.controlla('interruttore acceso: P senza firma → 401 solo_registrati, con la sua frase', acceso === true && aP4.stato === 401 && aP4.esito === 'solo_registrati' && aP4.frase !== '', JSON.stringify(aP4));
    // Le LETTURE (rilievo del revisore): lo stesso 401 non è il codice di
    // accesso sbagliato. Foto e storico dal server, elenco, scadenza di un to do
    // e attivazione delle notifiche dicono «solo dispositivi registrati».
    const letture = await P.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const attesa = a.RIFIUTI_LETTURA.solo_registrati;
      const esito = async f => { try { const r = await f(); return r && r.frase ? r.frase : `riuscita: ${JSON.stringify(r).slice(0, 80)}`; } catch (e) { return e.message; } };
      Notification.requestPermission = async () => 'granted';
      const frasi = {
        storico: await esito(async () => (await import('./core/storico-server.js')).leggiInviiDalServer('bolle')),
        foto: await esito(async () => (await import('./core/foto-server.js')).miniatureSegnalazione('seg-1-0570')),
        elenco: await esito(async () => (await import('./modules/segnalazioni/invio.js')).leggiElenco()),
        todo: await esito(async () => (await import('./modules/segnalazioni/todo.js')).cambiaScadenza({ idTask: 'task-0570', operatore: 'Paolo Sanzarello', scadenzaPrima: '', scadenza: '2026-12-31' })),
        notifiche: await esito(async () => (await import('./modules/segnalazioni/notifiche.js')).attivaNotifiche('Paolo Sanzarello')),
      };
      return { attesa, frasi };
    });
    const lettureSbagliate = Object.entries(letture.frasi).filter(([, f]) => !f.startsWith(letture.attesa));
    registro.controlla(`interruttore acceso: ${Object.keys(letture.frasi).length} letture senza firma dicono «solo dispositivi registrati», non il codice di accesso`,
      Object.keys(letture.frasi).length === 5 && lettureSbagliate.length === 0, JSON.stringify(lettureSbagliate));
    // La guardia (§5): saputo dal rifiuto che l'interruttore è acceso, P vede
    // solo la registrazione (e le Informazioni), senza «Torna alle impostazioni».
    const dove = async rotta => {
      await P.pagina.goto(`${app.indirizzo}/index.html${rotta}`);
      await P.pagina.reload();
      await P.pagina.waitForTimeout(400);
      return P.pagina.evaluate(() => location.hash);
    };
    const guardia = { home: await dove('#/home'), bolle: await dove('#/bolle'), informazioni: await dove('#/informazioni') };
    await dove('#/registrazione');
    const tornaP = Boolean(await P.pagina.$('#torna-impostazioni'));
    registro.controlla('guardia: P va alla registrazione da home e Bolle, le Informazioni restano aperte, niente «Torna alle impostazioni»',
      guardia.home === '#/registrazione' && guardia.bolle === '#/registrazione' && guardia.informazioni === '#/informazioni' && !tornaP, `${JSON.stringify(guardia)} torna ${tornaP}`);
    // Saputo da un rifiuto, scade dopo 10 minuti: un dispositivo senza chiave
    // non ricontrolla, e non deve restare chiuso fuori se Francesco spegne.
    // Si spegne prima: acceso, la home rilegge l'elenco e lo reimpara.
    await F.pagina.evaluate(async () => (await import('./core/accesso.js')).chiamaAccesso('interruttore', { acceso: false }));
    await P.pagina.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('llitalia.accesso'));
      s.soloDaRifiuto = new Date(Date.now() - 11 * 60 * 1000).toISOString();
      localStorage.setItem('llitalia.accesso', JSON.stringify(s));
    });
    registro.controlla('interruttore spento, rifiuto di 11 minuti fa: P torna in home', await dove('#/home') === '#/home');
    const aP5 = await apertura(P.pagina, 5, 'Paolo Sanzarello');
    registro.controlla('interruttore spento di nuovo: P non è fermato dall\'interruttore (403 operatore_non_ammesso, non 401)', aP5.stato === 403 && aP5.esito === 'operatore_non_ammesso', JSON.stringify(aP5));

    // --- 7 Revoca --------------------------------------------------------------------
    registro.titolo('7 R revocata: il tentativo firmato è rifiutato, quello dopo parte senza firma');
    // Le Segnalazioni tornano accese, così il rifiuto è quello della revoca.
    await F.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const e = await a.chiamaAccesso('elenco');
      const r = e.persone.find(p => p.id === 'roberta-contabilita');
      await a.chiamaAccesso('persona', { id: r.id, nome: r.nome, ufficio: r.ufficio, tipo: r.tipo, moduli: [...r.moduli, 'segnalazioni'], ruoli: r.ruoli, attiva: true });
    });
    const revoca = await F.pagina.evaluate(async d => (await (await import('./core/accesso.js')).chiamaAccesso('revoca', { dispositivo: d })).esito, chiestaR.impronta);
    const aR6 = await apertura(R.pagina, 6, 'Roberta (Contabilità)');
    registro.controlla('revocata: invio firmato → 403 dispositivo_non_registrato, R si segna non registrata', revoca === 'ok' && aR6.firmato && aR6.stato === 403 && aR6.esito === 'dispositivo_non_registrato' && aR6.registrato === false, JSON.stringify(aR6));
    const aR7 = await apertura(R.pagina, 7, 'Roberta (Contabilità)');
    registro.controlla('il tentativo dopo parte senza firma, e da non registrata non apre (403)', !aR7.firmato && aR7.stato === 403 && aR7.esito === 'operatore_non_ammesso', JSON.stringify(aR7));
    const tR3 = await tessere(R.pagina, app);
    registro.controlla('R non registrata: vede di nuovo Bolle, Foto e Segnalazioni come oggi', ['#/bolle', '#/foto', '#/segnalazioni'].every(h => tR3.includes(h)), tR3.join(' '));

    // --- 7b Abilitato senza persona (decisione di Francesco del 07/12/2026) -------
    // Come un dispositivo migrato dallo Stato fatture: fra gli abilitati, senza
    // persona. Chiede la registrazione → gia_abilitato: resta «Non registrato»,
    // la frase sotto il pulsante, la pagina NON si ridisegna vuota.
    registro.titolo('7b Abilitato senza persona: «Francesco deve assegnarlo a una persona.», niente giro in tondo');
    const rigaRev = dispositivi.righe.get(`revocati|${chiestaR.impronta}`);
    await dispositivi.sposta(rigaRev, 'abilitati', { Persona: '', Revocato: '', RevocatoDa: '' });
    await R.pagina.evaluate(() => localStorage.removeItem('llitalia.accesso'));
    await R.pagina.goto(`${app.indirizzo}/index.html#/registrazione`);
    await R.pagina.reload();
    await R.pagina.waitForSelector('#reg-nome', { timeout: 10000 });
    await R.pagina.fill('#reg-nome', 'Telefono di prova R');
    await R.pagina.click('#reg-chiedi');
    await R.pagina.waitForSelector('#reg-da-assegnare', { timeout: 10000 }).catch(() => null);
    const daAssegnare = await R.pagina.evaluate(() => ({
      frase: (document.querySelector('#reg-da-assegnare') || {}).textContent || '',
      nome: (document.querySelector('#reg-nome') || {}).value || '',
      hash: location.hash,
      registrato: (JSON.parse(localStorage.getItem('llitalia.accesso') || '{}')).registrato === true,
    }));
    registro.controlla('gia_abilitato senza persona: frase sotto il pulsante, il nome scritto resta, non registrato',
      daAssegnare.frase === 'Francesco deve assegnarlo a una persona.' && daAssegnare.nome === 'Telefono di prova R' && daAssegnare.hash === '#/registrazione' && !daAssegnare.registrato, JSON.stringify(daAssegnare));

    // --- 8 Senza rete o server irraggiungibile (rilievo del revisore) ---------------
    // «Serve la connessione» solo se il dispositivo è senza rete; con la rete e
    // il server che non risponde, la frase del server irraggiungibile.
    registro.titolo('8 Senza rete e server irraggiungibile: due frasi diverse');
    const soloAccesso = u => new URL(u).pathname.endsWith('/accesso');
    await F.pagina.route(soloAccesso, r => r.abort());
    await P.pagina.route(soloAccesso, r => r.abort());
    const casoDi = () => F.pagina.evaluate(async () => {
      try { await (await import('./core/accesso.js')).chiamaAccesso('stato'); return 'riuscita'; } catch (e) { return e.caso; }
    });
    const conRete = await casoDi();
    await F.contesto.setOffline(true);
    const senzaRete = await casoDi();
    await F.contesto.setOffline(false);
    await F.pagina.unroute(soloAccesso);
    registro.controlla('server irraggiungibile con la rete: non_raggiungibile; senza rete: rete', conRete === 'non_raggiungibile' && senzaRete === 'rete', `${conRete} / ${senzaRete}`);
    await P.pagina.goto(`${app.indirizzo}/index.html#/registrazione`);
    await P.pagina.reload();
    await P.pagina.waitForSelector('#reg-nome', { timeout: 5000 }).catch(async () => { throw new Error(`niente #reg-nome: ${(await testo(P.pagina, 'main')).slice(0, 200)}`); });
    await P.pagina.fill('#reg-nome', 'Telefono di prova P');
    await P.pagina.click('#reg-chiedi');
    await P.pagina.waitForSelector('#reg-errore');
    const fraseReg = await testo(P.pagina, '#reg-errore');
    registro.controlla('registrazione col server irraggiungibile: niente «serve la connessione»', !/connessione/i.test(fraseReg) && /non si raggiunge/.test(fraseReg), fraseReg);
    await P.pagina.unroute(soloAccesso);

    // --- console ------------------------------------------------------------------------
    // I rifiuti provocati apposta lasciano in console la riga di rete del browser.
    for (const errori of tuttiGliErrori) registro.controllaConsole(errori, ['Failed to load resource']);
    for (const t of [P, F, R]) await t.contesto.close();
  },
};
