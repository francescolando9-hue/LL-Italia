// Identità vera e telefono registrato, per i collaudi delle segnalazioni che
// chiudono e riaprono (dalla 0.63.0, consegna §12). DATI INVENTATI.
//
// Fino alla 0.62.0 un telefono non registrato col nome di chi coordina chiudeva
// e riapriva grazie all'elenco COORDINANO. Dalla 0.63.0 l'elenco non c'è più:
// chiude e riapre solo chi supervisiona da un dispositivo registrato. Questo
// aiuto dà al collaudo le funzioni vere di identità e accesso, su tabelle in
// memoria con le persone iniziali, e registra il telefono per una persona.
const path = require('path');
const { pathToFileURL } = require('url');

const SRC = path.join(__dirname, '..', 'funzioni', 'src');
const imp = f => import(pathToFileURL(path.join(SRC, f)).href);

// { identita, accesso }: `accesso.gestisci(dati)` risponde a `/accesso`.
async function identitaVera(token) {
  const idMod = await imp('identita.js');
  const { creaAccesso } = await imp('accesso.js');
  const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('tabelle.js');
  const identita = idMod.creaIdentita({
    personeIniziali: (await import(require('url').pathToFileURL(require('path').join(__dirname, '..', 'funzioni', 'collaudi', 'persone-della-semina.js')).href)).PERSONE_DELLA_SEMINA,
    dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
  });
  return { identita, accesso: creaAccesso({ identita, token }) };
}

// Registra il telefono aperto su `pagina` per la persona `nome` (già configurato
// con l'indirizzo delle segnalazioni): chiede, si abilita come fa chi
// amministra, rilegge l'accesso e i destinatari.
async function registraTelefono(pagina, identita, nome) {
  const impronta = await pagina.evaluate(async n => {
    const a = await import('./core/accesso.js');
    const { idDispositivo } = await import('./core/dispositivo.js');
    await a.chiamaAccesso('chiedi', { nome: n, tipo: 'telefono', idDispositivo: await idDispositivo() });
    return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
  }, `Telefono di ${nome}`);
  const persona = (await identita.elencoPersone()).find(x => x.nome === nome);
  if (!persona) throw new Error(`persona sconosciuta: ${nome}`);
  const riga = await identita.dispositivo(impronta);
  await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: persona.id });
  await pagina.evaluate(async () => {
    await (await import('./core/accesso.js')).aggiornaAccesso();
    await (await import('./modules/segnalazioni/invio.js')).leggiDestinatari();
  });
}

// Solo per l'app: scrive lo stato «registrato» come lo scrive l'app dopo il
// controllo col server (`llitalia.accesso`), per i collaudi che aprono dalla
// vista e mandano al flow finto che accetta tutto. Dalla 0.63.0 chi non è
// registrato non apre (Responsabile App, 09/12/2026). La registrazione vera
// la provano il 49, il 51 e il 77.
async function statoRegistrato(pagina, nome, { ruoli = ['firma', 'apre', 'riceve', 'todo'], moduli = ['bolle', 'foto', 'segnalazioni'], tipo = 'persona' } = {}) {
  await pagina.evaluate(d => {
    localStorage.setItem('llitalia.accesso', JSON.stringify({
      registrato: true, controllatoIl: new Date().toISOString(),
      persona: { id: d.nome.toLowerCase().replace(/[^a-z]+/g, '-'), nome: d.nome, ufficio: '', tipo: d.tipo, firma: d.nome },
      moduli: d.moduli, ruoli: d.ruoli, supervisiona: [],
      dispositivo: { nome: `Telefono di ${d.nome}`, tipo: 'telefono', abilitato: '2026-12-01T08:00:00.000Z' },
    }));
  }, { nome, ruoli, moduli, tipo });
}

module.exports = { identitaVera, registraTelefono, statoRegistrato };
