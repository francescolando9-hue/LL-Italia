// Il banco dell'usabilità per la seconda prova dei percorsi (B2, 16/12/2026):
// persone con livelli diversi, date relative al giorno in cui gira, risposte
// inventate ma nella forma vera per giri, storico di bolle e foto, ultime foto
// del cantiere e foto delle segnalazioni. Dati solo inventati.
//
// PREVISIONE, scritta prima di girarlo sul banco nuovo:
//   persone   /banco?persona=Giorgio Bianchi dà un dispositivo di Giorgio
//             Bianchi, che NON amministra, ha Bolle, Foto e Segnalazioni a
//             Lavora e non ha né SAL né Stato fatture; Elena Conti supervisiona
//             le Segnalazioni e vede il Magazzino; Anna Galli (Acquisti) ha
//             Bolle, Stato fatture e Magazzino; Laura Ferri amministra e ha le
//             Decisioni; nel «Deve passare a» c'è «Luca Neri (Idraulico)»;
//             il dispositivo senza persona resta Mario Rossi, in scorta (5+1);
//   giri      per Laura Ferri `chiamaGiri` dà esito ok, 6 giri, e la corsa più
//             recente è di meno di un'ora fa (le corse sono spostate su oggi);
//             per Giorgio Bianchi `modulo_spento` (2). [Prima previsione: 7
//             giri, sbagliata: le corse di prova sono 7 ma due sono dello stesso
//             giro, e la funzione vera dà l'ultima corsa di ogni giro.]
//   date      nel Magazzino di CED c'è una bolla scattata oggi e una ieri, a
//             Roma; ogni carico ha il giorno della sua bolla e il fornitore
//             del suo ordine (4);
//   storico   Anna Galli: 3 bolle sul server; Elena Conti: 4 foto; Giorgio
//             Bianchi (primo giorno): 0 bolle, poi manda una bolla al flow e
//             ne ha 1, che compare anche fra le bolle di CED nel Magazzino
//             come «Nuova» (5);
// Aggiunte dopo il revisore (stesso giorno, prima di rigirarlo):
//   home      Giorgio Bianchi: tessere Bolle, Foto, Segnalazioni, e basta;
//             Anna Galli: Bolle, Stato fatture, Magazzino, e basta (2);
//   magazzino letto DAL DISPOSITIVO di Elena (azioni `arrivato` e `ordini`,
//             non i dati del generatore): 7 carichi in CED, ognuno con la sua
//             bolla dello stesso giorno e il fornitore di un ordine di CED;
//             l'arrivato di ogni riga d'ordine = somma dei suoi carichi; le 3
//             bolle dello storico di Anna stanno nel Magazzino di CED (3);
//   date      oggi, ieri e «5 giorni fa» contati qui a giorni di calendario,
//             senza le funzioni del banco; niente dato di oggi nel futuro (1).
// Aggiunte dopo il secondo giro del revisore, scritte prima di girarle:
//   calendario le funzioni dei dati con istanti fissi: 30/03/2026 00:30 a Roma,
//             «ieri alle 12» = 29/03 12:00 +02:00; 25/10/2026 23:30, «ieri alle
//             12» = 24/10 12:00 +02:00; 29/03 alle 03:30 = 03:30 +02:00;
//             mezzanotte del 30/03 = 29/03 22:00Z (4). Col codice a blocchi
//             di 24 ore i primi due danno il giorno sbagliato;
//   mattino   i dati generati con adesso = 16/12/2026 alle 07:00 a Roma: 0
//             date nel futuro, e la bolla «di oggi» resta di oggi (2).
//   foto      ultime foto di CED per Elena Conti: almeno 8, la miniatura della
//             prima è un JPEG, la foto intera arriva in binario image/jpeg (3);
//   segnal.   la crepa seminata ha 3 foto, miniature JPEG, foto intera in
//             binario image/jpeg; aperta 5 giorni fa (3).
// Sul banco di prima (1bcc819) persone, giri, date, storico, foto: rossi —
// ogni dispositivo è Mario Rossi e le risposte sono vuote.
const path = require('path');
const BANCO = process.env.BANCO_B2_DA_PROVARE ? path.resolve(process.env.BANCO_B2_DA_PROVARE) : './banco-usabilita';
const { creaBanco } = require(BANCO);
const aiuto = require('./aiuto');

const PORTA = aiuto.PORTA_APP + 24; // +24 app, +25 funzioni
const GIORNO_ROMA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
const giorno = ms => GIORNO_ROMA.format(new Date(ms));
// N giorni di calendario prima di un giorno «AAAA-MM-GG» (aritmetica sulla data, senza ore).
const giornoMeno = (g, n) => { const [a, m, d] = g.split('-').map(Number); return new Date(Date.UTC(a, m - 1, d - n)).toISOString().slice(0, 10); };
const tessere = async t => {
  await t.pagina.goto(`${t.base}/index.html#/home`);
  await t.pagina.reload();
  // Al telefono la griglia delle tessere, al PC le voci dei moduli (come il collaudo 59).
  const sel = '.griglia-moduli .tessera, a.voce-moduli';
  await t.pagina.waitForSelector(sel, { timeout: 15000, state: 'attached' });
  const voci = await t.pagina.$$eval(sel, x => x.map(a => (a.getAttribute('href') || '').split('?')[0]));
  return [...new Set(voci)].filter(h => /^#\/[a-z-]+$/.test(h) && h !== '#/home' && h !== '#/gestione' && h !== '#/informazioni').sort();
};

module.exports = {
  nome: 'Banco B2: persone diverse, date relative, giri, storico, foto (seconda prova dei percorsi)',

  async esegui({ browser, registro }) {
    const banco = await creaBanco({ porta: PORTA, prova: true });
    const base = banco.app.indirizzo;
    const telefoni = [];
    try {
      const adesso = Date.now();
      const oggi = giorno(adesso);
      const ieri = giornoMeno(oggi, 1);

      const dispositivo = async (nome, tipo = 'telefono') => {
        const t = await aiuto.nuovoTelefono(browser, tipo === 'pc' ? { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false } : {});
        telefoni.push(t);
        t.base = base;
        await t.pagina.goto(`${base}/banco${nome ? `?persona=${encodeURIComponent(nome)}&tipo=${tipo}` : ''}`);
        await t.pagina.waitForURL(/index\.html/, { timeout: 20000 });
        await t.pagina.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
        const conChiave = await t.pagina.evaluate(async () => Boolean(await (await import('./core/chiave-telefono.js')).chiaveTelefono()));
        if (!nome || !conChiave) {
          // Senza persona la registrazione la chiede l'app (com'era): qui la si chiede come preparaDispositivo.
          // Anche sul banco di prima, che `?persona=` non lo conosce: lì ogni dispositivo è Mario Rossi.
          await t.pagina.evaluate(async () => {
            const a = await import('./core/accesso.js');
            const { idDispositivo } = await import('./core/dispositivo.js');
            await a.chiamaAccesso('chiedi', { nome: 'Dispositivo di prova', tipo: 'pc', idDispositivo: await idDispositivo() });
            await a.aggiornaAccesso();
          });
        }
        t.impronta = await t.pagina.evaluate(async () => (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta);
        return t;
      };
      // Chi è un dispositivo per il server: la persona e i suoi livelli.
      const chiE = async t => {
        const riga = await banco.identita.dispositivo(t.impronta);
        const p = riga && riga.Persona ? (await banco.identita.elencoPersone()).find(x => x.id === riga.Persona) : null;
        return { nome: p ? p.nome : '', livelli: p ? p.livelli : {}, ruoli: p ? p.ruoli : [], scorta: banco.identita.scorta.has(t.impronta) };
      };

      registro.titolo('Date a giorni di calendario (funzioni dei dati, istanti fissi)');
      const d = require(process.env.BANCO_DATI_DA_PROVARE ? path.resolve(process.env.BANCO_DATI_DA_PROVARE) : './banco-dati');
      const primavera = Date.UTC(2026, 2, 29, 22, 30); // 30/03/2026 00:30 a Roma
      const autunno = Date.UTC(2026, 9, 25, 22, 30); // 25/10/2026 23:30 a Roma
      const casi = [
        ['30/03 00:30, ieri alle 12', d.isoRoma(d.istanteRoma(primavera, 1, 12, 0)), '2026-03-29T12:00:00+02:00'],
        ['25/10 23:30, ieri alle 12', d.isoRoma(d.istanteRoma(autunno, 1, 12, 0)), '2026-10-24T12:00:00+02:00'],
        ['29/03 alle 03:30', d.isoRoma(d.istanteRoma(Date.UTC(2026, 2, 29, 10, 0), 0, 3, 30)), '2026-03-29T03:30:00+02:00'],
        ['mezzanotte del 30/03', d.mezzanotteRoma(primavera, 0), '2026-03-29T22:00:00Z'],
      ];
      const storti = casi.filter(([, v, atteso]) => v !== atteso);
      registro.controlla('quattro istanti a cavallo dei cambi d\'ora: giorno e ora giusti', storti.length === 0, storti.map(([n, v, a]) => `${n}: ${v} invece di ${a}`).join('; ') || '4 su 4');
      const mattino = Date.UTC(2026, 11, 16, 6, 0); // 16/12/2026 07:00 a Roma
      const dm7 = d.datiMagazzino({ commesse: ['CED', 'DUN2'], adesso: mattino });
      const foto7 = d.fotoCantiere({ adesso: mattino });
      const sto7 = d.storicoDispositivo({ idDispositivo: 'collaudo-84-mattino', persona: d.personaDiNome('Elena Conti'), adesso: mattino });
      const istanti = [
        ...dm7.BolleInArrivo.flatMap(b => [b.DataScatto, b.Created]), ...dm7.Carichi.flatMap(c => [c.DataConsegna, c.Created]),
        ...dm7.Ordini.flatMap(o => [o.DataOrdine, o.Created]), ...foto7.flatMap(f => [f.Created]), ...sto7.foto.map(f => f.Created),
        ...d.segnalazioniDiProva(mattino).flatMap(s => s.passi.map(p => p.dataIntervento)),
      ].map(v => (v instanceof Date ? v.getTime() : Date.parse(v)));
      const nelFuturo = istanti.filter(t => !(t <= mattino)).length;
      const d3310 = dm7.BolleInArrivo.find(b => b.IdClient === 'bolla-CED-3-0');
      registro.controlla('dati generati alle 07:00: niente nel futuro, la bolla di oggi resta di oggi',
        nelFuturo === 0 && Boolean(d3310) && d3310.DataScatto.startsWith('2026-12-16'), `${istanti.length} istanti, ${nelFuturo} nel futuro, bolla di oggi ${d3310 && d3310.DataScatto}`);

      registro.titolo('Persone con livelli diversi');
      const giorgio = await dispositivo('Giorgio Bianchi');
      const elena = await dispositivo('Elena Conti');
      const anna = await dispositivo('Anna Galli', 'pc');
      const laura = await dispositivo('Laura Ferri', 'pc');
      const senza = await dispositivo('');
      const g = await chiE(giorgio);
      registro.controlla('Giorgio Bianchi: dispositivo suo, non amministra, Bolle/Foto/Segnalazioni a Lavora, niente SAL né fatture',
        g.nome === 'Giorgio Bianchi' && !g.scorta && !g.ruoli.includes('amministra') && g.livelli.bolle === 'lavora' && g.livelli.foto === 'lavora'
        && g.livelli.segnalazioni === 'lavora' && !g.livelli.sal && !g.livelli['stato-fatture'] && !g.livelli['validazione-fatture'], JSON.stringify(g));
      const e = await chiE(elena);
      registro.controlla('Elena Conti: Segnalazioni Supervisiona, Magazzino', e.nome === 'Elena Conti' && e.livelli.segnalazioni === 'supervisiona' && e.livelli.magazzino === 'vede' && !e.scorta, JSON.stringify(e));
      const a = await chiE(anna);
      registro.controlla('Anna Galli (Acquisti): Bolle, Stato fatture, Magazzino, niente Segnalazioni', a.nome === 'Anna Galli' && a.livelli.bolle === 'lavora' && a.livelli['stato-fatture'] === 'vede' && a.livelli.magazzino === 'vede' && !a.livelli.segnalazioni, JSON.stringify(a));
      const l = await chiE(laura);
      registro.controlla('Laura Ferri: amministra, con le Decisioni', l.nome === 'Laura Ferri' && l.ruoli.includes('amministra') && l.livelli.decisioni === 'lavora', JSON.stringify(l));
      const destinatari = await banco.identita.destinatariSegnalazioni();
      registro.controlla('«Deve passare a» con «Luca Neri (Idraulico)»', destinatari.includes('Luca Neri (Idraulico)'), destinatari.join(', '));
      const s = await chiE(senza);
      registro.controlla('senza persona: Mario Rossi, come prima (in scorta)', s.nome === 'Mario Rossi' && s.scorta, JSON.stringify(s));
      const tg = await tessere(giorgio);
      registro.controlla('Home di Giorgio Bianchi: Bolle, Foto, Segnalazioni e basta', tg.join() === '#/bolle,#/foto,#/segnalazioni', tg.join(', '));
      const ta = await tessere(anna);
      registro.controlla('Home di Anna Galli: Bolle, Stato fatture, Magazzino e basta', ta.join() === '#/bolle,#/magazzino,#/stato-fatture', ta.join(', '));

      registro.titolo('Giri');
      const giriLaura = await laura.pagina.evaluate(async () => (await import('./core/giri.js')).chiamaGiri('stato'));
      const recente = Math.max(...(giriLaura.giri || []).map(x => Date.parse(x.inizio) || 0));
      registro.controlla('Laura Ferri: stato dei giri ok, 6 giri, l\'ultima corsa entro un\'ora', giriLaura.esito === 'ok' && (giriLaura.giri || []).length === 6 && adesso - recente < 3600e3 && adesso - recente >= 0,
        `${giriLaura.esito}, ${(giriLaura.giri || []).length} giri, ultima ${Math.round((adesso - recente) / 60000)} min fa`);
      const giriGiorgio = await giorgio.pagina.evaluate(async () => (await import('./core/giri.js')).chiamaGiri('stato'));
      registro.controlla('Giorgio Bianchi: i giri non sono per lui (modulo spento)', giriGiorgio.esito === 'modulo_spento', giriGiorgio.esito);

      registro.titolo('Date relative e Magazzino coerente');
      const bolleCed = await elena.pagina.evaluate(async () => (await import('./modules/magazzino/servizio.js')).chiama('bolle', { commessa: 'CED' }));
      const giorniBolle = (bolleCed.bolle || []).map(b => b.scattata.slice(0, 10));
      registro.controlla('Magazzino di CED: una bolla di oggi', giorniBolle.includes(oggi), `${giorniBolle.join(', ')} (oggi ${oggi})`);
      registro.controlla('Magazzino di CED: una bolla di ieri', giorniBolle.includes(ieri), `ieri ${ieri}`);
      // Letti dal dispositivo di Elena, come li legge l'app (modules/magazzino/servizio.js).
      const mag = await elena.pagina.evaluate(async () => {
        const s = await import('./modules/magazzino/servizio.js');
        return { arrivato: await s.chiama('arrivato', { commessa: 'CED' }), ordini: await s.chiama('ordini', { commessa: 'CED' }) };
      });
      const carichi = mag.arrivato.carichi || [];
      const ordini = mag.ordini.ordini || [];
      const bollaDi = new Map((bolleCed.bolle || []).map(b => [b.idClient, b]));
      // `ordini` dà solo gli ordini aperti (non Evaso): quello di Beta Edilizia,
      // tutto arrivato, non c'è, e i suoi 2 carichi restano fuori dal confronto.
      const fornitoriAperti = new Set(ordini.map(o => o.fornitore));
      const sbagliati = carichi.filter(c => {
        const b = bollaDi.get(c.idClient);
        return !b || c.arrivato !== b.scattata.slice(0, 10);
      });
      const diAperti = carichi.filter(c => fornitoriAperti.has(c.fornitore));
      registro.controlla('Magazzino di CED, dal dispositivo: 7 carichi, ognuno con la sua bolla dello stesso giorno; 5 di fornitori con un ordine aperto, 2 di Beta (evaso)',
        carichi.length === 7 && sbagliati.length === 0 && diAperti.length === 5 && carichi.filter(c => c.fornitore === 'Beta Edilizia srl').length === 2,
        `${carichi.length} carichi, ${sbagliati.length} fuori posto, ${diAperti.length} di ordini aperti, ${ordini.length} ordini aperti ${JSON.stringify(sbagliati.slice(0, 2))}`);
      const righeOrdini = ordini.flatMap(o => o.righe.map(r => ({ ...r, fornitore: o.fornitore })));
      const righeStorte = righeOrdini.filter(r => r.arrivata !== carichi.filter(c => c.articolo === r.articolo && c.fornitore === r.fornitore).reduce((x, c) => x + (c.quantita || 0), 0));
      registro.controlla('arrivato di ogni riga d\'ordine aperto = somma dei suoi carichi (dal dispositivo; 3 ordini, 6 righe)', ordini.length === 3 && righeOrdini.length === 6 && righeStorte.length === 0,
        `${ordini.length} ordini, ${righeOrdini.length} righe, ${righeStorte.length} che non tornano`);
      const futuro = carichi.filter(c => c.arrivato > oggi).length + (bolleCed.bolle || []).filter(b => b.scattata.slice(0, 10) > oggi).length
        + banco.datiMagazzino.BolleInArrivo.filter(b => Date.parse(b.DataScatto) > Date.now()).length
        + banco.archivio.invii.foto.filter(f => f.Created > new Date()).length;
      registro.controlla('nessun dato nel futuro (bolle, carichi, foto)', futuro === 0, `${futuro}`);

      registro.titolo('Storico dal server');
      const storico = (t, tipo) => t.pagina.evaluate(async x => {
        const r = await (await import('./core/storico-server.js')).leggiInviiDalServer(x);
        return { righe: (r.righe || []).length, operatori: [...new Set((r.righe || []).map(y => y.operatore))] };
      }, tipo);
      const sa = await storico(anna, 'bolle');
      registro.controlla('Anna Galli: 3 bolle sul server, a suo nome', sa.righe === 3 && sa.operatori.join() === 'Anna Galli (Acquisti)', JSON.stringify(sa));
      const idAnna = await anna.pagina.evaluate(async () => (await import('./core/dispositivo.js')).idDispositivo());
      const bolleAnna = await anna.pagina.evaluate(async () => (await import('./modules/magazzino/servizio.js')).chiama('bolle', { commessa: 'CED' }));
      const sueAnna = (bolleAnna.bolle || []).filter(b => b.idClient.startsWith(idAnna.replace(/[^A-Za-z0-9]/g, '').slice(0, 8)));
      registro.controlla('le 3 bolle dello storico di Anna Galli sono anche nel Magazzino di CED', sueAnna.length === 3 && sueAnna.every(b => b.da === 'Anna Galli (Acquisti)'), JSON.stringify(sueAnna.map(b => [b.scattata.slice(0, 10), b.da])));
      const se = await storico(elena, 'foto');
      registro.controlla('Elena Conti: 4 foto sul server', se.righe === 4 && se.operatori.join() === 'Elena Conti', JSON.stringify(se));
      const sg0 = await storico(giorgio, 'bolle');
      registro.controlla('Giorgio Bianchi, primo giorno: 0 bolle', sg0.righe === 0, JSON.stringify(sg0));
      // Una bolla mandata come la manda l'app (modules/bolle/invio.js), al flow.
      const mandata = await giorgio.pagina.evaluate(async () => {
        const { idDispositivo } = await import('./core/dispositivo.js');
        const b = JSON.parse(localStorage.getItem('llitalia.bolle'));
        const id = crypto.randomUUID();
        // L'ora del telefono col suo fuso, come la scrive l'app (core/orario.js).
        const { timestampDispositivo } = await import('./core/orario.js');
        const r = await fetch(b.endpoint, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: b.token, commessa: 'CED', fase: 'Murature', operatore: 'Giorgio Bianchi', idClient: id, idDispositivo: await idDispositivo(), progressivo: 1, idBolla: id, pagina: 1, pagine: 1,
            dataInvio: timestampDispositivo(), versioneApp: 'collaudo', nomeFile: `CED_${id}.jpg`, contenutoBase64: '/9j/4AAQSkZJRgABAQ==',
          }),
        });
        const doppia = await fetch(b.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: b.token, idClient: id }) });
        return { id, stato: r.status, esito: (await r.json()).esito, doppia: (await doppia.json()).esito };
      });
      registro.controlla('la bolla mandata: 200 ok, la seconda volta «gia_presente»', mandata.stato === 200 && mandata.esito === 'ok' && mandata.doppia === 'gia_presente', JSON.stringify(mandata));
      const sg1 = await storico(giorgio, 'bolle');
      registro.controlla('Giorgio Bianchi: ora 1 bolla sul server', sg1.righe === 1 && sg1.operatori.join() === 'Giorgio Bianchi', JSON.stringify(sg1));
      const dopo = await elena.pagina.evaluate(async () => (await import('./modules/magazzino/servizio.js')).chiama('bolle', { commessa: 'CED' }));
      const sua = (dopo.bolle || []).find(b => b.idClient === mandata.id);
      registro.controlla('la bolla mandata è nel Magazzino di CED come «Nuova», di Giorgio Bianchi', Boolean(sua) && sua.stato === 'Nuova' && sua.da === 'Giorgio Bianchi', JSON.stringify(sua || null));

      registro.titolo('Foto del cantiere');
      const uf = await elena.pagina.evaluate(async () => {
        const fs = await import('./core/foto-server.js');
        const r = await fs.ultimeFotoCantiere('CED');
        const prima = r.righe[0];
        const m = prima ? await fs.unaMiniatura({ foto: 'cantiere', commessa: 'CED' }, prima.idClient) : null;
        const b = prima ? await fs.fotoIntera({ foto: 'cantiere', commessa: 'CED' }, prima.idClient) : null;
        return { totale: r.totale, miniatura: m ? (m.src || '').slice(0, 23) : '', lunga: m ? (m.src || '').length : 0, errore: m && m.errore, intera: b ? b.type : '', byte: b ? b.size : 0 };
      });
      registro.controlla('ultime foto di CED: almeno 8', uf.totale >= 8, `${uf.totale}`);
      registro.controlla('la miniatura è un JPEG', uf.miniatura === 'data:image/jpeg;base64,' && uf.lunga > 1000, `${uf.miniatura} ${uf.lunga} caratteri ${uf.errore || ''}`);
      registro.controlla('la foto intera arriva in binario image/jpeg', uf.intera === 'image/jpeg' && uf.byte > 5000, `${uf.intera}, ${uf.byte} byte`);

      registro.titolo('Foto delle segnalazioni');
      const fs2 = await elena.pagina.evaluate(async () => {
        const fs = await import('./core/foto-server.js');
        const r = await fs.miniatureSegnalazione('seg-banco-crepa');
        const b = await fs.fotoIntera({ foto: 'segnalazione', idSegnalazione: 'seg-banco-crepa' }, r.nomi[0]);
        return { totale: r.totale, jpeg: r.miniature.filter(m => (m.src || '').startsWith('data:image/jpeg')).length, intera: b.type, byte: b.size };
      });
      registro.controlla('la crepa seminata: 3 foto, 3 miniature JPEG', fs2.totale === 3 && fs2.jpeg === 3, JSON.stringify(fs2));
      registro.controlla('foto intera della segnalazione in binario image/jpeg', fs2.intera === 'image/jpeg' && fs2.byte > 5000, `${fs2.intera}, ${fs2.byte} byte`);
      const seg = [...banco.archivio.segnalazioni.values()].find(x => x.IdSegnalazione === 'seg-banco-crepa');
      const aperta = seg ? String(seg.ApertaIl) : '';
      const cinque = giornoMeno(oggi, 5).replace(/-/g, '');
      registro.controlla('la crepa è aperta 5 giorni fa', aperta.startsWith(cinque), `${aperta} (atteso ${cinque}…)`);

      // Il 403 dei giri chiesti da Giorgio Bianchi è voluto (controllo qui sopra):
      // il browser lo scrive in console, una volta, sul suo telefono.
      const altri = [...telefoni.filter(t => t !== giorgio).flatMap(t => t.errori), ...giorgio.errori.filter(x => !/status of 403/.test(String(x)))];
      const voluti = giorgio.errori.filter(x => /status of 403/.test(String(x))).length;
      registro.controlla('nessun errore in console (salvo il 403 voluto dei giri, uno)', altri.length === 0 && voluti === 1, `${altri.length} altri, ${voluti} voluti ${altri.slice(0, 3).join(' | ')}`);
    } finally {
      for (const t of telefoni) await t.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
