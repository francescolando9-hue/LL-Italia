// Collaudo 135 — Giro fatture: una richiesta di giro straordinario finita in «Errore» o «Rifiutata» si vede (23/12/2026).
// Fonte: consegna AppConsegnaTabelleCentrate…, parte 2 punto 4 (aggiunto il 22/12/2026 22:02).
//
// Banco: collaudi/pagina-giro-fatture.js (DATI INVENTATI), un banco nuovo per ogni caso.
//
// REGOLA. La richiesta straordinaria in corso (Nuova, Presa) si vede e blocca il pulsante «Giro straordinario».
// Una richiesta finita in Errore o Rifiutata si vede, con la frase di Esito (se c'è), e il pulsante resta attivo, ma solo se è la
// richiesta straordinaria PIÙ RECENTE. Una Fatta non si mostra.
//
// PREVISIONE, scritta prima di girarlo sul codice di d820e59 (oggi `straord` cerca solo Nuova e Presa):
//   verdi: Nuova, Presa (la riga c'è, pulsante spento), Fatta (niente riga, pulsante attivo), errore vecchio superato da una Fatta (niente riga);
//   ROSSI: Errore con Esito, Errore senza Esito, Rifiutata con Esito, Rifiutata senza Esito, errore più recente di una Fatta (la riga non c'è).
const aiuto = require('./aiuto');
const { creaPagina } = require('./pagina-giro-fatture');

const PORTA = aiuto.PORTA_APP + 62; // +62 app, +63 funzioni

const iso = minutiFa => new Date(Date.now() - minutiFa * 60000).toISOString();
const richiesta = (n, stato, minutiFa, esito = null) => ({ IdRichiesta: `00000000-0000-4000-8000-0000000135${String(n).padStart(2, '0')}`, Tipo: 'GiroStraordinario', IdGiro: null, Persona: 'Mario Rossi', IdPersona: 'mario', Quando: iso(minutiFa), Stato: stato, Esito: esito, AggiornataIl: iso(minutiFa - 1) });

// [nome, richieste, riga attesa (stato della riga mostrata o null), frase attesa dentro la riga, pulsante spento?]
const CASI = [
  ['Nuova', [richiesta(1, 'Nuova', 5)], 'Nuova', 'in attesa del giro', true],
  ['Presa', [richiesta(1, 'Presa', 5)], 'Presa', 'il giro ci sta lavorando', true],
  ['Errore con Esito', [richiesta(1, 'Errore', 5, 'Il giro non è partito: archivio occupato.')], 'Errore', 'non riuscita · Il giro non è partito: archivio occupato.', false],
  ['Errore senza Esito', [richiesta(1, 'Errore', 5)], 'Errore', 'non riuscita', false],
  ['Rifiutata con Esito', [richiesta(1, 'Rifiutata', 5, 'C\'è già un giro aperto di oggi.')], 'Rifiutata', 'rifiutata · C\'è già un giro aperto di oggi.', false],
  ['Rifiutata senza Esito', [richiesta(1, 'Rifiutata', 5)], 'Rifiutata', 'rifiutata', false],
  ['Fatta', [richiesta(1, 'Fatta', 5)], null, '', false],
  ['Errore vecchio, poi Fatta', [richiesta(1, 'Errore', 60, 'Vecchio errore.'), richiesta(2, 'Fatta', 5)], null, '', false],
  ['Fatta vecchia, poi Errore', [richiesta(1, 'Fatta', 60), richiesta(2, 'Errore', 5, 'Errore recente.')], 'Errore', 'non riuscita · Errore recente.', false],
];

module.exports = {
  nome: 'Giro fatture: la richiesta di giro straordinario in Errore o Rifiutata si vede, il pulsante resta attivo',

  async esegui({ browser, registro }) {
    const { conPagina } = creaPagina({ browser, registro, porta: PORTA });
    for (const [nome, richieste, attesa, frase, spento] of CASI) {
      registro.titolo(`Caso «${nome}»`);
      await conPagina(async ({ p, archivio, finoA }) => {
        archivio.stato.richieste.push(...richieste);
        await p.reload();
        await p.waitForSelector('.gf-fattura', { timeout: 20000 });
        const righe = async () => p.$$eval('[data-richiesta="GiroStraordinario"]', x => x.map(y => ({ stato: y.dataset.stato, testo: y.innerText.replace(/\s+/g, ' ').trim() })));
        await finoA(async () => (await righe()).length === (attesa ? 1 : 0), 20);
        const viste = await righe();
        registro.dice('riga', JSON.stringify(viste));
        if (attesa) {
          registro.controlla(`si vede una riga sola, in stato ${attesa}`, viste.length === 1 && viste[0].stato === attesa, JSON.stringify(viste));
          registro.controlla(`la riga dice «${frase}»`, viste.length === 1 && viste[0].testo.includes(frase), viste[0] ? viste[0].testo : 'nessuna riga');
        } else {
          registro.controlla('nessuna riga della richiesta straordinaria', viste.length === 0, JSON.stringify(viste));
        }
        const disabilitato = await p.$eval('#gf-straordinario', b => b.disabled).catch(() => null);
        registro.controlla(spento ? 'il pulsante «Giro straordinario» è spento' : 'il pulsante «Giro straordinario» resta attivo', disabilitato === spento, `disabled ${disabilitato}`);
      });
    }
  },
};
