// Bolle e Foto dietro la firma (dalla 0.58.0, specifica «identità per
// dispositivo», §4 e §8 punto 2): i ponti `bolle` e `foto` delle funzioni.
//
// Il flow finto risponde con le funzioni VERE (funzioni/src/identita.js,
// accesso.js, ponte.js) su tabelle in memoria; il «flow vero» dietro il ponte
// è una funzione che registra cosa riceve. Il flow diretto di prima è un altro
// indirizzo dello stesso server finto (`/flow-bolle`, `/flow-foto`), per
// contare chi ci arriva. Dati inventati; nessuna chiave su disco.
//
// Dispositivi: N (non registrato, con segnalazioni, bolle e foto configurate),
// V (vecchia configurazione: SOLO bolle, senza segnalazioni), F (amministratore
// di scorta), R (registrato come «Roberta (Contabilità)»), Q (registrato come
// «Paolo Sanzarello»).
//
// PREVISIONE, scritta prima di girarlo:
//  1  ogni esito del ponte (funzioni/src/ponte.js) e ogni rifiuto dell'identità
//     di un invio ha la sua frase in FRASI_PONTE, e le frasi sono tutte diverse;
//  2  N manda una bolla: arriva al ponte SENZA firma col codice dell'app, il
//     ponte la gira al flow col token del flow e l'operatore del corpo; al flow
//     diretto 0; N è fra chi usa l'app senza registrazione (servizio bolle);
//     l'indirizzo del flow resta su N (non è registrato);
//  3  V manda una bolla: va diretta al flow, come prima; al ponte 0;
//  4  ponte senza flow configurato (503) e ponte assente (404 senza JSON): la
//     bolla di N ripiega sul flow diretto e arriva lì, «Inviata»;
//  5  R registrata manda una bolla: firmata al ponte, girata al flow con
//     l'operatore «Roberta (Contabilità)» e senza firma; dopo, R non ha più
//     l'indirizzo né il token del flow delle bolle; al flow diretto 0;
//  6  Q registrato manda una foto: firmata, girata col suo nome; l'indirizzo
//     del flow delle foto sparisce da Q;
//  7  Q con le due fasi: preparazione e completamento passano dal ponte (2), i
//     blocchi vanno dal telefono all'indirizzo di caricamento (≥ 3 PUT), MAI al
//     ponte; il completamento arriva al flow col nome di Q;
//  8  bolle spente a Paolo: l'invio firmato di Q → «Le bolle sono spente per te»;
//  9  interruttore acceso: la bolla di N → «solo dispositivi registrati», e NON
//     ripiega sul flow diretto anche se N ne ha l'indirizzo;
// 10  impostazioni delle bolle di R: «Collegato all'ufficio» anche senza
//     l'indirizzo del flow, con la riga «Invio: dal server dell'app, con la
//     firma di questo dispositivo»;
// 11  0 errori in console oltre a quelli provocati apposta (401, 403, 404, 503);
// 12  da PC (1280 px), interruttore acceso e dispositivo non registrato: nella
//     barra laterale solo Home (prima della 0.58.0: anche Bolle, Foto e
//     Segnalazioni, seguito della 0.57.0); interruttore spento: le voci ci sono.
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono, materiale } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0580';
const TOKEN_FLOW = { bolle: 'flow-bolle-collaudo', foto: 'flow-foto-collaudo' };

async function apri(browser, app, flow, { autore = 'Paolo Sanzarello', segnalazioni = true, foto = {} } = {}) {
  const t = await nuovoTelefono(browser);
  await t.pagina.goto(app.indirizzo + '/index.html');
  await t.pagina.evaluate(d => {
    localStorage.setItem('llitalia.app', JSON.stringify({ autore: d.autore }));
    if (d.segn) localStorage.setItem('llitalia.segnalazioni', JSON.stringify(d.segn));
    localStorage.setItem('llitalia.bolle', JSON.stringify(d.bolle));
    localStorage.setItem('llitalia.foto', JSON.stringify(d.foto));
  }, {
    autore,
    segn: segnalazioni ? { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN } : null,
    bolle: { endpoint: flow.endpoint('flow-bolle'), token: TOKEN_FLOW.bolle, conservaUltime: 20 },
    foto: { endpoint: flow.endpoint('flow-foto'), token: TOKEN_FLOW.foto, conservaUltime: 10, limiteMB: 20, ...foto },
  });
  return t;
}

const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

module.exports = {
  nome: 'Bolle e Foto dietro la firma: ponti delle funzioni, ripiego, flow dimenticato dai registrati',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaPonte } = await imp('src/ponte.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const identita = idMod.creaIdentita({
    personeIniziali: (await import(require('url').pathToFileURL(require('path').join(__dirname, '..', 'funzioni', 'collaudi', 'persone-della-semina.js')).href)).PERSONE_DELLA_SEMINA,
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    });
    const accesso = creaAccesso({ identita, token: TOKEN });

    // Cosa arriva dove. `alPonte`: le richieste al ponte (corpo del telefono);
    // `alFlow`: quello che il ponte gira al flow; `diretti`: il flow di prima.
    const conti = { alPonte: { bolle: [], foto: [] }, alFlow: { bolle: [], foto: [] }, diretti: { bolle: [], foto: [] }, put: 0 };
    const leva = { ponte: 'su' }; // 'su' | 'senza-flow' | 'assente'
    const sessione = `${flow.indirizzo}/sessione-caricamento`;
    const ponteDi = servizio => creaPonte({
      servizio, token: TOKEN, identita,
      flow: leva.ponte === 'senza-flow' ? {} : { url: `https://flow.esempio.invalid/${servizio}`, token: TOKEN_FLOW[servizio] },
      inoltra: async (_url, o) => {
        const corpo = JSON.parse(o.body);
        conti.alFlow[servizio].push(corpo);
        if (corpo.azione === 'preparaCaricamento') {
          return new Response(JSON.stringify({ urlCaricamento: sessione, dimensioneBlocco: 1048576 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(null, { status: 202 });
      },
    });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/accesso')) return accesso.gestisci(dati);
      for (const s of ['bolle', 'foto']) {
        if (url.startsWith(`/${s}?`)) {
          conti.alPonte[s].push(dati);
          if (leva.ponte === 'assente') return { stato: 404, corpo: '' };
          const r = await ponteDi(s).gestisci(dati);
          return r.testo !== undefined ? { stato: r.stato, corpo: r.testo || '{}' } : r;
        }
        if (url.startsWith(`/flow-${s}`)) {
          conti.diretti[s].push(dati);
          return 202;
        }
      }
      if (url.startsWith('/sessione-caricamento')) {
        conti.put += 1;
        return { stato: 202, corpo: {} };
      }
      return { stato: 404, corpo: '' };
    };
    const tuttiGliErrori = [];
    const aperti = [];
    const conErrori = t => { tuttiGliErrori.push(t.errori); aperti.push(t.contesto); return t; };

    const mandaBolla = async (p, n) => {
      const prima = [conti.alPonte.bolle.length, conti.diretti.bolle.length];
      await p.goto(app.indirizzo + '/index.html#/bolle');
      await p.waitForSelector('#cantiere');
      const anteprime = await p.$$eval('.bolle-anteprima', e => e.length);
      await p.setInputFiles('#input-galleria', [materiale(n % 2 ? 'bolla.jpg' : 'bolla2.jpg')]);
      await aiuto.attendi(p, k => document.querySelectorAll('.bolle-anteprima').length > k, 'anteprima', 60000, anteprime);
      await p.selectOption('#cantiere', 'MAR');
      await p.click('#invia');
      const fine = Date.now() + 60000;
      while (Date.now() < fine && conti.alPonte.bolle.length === prima[0] && conti.diretti.bolle.length === prima[1]) await new Promise(r => setTimeout(r, 200));
      // Il motore registra l'esito un attimo dopo la risposta (trappola 6).
      await new Promise(r => setTimeout(r, 1500));
    };
    const statiBolle = p => p.evaluate(async () => {
      const c = await import('./modules/bolle/coda.js');
      return (await c.elenca()).map(r => `${r.stato}${r.ultimoErrore ? `:${r.ultimoErrore}` : ''}`);
    }).catch(e => [`illeggibile: ${e.message}`]);

    // --- 1 Le frasi ---------------------------------------------------------------
    registro.titolo('1 Ogni esito del ponte ha la sua frase');
    const N = conErrori(await apri(browser, app, flow));
    const sorgente = fs.readFileSync(path.join(base, 'src/ponte.js'), 'utf8');
    const esitiPonte = [...new Set([...sorgente.matchAll(/esito: '([a-z_]+)'/g)].map(m => m[1]))];
    const DELLA_FIRMA = ['solo_registrati', 'dispositivo_non_registrato', 'telefono_sconosciuto', 'firma_non_valida', 'istante_fuori_finestra', 'nonce_ripetuto', 'errore_nonce', 'errore_telefoni', 'chiave_non_valida', 'payload_incompleto'];
    const DI_AZURE = ['funzione_assente', 'chiave_funzione_rifiutata', 'errore_avvio'];
    const frasi = await N.pagina.evaluate(async () => {
      const m = await import('./core/ponte.js');
      return Object.fromEntries(Object.entries(m.FRASI_PONTE).map(([k, f]) => [k, f('bolle')]));
    });
    const attesi = [...new Set([...esitiPonte, ...DELLA_FIRMA, ...DI_AZURE])];
    const senza = attesi.filter(e => !frasi[e]);
    registro.controlla(`${attesi.length} esiti (${esitiPonte.length} del ponte, il resto di firma e Azure), tutti con la loro frase`, esitiPonte.length >= 9 && senza.length === 0, senza.join(', '));
    const testi = Object.values(frasi);
    registro.controlla(`${testi.length} frasi, tutte diverse`, new Set(testi).size === testi.length);

    // --- 2 N non registrato: dal ponte, senza firma --------------------------------
    registro.titolo('2 Non registrato con le segnalazioni configurate: la bolla passa dal ponte, senza firma');
    await mandaBolla(N.pagina, 1);
    const pN = conti.alPonte.bolle[0] || {};
    const fN = conti.alFlow.bolle[0] || {};
    registro.controlla('al ponte: 1, senza firma, col codice dell\'app', conti.alPonte.bolle.length === 1 && !pN.firmaDispositivo && pN.token === TOKEN, `${conti.alPonte.bolle.length} ${pN.token}`);
    registro.controlla('al flow: col token del flow e l\'operatore del corpo (Paolo Sanzarello)', fN.token === TOKEN_FLOW.bolle && fN.operatore === 'Paolo Sanzarello' && fN.commessa === 'MAR', `${fN.token} ${fN.operatore}`);
    registro.controlla('al flow diretto: 0', conti.diretti.bolle.length === 0, String(conti.diretti.bolle.length));
    registro.controlla('la bolla è «inviata»', (await statiBolle(N.pagina)).join() === 'inviata', (await statiBolle(N.pagina)).join(' '));
    const usi = await identita.elencoSenzaRegistrazione();
    registro.controlla('N è fra chi usa l\'app senza registrazione, servizio bolle', usi.some(u => u.nome === 'Paolo Sanzarello' && u.servizio === 'bolle'), JSON.stringify(usi));
    const flowN = await N.pagina.evaluate(() => JSON.parse(localStorage.getItem('llitalia.bolle')).endpoint);
    registro.controlla('N non registrato: l\'indirizzo del flow resta sul dispositivo', /flow-bolle/.test(flowN), flowN);

    // --- 3 V: solo bolle, senza segnalazioni ---------------------------------------
    registro.titolo('3 Configurazione vecchia (solo bolle): diretta al flow, come prima');
    const V = conErrori(await apri(browser, app, flow, { segnalazioni: false }));
    await mandaBolla(V.pagina, 2);
    registro.controlla('V: al flow diretto 1, al ponte nessuna in più', conti.diretti.bolle.length === 1 && conti.alPonte.bolle.length === 1 && conti.diretti.bolle[0].token === TOKEN_FLOW.bolle, `${conti.diretti.bolle.length} ${conti.alPonte.bolle.length}`);

    // --- 4 Ripiego -----------------------------------------------------------------
    registro.titolo('4 Ponte senza flow (503) o assente (404): ripiega sul flow diretto');
    for (const [k, caso] of [[3, 'senza-flow'], [4, 'assente']]) {
      leva.ponte = caso;
      const prima = [conti.alPonte.bolle.length, conti.diretti.bolle.length];
      await mandaBolla(N.pagina, k);
      const fine = Date.now() + 20000;
      while (Date.now() < fine && conti.diretti.bolle.length === prima[1]) await new Promise(r => setTimeout(r, 200));
      await new Promise(r => setTimeout(r, 1000));
      const stati = await statiBolle(N.pagina);
      registro.controlla(`${caso}: tentata al ponte (1), arrivata al flow diretto (1), «inviata»`,
        conti.alPonte.bolle.length === prima[0] + 1 && conti.diretti.bolle.length === prima[1] + 1 && stati.every(s => s === 'inviata'), `${conti.alPonte.bolle.length - prima[0]} ${conti.diretti.bolle.length - prima[1]} ${stati.join(' ')}`);
    }
    leva.ponte = 'su';

    // --- 5 R registrata ------------------------------------------------------------
    registro.titolo('5 Registrata: la bolla è firmata, il nome lo mette il server, il flow sparisce dal dispositivo');
    const F = conErrori(await apri(browser, app, flow, { autore: 'Francesco Lando' }));
    const impF = await F.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const { idDispositivo } = await import('./core/dispositivo.js');
      await a.chiamaAccesso('chiedi', { nome: 'Telefono di prova F', tipo: 'telefono', idDispositivo: await idDispositivo() });
      return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
    });
    identita.scorta.add(impF);
    const registraCome = async (t, persona) => {
      const c = await t.pagina.evaluate(async () => {
        const a = await import('./core/accesso.js');
        const r = await a.chiediRegistrazione('Telefono di prova', 'telefono');
        return { codice: r.codice, impronta: (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta };
      });
      const esito = await F.pagina.evaluate(async p => {
        const a = await import('./core/accesso.js');
        try { return (await a.chiamaAccesso('abilita', p)).esito; } catch (e) { return a.fraseAccesso(e); }
      }, { dispositivo: c.impronta, codice: c.codice, persona });
      await t.pagina.evaluate(async () => { const a = await import('./core/accesso.js'); await a.ricontrollaAccesso({ forza: true }); });
      const firma = await t.pagina.evaluate(async () => { const a = await import('./core/accesso.js'); return a.registrato() ? a.statoAccesso().persona.firma : ''; });
      return { esito, firma };
    };
    const R = conErrori(await apri(browser, app, flow));
    const regR = await registraCome(R, 'roberta-contabilita');
    registro.controlla('R registrata come Roberta (Contabilità)', regR.esito === 'ok' && regR.firma === 'Roberta (Contabilità)', JSON.stringify(regR));
    const primaR = [conti.alPonte.bolle.length, conti.alFlow.bolle.length, conti.diretti.bolle.length];
    await mandaBolla(R.pagina, 5);
    const pR = conti.alPonte.bolle[primaR[0]] || {};
    const fR = conti.alFlow.bolle[primaR[1]] || {};
    registro.controlla('al ponte: firmata', Boolean(pR.firmaDispositivo && pR.firmaDispositivo.firma), Object.keys(pR).join(','));
    registro.controlla('al flow: operatore Roberta (Contabilità), token del flow, senza firma', fR.operatore === 'Roberta (Contabilità)' && fR.token === TOKEN_FLOW.bolle && !('firmaDispositivo' in fR), `${fR.operatore} ${fR.token}`);
    registro.controlla('al flow diretto: nessuna in più', conti.diretti.bolle.length === primaR[2]);
    const flowR = await R.pagina.evaluate(() => JSON.parse(localStorage.getItem('llitalia.bolle')));
    // Dalla 0.62.0 il token predefinito è vuoto (prova a occhi nuovi, rilievo 17).
    registro.controlla('su R l\'indirizzo e il token del flow delle bolle non ci sono più', flowR.endpoint === '' && flowR.token === '', `${flowR.endpoint} ${flowR.token}`);

    // --- 10 Impostazioni di R --------------------------------------------------------
    registro.titolo('10 Impostazioni delle bolle su R: collegata dal server dell\'app');
    await R.pagina.goto(app.indirizzo + '/index.html#/bolle/impostazioni');
    await R.pagina.waitForSelector('#modulo-imp-bolle');
    const statoImp = await testo(R.pagina, '#stato-collegamento');
    // Dentro «Dati tecnici», chiuso quando è collegata: innerText sarebbe vuoto.
    const riga = await R.pagina.$eval('#via-ponte', e => e.textContent).catch(() => '');
    registro.controlla('«Collegato all\'ufficio» senza indirizzo del flow, e la riga del ponte con la firma', /Collegato all/.test(statoImp) && riga === 'Invio: dal server dell’app, con la firma di questo dispositivo'
      && (await R.pagina.$eval('label[for="endpoint"]', e => e.textContent)) === 'Indirizzo di invio (URL), di riserva', `${statoImp} | ${riga}`);

    // --- 6 Q registrato: una foto ----------------------------------------------------
    registro.titolo('6 Registrato: la foto è firmata, col suo nome, e il flow delle foto sparisce');
    const Q = conErrori(await apri(browser, app, flow, { autore: 'Enzo Santovito' }));
    const regQ = await registraCome(Q, 'paolo-sanzarello');
    registro.controlla('Q registrato come Paolo Sanzarello', regQ.esito === 'ok' && regQ.firma === 'Paolo Sanzarello', JSON.stringify(regQ));
    const mandaFoto = async p => {
      const prima = conti.alFlow.foto.length;
      await p.goto(app.indirizzo + '/index.html#/foto');
      await p.waitForSelector('#commessa');
      await p.selectOption('#commessa', 'MAR');
      await aiuto.attendiMarcatore(p, m => m.startsWith('MAR|'), 'menù della fase pronto');
      await p.selectOption('#fase', 'Cantiere');
      await p.setInputFiles('#input-galleria', [materiale('foto-cantiere.jpg')]);
      await aiuto.attendi(p, () => document.querySelectorAll('.foto-anteprima').length === 1, 'anteprima', 90000);
      await p.click('#invia');
      const fine = Date.now() + 90000;
      while (Date.now() < fine && !conti.alFlow.foto.slice(prima).some(c => c.azione !== 'preparaCaricamento')) await new Promise(r => setTimeout(r, 300));
      await new Promise(r => setTimeout(r, 1500));
      return conti.alFlow.foto.slice(prima);
    };
    const fQ = (await mandaFoto(Q.pagina))[0] || {};
    const pQ = conti.alPonte.foto[conti.alPonte.foto.length - 1] || {};
    registro.controlla('foto: firmata al ponte, al flow col nome di Q (Paolo Sanzarello), col contenuto', Boolean(pQ.firmaDispositivo) && fQ.operatore === 'Paolo Sanzarello' && fQ.token === TOKEN_FLOW.foto && String(fQ.contenutoBase64 || '').length > 1000000, `${fQ.operatore} ${String(fQ.contenutoBase64 || '').length}`);
    const flowQ = await Q.pagina.evaluate(() => JSON.parse(localStorage.getItem('llitalia.foto')).endpoint);
    registro.controlla('su Q l\'indirizzo del flow delle foto non c\'è più', flowQ === '', flowQ);

    // --- 7 Due fasi --------------------------------------------------------------------
    registro.titolo('7 Due fasi: preparare e completare dal ponte, i blocchi direttamente');
    await Q.pagina.evaluate(() => {
      const f = JSON.parse(localStorage.getItem('llitalia.foto'));
      localStorage.setItem('llitalia.foto', JSON.stringify({ ...f, dueFasi: true, limiteMB: 1, bloccoMB: 1 }));
    });
    const primaPonte = conti.alPonte.foto.length;
    const primaPut = conti.put;
    const dueFasi = await mandaFoto(Q.pagina);
    const alPonteDue = conti.alPonte.foto.slice(primaPonte).map(c => c.azione || '(foto intera)');
    const completo = dueFasi.find(c => c.azione === 'completaCaricamento') || {};
    registro.controlla('al ponte: preparazione e completamento, niente byte', alPonteDue.join(',') === 'preparaCaricamento,completaCaricamento' && conti.alPonte.foto.slice(primaPonte).every(c => !c.contenutoBase64), alPonteDue.join(','));
    registro.controlla(`blocchi all'indirizzo di caricamento, direttamente: ${conti.put - primaPut} PUT (foto da 3,4 MB, blocchi da 1 MB)`, conti.put - primaPut >= 3, String(conti.put - primaPut));
    registro.controlla('il completamento arriva al flow col nome di Q', completo.operatore === 'Paolo Sanzarello' && completo.token === TOKEN_FLOW.foto, `${completo.operatore}`);

    // --- 8 Bolle spente ------------------------------------------------------------------
    registro.titolo('8 Bolle spente a Paolo: l\'invio firmato di Q lo dice');
    const spegni = await F.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const p = (await a.chiamaAccesso('elenco')).persone.find(x => x.id === 'paolo-sanzarello');
      try { return (await a.chiamaAccesso('persona', { id: p.id, nome: p.nome, ufficio: p.ufficio, tipo: p.tipo, moduli: p.moduli.filter(m => m !== 'bolle'), ruoli: p.ruoli, attiva: true })).esito; } catch (e) { return a.fraseAccesso(e); }
    });
    const spenta = await Q.pagina.evaluate(async () => {
      const m = await import('./core/ponte.js');
      const c = m.creaCanale('bolle', { endpoint: '', token: 'collaudo' });
      try { await c.manda({ token: 'collaudo', commessa: 'MAR', operatore: 'Paolo Sanzarello', idClient: 'cli-spenta-0580', contenutoBase64: 'AAAA' }); return 'passata'; } catch (e) { return e.message; }
    });
    registro.controlla('Francesco spegne le bolle a Paolo; l\'invio di Q: «Le bolle sono spente per te»', spegni === 'ok' && /^Le bolle sono spente per te: chiedi a Francesco\. \(modulo_spento, HTTP 403\)$/.test(spenta), `${spegni} | ${spenta}`);

    // --- 9 Interruttore acceso ---------------------------------------------------------
    registro.titolo('9 Interruttore acceso: N è rifiutato e non ripiega sul flow diretto');
    await F.pagina.evaluate(async () => { const a = await import('./core/accesso.js'); await a.chiamaAccesso('interruttore', { acceso: true }); });
    const primaDiretti = conti.diretti.bolle.length;
    await mandaBolla(N.pagina, 6);
    await new Promise(r => setTimeout(r, 1500));
    const statiN = await statiBolle(N.pagina);
    const ultimo = statiN.find(s => s.startsWith('errore')) || '';
    registro.controlla('la bolla di N è in errore con «solo dispositivi registrati»', /Dispositivo non registrato: registralo dalle impostazioni./.test(ultimo) && /solo_registrati, HTTP 401/.test(ultimo), statiN.join(' | '));
    registro.controlla('e NON è arrivata al flow diretto', conti.diretti.bolle.length === primaDiretti, String(conti.diretti.bolle.length - primaDiretti));

    // --- 12 Barra da PC con l'interruttore acceso (seguito della 0.57.0) ----------------
    registro.titolo('12 Da PC, interruttore acceso: chi non è registrato non vede le voci dei moduli nella barra');
    const vociBarra = async (t, stato) => {
      await t.pagina.evaluate(s => localStorage.setItem('llitalia.accesso', JSON.stringify(s)), stato);
      await t.pagina.goto(app.indirizzo + '/index.html#/informazioni');
      await t.pagina.reload();
      await t.pagina.waitForSelector('.barra-moduli .voce-moduli', { timeout: 15000 });
      return t.pagina.$$eval('.barra-moduli .voce-moduli', vs => vs.map(v => v.getAttribute('href')));
    };
    const Pc = conErrori(await nuovoTelefono(browser, { viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false }));
    await Pc.pagina.goto(app.indirizzo + '/index.html');
    await Pc.pagina.evaluate(d => {
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Paolo Sanzarello' }));
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(d));
    }, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN });
    const spento = await vociBarra(Pc, { soloRegistrati: false });
    const acceso = await vociBarra(Pc, { soloRegistrati: true, soloDaRifiuto: '' });
    registro.controlla('interruttore spento: la barra ha le voci dei moduli', ['#/bolle', '#/foto', '#/segnalazioni'].every(h => spento.includes(h)), spento.join(' '));
    registro.controlla('interruttore acceso, non registrato: nella barra solo Home', acceso.join(' ') === '#/home', acceso.join(' '));
    await F.pagina.evaluate(async () => { const a = await import('./core/accesso.js'); await a.chiamaAccesso('interruttore', { acceso: false }); });

    // --- 11 Console ---------------------------------------------------------------------
    registro.titolo('11 Console');
    const errori = tuttiGliErrori.flat().filter(e => !/status of (401|403|404|503)/.test(e));
    registro.controlla(`0 errori in console oltre ai provocati (${tuttiGliErrori.flat().length - errori.length} provocati)`, errori.length === 0, errori.join(' | '));
    for (const c of aperti) await c.close();
    registro.dice('conti', JSON.stringify({ alPonte: { bolle: conti.alPonte.bolle.length, foto: conti.alPonte.foto.length }, alFlow: { bolle: conti.alFlow.bolle.length, foto: conti.alFlow.foto.length }, diretti: { bolle: conti.diretti.bolle.length, foto: conti.diretti.foto.length }, put: conti.put }));
  },
};
