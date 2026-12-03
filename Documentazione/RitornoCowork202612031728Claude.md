# Ritorno a Cowork — App 0.49.0: revisione grafica, QR unico, «Tocca a te»

- **03/12/2026 17:28.** Sessione «App · Revisione grafica», squadra Assistente. Per il Responsabile dell'area App.
- **Specifica:** `02Passaggi/FotoCantiereSpecificaApp0490202612031651Claude.md` nella cartella del progetto FotoCantiere (scritta insieme al codice). Proposte approvate: 1, 4–13, 15; «Tocca a te» rifatto.

## Commit
- Ramo `lavoro0490`, riallineato su `origin/main` `309cf29` (0.48.2, PR #87).
- I commit:
  - `0eaa104`: revisione grafica, QR unico, dati tecnici, coda e contatori;
  - `0a72650`: «Tocca a te» per cantiere e attesa, senza n.;
  - `b5222f3`: versione 0.49.0, collaudi e README;
  - `53fb896`: rilievi del revisore;
  - `39a9109`: rilievi del collaudo da telefono.
- Conflitti risolti al riallineamento:
  - `sw.js` e `core/versione.js`: 0.49.0;
  - `collaudi/LEGGIMI.md`: righe del 39 e del 40;
  - `README.md`: una frase per i 40 collaudi.
- `modules/segnalazioni/index.js` e `segnalazioni.css` si sono uniti senza conflitti.
- **File, 27, `+955 −253` rispetto a `309cf29`:**
  - nuovi: `core/dati-tecnici.js`, `collaudi/40-revisione-grafica.js`;
  - cambiati in `core/`: `configurazione-link.js`, `dispositivo.js`, `impostazioni.js`, `informazioni.js`, `ui.css`, `versione.js`;
  - cambiati in `modules/bolle`: `index.js`, `storico.js`, `vista-impostazioni.js`, `configurazione.js`, `bolle.css`;
  - cambiati in `modules/foto`: `index.js`, `vista-impostazioni.js`, `configurazione.js`, `foto.css`;
  - cambiati in `modules/segnalazioni`: `index.js`, `configurazione.js`, `segnalazioni.css`;
  - altri: `sw.js`; i collaudi 01, 05, 12 e 29; `README.md`, `collaudi/LEGGIMI.md`.
- `todo.js` e gli usi di `campiTodo` non sono toccati.

## Numeri del collaudo
- **Suite completa sul ramo riallineato:** 40 collaudi su 40 verdi, compresi il 39 della 0.48.2 e il 40 nuovo; 1245 controlli, 0 falliti.
- **Prima del riallineamento** (`b64396e` e `2f83b43`), suite del collaudo da telefono: 39 su 39, 1227 controlli, 0 falliti.
- **Revisore:** 1 bloccante e 5 da correggere, tutti corretti in `53fb896`:
  1. un passo in invio colorato «ferma da N giorni»;
  2. Informazioni che senza `indexedDB.databases()` creava l'identificativo;
  3. due rami della lettura dell'identificativo senza collaudo;
  4. soglie non provate ai bordi;
  5. stato del collegamento non aggiornato dopo Salva;
  6. README indietro in tre punti.
- **Osservazioni del revisore corrette:** righe ≥ 56 px, previsione del 40, «in invio» doppio, commento spostato.
- **Collaudo da telefono (390×844 e 360×800):** 11 rilievi.
  - Tre erano di questa versione e sono corretti in `39a9109`:
    - «Nuova segnalazione» attaccato a «Tocca a te», stacco 0 px;
    - «Aggiorna l'elenco» attaccato alla scheda Notifiche, stacco 0 px;
    - contatori su due righe a 360 px (342 px su 336).
  - Quelli che esistevano già su main stanno in «Punti aperti».
  - Righe di «Tocca a te»: 332×65–87 px a 390.
  - «Dati tecnici»: 330×52 px.
  - «Ricarica dal server»: 166×44 px.
  - Nessun comando coperto, nessuno scorrimento orizzontale, 0 errori in console.
- **Schermate:** 22 coppie prima (0.48.0, `a4ba18b`) e dopo (0.49.0, `39a9109`), a 390×844.
  - Le tre home con «Tocca a te» a 0, 1 e 5 segnalazioni su 3 cantieri, la pagina Segnalazioni con 5 e le pagine cambiate.
  - Stanno nella cartella del progetto FotoCantiere: `03PianiOperativi/FotoCantiereApp0490Schermate202612031650/` (`PrimaDopo`, `Prima`, `Dopo`, `StrumentiProva`).

## Ingressi che cambiano comportamento (rispetto a `309cf29`)
- **QR:**
  - `#/bolle/condividi`, `#/foto/condividi` e `#/segnalazioni/condividi` portano a `#/condividi-tutto`; le pagine che ricevono non cambiano;
  - nelle impostazioni dei moduli non c'è più «Configura un altro telefono»;
  - nelle impostazioni dell'app c'è «Mostra il codice QR».
- **Identificativo del telefono:**
  - esce dalle impostazioni dell'app e va in Informazioni;
  - la pagina lo legge senza crearlo: «non ancora assegnato» finché il primo invio non lo crea.
- **Impostazioni dei moduli:** indirizzo e codice dietro «Dati tecnici (per l'ufficio)», chiuso se il modulo è collegato.
- **Righe della coda di Bolle e Foto:** senza «n. N» e senza peso.
- **Segnalazioni:**
  - «Tocca a te» e righe dell'elenco del cantiere senza «n. N»;
  - «Tocca a te» raggruppato per cantiere e ordinato per giorni dall'ultimo intervento: fino a 2 grigio, da 3 a 6 ambra, da 7 rosso.
- **Contatori:** «Errore» è rosso solo sopra zero.
- **Foto:** tolta la frase «Sul server la foto finisce nella cartella della fase/del lotto».
- **Aggiornamento:**
  - nessuna chiave nuova in localStorage e nessun campo nuovo lato server;
  - niente da rifare sui telefoni;
  - il collaudo 38 (aggiornamento dalla 0.47.0) conferma 0 differenze.

## Distribuzione
- Nessuna. Niente unione, niente Pages: li decide Francesco.

## Punti aperti
1. **«Tocca a te» con l'urgenza vera.** Serve la scadenza del to do nell'elenco: un campo `scadenza` (`AAAAMMGG`) da `segnalazioni-elenco`.
   - È un campo nuovo lato server, proposto a parte (specifica §10).
   - Da decidere con Francesco.
2. **Soglie dell'attesa** (3 e 7 giorni). Le ho scelte io, nella direzione data; si cambiano in `SOGLIA_ATTENZIONE` e `SOGLIA_FERMA`. Da confermare con Francesco.
3. **«in arrivo in Planner»:** è in `todo.js` (squadra Francesco), quindi non l'ho toccato. La proposta 14 lo voleva «in preparazione».
4. **Rilievi del collaudo da telefono che esistevano già su main** (non toccati, fuori perimetro):
   - Bolle inviate aperta come prima pagina: senza `bolle.css`, perché `storico.js` non chiama `assicuraStile()`; celle del calendario 23–31×21 px, frecce del mese 20×21 px;
   - celle del calendario 40×40 px a 360 px;
   - «✕» delle anteprime: 40×40 px in Bolle, 30×30 px in Foto;
   - link «Impostazioni del modulo…» e «Informazioni sull'app»: alti 20 px;
   - logo della testata 40×40 px.
5. **Bolle inviate (storico):** mostrano ancora «n. N». La proposta 6 riguardava la coda; lì il numero serve a leggerlo al telefono.
6. **Non provato:** telefono vero al sole e con i guanti; iPhone.
