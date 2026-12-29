// Le colonne che le funzioni scrivono davvero nelle liste `Segnalazioni` e
// `SegnalazioniInterventi`, ricavate facendo girare le regole (src/regole.js) e
// guardando cosa arriva all'archivio. Non è un elenco scritto a mano: se domani le
// regole scrivono una colonna in più, la copia verso il database e il ritorno
// (SegnalazioniPassaggio.psm1) devono conoscerla, e i collaudi diventano rossi.
//
//   node funzioni/strumenti/colonne-scritte.mjs     stampa { segnalazioni, interventi }
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { riceviPasso } from '../src/regole.js';
import { creaMemoria } from '../src/memoria.js';

const TOKEN = 'token-di-prova-lungo-abbastanza';

export async function colonneScritte() {
  const viste = { segnalazioni: new Set(), interventi: new Set() };
  const memoria = creaMemoria();
  const guarda = (dove, campi) => Object.keys(campi).forEach(c => viste[dove].add(c));
  const archivio = {
    ...memoria,
    async creaSegnalazione(campi) { guarda('segnalazioni', campi); return memoria.creaSegnalazione(campi); },
    async aggiornaSegnalazione(id, campi) { guarda('segnalazioni', campi); return memoria.aggiornaSegnalazione(id, campi); },
    async creaIntervento(campi) { guarda('interventi', campi); return memoria.creaIntervento(campi); },
  };
  const identita = {
    async perInvio(d) { return { contesto: { firma: d.operatore, moduli: ['segnalazioni'], ruoli: ['apre', 'coordina'], supervisiona: [] } }; },
    async segnaSenzaRegistrazione() {},
    async destinatariSegnalazioni() { return ['Persona Due']; },
  };
  let n = 0;
  const id = () => `cccccccc-0000-4000-8000-${String(++n).padStart(12, '0')}`;
  const S = id();
  const foto = nome => [{ nome, contenutoBase64: Buffer.from([0xFF, 0xD8, 0xFF, 0xD9]).toString('base64') }];
  // Un passo per ogni azione, con tutti i campi pieni; la foto dentro il passo e la foto da sola.
  for (const c of [{ azione: 'apertura', foto: foto('cccccccc-1') }, { azione: 'foto', idPasso: id(), foto: foto(id()) }, { azione: 'passaggio' }, { azione: 'chiusura' }, { azione: 'riapertura' }]) {
    const r = await riceviPasso({
      token: TOKEN, idClient: id(), idSegnalazione: S, operatore: 'Persona Uno', passaA: 'Persona Due', testo: 'prova', titolo: 'Prova', dataPrevista: '2026-12-14',
      commessa: 'AAA', ambito: 'Alloggio', piano: 'P1', unita: '1A', parteComune: 'Scala', dataIntervento: '2026-12-01T10:20:30+01:00', idDispositivo: 'd', versioneApp: 'v', foto: [], ...c,
    }, archivio, { token: TOKEN, identita });
    if (r.stato !== 200) throw new Error(`${c.azione}: ${r.stato} ${JSON.stringify(r.corpo)}`);
  }
  return { segnalazioni: [...viste.segnalazioni].sort(), interventi: [...viste.interventi].sort() };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(JSON.stringify(await colonneScritte()));
