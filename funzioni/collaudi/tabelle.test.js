// Le iscrizioni nella memoria tabelle (dalla 0.48.0): le richieste REST che
// le funzioni manderebbero all'account di AzureWebJobsStorage, guardate da un
// fetch finto. Nessuna chiave vera: la stringa di connessione è inventata.
//
// PREVISIONE: la stringa di connessione si legge (conto, chiave, indirizzo
// delle tabelle, anche con TableEndpoint); ogni richiesta porta x-ms-date,
// x-ms-version e `SharedKeyLite conto:firma`, con la firma calcolata sulla
// data e sulla risorsa senza query; un nome con l'apostrofo resta dentro la
// chiave; la prima scrittura crea la tabella (409 vale «c'è già»); una
// lettura su una tabella che non c'è vale «nessuno».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { leggiConnessione, creaIscrizioniTabelle, firma, chiaveOData, chiavePartizione } from '../src/tabelle.js';

const CHIAVE = Buffer.from('chiave-inventata-per-il-collaudo-0480').toString('base64');
const CONNESSIONE = `DefaultEndpointsProtocol=https;AccountName=contoprova;AccountKey=${CHIAVE};EndpointSuffix=core.windows.net`;

test('stringa di connessione: conto, chiave e indirizzo delle tabelle', () => {
  assert.deepEqual(leggiConnessione(CONNESSIONE), { conto: 'contoprova', chiave: CHIAVE, indirizzo: 'https://contoprova.table.core.windows.net' });
  assert.equal(leggiConnessione(`AccountName=a;AccountKey=${CHIAVE};TableEndpoint=http://127.0.0.1:10002/a/`).indirizzo, 'http://127.0.0.1:10002/a');
  assert.throws(() => leggiConnessione('UseDevelopmentStorage=true'), /AccountName/);
});

test('firma SharedKeyLite: HMAC-SHA256 di «data\\n/conto/risorsa» con la chiave decodificata', () => {
  const data = 'Wed, 03 Dec 2026 12:00:00 GMT';
  const attesa = crypto.createHmac('sha256', Buffer.from(CHIAVE, 'base64')).update(`${data}\n/contoprova/Tables`).digest('base64');
  assert.equal(firma('contoprova', CHIAVE, data, 'Tables'), attesa);
  assert.notEqual(firma('contoprova', CHIAVE, data, 'Tables'), firma('contoprova', CHIAVE, data, 'Tables()'));
});

test('richieste: salva crea la tabella e scrive la riga; elenca filtra per nome; togli col If-Match', async () => {
  const viste = [];
  const fetchFn = async (indirizzo, o) => {
    viste.push({ indirizzo: String(indirizzo), metodo: o.method, h: o.headers, corpo: o.body });
    if (o.method === 'POST') return new Response(null, { status: viste.length === 1 ? 409 : 204 });
    if (o.method === 'GET') {
      return new Response(JSON.stringify({ value: [{ PartitionKey: "Nome D'Esempio", RowKey: 'disp-0001', Endpoint: 'https://fcm.googleapis.com/x', P256dh: 'p', Auth: 'a' }] }));
    }
    return new Response(null, { status: 204 });
  };
  const t = creaIscrizioniTabelle(CONNESSIONE, { fetchFn });
  await t.salva("Nome D'Esempio", 'disp-0001', { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'p', auth: 'a' } });
  await t.salva("Nome D'Esempio", 'disp-0002', { endpoint: 'https://fcm.googleapis.com/y', keys: { p256dh: 'p', auth: 'a' } });
  const elenco = await t.elenca("Nome D'Esempio");
  await t.togli("Nome D'Esempio", 'disp-0001');
  assert.deepEqual(viste.map(v => v.metodo), ['POST', 'PUT', 'PUT', 'GET', 'DELETE'], 'la tabella si crea una volta sola');
  assert.equal(viste[0].indirizzo, 'https://contoprova.table.core.windows.net/Tables');
  const hex = chiavePartizione("Nome D'Esempio");
  assert.match(hex, /^[0-9a-f]+$/, 'la chiave di partizione è solo esadecimale: niente spazi né apostrofi nel percorso firmato');
  assert.equal(Buffer.from(hex, 'hex').toString('utf8'), "Nome D'Esempio");
  assert.equal(viste[1].indirizzo, `https://contoprova.table.core.windows.net/IscrizioniNotifiche(PartitionKey='${hex}',RowKey='${chiaveOData('disp-0001')}')`);
  assert.equal(JSON.parse(viste[1].corpo).Nome, "Nome D'Esempio");
  for (const v of viste) {
    assert.ok(v.h['x-ms-date'] && v.h['x-ms-version'], 'data e versione');
    const risorsa = v.indirizzo.replace('https://contoprova.table.core.windows.net/', '').split('?')[0];
    assert.equal(v.h.Authorization, `SharedKeyLite contoprova:${firma('contoprova', CHIAVE, v.h['x-ms-date'], risorsa)}`);
  }
  assert.match(decodeURIComponent(viste[3].indirizzo), new RegExp(`\\$filter=PartitionKey eq '${hex}'`));
  assert.equal(viste[4].h['If-Match'], '*');
  assert.deepEqual(JSON.parse(viste[1].corpo).Endpoint, 'https://fcm.googleapis.com/x');
  assert.equal(elenco[0].idDispositivo, 'disp-0001');
  assert.deepEqual(elenco[0].keys, { p256dh: 'p', auth: 'a' });
});

test('tabella che non c\'è ancora: nessuno iscritto; un guasto vero si dice', async () => {
  const t = creaIscrizioniTabelle(CONNESSIONE, { fetchFn: async () => new Response('{}', { status: 404 }) });
  assert.deepEqual(await t.elenca('Paolo Sanzarello'), []);
  const rotta = creaIscrizioniTabelle(CONNESSIONE, { fetchFn: async () => new Response('{}', { status: 403 }) });
  await assert.rejects(() => rotta.elenca('Paolo Sanzarello'), /lettura 403/);
});

// 0.59.0: `elenca` con `dal` legge solo le righe con quel campo dalla data in
// poi, con il filtro nella richiesta (le altre non arrivano alle funzioni).
// PREVISIONE: la query porta «and Scade ge '…'»; in memoria le righe prima
// della data non tornano.
test('elenca con «dal»: il filtro sta nella richiesta, e in memoria vale lo stesso', async () => {
  const { creaTabella, creaTabellaInMemoria } = await import('../src/tabelle.js');
  const viste = [];
  const fetchFn = async indirizzo => {
    viste.push(String(indirizzo));
    return new Response(JSON.stringify({ value: [] }));
  };
  const t = creaTabella(CONNESSIONE, { fetchFn, tabella: 'Gestione' });
  await t.elenca('inviti', { dal: { campo: 'Scade', da: '2026-11-08T00:00:00.000Z' } });
  assert.match(decodeURIComponent(viste[0]), /\$filter=PartitionKey eq 'inviti' and Scade ge '2026-11-08T00:00:00\.000Z'/);
  const m = creaTabellaInMemoria();
  await m.scrivi('inviti', 'a', { Scade: '2026-10-01T00:00:00.000Z' });
  await m.scrivi('inviti', 'b', { Scade: '2026-12-01T00:00:00.000Z' });
  await m.scrivi('inviti', 'c', {});
  assert.deepEqual((await m.elenca('inviti', { dal: { campo: 'Scade', da: '2026-11-08T00:00:00.000Z' } })).map(r => r.rk), ['b']);
  assert.equal((await m.elenca('inviti')).length, 3);
});
