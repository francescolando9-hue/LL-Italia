// Foto nell'app (dalla 0.47.0, specifica 0.47.0 §2 e §3): miniature della
// scheda, foto intera, «Ultime foto del cantiere», con i guasti. Le regole vere
// su un archivio in memoria; le foto sono i campioni di jpeg/ e immagini
// costruite qui con il codificatore di src/miniature.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { leggi, riceviPasso as riceviPassoVero, ordinaFoto, MINIATURE_PER_SCHEDA, MASSIMO_INTERA, MASSIMO_RIGHE_FOTO_CANTIERE } from '../src/regole.js';
import { creaMemoria } from '../src/memoria.js';
import { codificaJpeg, MASSIMO_MINIATURA, tipoDaiByte } from '../src/miniature.js';
import { identitaDiPrima } from './identita-di-prima.js';

// Dalla 0.63.0 (consegna §12) senza identità non chiude e non riapre nessuno:
// qui l'operatore è una persona registrata coi ruoli di prima (identita-di-prima.js).
const DI_PRIMA = identitaDiPrima();
const riceviPasso = (d, a, o = {}) => riceviPassoVero(d, a, { identita: DI_PRIMA, ...o });

const TOKEN = 'token-di-prova-lungo-abbastanza';
const CAMPIONE = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'jpeg', 'base420.jpg'));
const ORA = new Date('2026-12-02T12:00:00Z');

// Una foto «da segnalazione»: 1600×1200 come la ricodifica l'app (qualità 0,8),
// con sfumature, figure e grana, perché non comprima come un colore pieno.
function fotoDaSegnalazione(seme = 1) {
  const l = 1600; const a = 1200;
  const rgb = new Uint8ClampedArray(l * a * 3);
  let s = seme;
  const caso = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return (s >> 8) & 31; };
  for (let y = 0; y < a; y++) {
    for (let x = 0; x < l; x++) {
      const i = (y * l + x) * 3;
      const figura = ((x - 800 - seme * 40) ** 2 + (y - 600) ** 2) < 300 ** 2;
      rgb[i] = (figura ? 180 : x * 200 / l) + caso();
      rgb[i + 1] = (figura ? 60 : y * 200 / a) + caso();
      rgb[i + 2] = ((x + y + seme * 97) % 256) * 0.5 + caso();
    }
  }
  return codificaJpeg({ larghezza: l, altezza: a, rgb }, 80);
}

async function segnalazioneConFoto(a, quante, foto = () => CAMPIONE) {
  const idSegnalazione = `seg-foto-${String(quante).padStart(4, '0')}`;
  const r = await riceviPasso({
    token: TOKEN, azione: 'apertura', idClient: `ap-${idSegnalazione}`, idSegnalazione, operatore: 'Paolo Sanzarello',
    commessa: 'MNG', ambito: 'Alloggio', unita: '7B', testo: 'perde', dataIntervento: '2026-12-01T10:00:00+01:00', foto: [],
  }, a, { token: TOKEN });
  assert.equal(r.corpo.esito, 'ok');
  for (let n = 0; n < quante; n++) {
    const idClient = `f${String(n).padStart(3, '0')}-0000-4000-8000-${idSegnalazione.slice(-4)}`;
    const e = await riceviPasso({
      token: TOKEN, azione: 'foto', idClient, idSegnalazione, idPasso: `ap-${idSegnalazione}`, operatore: 'Paolo Sanzarello',
      dataIntervento: '2026-12-01T10:00:00+01:00', foto: [{ nome: idClient, contenutoBase64: foto(n).toString('base64') }],
    }, a, { token: TOKEN });
    assert.equal(e.corpo.esito, 'ok');
  }
  return { idSegnalazione, id: r.corpo.id };
}

const chiedi = (a, campi) => leggi({ token: TOKEN, ...campi }, a, { token: TOKEN, ora: ORA });

test('miniature: 0, 1, 12 e 13 foto — al massimo 12, i nomi di tutte, ognuna sotto i 30 KB', async () => {
  for (const quante of [0, 1, 12, 13]) {
    const a = creaMemoria();
    const { idSegnalazione } = await segnalazioneConFoto(a, quante);
    const r = await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'miniatura' });
    assert.equal(r.stato, 200, `${quante} foto`);
    assert.equal(r.corpo.modalita, 'foto');
    assert.equal(r.corpo.totale, quante);
    assert.equal(r.corpo.nomi.length, quante);
    assert.equal(r.corpo.miniature.length, Math.min(quante, MINIATURE_PER_SCHEDA));
    for (const m of r.corpo.miniature) {
      assert.equal(m.errore, undefined, m.nome);
      assert.ok(Buffer.from(m.dati, 'base64').length <= MASSIMO_MINIATURA);
      assert.equal(tipoDaiByte(Buffer.from(m.dati, 'base64')), 'image/jpeg');
    }
    // Le prime 12 nell'ordine d'arrivo, la tredicesima solo per nome.
    assert.deepEqual(r.corpo.miniature.map(m => m.nome), r.corpo.nomi.slice(0, 12));
  }
});

test('peso misurato: una scheda con 6 foto da 1600×1200', async () => {
  const a = creaMemoria();
  const originali = [];
  const { idSegnalazione } = await segnalazioneConFoto(a, 6, n => { originali[n] = fotoDaSegnalazione(n + 1); return originali[n]; });
  const inizio = performance.now();
  const r = await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'miniatura' });
  const ms = performance.now() - inizio;
  const byte = r.corpo.miniature.map(m => Buffer.from(m.dati, 'base64').length);
  const risposta = Buffer.byteLength(JSON.stringify(r.corpo));
  console.log(`# 6 foto: originali ${originali.map(o => o.length).join(', ')} byte; miniature ${byte.join(', ')} byte; risposta JSON ${risposta} byte; ${ms.toFixed(0)} ms`);
  assert.ok(byte.every(b => b <= MASSIMO_MINIATURA));
  assert.ok(risposta < 6 * MASSIMO_MINIATURA * 1.4);
});

test('ordine: quello della storia, poi le foto d\'un passo 0.43.x al suo posto, poi le altre per nome', () => {
  const interventi = [
    { Azione: 'apertura', IdClient: 'abcdefgh-0000-1111' },
    { Azione: 'foto', IdClient: 'zzz-2' },
    { Azione: 'foto', IdClient: 'aaa-1' },
  ];
  assert.deepEqual(
    ordinaFoto(['IMG_1.jpg', 'aaa-1.jpg', 'abcdefgh-2.jpg', 'zzz-2.jpg', 'abcdefgh-1.jpg'], interventi),
    ['abcdefgh-1.jpg', 'abcdefgh-2.jpg', 'zzz-2.jpg', 'aaa-1.jpg', 'IMG_1.jpg'],
  );
});

test('una miniatura per nome (Altre N foto), e i guasti sulla singola foto', async () => {
  const a = creaMemoria();
  const { idSegnalazione, id } = await segnalazioneConFoto(a, 2);
  const nomi = (await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'miniatura' })).corpo.nomi;
  let r = await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'miniatura', nome: nomi[1] });
  assert.equal(r.corpo.miniature.length, 1);
  assert.equal(r.corpo.miniature[0].nome, nomi[1]);
  assert.ok(r.corpo.miniature[0].dati);

  // Allegato sparito: tolto dalla lista dopo l'elenco.
  a.allegati.get(id).delete(nomi[1]);
  r = await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'miniatura', nome: nomi[1] });
  assert.deepEqual(r.corpo.miniature[0], { nome: nomi[1], errore: 'allegato_sparito' });

  // Un allegato messo a mano che non è un JPEG: le altre restano.
  a.allegati.get(id).set('schizzo.png', Buffer.from('89504E470D0A1A0A0000000D49484452', 'hex'));
  r = await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'miniatura' });
  assert.deepEqual(r.corpo.miniature.map(m => m.errore || 'ok'), ['ok', 'formato_non_leggibile']);

  // Troppo grande per farne la miniatura.
  const enorme = Buffer.alloc(26 * 1024 * 1024); enorme[0] = 0xFF; enorme[1] = 0xD8; enorme[2] = 0xFF;
  a.allegati.get(id).set('enorme.jpg', enorme);
  r = await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'miniatura', nome: 'enorme.jpg' });
  assert.equal(r.corpo.miniature[0].errore, 'foto_troppo_grande');

  // Un JPEG rovinato non è «un altro tipo di file»: caso suo, col motivo.
  a.allegati.get(id).set('rovinata.jpg', Buffer.from('FFD8FFE000104A46494600', 'hex'));
  r = await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'miniatura', nome: 'rovinata.jpg' });
  assert.equal(r.corpo.miniature[0].errore, 'jpeg_non_leggibile');
  assert.match(r.corpo.miniature[0].motivo, /segmento tagliato/);
  r = await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'miniatura', nome: 'schizzo.png' });
  assert.deepEqual(r.corpo.miniature[0], { nome: 'schizzo.png', errore: 'formato_non_leggibile', motivo: 'image/png' });

  // SharePoint che non risponde su una foto: errore di lettura su quella sola.
  a.stato.guasto = 'scarica';
  r = await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'miniatura', nome: nomi[0] });
  assert.equal(r.corpo.miniature[0].errore, 'errore_lettura');
});

test('nomi messi a mano: apostrofo e accenti si leggono; quelli che non si possono chiedere si contano', async () => {
  const a = creaMemoria();
  const { idSegnalazione, id } = await segnalazioneConFoto(a, 1);
  const [buona] = a.allegati.get(id).values();
  a.allegati.get(id).set('Crepa all\'ingresso è qui.jpg', buona);
  a.allegati.get(id).set('a#b.jpg', buona);
  const r = await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'miniatura' });
  assert.equal(r.corpo.totale, 2);
  assert.equal(r.corpo.escluse, 1);
  assert.ok(r.corpo.nomi.includes('Crepa all\'ingresso è qui.jpg'));
  assert.ok(r.corpo.miniature.every(m => m.dati), JSON.stringify(r.corpo.miniature.map(m => m.errore)));
  const una = await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'miniatura', nome: 'Crepa all\'ingresso è qui.jpg' });
  assert.ok(una.corpo.miniature[0].dati);
  const rifiutata = await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'miniatura', nome: '../x.jpg' });
  assert.equal(rifiutata.stato, 400);
});

test('foto intera: i byte dell\'originale in binario, tipo dai byte; sparita 404, troppo grande 413', async () => {
  const a = creaMemoria();
  const { idSegnalazione, id } = await segnalazioneConFoto(a, 1);
  const [nome] = (await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'miniatura' })).corpo.nomi;
  let r = await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'intera', nome });
  assert.equal(r.stato, 200);
  assert.equal(r.tipo, 'image/jpeg');
  assert.ok(Buffer.compare(r.binario, CAMPIONE) === 0, 'è l\'originale, byte per byte');
  r = await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'intera', nome: 'non-ce.jpg' });
  assert.deepEqual([r.stato, r.corpo.esito], [404, 'allegato_sparito']);
  const grande = Buffer.alloc(MASSIMO_INTERA + 1); grande[0] = 0xFF; grande[1] = 0xD8; grande[2] = 0xFF;
  a.allegati.get(id).set('grande.jpg', grande);
  r = await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'intera', nome: 'grande.jpg' });
  assert.deepEqual([r.stato, r.corpo.esito], [413, 'foto_troppo_grande']);
  assert.equal((await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'intera' })).corpo.campo, 'nome');
});

test('richieste non valide o segnalazione che non c\'è: 400 col campo, 404; codice sbagliato 401', async () => {
  const a = creaMemoria();
  for (const [campi, campo] of [
    [{ foto: 'altro' }, 'foto'],
    [{ foto: 'segnalazione', idSegnalazione: "x' or 1 eq 1" }, 'idSegnalazione'],
    [{ foto: 'segnalazione', idSegnalazione: 'seg-00000001', nome: 'a"b.jpg' }, 'nome'],
    [{ foto: 'segnalazione', idSegnalazione: 'seg-00000001', nome: 'a/b.jpg' }, 'nome'],
    [{ foto: 'segnalazione', idSegnalazione: 'seg-00000001', nome: '../a.jpg' }, 'nome'],
    [{ foto: 'segnalazione', idSegnalazione: 'seg-00000001', formato: 'grande' }, 'formato'],
    [{ foto: 'cantiere', commessa: "MNG' or 1 eq 1" }, 'commessa'],
    [{ foto: 'cantiere', commessa: 'MNG', giorni: 0 }, 'giorni'],
    [{ foto: 'cantiere', commessa: 'MNG', da: -1 }, 'da'],
    [{ foto: 'cantiere', commessa: 'MNG', formato: 'miniatura', nome: 'x' }, 'nome'],
  ]) {
    const r = await chiedi(a, campi);
    assert.deepEqual([r.stato, r.corpo.campo], [400, campo], JSON.stringify(campi));
  }
  const r = await chiedi(a, { foto: 'segnalazione', idSegnalazione: 'seg-00000099', formato: 'miniatura' });
  assert.deepEqual([r.stato, r.corpo.esito], [404, 'segnalazione_sconosciuta']);
  assert.equal((await leggi({ token: 'no', foto: 'cantiere', commessa: 'MNG' }, a, { token: TOKEN })).stato, 401);
});

// --- Ultime foto del cantiere ---------------------------------------------------------

function rigaFoto(n, campi = {}) {
  const idClient = `c${String(n).padStart(7, '0')}-0000-4000-8000-000000000000`;
  return {
    IdClient: idClient, Commessa: 'MNG', Fase: 'Strutture', Piano: 'P1', Unita: '', Prospetto: '', Scala: '',
    Operatore: 'Rosario Incarbone', DataScatto: '202612011000', Genere: 'foto', Tipo: 'AVANZAMENTO',
    Created: new Date(ORA.getTime() - n * 3600000).toISOString(),
    FileRef: `/sites/Prova/FotoCantiere/${idClient} con spazio.jpg`, File: { Length: String(CAMPIONE.length) }, ...campi,
  };
}

test('ultime foto: 0 foto → 0 righe; 31 foto → 30 e poi 1, dalla più recente; altri cantieri e oltre 7 giorni fuori', async () => {
  const a = creaMemoria();
  let r = await chiedi(a, { foto: 'cantiere', commessa: 'MNG', giorni: 7 });
  assert.deepEqual([r.stato, r.corpo.modalita, r.corpo.totale, r.corpo.righe.length], [200, 'foto', 0, 0]);

  for (let n = 1; n <= 31; n++) a.invii.foto.push(rigaFoto(n));
  a.invii.foto.push(rigaFoto(40, { Commessa: 'MAR' }));
  a.invii.foto.push(rigaFoto(8 * 24));
  r = await chiedi(a, { foto: 'cantiere', commessa: 'MNG', giorni: 7 });
  assert.equal(r.corpo.totale, 31);
  assert.equal(r.corpo.troncato, false);
  assert.equal(r.corpo.righe.length, 30);
  assert.equal(r.corpo.righe[0].idClient, rigaFoto(1).IdClient, 'la più recente per prima');
  assert.deepEqual(Object.keys(r.corpo.righe[0]).sort(),
    ['arrivatoIl', 'dataScatto', 'fase', 'genere', 'idClient', 'operatore', 'piano', 'prospetto', 'scala', 'tipo', 'unita']);
  r = await chiedi(a, { foto: 'cantiere', commessa: 'MNG', giorni: 7, da: 30 });
  assert.deepEqual(r.corpo.righe.map(x => x.idClient), [rigaFoto(31).IdClient]);

  a.stato.guasto = 'fotoCantiere';
  r = await chiedi(a, { foto: 'cantiere', commessa: 'MNG' });
  assert.deepEqual([r.stato, r.corpo.esito], [500, 'errore_lettura_foto']);
});

test('ultime foto, «Solo le mie» (0.48.0): il filtro per operatore sul server, ripetuto nella risposta', async () => {
  const a = creaMemoria();
  for (let n = 1; n <= 31; n++) a.invii.foto.push(rigaFoto(n, n % 8 === 0 ? { Operatore: 'Paolo Sanzarello' } : {}));
  let r = await chiedi(a, { foto: 'cantiere', commessa: 'MNG', giorni: 7, operatore: 'Paolo Sanzarello' });
  assert.equal(r.corpo.totale, 3, 'le foto 8, 16 e 24');
  assert.equal(r.corpo.operatore, 'Paolo Sanzarello', 'la risposta ripete il filtro');
  assert.ok(r.corpo.righe.every(x => x.operatore === 'Paolo Sanzarello'));
  r = await chiedi(a, { foto: 'cantiere', commessa: 'MNG', giorni: 7 });
  assert.equal(r.corpo.totale, 31);
  assert.equal(r.corpo.operatore, undefined, 'senza filtro la risposta non lo porta');
  r = await chiedi(a, { foto: 'cantiere', commessa: 'MNG', operatore: 'Nessuno Quinonce' });
  assert.equal(r.corpo.totale, 0);
  for (const operatore of ['', '   ', 42, 'x'.repeat(101)]) {
    assert.deepEqual([(await chiedi(a, { foto: 'cantiere', commessa: 'MNG', operatore })).corpo.campo], ['operatore'], JSON.stringify(operatore));
  }
});

test('ultime foto: oltre il massimo di righe lette il totale è «almeno», non un numero falso', async () => {
  const a = creaMemoria();
  for (let n = 1; n <= MASSIMO_RIGHE_FOTO_CANTIERE + 5; n++) a.invii.foto.push(rigaFoto(n, { Created: new Date(ORA.getTime() - n * 60000).toISOString() }));
  let r = await chiedi(a, { foto: 'cantiere', commessa: 'MNG' });
  assert.deepEqual([r.corpo.totale, r.corpo.troncato], [MASSIMO_RIGHE_FOTO_CANTIERE, true]);
  a.invii.foto.splice(MASSIMO_RIGHE_FOTO_CANTIERE - 1);
  r = await chiedi(a, { foto: 'cantiere', commessa: 'MNG' });
  assert.deepEqual([r.corpo.totale, r.corpo.troncato], [MASSIMO_RIGHE_FOTO_CANTIERE - 1, false]);
});

test('ultime foto: miniatura e foto intera per IdClient; video senza anteprima; file sparito', async () => {
  const a = creaMemoria();
  const foto = rigaFoto(1);
  const video = rigaFoto(2, { Genere: 'video' });
  const sparita = rigaFoto(3);
  a.invii.foto.push(foto, video, sparita);
  a.fileFoto.set(foto.FileRef, CAMPIONE);
  let r = await chiedi(a, { foto: 'cantiere', commessa: 'MNG', formato: 'miniatura', nome: foto.IdClient });
  assert.ok(r.corpo.miniature[0].dati);
  r = await chiedi(a, { foto: 'cantiere', commessa: 'MNG', formato: 'miniatura', nome: video.IdClient });
  assert.equal(r.corpo.miniature[0].errore, 'video');
  r = await chiedi(a, { foto: 'cantiere', commessa: 'MNG', formato: 'miniatura', nome: sparita.IdClient });
  assert.equal(r.corpo.miniature[0].errore, 'allegato_sparito');
  r = await chiedi(a, { foto: 'cantiere', commessa: 'MAR', formato: 'miniatura', nome: foto.IdClient });
  assert.equal(r.corpo.miniature[0].errore, 'allegato_sparito', 'di un altro cantiere non si dà');
  r = await chiedi(a, { foto: 'cantiere', commessa: 'MNG', formato: 'intera', nome: foto.IdClient });
  assert.equal(r.stato, 200);
  assert.ok(Buffer.compare(r.binario, CAMPIONE) === 0);
  foto.File = { Length: String(MASSIMO_INTERA + 1) };
  r = await chiedi(a, { foto: 'cantiere', commessa: 'MNG', formato: 'intera', nome: foto.IdClient });
  assert.deepEqual([r.stato, r.corpo.esito], [413, 'foto_troppo_grande']);
});

test('nessuna scrittura: chiedere foto non cambia niente nell\'archivio', async () => {
  const a = creaMemoria();
  const { idSegnalazione } = await segnalazioneConFoto(a, 3);
  a.invii.foto.push(rigaFoto(1));
  const prima = JSON.stringify([[...a.segnalazioni.values()], a.interventi, [...a.allegati.entries()].map(([k, v]) => [k, [...v.keys()]]), a.invii]);
  await chiedi(a, { foto: 'segnalazione', idSegnalazione, formato: 'miniatura' });
  await chiedi(a, { foto: 'cantiere', commessa: 'MNG' });
  const dopo = JSON.stringify([[...a.segnalazioni.values()], a.interventi, [...a.allegati.entries()].map(([k, v]) => [k, [...v.keys()]]), a.invii]);
  assert.equal(dopo, prima);
});
