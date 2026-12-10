// Misura del ponte di Bolle e Foto (0.58.0, consegna punto 3: «il ponte non deve
// allungare i tempi»). NON è un collaudo (il nome non comincia con due cifre:
// esegui.js non lo lancia). Si usa a mano:
//   node collaudi/misura-ponte.js
//
// Cosa misura, in locale e senza toccare niente di vero:
//   A. invio DIRETTO a un flow finto (com'era fino alla 0.57.0);
//   B. invio attraverso il PONTE vero (funzioni/src/ponte.js) con l'identità vera
//      su tabelle in memoria, senza firma (dispositivo non registrato);
//   C. come B, ma FIRMATO con una chiave P-256 (dispositivo registrato): il
//      ponte verifica la firma su tutto il corpo, foto compresa;
//   D. il tempo della FIRMA nel browser (Chromium, WebCrypto, core/firma.js),
//      sullo stesso corpo.
// Foto di dimensione vera dal materiale dei collaudi: bolla.jpg, foto-cantiere.jpg,
// foto-pesante.jpg. Ogni caso 7 volte; si scrive la mediana.
//
// Cosa NON misura: la rete. Qui il secondo salto (ponte → flow) è sullo stesso
// computer; su Azure è fra due centri dati Microsoft. La misura su rete vera si fa
// col telefono, prima dell'unione (ritorno 0.58.0).
const http = require('http');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const aiuto = require('./aiuto');

const GIRI = 7;
const TOKEN = 'LLI-SEGN-misura-0580';
const mediana = v => { const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

function server(gestore) {
  const s = http.createServer((req, res) => {
    const pezzi = [];
    req.on('data', p => pezzi.push(p));
    req.on('end', () => gestore(Buffer.concat(pezzi).toString('utf8'), res));
  });
  return new Promise(r => s.listen(0, '127.0.0.1', () => r({ s, porta: s.address().port })));
}

async function principale() {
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

  // Due dispositivi inventati: F (scorta) abilita D come Paolo Sanzarello.
  const nuovo = () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
    return { privateKey, spki, impronta: idMod.improntaDi(spki) };
  };
  const firma = (dev, d) => crypto.sign('sha256', Buffer.from(idMod.testoDaFirmare(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  const richiesta = (dev, azione, parametri) => {
    const d = { token: TOKEN, azione, impronta: dev.impronta, istante: Date.now(), nonce: crypto.randomBytes(16).toString('base64url'), parametri };
    d.firma = firma(dev, d);
    if (azione === 'chiedi') d.chiavePubblica = dev.spki;
    return d;
  };
  const F = nuovo();
  const D = nuovo();
  const cF = await accesso.gestisci(richiesta(F, 'chiedi', { nome: 'PC di misura', tipo: 'pc', idDispositivo: 'misura-F-0001' }));
  void cF;
  identita.scorta.add(F.impronta);
  const cD = await accesso.gestisci(richiesta(D, 'chiedi', { nome: 'Telefono di misura', tipo: 'telefono', idDispositivo: 'misura-D-0001' }));
  await accesso.gestisci(richiesta(F, 'abilita', { dispositivo: D.impronta, codice: cD.corpo.codice, persona: 'paolo-sanzarello' }));

  // Il flow finto: legge il corpo, lo analizza come farebbe il flow, risponde 202.
  const flow = await server((corpo, res) => { JSON.parse(corpo); res.writeHead(202); res.end(); });
  const urlFlow = `http://127.0.0.1:${flow.porta}/flow`;
  // Il ponte: lo stesso collegamento di funzioni/src/index.js, senza Azure.
  const tempiPonte = [];
  const ponte = await server(async (corpo, res) => {
    const t0 = process.hrtime.bigint();
    let dati = null;
    try { dati = JSON.parse(corpo); } catch { dati = null; }
    const p = creaPonte({ servizio: 'foto', token: TOKEN, identita, flow: { url: urlFlow, token: 'flow-misura' } });
    const r = await p.gestisci(dati);
    tempiPonte.push(Number(process.hrtime.bigint() - t0) / 1e6);
    res.writeHead(r.stato, { 'Content-Type': 'application/json' });
    res.end(r.testo !== undefined ? r.testo : JSON.stringify(r.corpo));
  });
  const urlPonte = `http://127.0.0.1:${ponte.porta}/foto`;

  const manda = async (url, corpo) => {
    const t0 = performance.now();
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    await r.text();
    if (r.status !== 202) throw new Error(`risposta ${r.status}`);
    return performance.now() - t0;
  };

  const browser = await aiuto.apriBrowser();
  const statico = await aiuto.avviaStatico();
  const t = await aiuto.nuovoTelefono(browser);
  await t.pagina.goto(statico.indirizzo + '/index.html');

  const righe = [];
  for (const nome of ['bolla.jpg', 'foto-cantiere.jpg', 'foto-pesante.jpg']) {
    const byte = fs.statSync(aiuto.materiale(nome)).size;
    const contenutoBase64 = fs.readFileSync(aiuto.materiale(nome)).toString('base64');
    const corpo = {
      token: TOKEN, tipo: 'ARCHIVIO', commessa: 'MAR', fase: 'Cantiere', operatore: 'Paolo Sanzarello', idClient: 'cli-misura',
      idDispositivo: 'misura-D-0001', versioneApp: '0.58.0', nomeFile: 'FotoMisura.jpg', contenutoBase64,
    };
    const diretto = [];
    const senzaFirma = [];
    const firmato = [];
    const firmaNode = [];
    for (let i = 0; i < GIRI; i += 1) {
      diretto.push(await manda(urlFlow, { ...corpo, token: 'flow-misura' }));
      senzaFirma.push(await manda(urlPonte, corpo));
      const corpoI = { ...corpo, idClient: `cli-misura-${i}` };
      const t0 = performance.now();
      const { token, ...parametri } = corpoI;
      void token;
      const f = { impronta: D.impronta, istante: Date.now(), nonce: crypto.randomBytes(16).toString('base64url') };
      f.firma = firma(D, { ...f, azione: 'foto', parametri });
      firmaNode.push(performance.now() - t0);
      firmato.push(await manda(urlPonte, { ...corpoI, firmaDispositivo: f }));
    }
    const lato = tempiPonte.splice(0);
    // La firma nel browser: chiave vera di WebCrypto, stesso corpo.
    const firmaBrowser = await t.pagina.evaluate(async ({ b64, giri }) => {
      const k = await import('./core/chiave-telefono.js');
      await k.chiaveTelefono({ crea: true });
      const f = await import('./core/firma.js');
      const tempi = [];
      for (let i = 0; i < giri; i += 1) {
        const t0 = performance.now();
        await f.firmaRichiesta('foto', { tipo: 'ARCHIVIO', commessa: 'MAR', contenutoBase64: b64, idClient: `cli-${i}` });
        tempi.push(performance.now() - t0);
      }
      return tempi;
    }, { b64: contenutoBase64, giri: GIRI });
    righe.push({
      nome, mb: (byte / 1048576).toFixed(2), base64mb: (contenutoBase64.length / 1048576).toFixed(2),
      diretto: mediana(diretto), senzaFirma: mediana(senzaFirma), firmato: mediana(firmato),
      ponteServerSenza: mediana(lato.filter((_, i) => i % 2 === 0)), ponteServerFirmato: mediana(lato.filter((_, i) => i % 2 === 1)),
      firmaBrowser: mediana(firmaBrowser),
    });
  }
  await t.contesto.close();
  await browser.close();
  await statico.chiudi();
  flow.s.close();
  ponte.s.close();

  const ms = v => `${Math.round(v)} ms`;
  console.log(`Misura del ponte, ${GIRI} giri per caso, mediane. ${new Date().toISOString()} · Node ${process.version}`);
  console.log('foto | MB | MB in base64 | diretto al flow | dal ponte senza firma | dal ponte firmato | di cui nel ponte (senza / firmato) | firma nel browser');
  for (const r of righe) {
    console.log(`${r.nome} | ${r.mb} | ${r.base64mb} | ${ms(r.diretto)} | ${ms(r.senzaFirma)} | ${ms(r.firmato)} | ${ms(r.ponteServerSenza)} / ${ms(r.ponteServerFirmato)} | ${ms(r.firmaBrowser)}`);
  }
}

principale().catch(e => { console.error(e); process.exit(1); });
