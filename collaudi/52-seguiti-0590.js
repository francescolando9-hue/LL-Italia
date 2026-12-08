// Collaudo 52 — i seguiti della 0.59.0 (consegna del Responsabile App
// dell'08/12/2026, punti 1, 2 e 3; il punto 4 è nelle funzioni, in
// funzioni/collaudi/invito.test.js).
//
// Dati inventati: la persona «Carla Neri», indirizzi del server finto, token di
// collaudo. Lo stato «registrato» del dispositivo è scritto come lo scrive
// l'app dopo il controllo col server (`llitalia.accesso`, controllato adesso:
// nessun ricontrollo all'avvio); la registrazione vera la provano il 49 e il 51.
//
// PREVISIONE, scritta prima di girarlo:
//  1  R registrato, con le segnalazioni configurate e il flow delle bolle e
//     delle foto già dimenticato, apre il QR completo con bolle, foto e
//     segnalazioni: la schermata dice che Bolle e Foto non cambiano
//     (`#qr-registrato`); dopo «Applica» le bolle e le foto di R sono come
//     prima (indirizzo vuoto, token di prima) e le segnalazioni sono le nuove;
//  2  R apre un QR con le sole bolle e foto: niente «Applica», titolo «Niente da
//     configurare»; bolle e foto come prima;
//  3  R apre il vecchio link delle sole bolle (`#/bolle/configura?e=…&t=…`) e
//     quello delle foto: niente «Applica» (`#link-registrato`); niente scritto;
//  4  N, non registrato, apre lo stesso QR completo del caso 1: bolle e foto si
//     scrivono come prima (nessuna regressione);
//  5  frasi corte fuori dal gestionale (punto 2): ogni caso che può arrivare
//     alla registrazione o all'invito ha la sua frase breve, tutte diverse, e
//     nessuna porta il codice tecnico; l'errore a video nella registrazione non
//     ha parentesi e porta il caso nell'attributo `data-caso`; le frasi delle
//     letture sono tutte diverse e una lettura rifiutata non mostra «HTTP»;
//  6  righe d'aiuto sotto «Endpoint» e «Token» di Bolle e Foto (punto 3): non
//     più di 90 caratteri l'una, senza «api-version» né «repo»;
//  7  0 errori in console.
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0590';
const b64 = t => Buffer.from(t, 'utf8').toString('base64url');
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

module.exports = {
  nome: 'Seguiti della 0.59.0: QR su un dispositivo registrato, frasi corte, aiuto di Endpoint e Token',

  async esegui({ browser, app, flow, registro }) {
    const tutti = [];
    // `elenco`: il percorso dell'elenco delle segnalazioni; solo
    // «segnalazioni-elenco» dà il ponte di Bolle e Foto (core/ponte.js).
    const apri = async ({ registrato, elenco = 'segnalazioni-elenco' }) => {
      const t = await nuovoTelefono(browser);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await t.pagina.evaluate(d => {
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Carla Neri' }));
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(d.segn));
        localStorage.setItem('llitalia.bolle', JSON.stringify(d.bolle));
        localStorage.setItem('llitalia.foto', JSON.stringify(d.foto));
        if (d.registrato) {
          localStorage.setItem('llitalia.accesso', JSON.stringify({
            registrato: true, controllatoIl: new Date().toISOString(),
            persona: { id: 'carla-neri', nome: 'Carla Neri', ufficio: '', tipo: 'persona', firma: 'Carla Neri' },
            moduli: ['bolle', 'foto', 'segnalazioni'], ruoli: ['firma', 'apre'],
            dispositivo: { nome: 'Telefono di Carla', tipo: 'telefono', abilitato: '2026-12-01T08:00:00.000Z' },
          }));
        }
      }, {
        registrato,
        segn: { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint(elenco), token: TOKEN },
        // Il registrato ha già dimenticato i flow (primo invio riuscito dal ponte).
        bolle: registrato ? { endpoint: '', token: 'collaudo', conservaUltime: 20 } : { endpoint: flow.endpoint('flow-bolle-vecchio'), token: 'BOLLE-VECCHIO', conservaUltime: 20 },
        foto: registrato ? { endpoint: '', token: '', conservaUltime: 10, limiteMB: 20 } : { endpoint: flow.endpoint('flow-foto-vecchio'), token: 'FOTO-VECCHIO', conservaUltime: 10, limiteMB: 20 },
      });
      return t;
    };
    const leggi = p => p.evaluate(() => ({
      bolle: JSON.parse(localStorage.getItem('llitalia.bolle') || '{}'),
      foto: JSON.parse(localStorage.getItem('llitalia.foto') || '{}'),
      segn: JSON.parse(localStorage.getItem('llitalia.segnalazioni') || '{}'),
    }));
    const contenuto = {
      v: 1,
      b: { e: flow.endpoint('flow-bolle-nel-qr'), t: 'BOLLE-NEL-QR' },
      f: { e: flow.endpoint('flow-foto-nel-qr'), t: 'FOTO-NEL-QR' },
      s: { e: flow.endpoint('segnalazioni-ricevitore-nuovo'), t: 'SEGN-NEL-QR', l: flow.endpoint('segnalazioni-elenco') },
    };
    const qrCompleto = c => `${app.indirizzo}/index.html#/configura-tutto?c=${b64(JSON.stringify(c))}`;

    // --- 1 Registrato, QR completo -------------------------------------------------
    registro.titolo('1 Registrato: il QR completo non riscrive i flow di Bolle e Foto');
    const R = await apri({ registrato: true });
    const r = R.pagina;
    const primaR = await leggi(r);
    await r.goto(qrCompleto(contenuto));
    await r.waitForSelector('#configura-tutto');
    registro.controlla('la schermata dice che Bolle e Foto non cambiano', Boolean(await r.$('#qr-registrato')), await testo(r, '#configura-tutto'));
    const daApplicare = await testo(r, '#moduli-nel-link');
    registro.controlla('fra i moduli da applicare solo Segnalazioni, non Bolle e Foto', /Segnalazioni/.test(daApplicare) && !/Bolle|Foto/.test(daApplicare), daApplicare);
    await r.click('#applica');
    await r.waitForSelector('text=Telefono configurato');
    const dopoR = await leggi(r);
    registro.controlla('bolle di R come prima (indirizzo vuoto, token di prima)', JSON.stringify(dopoR.bolle) === JSON.stringify(primaR.bolle), JSON.stringify(dopoR.bolle));
    registro.controlla('foto di R come prima', JSON.stringify(dopoR.foto) === JSON.stringify(primaR.foto), JSON.stringify(dopoR.foto));
    registro.controlla('segnalazioni di R: le nuove del QR', dopoR.segn.token === 'SEGN-NEL-QR' && /segnalazioni-ricevitore-nuovo/.test(dopoR.segn.endpoint), JSON.stringify(dopoR.segn));
    registro.controlla('nessun indirizzo di flow nel dispositivo registrato', !/flow-/.test(JSON.stringify(dopoR)), '');

    // --- 2 Registrato, QR con sole bolle e foto ---------------------------------------
    registro.titolo('2 Registrato: un QR con le sole Bolle e Foto non ha niente da applicare');
    await r.goto(qrCompleto({ v: 1, b: contenuto.b, f: contenuto.f }));
    await r.waitForSelector('h2');
    await r.waitForTimeout(300);
    registro.controlla('niente «Applica», titolo «Niente da configurare»', !(await r.$('#applica')) && /Niente da configurare/.test(await testo(r, 'h2')), await testo(r, 'main'));
    registro.controlla('bolle e foto come prima', JSON.stringify(await leggi(r)) === JSON.stringify(dopoR));

    // --- 3 Registrato, vecchi link dei moduli -----------------------------------------
    registro.titolo('3 Registrato: i vecchi link di Bolle e di Foto non scrivono il flow');
    for (const [modulo, rotta] of [['bolle', '#/bolle'], ['foto', '#/foto']]) {
      await r.goto(`${app.indirizzo}/index.html${rotta}/configura?e=${b64(flow.endpoint(`flow-${modulo}-link`))}&t=${b64(`${modulo.toUpperCase()}-LINK`)}`);
      await r.waitForSelector('h2');
      await r.waitForTimeout(300);
      const cosa = modulo === 'bolle' ? ['Bolle già collegate', 'le bolle'] : ['Foto cantiere già collegate', 'le foto'];
      const scheda = await testo(r, '#link-registrato');
      registro.controlla(`${modulo}: niente «Applica»; «${cosa[0]}» e le due frasi del Designer`, !(await r.$('#applica'))
        && scheda.includes(cosa[0]) && scheda.includes(`Questo dispositivo è registrato: ${cosa[1]} passano dal server dell'app. Il link non serve.`), scheda);
    }
    registro.controlla('niente scritto dai due link', JSON.stringify(await leggi(r)) === JSON.stringify(dopoR), JSON.stringify(await leggi(r)));

    // --- 3b Registrato senza ponte (rilievo del revisore) ---------------------------------
    registro.titolo('3b Registrato senza ponte: il link e il QR rimettono il flow, unica strada');
    const S = await apri({ registrato: true, elenco: 'elenco-senza-ponte' });
    const s = S.pagina;
    await s.goto(`${app.indirizzo}/index.html#/bolle/configura?e=${b64(flow.endpoint('flow-bolle-link'))}&t=${b64('BOLLE-LINK')}`);
    await s.waitForSelector('#applica');
    await s.click('#applica');
    await s.waitForSelector('text=Telefono configurato');
    registro.controlla('vecchio link delle bolle: applicato', (await leggi(s)).bolle.token === 'BOLLE-LINK', JSON.stringify((await leggi(s)).bolle));
    // Un QR che sostituisce le segnalazioni con un elenco senza ponte: R perderebbe il
    // ponte, quindi bolle e foto si scrivono.
    await r.goto(qrCompleto({ ...contenuto, s: { ...contenuto.s, l: flow.endpoint('elenco-senza-ponte') } }));
    await r.waitForSelector('#applica');
    registro.controlla('QR con segnalazioni senza ponte su R: nessuna riga del registrato', !(await r.$('#qr-registrato')));
    await r.click('#applica');
    await r.waitForSelector('text=Telefono configurato');
    registro.controlla('e bolle e foto di R sono quelle del QR', (await leggi(r)).bolle.token === 'BOLLE-NEL-QR' && (await leggi(r)).foto.token === 'FOTO-NEL-QR', JSON.stringify((await leggi(r)).bolle));

    // --- 4 Non registrato: come prima -------------------------------------------------
    registro.titolo('4 Non registrato: lo stesso QR completo configura Bolle e Foto come prima');
    const N = await apri({ registrato: false });
    const n = N.pagina;
    await n.goto(qrCompleto(contenuto));
    await n.waitForSelector('#applica');
    registro.controlla('nessuna riga del registrato', !(await n.$('#qr-registrato')));
    await n.click('#applica');
    await n.waitForSelector('text=Telefono configurato');
    const dopoN = await leggi(n);
    registro.controlla('bolle e foto di N: quelle del QR', dopoN.bolle.token === 'BOLLE-NEL-QR' && /flow-bolle-nel-qr/.test(dopoN.bolle.endpoint)
      && dopoN.foto.token === 'FOTO-NEL-QR' && /flow-foto-nel-qr/.test(dopoN.foto.endpoint), `${dopoN.bolle.token} ${dopoN.foto.token}`);

    // --- 5 Frasi corte fuori dal gestionale -------------------------------------------
    registro.titolo('5 Frasi corte, senza codice a video, fuori dal gestionale');
    const frasi = await n.evaluate(async () => {
      const a = await import('./core/accesso.js');
      return {
        casi: a.CASI_FUORI_DAL_GESTIONALE,
        brevi: Object.fromEntries(a.CASI_FUORI_DAL_GESTIONALE.map(c => [c, a.fraseBreve({ caso: c, stato: 503, campo: 'x' })])),
        letture: a.RIFIUTI_LETTURA,
      };
    });
    const brevi = Object.values(frasi.brevi);
    registro.controlla(`${frasi.casi.length} casi, ognuno con la sua frase breve`, frasi.casi.length >= 19 && brevi.every(Boolean), JSON.stringify(frasi.brevi));
    registro.controlla('frasi brevi tutte diverse', new Set(brevi).size === brevi.length);
    registro.controlla('nessuna porta il codice tecnico', brevi.every(f => !/\(|HTTP|_/.test(f)), brevi.filter(f => /\(|HTTP|_/.test(f)).join(' | '));
    const lettura = Object.values(frasi.letture);
    // I ritocchi del Designer (AppRitornoTesti0590DaGrafica202612081510Claude):
    // dopo il prefisso con «:» l'azione va dopo la virgola.
    const virgola = ['non_configurato', 'chiave_non_supportata', 'token_non_valido'].map(k => frasi.brevi[k]);
    registro.controlla('tre frasi brevi con l\'azione dopo la virgola, nessuna con «:»', virgola.every(f => f && !f.includes(':') && /, (chiedi|usa)/.test(f)), virgola.join(' | '));
    registro.controlla('nessuna frase breve con un secondo «:»', brevi.every(f => !f.includes(':')), brevi.filter(f => f.includes(':')).join(' | '));
    registro.controlla('lettura «solo registrati»: la frase del Designer', frasi.letture.solo_registrati === 'Serve un dispositivo registrato: registralo dalle Impostazioni.', frasi.letture.solo_registrati);
    registro.controlla('frasi delle letture tutte diverse e senza «server»', new Set(lettura).size === lettura.length && lettura.every(f => !/\bserver\b/i.test(f)), lettura.join(' | '));

    // La registrazione con il server che risponde 503 senza JSON: errore a video
    // senza parentesi, il caso nell'attributo.
    const C = await apri({ registrato: false });
    const c = C.pagina;
    flow.stato.risposte = async (_d, _n, url) => (url.startsWith('/accesso') ? { stato: 503, corpo: '' } : 202);
    await c.goto(app.indirizzo + '/index.html#/registrazione');
    await c.waitForSelector('#reg-nome');
    await c.fill('#reg-nome', 'Telefono di prova');
    await c.click('#reg-chiedi');
    await c.waitForSelector('#reg-errore', { timeout: 30000 }).catch(() => null);
    const errore = await c.$eval('#reg-errore', e => ({ t: e.innerText, caso: e.dataset.caso || '' })).catch(() => ({ t: '', caso: '' }));
    registro.controlla('registrazione: l\'errore dice il caso senza codice a video, il caso sta in data-caso', errore.t && !/\(|HTTP|_/.test(errore.t) && errore.caso !== '', JSON.stringify(errore));
    flow.stato.risposte = null;

    // Una lettura rifiutata (foto dal server; R non più riconosciuto): la frase
    // del caso, senza «(HTTP 401)».
    flow.stato.risposte = async () => ({ stato: 401, corpo: { esito: 'dispositivo_non_registrato' } });
    const lettura401 = await r.evaluate(async () => {
      const m = await import('./core/foto-server.js');
      try { await m.ultimeFotoCantiere('MAR'); return ''; } catch (e) { return e.message || String(e); }
    }).catch(e => `illeggibile: ${e.message}`);
    flow.stato.risposte = null;
    registro.controlla('lettura rifiutata: esattamente la frase del caso, senza HTTP', lettura401 === frasi.letture.dispositivo_non_registrato, lettura401);

    // --- 6 Righe d'aiuto -----------------------------------------------------------------
    registro.titolo('6 Righe d\'aiuto sotto Endpoint e Token, corte');
    const righe = [];
    for (const m of ['bolle', 'foto']) {
      await n.goto(`${app.indirizzo}/index.html#/${m}/impostazioni`);
      await n.waitForSelector(`#modulo-imp-${m}`);
      righe.push(...await n.$$eval('#endpoint, #token', campi => campi.map(c => {
        const aiuto = c.closest('.campo').querySelector('.aiuto');
        return aiuto ? aiuto.textContent.trim() : '';
      })));
    }
    // Apostrofo dritto, come nel resto dell'app (Designer, 15:15).
    const lunghe = righe.filter(t => t.length > 90 || /api-version|repo|’/i.test(t));
    registro.controlla(`${righe.length} campi, righe d'aiuto entro 90 caratteri, senza api-version né repo`, righe.length === 4 && lunghe.length === 0, lunghe.join(' | '));

    // --- 7 Console -----------------------------------------------------------------------
    for (const t of tutti) registro.controllaConsole(t.errori, ['503', '401', 'Failed to load resource']);
    for (const t of tutti) await t.contesto.close();
  },
};
