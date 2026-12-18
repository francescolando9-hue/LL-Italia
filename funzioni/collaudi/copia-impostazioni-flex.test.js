// strumenti/CopiaImpostazioniFlex.ps1 (dalla 0.70.0, disegno «Funzioni su
// Flex» §2): copia sull'app nuova le impostazioni, la configurazione e la
// chiave dell'host dell'app vecchia, con il REST di Azure Resource Manager e il
// token di Azure CLI, in memoria. Server ARM finto su 127.0.0.1 (`-ArmBase`),
// Azure CLI finto in testa al PATH (token e sottoscrizione finti), nomi e
// valori INVENTATI. Senza pwsh il collaudo si salta e lo dice. Le frasi a video
// si cercano senza lettere accentate: su Windows pwsh le scrive nella codifica
// della console.
//
// PREVISIONE, scritta prima di girarlo:
//  (1) prima volta, app nuova con AzureWebJobsStorage a identità: esce con 0;
//      sull'app nuova le 5 impostazioni dell'app, più le 2 che il Flex aveva
//      già, più AzureWebJobsStorage della vecchia; nessuna delle 6 della
//      piattaforma Windows, niente TRASFERITO_A; UN solo PUT delle
//      impostazioni; CORS uguale alla vecchia, httpsOnly sì, TLS 1.2, FTPS
//      Disabled, credenziali di base scm e ftp spente; chiave dell'host
//      `default` uguale alla vecchia; a video i conteggi: copiate 5, tolte 6,
//      escluse 1, già sul Flex 2, «chiave uguale: sì»;
//  (2) seconda volta: esce con 0, «0 differenze», nessuna scrittura (né PUT né
//      PATCH);
//  (3) app nuova con AzureWebJobsStorage già in forma di stringa con
//      AccountKey: resta la sua, non si copia quella vecchia;
//  (4) token rifiutato (401): esce con 1, nessuna scrittura;
//  In nessun caso a video, né fra gli argomenti di az: valori delle
//  impostazioni, chiave dell'host, token.
//  Sul codice di prima (lo script non c'è): tutto rosso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const qui = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(qui, '..', 'strumenti', 'CopiaImpostazioniFlex.ps1');
const FINTO_AZ = path.join(qui, 'finto-az.mjs');
const SOTTOSCRIZIONE = '00000000-0000-4000-8000-000000000700';
const TOKEN = 'token-arm-finto-collaudo-0700';
const VECCHIA = 'app-vecchia-collaudo';
const NUOVA = 'app-nuova-collaudo';
const GRUPPO = 'rg-collaudo';
const pwsh = spawnSync('pwsh', ['-NoProfile', '-Command', '1'], { encoding: 'utf8' });
const senzaPwsh = pwsh.error || pwsh.status !== 0;

const PIATTAFORMA = {
  FUNCTIONS_EXTENSION_VERSION: '~4', FUNCTIONS_WORKER_RUNTIME: 'node', WEBSITE_CONTENTAZUREFILECONNECTIONSTRING: 'DefaultEndpointsProtocol=https;AccountName=x;AccountKey=segreto-contenuto-0700',
  WEBSITE_CONTENTSHARE: 'condivisione-0700', WEBSITE_NODE_DEFAULT_VERSION: '~22', WEBSITE_RUN_FROM_PACKAGE: '1',
};
const DELL_APP = {
  DATI_SQL_DB: 'database-finto', SITO_URL: 'https://esempio.sharepoint.com/sites/Prova', TOKEN_SEGNALAZIONI: 'segreto-codice-0700',
  VAPID_PRIVATA: 'segreto-vapid-0700', INVITO_CHIAVE_FUNZIONI: 'segreto-chiave-invito-0700',
};
const STORAGE_VECCHIA = 'DefaultEndpointsProtocol=https;AccountName=vecchio;AccountKey=segreto-archivio-0700;EndpointSuffix=core.windows.net';
const CHIAVE_VECCHIA = 'segreto-chiave-host-vecchia-0700';
const SEGRETI = [...Object.values(PIATTAFORMA).filter(v => v.includes('segreto')), ...Object.values(DELL_APP).filter(v => v.includes('segreto')), STORAGE_VECCHIA, 'segreto-archivio-0700', CHIAVE_VECCHIA, 'segreto-chiave-host-nuova-0700', 'segreto-pacchetto-0700', 'segreto-archivio-nuovo-0700', TOKEN];

function statoIniziale({ storageNuovaConChiave = false } = {}) {
  return {
    [VECCHIA]: {
      impostazioni: { ...PIATTAFORMA, ...DELL_APP, AzureWebJobsStorage: STORAGE_VECCHIA, TRASFERITO_A: 'https://altrove.azurewebsites.net/api/' },
      web: { cors: { allowedOrigins: ['https://esempio.github.io'], supportCredentials: false }, minTlsVersion: '1.2', ftpsState: 'Disabled' },
      sito: { httpsOnly: true, defaultHostName: `${VECCHIA}.azurewebsites.net` },
      politiche: { scm: false, ftp: false },
      chiave: CHIAVE_VECCHIA,
    },
    [NUOVA]: {
      impostazioni: storageNuovaConChiave
        ? { DEPLOYMENT_STORAGE_CONNECTION_STRING: 'DefaultEndpointsProtocol=https;AccountName=n;AccountKey=segreto-pacchetto-0700', AzureWebJobsStorage: 'DefaultEndpointsProtocol=https;AccountName=nuovo;AccountKey=segreto-archivio-nuovo-0700' }
        : { DEPLOYMENT_STORAGE_CONNECTION_STRING: 'DefaultEndpointsProtocol=https;AccountName=n;AccountKey=segreto-pacchetto-0700', AzureWebJobsStorage__accountName: 'nuovo' },
      web: { cors: null, minTlsVersion: '1.0', ftpsState: 'AllAllowed' },
      sito: { httpsOnly: false, defaultHostName: `${NUOVA}-abc123.italynorth-01.azurewebsites.net` },
      politiche: { scm: true, ftp: true },
      chiave: 'segreto-chiave-host-nuova-0700',
    },
  };
}

// Il REST di Azure Resource Manager, quanto basta allo script.
function armFinto(stato) {
  const richieste = [];
  const server = http.createServer((req, res) => {
    let corpo = '';
    req.on('data', c => { corpo += c; });
    req.on('end', () => {
      const u = new URL(req.url, 'http://127.0.0.1');
      const rispondi = (s, o) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o === undefined ? {} : o)); };
      richieste.push({ metodo: req.method, percorso: u.pathname });
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return rispondi(401, { error: { code: 'InvalidAuthenticationToken', message: 'token rifiutato' } });
      if (!u.searchParams.get('api-version')) return rispondi(400, { error: { code: 'MissingApiVersionParameter' } });
      const m = u.pathname.match(/^\/subscriptions\/([^/]+)\/resourceGroups\/([^/]+)\/providers\/Microsoft\.Web\/sites\/([^/]+)(\/.*)?$/);
      if (!m || m[1] !== SOTTOSCRIZIONE || m[2] !== GRUPPO || !stato[m[3]]) return rispondi(404, { error: { code: 'ResourceNotFound' } });
      const app = stato[m[3]];
      const resto = m[4] || '';
      const dati = corpo ? JSON.parse(corpo) : null;
      const chiave = `${req.method} ${resto}`;
      if (chiave === 'POST /config/appsettings/list') return rispondi(200, { properties: app.impostazioni });
      if (chiave === 'PUT /config/appsettings') { app.impostazioni = { ...dati.properties }; return rispondi(200, { properties: app.impostazioni }); }
      if (chiave === 'GET /config/web') return rispondi(200, { properties: app.web });
      if (chiave === 'PATCH /config/web') { app.web = { ...app.web, ...dati.properties }; return rispondi(200, { properties: app.web }); }
      if (chiave === 'GET ') return rispondi(200, { name: m[3], properties: app.sito });
      if (chiave === 'PATCH ') { app.sito = { ...app.sito, ...dati.properties }; return rispondi(200, { properties: app.sito }); }
      const p = resto.match(/^\/basicPublishingCredentialsPolicies\/(scm|ftp)$/);
      if (p && req.method === 'GET') return rispondi(200, { properties: { allow: app.politiche[p[1]] } });
      if (p && req.method === 'PUT') { app.politiche[p[1]] = dati.properties.allow; return rispondi(200, { properties: { allow: app.politiche[p[1]] } }); }
      if (chiave === 'POST /host/default/listkeys') return rispondi(200, { masterKey: 'segreto-principale', functionKeys: { default: app.chiave }, systemKeys: {} });
      if (chiave === 'PUT /host/default/functionkeys/default') {
        if (!dati || !dati.properties || dati.properties.name !== 'default' || typeof dati.properties.value !== 'string') return rispondi(400, { error: { code: 'BadRequest' } });
        app.chiave = dati.properties.value;
        return rispondi(200, { properties: { name: 'default', value: app.chiave } });
      }
      return rispondi(404, { error: { code: 'NotFound', message: chiave } });
    });
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok({ richieste, porta: server.address().port, chiudi: () => server.close() })));
}

function banco(porta) {
  const radice = fs.mkdtempSync(path.join(os.tmpdir(), 'collaudo copia flex '));
  const bin = path.join(radice, 'finto az');
  fs.mkdirSync(bin);
  if (process.platform === 'win32') {
    fs.writeFileSync(path.join(bin, 'az.cmd'), `@"${process.execPath}" "${FINTO_AZ}" %*\r\n`);
  } else {
    fs.writeFileSync(path.join(bin, 'az'), `#!/bin/sh\nexec "${process.execPath}" "${FINTO_AZ}" "$@"\n`, { mode: 0o755 });
  }
  const log = path.join(radice, 'chiamate.jsonl');
  const statoAz = path.join(radice, 'stato.json');
  const lancia = (altri = {}) => new Promise(ok => {
    fs.writeFileSync(log, '');
    fs.writeFileSync(statoAz, '{}');
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^path$/i.test(k)));
    Object.assign(env, {
      PATH: `${bin}${path.delimiter}${process.env.PATH || ''}`, FINTO_AZ_LOG: log, FINTO_AZ_STATO: statoAz, FINTO_AZ_TOKEN: TOKEN, FINTO_AZ_SOTTOSCRIZIONE: SOTTOSCRIZIONE,
    }, altri);
    const argomenti = ['-NoProfile', '-File', SCRIPT, '-AppVecchia', VECCHIA, '-AppNuova', NUOVA, '-Gruppo', GRUPPO, '-ArmBase', `http://127.0.0.1:${porta}`];
    const p = spawn('pwsh', argomenti, { env });
    let schermo = '';
    p.stdout.on('data', c => { schermo += c; });
    p.stderr.on('data', c => { schermo += c; });
    p.on('close', s => {
      const chiamate = fs.readFileSync(log, 'utf8').split(/\r?\n/).filter(Boolean).map(l => JSON.parse(l).argomenti);
      ok({ stato: s, schermo, chiamate, argomenti });
    });
  });
  return { lancia, togli: () => fs.rmSync(radice, { recursive: true, force: true }) };
}

const scritture = richieste => richieste.filter(r => r.metodo === 'PUT' || r.metodo === 'PATCH');
function senzaSegreti(r) {
  for (const s of SEGRETI) {
    assert.ok(!r.schermo.includes(s), `a video: ${s.slice(0, 12)}…`);
    assert.ok(!JSON.stringify(r.chiamate).includes(s), `fra gli argomenti di az: ${s.slice(0, 12)}…`);
    assert.ok(!JSON.stringify(r.argomenti).includes(s), `fra gli argomenti dello script: ${s.slice(0, 12)}…`);
  }
}

test('CopiaImpostazioniFlex.ps1: prima volta, seconda volta, archiviazione, token rifiutato', { skip: senzaPwsh ? 'pwsh non disponibile' : false }, async () => {
  const stato = statoIniziale();
  const arm = await armFinto(stato);
  const b = banco(arm.porta);
  try {
    // --- (1) Prima volta ---------------------------------------------------------------
    const r1 = await b.lancia();
    assert.equal(r1.stato, 0, r1.schermo);
    const nuova = stato[NUOVA];
    assert.deepEqual(Object.keys(nuova.impostazioni).sort(), [
      'AzureWebJobsStorage', 'AzureWebJobsStorage__accountName', 'DATI_SQL_DB', 'DEPLOYMENT_STORAGE_CONNECTION_STRING', 'INVITO_CHIAVE_FUNZIONI', 'SITO_URL', 'TOKEN_SEGNALAZIONI', 'VAPID_PRIVATA',
    ]);
    for (const [k, v] of Object.entries(DELL_APP)) assert.equal(nuova.impostazioni[k], v, k);
    assert.equal(nuova.impostazioni.AzureWebJobsStorage, STORAGE_VECCHIA);
    assert.equal(nuova.impostazioni.DEPLOYMENT_STORAGE_CONNECTION_STRING, 'DefaultEndpointsProtocol=https;AccountName=n;AccountKey=segreto-pacchetto-0700');
    assert.equal(arm.richieste.filter(r => r.metodo === 'PUT' && r.percorso.endsWith('/config/appsettings')).length, 1);
    assert.ok(arm.richieste.every(r => !(r.metodo !== 'GET' && r.metodo !== 'POST' && r.percorso.includes(`/sites/${VECCHIA}`))), 'nessuna scrittura sull’app vecchia');
    assert.deepEqual(nuova.web.cors, { allowedOrigins: ['https://esempio.github.io'], supportCredentials: false });
    assert.deepEqual([nuova.web.minTlsVersion, nuova.web.ftpsState, nuova.sito.httpsOnly, nuova.politiche.scm, nuova.politiche.ftp], ['1.2', 'Disabled', true, false, false]);
    assert.equal(nuova.chiave, CHIAVE_VECCHIA);
    assert.match(r1.schermo, /copiate 5/);
    assert.match(r1.schermo, /tolte 6/);
    assert.match(r1.schermo, /escluse 1/);
    assert.match(r1.schermo, /sul Flex 2\./);
    assert.match(r1.schermo, /AzureWebJobsStorage: copiata dalla vecchia/);
    assert.match(r1.schermo, /chiave uguale: s. \(/);
    senzaSegreti(r1);

    // --- (2) Seconda volta: niente da fare ------------------------------------------------
    arm.richieste.length = 0;
    const r2 = await b.lancia();
    assert.equal(r2.stato, 0, r2.schermo);
    assert.match(r2.schermo, /0 differenze/);
    assert.equal(scritture(arm.richieste).length, 0, JSON.stringify(scritture(arm.richieste)));
    assert.match(r2.schermo, /chiave uguale: s. \(/);
    senzaSegreti(r2);

    // --- (4) Token rifiutato ------------------------------------------------------------------
    arm.richieste.length = 0;
    const r4 = await b.lancia({ FINTO_AZ_TOKEN: 'token-sbagliato' });
    assert.equal(r4.stato, 1, r4.schermo);
    assert.equal(scritture(arm.richieste).length, 0);
    assert.match(r4.schermo, /401/);
    senzaSegreti(r4);
  } finally {
    b.togli();
    arm.chiudi();
  }
});

test('CopiaImpostazioniFlex.ps1: AzureWebJobsStorage con AccountKey sull’app nuova resta la sua', { skip: senzaPwsh ? 'pwsh non disponibile' : false }, async () => {
  const stato = statoIniziale({ storageNuovaConChiave: true });
  const arm = await armFinto(stato);
  const b = banco(arm.porta);
  try {
    const r = await b.lancia();
    assert.equal(r.stato, 0, r.schermo);
    assert.equal(stato[NUOVA].impostazioni.AzureWebJobsStorage, 'DefaultEndpointsProtocol=https;AccountName=nuovo;AccountKey=segreto-archivio-nuovo-0700');
    assert.match(r.schermo, /AzureWebJobsStorage: resta quella dell'app nuova/);
    assert.match(r.schermo, /copiate 5/);
    senzaSegreti(r);
  } finally {
    b.togli();
    arm.chiudi();
  }
});
