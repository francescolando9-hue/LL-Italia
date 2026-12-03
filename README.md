# LL Italia — PWA modulare del gruppo

App contenitore a moduli del gruppo MLP / LL Italia. Primo modulo attivo: **Bolle** — fotografare le bolle di consegna in cantiere e inviarle al sistema di magazzino (endpoint HTTP → raccolta SharePoint BolleInArrivo). I moduli futuri si aggiungeranno senza rifare la base.

Stack: **vanilla JS, HTML, CSS** — nessun framework, nessun build step, nessuna dipendenza a runtime. PWA con Service Worker (offline e installazione) e IndexedDB (coda del modulo). Fonte di verità del modulo Bolle: la specifica funzionale in `docs/` (`AppBolleSpecificaFunzionale….md`, prevale su tutto), poi `CLAUDE.md`.

## Come installarla sul telefono

L'app è pubblicata su GitHub Pages: `https://francescolando9-hue.github.io/LL-Italia/`
La pubblicazione è automatica a ogni push su `main` (workflow `.github/workflows/pages.yml`, che attiva Pages da solo alla prima esecuzione).

**Android (Chrome):** aprire il link → menu ⋮ → **Aggiungi a schermata Home** (o "Installa app") → confermare. L'icona LL Italia compare in home e l'app si apre a schermo intero.

**iPhone/iPad (Safari):** aprire il link → pulsante Condividi → **Aggiungi a schermata Home** → confermare.

Alla prima apertura l'app chiede **chi sei**, scegliendo da un elenco chiuso di nomi: la scelta è salvata sul dispositivo e allegata a ogni invio. Dopo la prima visita l'app funziona anche **senza rete**.

## Come si usa

1. Aprire il modulo Bolle (l'app ci entra direttamente; la home dei moduli resta raggiungibile dal logo in alto a sinistra).
2. **Fotografa bolla** (camera posteriore) oppure **Scegli dalla galleria** (multi-foto). Le foto entrano subito in IndexedDB come bozze: non si perdono nemmeno chiudendo l'app.
2b. **La fotocamera è dentro l'app**: si scatta, la miniatura si accoda in basso, si scatta ancora, e alla fine si tocca **Fine** — come in WhatsApp. Gli scatti di una stessa sessione sono le **pagine di una sola bolla**: è la ragione per cui la sessione esiste. La fotocamera **del telefono** resta a un tocco (secondo pulsante), e diventa l'unica se il permesso viene negato.
3. Subito dopo la prima foto l'app dice cosa sta per partire — *«Questa foto è una bolla di una pagina»* — e offre **«+ Aggiungi pagina a questa bolla»**. Se la bolla continua su un altro foglio si tocca quel pulsante e si scatta la pagina successiva: le anteprime si numerano (`pag. 1`, `pag. 2`…) e il pulsante diventa *Invia 1 bolla di N pagine*. Se invece la bolla è finita, si manda così. La composizione si chiude a ogni invio: la bolla dopo riparte da una pagina.
4. Scegliere il **cantiere** e, se si vuole, la **fase di lavoro**, e premere **Invia**. **Tutti e due si scelgono a ogni invio**: dopo Invia il cantiere riparte da «— scegli il cantiere —» (dalla 0.38.0) e la fase da «— nessuna fase —» (dalla 0.37.9), vedi sotto. Il giro è di quattro tocchi: foto, menù del cantiere, cantiere, Invia. La fase viene da un elenco chiuso di gruppo (`core/fasi.js`: le 29 fasi di cantiere del master del gruppo, di cui il menù ne offre **26** dalla 0.41.0, vedi «Fasi escluse dalle app»), lo stesso del modulo Foto — a video si legge «Finitura alloggi», quello che viaggia è il codice `FinituraAlloggi`, senza spazi, che sul server è anche il nome della cartella — e **nelle bolle è facoltativa**: «— nessuna fase —» è una scelta valida e il campo parte vuoto. (Nel modulo Foto è obbligatoria per le foto da archiviare.) **La bolla porta solo la fase**: l'attività la porta il codice articolo, o la decide chi codifica la fattura, e non entra nell'app.
4b. **Fotografa** e **Invia** stanno in una **barra fissa in basso**, sempre visibili qualunque sia il punto della pagina: con dieci bolle da mandare il giro è scatta → Fine → Invia → Fotografa, senza cercare i pulsanti su e giù per la pagina.
4c. **Le due azioni della barra sono le cose più grandi a video** (dalla 0.32.0): 64 px di altezza, colore pieno, e finché non c'è niente da mandare *Fotografa* si prende due terzi della barra. Le vie alternative — la fotocamera di sistema, la galleria — restano nella scheda una sotto l'altra, **col nome per esteso e il bordo blu**, ma alte 52 px contro i 64 della barra: a dire «secondaria» è la **misura**, non un'etichetta accorciata né un bordo grigio. Due tentativi sbagliati per arrivarci, in un giorno: il primo lasciava quei pulsanti alti 76 px col testo più grande della pagina; il secondo li stringeva su due colonne e per farceli stare ne accorciava i nomi a «Del telefono», «Un video» — frammenti che non dicono cosa fanno — con un bordo grigio che li faceva sembrare spenti. Prima era il contrario: *«Usa la fotocamera del telefono»* era alto 76 px contro i 56 della barra, ed era quello che veniva da premere aprendo l'app.
5. Nella **Coda invii** ogni foto passa per gli stati *In coda → Invio in corso → Inviata* (o *Errore*, con pulsante Riprova). *Inviata* significa **salvata in raccolta**: è la risposta del flow a farlo passare, non l'invio della richiesta.
6. **Prova offline:** attivare la modalità aereo, scattare e premere Invia → le foto restano *In coda*; al ritorno della rete partono da sole. L'invio riparte anche a ogni apertura dell'app, con retry automatico a backoff (5 s → 10 s → … → max 5 min).

**Collaudo sui numeri, mai sull'esito formale:** i quattro contatori (Scattate oggi / Inviate oggi / In attesa / Errore) sono il riferimento. **Dalla 0.41.0 stanno in fondo**, dopo «Coda invii» e prima del collegamento alle impostazioni (decisione di Francesco del 26/10/2026, su segnalazione di Paolo Sanzarello): in cima la schermata resta al lavoro da fare. "Scattate" conta le foto confermate con Invia (le anteprime rimosse prima dell'invio non contano). Un invio "riuscito" si dimostra confrontando scattate vs inviate vs foto atterrate a destinazione: ogni scarto è un difetto da spiegare.

**L'avviso in cima, solo quando c'è un problema** (dalla 0.41.0, nei due moduli). Al posto dei contatori, in cima compare un riquadro **solo** se un elemento della coda **non è ancora arrivato 10 minuti dopo esserci entrato** — con Invia, o con «Rimanda» — e dice il caso a parole, una riga per caso: «1 bolla in attesa da più di 10 minuti», «2 bolle in errore da più di 10 minuti» (nel modulo Foto «foto o video»). Un tocco porta alla «Coda invii». Quando tutto è in ordine in cima non c'è niente. Il riferimento è il momento dell'ingresso in coda (`accodatoIl`, che resta sul telefono e non viaggia), non quello della foto: una foto fatta mezz'ora prima e mandata adesso non è in ritardo; i ritentativi automatici, la ripresa di un invio interrotto e «Riprova» non lo spostano. La soglia di 10 minuti fa sì che un errore passeggero, che il motore risolve da solo al tentativo dopo, non accenda niente. L'avviso si aggiorna da solo ogni 30 secondi, anche senza altri eventi: compare entro un minuto dal superamento della soglia e sparisce quando gli elementi arrivano. **Prova da telefono:** modalità aereo, una foto, Invia, e dopo dieci minuti in cima compare «1 bolla in attesa da più di 10 minuti»; tolta la modalità aereo la bolla parte e l'avviso sparisce.

## Bolle inviate (storico)

Dalla schermata del modulo, il pulsante **Bolle inviate** apre il registro degli invii confermati:

- **Calendario del mese**, con i giorni che hanno bolle evidenziati e il numero sopra ciascuno. Si tocca un giorno per vederne l'elenco, lo si ritocca (o si usa *Tutto il mese*) per tornare al mese intero; le frecce spostano di mese. All'apertura il calendario si posiziona sul mese dell'ultimo invio.
- **Elenco** raggruppato per giorno, con ora, cantiere e operatore. **Toccando una riga la bolla si apre a schermo intero.**
- **Filtro cantiere** e totale del periodo con il dettaglio per commessa.
- **Scorrimento fra le bolle** (dalla 0.41.0). Nel dettaglio di una bolla si passa alla **successiva** (quella sotto nell'elenco) **scorrendo il dito verso sinistra**, alla **precedente** verso destra, e basta: **dalla 0.41.1 le frecce non ci sono più** (decisione di Francesco del 27/10/2026), perché il gesto si capisce da solo e il piede fisso che le conteneva copriva il riquadro dove si sceglie il cantiere. Si scorre dentro l'elenco che si sta guardando — giorno o mese, col filtro del cantiere —, nell'ordine in cui le righe sono mostrate, una riga alla volta: le pagine di una bolla di più pagine si scorrono una per una. In cima c'è la riga della bolla (ora, n. progressivo, pagina, cantiere, fase, operatore) e la posizione, «3 di 12». **Ai due capi ci si ferma** e, sotto la posizione, una frase sola lo dice: «È la prima bolla di questo elenco», «È l’ultima bolla di questo elenco» o, con una bolla sola, «È l’unica bolla di questo elenco». **Non cambiano bolla** uno scorrimento verticale, un gesto che parte dal bordo dello schermo (il gesto «indietro» di Android) e il dito sulla pagina ingrandita, che sposta l'immagine. «Cantiere o fase sbagliati?» riparte dai valori della bolla nuova: una scelta non mandata si perde cambiando bolla, senza conferme. Le soglie del gesto (60 px, orizzontale almeno il doppio del verticale, fascia di 32 px ai bordi) sono scritte col motivo in `modules/bolle/storico.js` e vanno verificate sul telefono. Il modulo Foto non ha una pagina delle inviate, ed è voluto.

Delle foto inviate il telefono conserva l'originale solo per le ultime N (impostazione del modulo, default 20); di tutte conserva invece una **miniatura a 800 px** (~70 KB), fino a 300 bolle. Aprendo una riga si vede l'originale se c'è ancora, altrimenti la miniatura, che basta a riconoscere la bolla ma non a leggerne le righe — per quello c'è la raccolta. Oltre le 300, la riga resta nell'elenco senza immagine.

Il registro è **locale al dispositivo**: mostra ciò che quel telefono ha inviato, non è la vista condivisa della raccolta e non segue il cambio di dispositivo. Il raggruppamento per giorno usa la **data di scatto** (`dataInvio`), non l'istante di consegna al server.

### Storico che non si perde (dalla 0.46.0)

Il caso di Paolo del 01/12/2026: un telefono che perde i dati dell'app perdeva anche la lista delle foto e delle bolle inviate. Dalla 0.46.0:

- l'app chiede al browser la **memoria persistente**, e Informazioni dice se l'ha avuta («Dati protetti: sì/no»);
- quando lo storico è vuoto, e col pulsante «Ricarica dal server», foto e bolle **confermate degli ultimi 60 giorni di questo telefono** si rileggono dal server, passando dalla funzione `segnalazioni-elenco` col campo `storico` e con indirizzo e codice delle **Segnalazioni già configurati**: nessuna chiave nuova, niente da rifare sul telefono. Il filtro (stesso `idDispositivo`, 60 giorni) lo fanno le regole delle funzioni, non l'app;
- le righe rilette dicono «riletta dal server», non hanno l'immagine e non si correggono; rileggere non le raddoppia;
- ogni guasto ha la sua frase (`core/storico-server.js`, `FRASI_STORICO`): server in errore, funzioni di prima della 0.46.0, senza rete, Segnalazioni non configurate.

Limite: l'id del dispositivo vive nei dati dell'app, quindi un telefono che li ha **già** persi prima della 0.46.0 ha un id nuovo e non ritrova le sue righe. Collaudo 32.

## Foto già inviata

Aggiungendo dalla galleria un file **identico** a uno già presente (stessa immagine, non un secondo scatto), l'app lo riconosce dall'impronta SHA-256 del file originale e avvisa: *«Questa foto è già stata inviata il … alle … su …»*. La scelta resta all'operatore — si può confermare e mandarla comunque — ma il doppione per sbaglio non passa più inosservato.

Due scatti diversi della stessa bolla restano invece due invii distinti: nessun confronto di byte può riconoscerli, servirebbe leggere il numero della bolla (OCR), che è fuori perimetro.

## Controllo di leggibilità

Appena la foto è acquisita, l'app misura nitidezza e zone bruciate e avvisa se sembra **mossa, troppo scura o in controluce**: l'anteprima si marca in arancione col motivo. Una bolla illeggibile scoperta in cantiere si rifà in cinque secondi; scoperta in ufficio la sera è persa.

**Avvisa, non blocca**: l'operatore può inviare comunque, perché la regola che nessuna bolla si perda prevale. Le soglie sono tarate per non allarmare sulle foto buone — un avviso che scatta sempre viene ignorato sempre. Metodo e valori misurati: `docs/AppBolleLeggibilita….md`.

Il controllo non legge il contenuto della bolla: misura solo il contrasto locale dei pixel, quindi il modulo resta capture-only.

## Configurare un altro telefono

Un telefono già configurato può passare indirizzo e codice a un altro senza digitare nulla: *Impostazioni del modulo Bolle* → **Configura un altro telefono** mostra un codice QR da far inquadrare (e il link, copiabile).

I dati viaggiano dentro l'hash dell'indirizzo, che il browser **non** invia al server: non finiscono nei log di GitHub Pages. Il telefono che riceve mostra destinazione e codice mascherato, chiede conferma, e dopo l'applicazione ripulisce l'indirizzo per non lasciare il segreto nella cronologia.

⚠️ Quel codice **vale come una password**: si mostra solo a chi deve usare l'app, non si appende in bacheca e si manda per messaggio diretto, non in un gruppo.

**QR completo (dalla 0.46.0).** *Impostazioni dell'app* → «Telefoni nuovi» → **QR di configurazione completo** (`#/condividi-tutto`) mostra **un QR solo** con tutti i moduli configurati su questo telefono (Bolle, Foto, Segnalazioni: `core/configurazione-completa.js`). Il telefono che lo inquadra (`#/configura-tutto`) mostra quali moduli porta e li applica insieme; i moduli che il link non porta restano com'erano. Il link sta sotto i 3.000 caratteri (468 con i tre moduli di prova). I QR dei singoli moduli restano e funzionano come prima. Vale come una password, anche di più: porta tutti i codici insieme.

## Un invio interrotto riparte da solo

Dalla 0.37.1. «Invio in corso» è vero **solo finché vive la pagina che ha avviato la richiesta**: se l'app viene chiusa nel mezzo, quello stato resta scritto nel database e l'elemento non è più né riprovabile né rimandabile — «Riprova» e «Rimanda» si accendono su *errore* e su *inviata*. È successo davvero: un elemento fermo sette giorni, mai arrivato, segnalato ogni giorno dal ricevente come buco di continuità.

Ora, al primo avvio di ogni sessione, un elemento rimasto su «in corso» torna in coda e **riparte da solo**, dicendolo a video. È sicuro perché il flow riconosce un `idClient` già visto e risponde `gia_presente` senza creare un doppione: nel peggiore dei casi si spende una richiesta. Si è scelta la ripartenza automatica e non un pulsante perché aspettare che qualcuno noti un elemento fermo è il modo in cui quell'elemento si perde.

Separatamente, **ogni richiesta ha un tetto di otto minuti**: passato quello va in errore invece di restare appesa. Finché una richiesta resta appesa il motore, che lavora un elemento per volta, non va avanti — si ferma tutta la coda. Il tetto è largo di proposito (un video lungo su una linea di cantiere vuole minuti) e si può accorciare da `localStorage` con `llitalia.scadenzaInvioMs`, che serve al supporto e ai collaudi.

## Correggi una foto o una bolla già inviata (fino alla 0.45.0: «Rimanda»)

**Dalla 0.46.0** (specifica 0.46.0 §2) sotto ogni elemento inviato c'è **Correggi**, e non c'è più «Rimanda la stessa»: rimandare una cosa identica non serviva all'ufficio e in raccolta faceva solo un `gia_presente` in più. Nel riquadro il pulsante **«Manda corretta» si accende solo se qualcosa è cambiato**. La correzione parte con un `idClient` nuovo e, per le foto, col campo **`correggeIdClient`** uguale all'`idClient` della foto sbagliata (un invio normale lo ha `null`): così l'archiviatore dell'ufficio sposta il file già archiviato nella cartella giusta invece di lasciarne due. Nelle bolle il campo non c'è: la correzione tiene la stessa `idBolla`, come prima. Le righe rilette dal server (sezione «Storico che non si perde») non hanno «Correggi»: senza l'immagine non si corregge da qui. Quello che segue è la storia fino alla 0.45.0.

Dalla 0.36.0, sotto **ogni** elemento inviato — foto e bolle — c'è **Rimanda**, per qualunque motivo: foto venuta male, dato sbagliato, o il dubbio che non sia arrivata. Si apre un riquadro coi campi già compilati, e il pulsante dice **quale delle due cose** sta per fare, perché in raccolta sono due cose diverse:

- **Rimanda la stessa** (niente modificato) — riusa lo **stesso identificativo**. Il flow riconosce il duplicato e non crea un doppione — per le bolle provato sul telefono il 07/10/2026 — e l'app scrive *«Era già in raccolta»* se la risposta del flow lo dice (`gia_presente`; per il flow delle bolle non è misurato, vedi la specifica Bolle rev. 9). Non conta fra le inviate di oggi: in raccolta non è arrivato niente di nuovo, e quel numero serve a essere confrontato coi file atterrati.
- **Rimanda corretta** (cantiere, fase, livelli o nota cambiati; su una bolla solo cantiere e fase, che sono i campi che una bolla ha) — è un **invio nuovo**, con identificativo e numero progressivo nuovi. Quella già mandata resta in raccolta e **va annullata dall'ufficio**: il telefono non può sapere se è già stata lavorata. L'ora dello scatto resta quella della foto — rimandarla non la riscatta. Per una pagina di una bolla di più fogli l'`idBolla` resta quello dell'originale, così la correzione non spezza la bolla in due.

Serve che la foto sia ancora sul telefono: rimandare una miniatura al posto dell'originale consegnerebbe all'ufficio una foto peggiore.

**La fase di una bolla non si perde in silenzio** (dalla 0.41.1, decisione di Francesco del 27/10/2026). Vale nei due riquadri con cui si rimanda una bolla inviata: «Rimanda questa bolla» nella Coda invii e «Cantiere o fase sbagliati?» nelle bolle inviate.
- Il menù della fase parte dalla fase della bolla. Se quella fase **non è fra le voci** per il cantiere scelto — tolta dal master (`Interrato`), esclusa dalle app (`Marketing`), o che il cantiere non prevede (`Strutture` portata su SNU, dove il menù offre i lotti) — il menù sta su «— nessuna fase —» (su SNU e BRU «— nessun lotto —»), **il pulsante resta spento finché non si sceglie una voce**, e sotto si legge il caso: «La fase «Interrato» non è fra quelle che si possono scegliere per questo cantiere: scegli la fase per rimandarla.» (con un lotto «Il lotto «Lotto 1» non è fra quelli…», e su un'urbanizzazione «scegli il lotto»). Fino alla 0.41.0 il pulsante era acceso su «Rimanda corretta» e la bolla ripartiva con la fase vuota.
- **Cambiando il cantiere la fase torna a quella della bolla**, se il cantiere nuovo la offre: una bolla `Strutture` spostata da MAR a MNG resta `Strutture`. Una fase scelta a mano prima del cambio non si porta dietro. Fino alla 0.41.0 il menù ripartiva da «— nessuna fase —» e la bolla partiva senza fase.

La condizione sta in `core/anagrafica.js` (`faseDaRivedere`), la frase in `core/errori.js` (`fraseFaseDaRivedere`): un punto solo per i due riquadri. **Prova da telefono:** una bolla inviata con una fase, «Rimanda», cantiere cambiato in un altro edificio → la fase resta quella; cambiato in SNU → «— nessun lotto —», pulsante spento e la frase, finché non si sceglie un lotto.

## Cantiere o fase sbagliati

Nelle bolle inviate, aprendo una bolla si può **rimandarla perché è sbagliato il cantiere, la fase, o tutti e due** (dalla 0.41.1; fino alla 0.41.0 era «Cantiere sbagliato?», col solo cantiere). Possibile solo se la foto originale è ancora sul dispositivo: rimandare la miniatura significherebbe consegnare al magazzino una bolla meno leggibile.

- **Due menù, che partono dai valori della bolla**: il cantiere, con tutti i cantieri dell'app compreso quello della bolla, e la fase, costruita come nella Coda invii (lotti su SNU e BRU, fasi escluse non offerte, e la regola qui sopra sulla fase che non si perde). Solo se il cantiere della bolla non è più nel menù si parte da «— scegli il cantiere —»: altrimenti il menù mostrerebbe la prima voce come se fosse quella della bolla.
- Il pulsante **«Rimanda corretta» si accende solo se è cambiato almeno uno dei due valori**: con niente di cambiato resta spento, e la riga sotto dice «Cambia il cantiere o la fase per rimandarla.»; quando qualcosa cambia la riga lo dice («Cambia: cantiere MNG, fase Murature. Invio nuovo, con un identificativo nuovo.»). Partire dai valori della bolla non è una preselezione da confermare senza guardare — il difetto che la 0.38.0 aveva tolto col segnaposto — perché a pulsante acceso qualcuno ha cambiato qualcosa.
- **La conferma dice solo cosa cambia**: «Rimandare questa bolla su MNG?», «Rimandare questa bolla con fase Murature?», «Rimandare questa bolla su MNG, fase Murature?», «Rimandare questa bolla su SNU, Lotto 1?», o «Rimandare questa bolla senza fase?» quando la si toglie apposta; sotto, l'avvertenza che quella già inviata resta in magazzino e va annullata dall'ufficio.
- A ogni bolla il riquadro riparte dai valori di quella bolla: una scelta non mandata si perde cambiando bolla, senza conferme.

**È una bolla nuova con la stessa foto**: identificativo e progressivo nuovi, file identico byte per byte (l'app non ricodifica: manda la foto conservata così com'era), stessa bolla (`idBolla`, pagina), col cantiere e la fase scelti. Provato il 07/10/2026 per il cantiere. La bolla già inviata **resta in raccolta**: l'app lo dice esplicitamente e va annullata dall'ufficio; a valle la correzione si riconosce dallo stesso file, senza cambiare il contratto. È un limite della scelta capture-only, non un difetto.

**Prova da telefono:** «Bolle inviate», una bolla con la foto ancora sul telefono → il riquadro mostra il suo cantiere e la sua fase, pulsante spento; cambiata la fase il pulsante si accende e la conferma dice «Rimandare questa bolla con fase …?». Scorrendo fino in fondo, nessuna barra copre i menù.

## Informazioni e aggiornamenti

Dalle impostazioni dell'app, il link **Informazioni sull'app** apre la pagina che serve al supporto quando un operatore chiama dal cantiere: versione in uso (e, se diversa, quella pronta da applicare), se il funzionamento offline è attivo, stato della rete, spazio occupato sul telefono. C'è anche un pulsante **Cerca aggiornamenti**.

Sotto, **una scheda per ogni modulo** con i suoi numeri: da inviare, in coda, **bloccate** (marcate in rosso: è il numero per cui si telefona), scattate e inviate oggi, più quello che il modulo ha di suo — storico e progressivo per le bolle, progressivo per le foto. I numeri li dichiara il modulo, non la shell: prima li leggeva solo dalle bolle, e un telefono con tre foto ferme in errore compariva come «0 in errore» proprio nella pagina che esiste per capire cosa è bloccato.

### Senza rete

Collaudato spegnendo il server che serve l'app — non simulando la rete assente nel browser, che in Chromium non ferma le richieste del service worker e misura meno di quanto sembri. Con il server spento continuano a funzionare: home, modulo Bolle, modulo Foto, storico, tutte le impostazioni, Informazioni, e il **QR di configurazione** di entrambi i moduli. Una bolla scattata senza rete entra in coda, resta, e parte da sola al ritorno del campo.

Il QR era l'unico pezzo che offline non si disegnava: il generatore si carica a richiesta e non era nel precache. Due telefoni in cantiere senza campo sono esattamente il caso in cui serve, quindi ora è precachato — e se qualcosa va storto comunque, il messaggio dice se manca la rete invece di dare la colpa al telefono.

### Quando il telefono è pieno

Con la memoria piena lo scatto **non entra in coda**: è il caso in cui la promessa «la foto non si perde» dipende dall'operatore, quindi deve capirlo. Prima arrivava a video il messaggio del browser, in inglese e nel suo gergo (*«Failed to execute 'add' on 'IDBObjectStore'»*); ora dice *«Memoria del telefono piena: la bolla NON è stata salvata. Manda quelle in attesa, poi libera spazio e riprova»*, e l'app smette di provare con le altre foto di quell'invio invece di ripetere lo stesso errore.

Collaudato restringendo davvero la quota del sito a 1 MB e provando con una foto da 12 MB, su entrambi i moduli. Il riconoscimento copre i nomi che l'errore prende su browser diversi, non solo quello di Chrome.

### Riparti col conteggio di oggi

Sulla stessa pagina, in fondo, il pulsante **Azzera i contatori di oggi**. Serve quando l'ufficio ha tolto da SharePoint delle bolle mandate per sbaglio e queste vanno rimandate: i contatori del giorno sommano invii veri e invii annullati, e non si capisce più quanti siano quelli buoni — proprio il numero su cui si regge il collaudo.

Azzera i contatori del giorno e toglie dall'elenco le bolle già confermate dal server. **Non** tocca:

- le foto ancora da inviare o in errore — nessuna bolla non arrivata può sparire da lì;
- lo storico delle bolle inviate, che è il registro del dispositivo e non un contatore;
- la **numerazione progressiva**, che deve proseguire: azzerarla aprirebbe in raccolta un buco falso, indistinguibile da una bolla persa.

Sta in una pagina secondaria e chiede conferma in due passaggi, con davanti i numeri che si stanno per azzerare: con i guanti un tocco per sbaglio ci sta.

La versione non è scritta a mano da nessuna parte: si legge dal nome della cache che il Service Worker ha davvero attiva, quindi non può divergere dal codice pubblicato.

Quando si pubblica una versione nuova, sui telefoni già installati compare in basso una barra **«È disponibile una versione aggiornata dell'app»** con il pulsante *Aggiorna*: nessuno deve svuotare cache o reinstallare.

## Impostazioni

- **App** (⚙ in alto a destra, condivise tra moduli): il proprio nome, **da un menù a tendina**; sotto, il riquadro *Questo dispositivo* con l'identificativo in sola lettura e il pulsante per copiarlo.

  L'elenco è chiuso (`core/operatori.js`) perché scritto a mano lo stesso operatore diventa «Paolo Sanzarello», «Paolo», «Sanzarello» e ogni refuso possibile: in raccolta sembrano persone diverse, e qualunque conteggio per operatore smette di valere. Un telefono aggiornato da una versione precedente **conserva il nome se corrisponde a uno dell'elenco** (anche con maiuscole o spazi diversi); se non corrisponde — «P. Sanzarello» — l'app **richiede la scelta** invece di indovinare: attribuire un invio per somiglianza è peggio di una domanda in più. Per aggiungere o togliere un nome si modifica l'elenco e si rilascia una versione: dal telefono non si può. I nomi sono **tredici** (dalla 0.37.5) e stanno in **ordine alfabetico** sul nome come si legge a video (dalla 0.37.6, deciso da Francesco): l'ordine d'uso che c'era prima — chi apre l'app più spesso in cima — andava rimesso a mano a ogni ingresso e dipendeva da chi lo valutava, mentre l'ordine alfabetico **si collauda**: un nome aggiunto in fondo fa fallire il collaudo invece di restare lì per mesi. Il confronto è quello italiano, senza distinzione di maiuscole e accenti (`confrontaOperatori`), e l'ordine sta **solo** nel file: a video non si riordina niente, perché un secondo ordinamento sarebbe un secondo elenco. Riordinare è stato sicuro perché **il telefono ricorda il nome, non la posizione**: il valore salvato è la stringa (`llitalia.app` → `autore`), quindi chi aveva già scelto ritrova il suo nome. L'elenco è **uno solo per tutta l'app**: vale per le bolle e per le foto di cantiere insieme, perché il nome è un'impostazione della shell e non del modulo.
- **Modulo Bolle** (link in fondo alla schermata del modulo): endpoint di invio, token, quante foto inviate conservare (ultime N, default 20). L'elenco cantieri non si tocca da qui: vedi sotto.

**La modalità mock non è più un'impostazione** (rimossa il 03/09/2026, con l'app entrata in uso). Era un interruttore di sviluppo in mano all'operatore, e accesa per sbaglio significava bolle che l'app dava per inviate e che non arrivavano da nessuna parte. Resta disponibile **solo su localhost**, per lo sviluppo: la si accende da `core/configurazione.js` e il banner giallo lo dichiara a video. In campo è spenta qualunque cosa dica il valore salvato sul dispositivo — anche su un telefono che l'aveva accesa prima dell'aggiornamento.

## Modulo «Foto cantiere»

Secondo modulo, accanto a Bolle: chi è in cantiere fotografa e manda in ufficio. **Due categorie, scelte prima di scattare** come si sceglie il cantiere:

| Categoria | Codice | A cosa serve | Come parte |
|---|---|---|---|
| Da archiviare sul server | `ARCHIVIO` | documentazione per la cartella di commessa su `L:` | **risoluzione originale** |

**Dal 29/09/2026 non c'è più niente da scegliere: tutto va in archivio.** La categoria «Avanzamento lavori», compressa a 2500 px per partire con poca rete, è stata tolta da Francesco — quello che si manda da qui è documentazione, e per dire «guarda a che punto siamo» si usa WhatsApp. Un campo in meno prima di scattare, e ogni immagine a risoluzione originale: se il file è già JPEG partono **i byte originali senza ricodifica** — ricomprimere «a qualità massima» degraderebbe l'immagine senza vantaggi; il PNG viene convertito a piena risoluzione, perché in raccolta il file si chiama `.jpg`.

**Le foto HEIC partono così come sono** (dalla 0.42.0, decisione di Francesco del 18/11/2026). Un HEIC scelto dalla galleria — il formato di molti Samsung e degli iPhone — parte coi **byte del telefono**, senza conversione, e in raccolta si chiama `.heic` (`.heif` se il file si chiamava così): nel payload `estensione` `heic` e `mimeType` `image/heic`. L'ora dello scatto si legge **dal file**, come per il JPEG: l'app percorre il contenitore dell'HEIC fino al blocco Exif e legge solo quei pezzi, non il file intero. Fino alla 0.41.1 l'HEIC si convertiva in JPEG, e Chrome su Android non lo sa decodificare: il 17/11/2026 cinque foto sono state rifiutate con «Formato immagine non supportato da questo dispositivo». Il tipo si decide **dai byte** (il box `ftyp` con un brand `heic`, `heix`, `heim` o `heis`), non dal nome o dal tipo dichiarato; un AVIF resta fuori e ha il trattamento di prima. **Anteprima:** dove il browser non disegna l'HEIC (Chrome) al posto dell'immagine c'è un riquadro scuro con il formato, il nome del file e l'ora dello scatto; dove lo disegna (Safari) l'anteprima è quella normale. **Come si prova da telefono:** con un Samsung che scatta in HEIC, scegliere dalla galleria una foto `.heic` — entra senza avvisi, col riquadro, e in raccolta arriva un `.heic` con la `DataScatto` uguale all'ora nel nome del file. Per aprire i `.heic` dell'archivio su Windows servono le estensioni HEIF e HEVC del Microsoft Store.

**«Già JPEG» si decide dai byte** (dalla 0.37.3): la firma `FF D8 FF` in testa al file, non il `type` che il selettore dichiara. Su Android quel `type` arriva `''` o `application/octet-stream` su file che sono JPEG perfetti, e fino alla 0.37.2 quei file venivano **ricodificati in silenzio** — la decodifica riesce, nessun errore da nessuna parte — mentre l'ora dello scatto si leggeva regolarmente perché quella guardava i byte. Due punti, due fonti, due risposte diverse sullo stesso file: ora la firma sta in un posto solo (`eJpeg`, in `core/exif.js`). Per le foto il `mimeType` nel payload è `image/jpeg`: dopo la preparazione una foto è un JPEG per costruzione, e dichiarare `octet-stream` su un file che in raccolta si chiama `.jpg` sarebbe dichiarare il falso. **L'unica eccezione, dalla 0.42.0, è l'HEIC**, che parte com'è: `image/heic` (o `image/heif`), deciso anche questo dai byte (`eHeic`, accanto a `eJpeg`).

Il **campo `tipo` resta nel contratto**, sempre `ARCHIVIO`: il flow compone il nome del file da lì e lo script archiviatore prende solo gli elementi con `Tipo = ARCHIVIO`. Un invio con quel campo vuoto atterrerebbe in raccolta e ci resterebbe per sempre, senza nessun errore. Si è tolta la scelta, non il campo.

**Si può inviare anche un video** (*Registra un video*), che parte con la fotocamera **di sistema**: registrare in-app darebbe formati diversi fra Android e iPhone e non userebbe l'encoder del telefono. Il video **non viene compresso** — transcodificare in un browser non è realistico — quindi conta il **tetto di peso** nelle impostazioni del modulo (predefinito 20 MB): un file più grande non entra in coda e l'app lo dice subito, invece di farlo ritentare a vuoto. Anteprima e durata si ricavano da un fotogramma del filmato. Foto e video possono stare nello stesso invio.

Il **cantiere** non si preseleziona (dalla 0.38.0): all'apertura e dopo ogni invio si parte da «— scegli il cantiere —», con Invia spento.

Accanto al cantiere c'è la **fase di lavoro** (dalla 0.31.0), dallo stesso elenco chiuso del modulo Bolle; vale per tutte le foto di un invio, e **dalla 0.37.9 non si preseleziona**: si parte da «— scegli la fase —» a ogni invio, all'apertura e al cambio di commessa. **È obbligatoria su ogni invio** (dalla 0.37.0, prima solo sulle foto da archiviare): tutto va sul server nella cartella della fase, e senza fase una foto non saprebbe dove andare — Invia resta spento e l'avviso dice perché. Per una foto generica il percorso veloce è la fase `Cantiere`, che non pretende livelli. Nelle **bolle** la fase resta facoltativa: quelle in archivio non ci vanno. Lato raccolta serve la colonna `Fase`; finché non c'è il flow ignora il campo.

**Sotto la fase, un livello** (dalla 0.36.0). L'archivio di commessa sul server ha una cartella in più sotto la fase, e **dove c'è sostituisce la cartella del mese**: `Strutture\P1\`, `FinituraAlloggi\P1\1.01\`, `FinituraFacciata\Nord\`, mentre una fase senza livelli resta `Bonifica\202609\`. L'app chiede quindi **piano**, **unità** o **prospetto**, ma solo dove la fase li pretende — 10 fasi vogliono il piano, 4 l'unità, 1 il prospetto, 11 niente (sulle 26 del menù; sulla lista intera di 29, 14 niente) — e **dove li chiede sono obbligatori**: non esistono livelli facoltativi, perché una cartella non si indovina. Con l'unità il **piano non si chiede**: lo ricava l'app dalla mappa dell'anagrafica e lo manda comunque, e sotto il menù si legge quale ha ricavato. La mappa **non si deduce dal codice**: le commesse numerano diversamente (`1.01` su MAR, `1A` su MNG) e `10A` su SNZ2.2 sta al `P10`, non al `P1`. **Nessun filtro per commessa** (dalla 0.40.0): ogni edificio offre le stesse fasi — dalla 0.41.0 le 26 delle app — e ogni fase per piano offre tutti i piani, interrati e Tetto compresi — l'interrato si legge dal piano, non da una fase. **Un livello con una voce sola non si chiede** (dalla 0.37.7): se per quella commessa e quella fase c'è un solo valore possibile, il menù non compare, l'app lo sceglie e al suo posto si legge quale. **Con le commesse di oggi non succede in nessuna combinazione**: i due casi veri, SNZ2.2 e TN1 in fase `Interrato` col solo `P-1`, sono usciti con la fase. La regola resta nel codice, vale per piano, unità, prospetto e lotto, e il collaudo `15-livelli.js` la prova con una commessa sintetica messa in memoria dalla pagina, senza toccare i dati. Da due voci in su si chiede sempre, e il valore scelto dall'app non si porta dietro quando si cambia fase: altrimenti diventerebbe una preselezione che nessuno ha fatto. **Al cambio di fase ripartono tutti i livelli** (dalla 0.38.0), anche dentro lo stesso invio e anche quando la fase nuova chiede lo stesso livello: è la fase a decidere quali livelli servono, e un piano scelto per un'altra fase è fuori contesto.

**Per le urbanizzazioni il lotto prende il posto della fase.** Su `SNU` e `BRU` il campo si chiama **Lotto** e mostra i lotti di quella commessa; il valore viaggia nello stesso campo `fase` (`Lotto2`), perché a valle è sempre la cartella immediatamente sotto la commessa. Il selettore è condiviso col modulo Bolle, quindi anche una bolla di SNU prende il lotto.

**I tre livelli sono solo nel modulo Foto.** Nelle bolle non ci sono, e non è una dimenticanza: sono le cartelle dell'archivio di commessa, dove le bolle non vanno, e la raccolta delle bolle non ha le colonne per riceverli. Chiederli su una bolla vorrebbe dire fermare l'operatore per un dato che viene scartato all'arrivo. Il **lotto** invece c'è anche là, perché viaggia nel campo `fase`.

Piani, unità, prospetti e lotti stanno in `core/anagrafica.js`: è **dato, non logica**, è la copia di un master che vive su `L:` e si sostituisce in blocco. La sua versione si legge nella pagina Informazioni. **Si rigenera dal master, non si ritocca**: il collaudo `15-livelli.js` confronta l'impronta SHA-256 del blocco con quella del master della versione dichiarata, e una voce corretta a mano lo fa diventare rosso. Dalla 0.40.0 è la copia del master `202610261235` (la 0.39.0 aveva `202610101049`; cambiano solo le righe delle fasi in `livelliPerFase`, 32 voci: 29 fasi e 3 lotti): il **Tetto** è un piano a sé in MAR, MNG e SNZ2.2 — in fondo ai menù dei piani, mai fra le unità — **SNU ha tre lotti** come BRU, e le commesse con più di una scala hanno il campo **`scale`** (MAR: tre scale da 5, 6 e 4 alloggi; TN1: le palazzine 4–7). **La logica lo usa solo dove la commessa ha `corpiDistinti: true`**, cioè a TN1, dove ogni scala è una palazzina; a MAR resta dato e basta, perché è un edificio solo. I prospetti di TN1 sono i quattro standard, e c'è il blocco **`partiComuni`**. **TN1 è nel menù dalla 0.39.0.** Le commesse concluse (`SNZ2.1`, `MRS`) non hanno anagrafica: le loro fasi restano tutte e i tre campi non viaggiano — a valle la foto va nella cartella del mese con un'anomalia, che è meglio di un operatore bloccato in cantiere per un dato che manca in ufficio.

**La palazzina, a video «Lotto» (dalla 0.39.0).** TN1 ha quattro palazzine (4–7), ognuna col suo Tetto, e l'archivio ha una cartella per palazzina: l'app chiede un livello in più, il **Lotto**, ma solo nelle commesse con `corpiDistinti` — oggi TN1. MAR ha tre scale ma è un edificio solo, e non lo chiede. Si chiede **dopo il piano**, fra le palazzine che hanno quel piano — **il P-1, l'autorimessa, non sta in nessuna: è comune alle quattro palazzine e non chiede il lotto** —, e **prima del prospetto** nella finitura di facciata. Nelle fasi per unità non si chiede: lo ricava l'app dall'unità, come il piano, e si legge sotto il menù. Il menù delle unità di TN1 si raggruppa per lotto e piano («Lotto 4 · Piano terzo»). Nel payload viaggia il **codice** nel campo `scala` (`"4"`, testo; `null` dove non si applica, mai stringa vuota), in ogni invio di foto e video e **non nelle bolle**. **Non è il lotto delle urbanizzazioni** (SNU, BRU), che è una fase e sta nel selettore della fase. **Il lotto riparte quando cambia il piano** (decisione di Francesco del 13/10/2026): tenerlo manderebbe la foto, senza rumore, nella palazzina del piano di prima. Il ricevente alza l'anomalia «livello mancante» per la palazzina solo da `versioneApp` 0.39.0 in su: per questo la versione è esattamente quella.

**Parti comuni nelle fasi per unità (dalla 0.39.0).** In `ImpiantoIdrosanitario` il menù delle unità ha una voce in più, **«Parti comuni»**, in fondo e fuori dai gruppi (codice `PartiComuni`, che non è l'unità di nessuna commessa). Scegliendola il **piano lo sceglie l'operatore**, fra tutti i piani della commessa, interrati e Tetto compresi; nelle commesse a corpi distinti vale poi la regola della palazzina. Nel payload `unita` vale `PartiComuni` e `piano` il piano scelto. Nelle altre tre fasi per unità la voce non c'è, perché le parti comuni hanno una fase propria (`FinituraPartiComuniInterne`, `ImpiantoElettricoPartiComuni`, `ImpiantoTermicoCondominiale`): sotto il menù delle unità l'app lo scrive. Il dato sta nel blocco `partiComuni` dell'anagrafica.

**La voce «Tutti» (dalla 0.45.0, master 202611241225).** Quando la foto riguarda tutto un livello — tutti i piani, tutti gli alloggi, tutti i prospetti — non si scrive niente a parole e non si scatta una foto per piano: in fondo ai menù compaiono **«Tutti i piani»** (nelle fasi per piano), **«Tutti gli alloggi»** (nelle fasi per unità, dopo «Parti comuni» dove c'è) e **«Tutti i prospetti»** (nella facciata). Il codice che viaggia è `Tutti`, lo stesso dei sottocentri, al posto del piano, dell'unità o del prospetto; il percorso a valle diventa `<Fase>\Tutti\`, e nelle commesse a corpi distinti `<Fase>\Lotto<N>\Tutti\`. **TN1** ha in più **«Tutti i lotti»** nel menù del lotto, dopo i quattro lotti: il lotto non viaggia (colonna vuota) e la foto va in `<Fase>\Tutti\`; non è un «livello mancante» e Invia si accende. «Tutti gli alloggi» non chiede il piano, e a TN1 chiede il lotto; nella facciata di TN1 il prospetto si sceglie **prima** del lotto, perché con «Tutti i prospetti» il lotto offre anche «Tutti i lotti». La voce compare solo dove le voci vere sono più di una (con un piano solo «Tutti i piani» sarebbe la stessa cartella). **Segnalazioni** non ha «Tutti»: un luogo si dice con alloggio o parte comune. In TN1 le cartelle delle palazzine si chiamano **`Lotto4`…`Lotto7`** (prima `S4`…`S7`), dal campo `prefissoScala` del master. SNZ2.2 ha ora **49 alloggi** (piano 0: 0A, 0C, 0D; piano 12: 12A, 12B). *Prova da telefono:* TN1, fase `Strutture`, piano «Tutti i piani» → compare «Tutti i lotti»; scegli un lotto o «Tutti i lotti» e Invia si accende; nella coda la riga dice «Tutti i lotti · Tutti i piani».

**Come si prova da telefono (0.39.0).** Scegli TN1, la fase `Strutture` e il piano `P1`: compare «Lotto» con quattro voci, nessuna scelta, e Invia resta spento («Scegli il lotto per inviare»). Cambia piano: il lotto riparte. Scegli `P-1`: il lotto non c'è. Con `Finitura alloggi` scegli un'unità di TN1: sotto il menù si leggono il piano e il lotto ricavati. Con `Impianto idrosanitario` scegli «Parti comuni» in fondo al menù delle unità: compare il menù del piano. Con `Finitura alloggi` su MAR, sotto il menù delle unità c'è la riga che manda alla fase delle parti comuni.

**Fasi e attività del gruppo (dalla 0.40.0).** Dal 24/10/2026 il gruppo articola ogni costo in tre livelli — **Fase → Attività → Lavorazione** — e **l'app registra solo la fase** (più, nel modulo Foto, i livelli dell'archivio): l'attività e la lavorazione le decide chi codifica la fattura, e per i materiali l'attività la porta il codice articolo. L'elenco è quello delle **29 fasi di cantiere** del master delle fasi del gruppo (versione `2026-10-24.3`), in ordine alfabetico sull'etichetta. **Escono due voci**: `Interrato`, perché l'interrato si legge dal **piano** su tutte le fasi, e `ImpiantiDiReteCondominiali`, sciolta in `FognaturaNera` e `FognaturaBianca`. **Entrano quattro**: `AcquistoTerreno` e `SpeseTecniche` (nessun livello: cartella del mese), `FognaturaBianca` e `FognaturaNera` (**piano obbligatorio**, come la fase sciolta; su TN1 con il lotto sui piani che stanno in una palazzina). Il menù della fase passa da 27 a 29 voci su MNG, SNZ2.2, TN1 e sulle commesse senza anagrafica, e da 26 a 29 su MAR. **Per chi scatta la fase si decide dall'oggetto, non da chi lavora:** box, basculanti, cantine, pavimenti e finiture dell'interrato sono `Finitura parti comuni interne` col piano interrato; gli impianti elettrici di box, cantine e autorimessa `Impianto elettrico parti comuni`; il cemento armato resta `Strutture`; scavo e reinterro `Scavi`; scarichi e collettori in PEAD `Fognatura nera` o `Fognatura bianca`, a qualunque piano, interrato compreso. **Niente è retroattivo**: un elemento già in coda con una fase tolta parte com'è, col suo codice, senza blocco, e a video si legge il codice; le foto già archiviate restano dove sono. In «Rimanda», una foto già inviata con una fase tolta **non si rimanda com'era**: il menù della fase parte da «— scegli la fase —» e il pulsante resta spento con «Scegli la fase per rimandarla.» finché non se ne sceglie una. **L'elenco non si ritocca a mano**: è la copia del master e cambia solo con una consegna da Cowork; il collaudo `12-fase-e-barra.js` ricalcola l'impronta SHA-256 delle etichette, nell'ordine dell'elenco, e diventa rosso se una voce cambia o si sposta. Il contratto non cambia: il campo `fase` porta il codice, nessun campo nuovo e nessuno tolto.

**Fasi escluse dalle app (dalla 0.41.0).** `AcquistoTerreno`, `Marketing` e `SpeseTecniche` **non compaiono nel menù della fase**, nei due moduli, che passa da 29 a **26 voci** su ogni edificio, sulle commesse senza anagrafica e anche prima di scegliere il cantiere (decisione di Francesco del 26/10/2026): sono fasi della contabilità, su cui non arrivano mai bolle né foto di cantiere. **La lista resta una sola**: `FASI` in `core/fasi.js` resta la copia delle 29 fasi del master, controllata dall'impronta delle etichette, e una riga (`FASI_ESCLUSE_DALLE_APP`) dichiara le tre escluse, col motivo e la decisione; il menù è `FASI` meno quelle. `Extra` resta. Le loro righe in `livelliPerFase` restano (il dato dell'anagrafica non cambia) e i lotti di SNU e BRU sono invariati. **Niente è retroattivo**: un elemento già in coda con una fase esclusa parte com'è, e a video se ne legge l'etichetta.

**Come si prova da telefono (0.40.0).** Nella pagina Informazioni: versione `0.40.0` e anagrafica `202610261235`. Nel modulo Foto scegli MAR: il menù della fase ha 29 voci, le stesse di MNG, e non c'è `Interrato`. Scegli MNG e `Fognatura nera`: compare il menù del piano coi dodici piani, Invia resta spento finché non scegli, e con `P-1` la foto parte con fase `FognaturaNera` e piano `P-1`. Scegli TN1, `Fognatura bianca` e `P1`: compare «Lotto». Con `Spese tecniche` o `Acquisto terreno` non viene chiesto nessun livello e Invia si accende con la sola fase. Su SNZ2.2 con `Finitura parti comuni interne` il piano `P-1` c'è fra i quindici, e non lo sceglie l'app.

**Una copia ridotta senza data di scatto si ferma** (dalla 0.36.0). Il 17/09 cinque foto scelte dalla galleria erano copie fatte da Google Foto dopo «Libera spazio», o da WhatsApp: senza EXIF, e l'app ha stimato l'ora dell'invio — con scatto e invio in due mesi diversi, la foto finisce nel mese sbagliato. Ora un file di galleria senza `DateTimeOriginal` **non entra in coda**: l'app avvisa, dice di cercare l'originale nell'album *Fotocamera*, e lascia la via d'uscita *Aggiungi comunque* — in quel caso parte con la **data del file** (se plausibile: non nel futuro, non prima del 2020) e `scattoStimato` `SI`. Le foto **scattate** dall'app non passano da qui: quelle l'ora ce l'hanno.

**E dice per ognuna PERCHÉ** (dalla 0.37.2). Sotto l'avviso c'è una riga per file: nome, peso, tipo dichiarato, il motivo in italiano — *«nel file non ci sono i dati della fotocamera»*, *«i dati ci sono, ma senza l'ora dello scatto»*, *«il file non è una foto JPEG»*, *«l'orologio del telefono non era impostato»* — e fra parentesi i fatti misurati: quanti byte si sono letti e quali segmenti JPEG si sono visti (per un HEIC, quali box). Dalla 0.42.0 i casi sono tredici: i tre nuovi sono dell'HEIC — senza blocco Exif, Exif oltre la fine del file, struttura non leggibile — e hanno una frase in testa loro, che non parla di «copia ridotta»: un HEIC con l'Exif dove l'app non lo cerca può essere l'originale. Mandato comunque, un HEIC parte coi suoi byte e l'ora stimata. Serve a decidere sul momento, e a diagnosticare **da uno screenshot**: fino alla 0.37.1 nove casi diversi uscivano con la stessa frase, e su tre foto messe da parte insieme non si capiva quale fosse. Il motivo resta a video: nel payload non entra, in raccolta non compare.

**Se il telefono non lascia leggere la foto, l'app lo dice e riprova** (dalla 0.37.4). Su Android il file scelto dal selettore non è un file su disco ma un riferimento a un contenuto di un'altra app, e quel riferimento può decadere **fra una lettura e l'altra**: il 30/09 due foto valide sono state rifiutate a mezzogiorno e sono partite la sera senza toccarle. Ora i byte si leggono **una volta sola, subito**, e quella copia serve per tutto il resto (EXIF, firma, preparazione, anteprima, invio) — il video no, quello si legge a blocchi all'invio. Se la lettura non riesce, l'app **riprova da sola** quattro volte in tre secondi e mezzo; se non ci riesce nemmeno così, l'avviso dice *«Il telefono non ha lasciato leggere questa foto all'app. La foto è a posto: riprova a sceglierla, oppure usa Scatta»*, con **«Riprova»** e **senza «Aggiungi comunque»**: l'ora vera sta dentro il file, e mandarla con una stima sarebbe buttarla via.

**La frase in testa è quella del caso.** I file messi da parte si raggruppano per quello che c'è da fare — lettura negata, copia ridotta, file che non è un JPEG, dati della fotocamera senza l'ora, orologio mai impostato — e ogni gruppo ha il suo riquadro con la sua frase. Prima la frase era una sola per tutti, e il 30/09 «non ha la data di scatto, cerca l'originale» è comparsa sopra una foto che la data ce l'aveva.

C'è una **nota facoltativa** (max 255 caratteri) che vale per tutte le foto di un invio, e si svuota dopo. Coda offline, retry, contatori del giorno in fondo e avviso in cima funzionano come in Bolle, con un database e un endpoint propri: i due moduli non si toccano.

Ogni foto porta anche **`idDispositivo` e `progressivo`**, come le bolle: senza una sequenza per dispositivo non si può dimostrare che nessuna foto si è persa fra telefono e raccolta, si può solo sperarlo. Il numero si assegna **all'accodamento** (una bozza scartata non lascia buchi), parte da 1 e non si azzera mai; la sequenza è **propria del modulo** e non va confrontata con quella delle bolle. L'identità del telefono invece è una sola per tutta l'app (`core/dispositivo.js`) e un telefono che usava già le bolle **conserva quella che aveva**. Il raggruppamento si fa su `IdDispositivo`, **mai** su `Operatore`, che è testo libero.

**L'ora dello scatto è l'ora dello scatto** (dalla 0.29.0). Prima era l'ora dell'**invio**: due foto d'archivio di SNZ2.2 fatte alle 08:31:39 e alle 08:31:42 sono atterrate in raccolta con la stessa `DataScatto` 202609140915, cioè il momento in cui l'operatore ha premuto Invia — 44 minuti dopo. Ora, per una foto scelta dalla galleria, l'app legge `DateTimeOriginal` dall'**EXIF del file originale**, prima di qualunque ricodifica (la conversione PNG passa per un canvas, e dal canvas l'EXIF non esce). Dalla 0.42.0 anche dall'**HEIC**, dove l'EXIF sta in un elemento del contenitore e non in un segmento APP1. Se la foto porta anche `OffsetTimeOriginal` il fuso è quello; altrimenti le cifre si leggono come ora locale del dispositivo, **mai come UTC**. Per gli scatti fatti dentro l'app l'ora è quella dell'istante dello scatto, non quella del *Fine*: con dieci foto di fila la differenza sono minuti.

Quando l'ora non si riesce a sapere — niente EXIF, tag assente, orologio del telefono mai impostato, o un video (l'ora di ripresa sta nel contenitore, non nell'EXIF: **punto aperto**) — l'app ripiega sull'ora di accodamento e **lo dichiara**: il campo `scattoStimato` vale `SI` invece di `NO`. Serve a non dover distinguere a mano una misura da un'approssimazione, che è la condizione che ha reso invisibile il difetto per due settimane. Nessuna libreria: 128 KB di testa del file e una scansione dei marcatori JPEG (`core/exif.js`). **Da fare lato raccolta:** la colonna `ScattoStimato`; finché non c'è, il flow ignora il campo e le foto atterrano lo stesso, con l'ora giusta.

Nelle impostazioni del modulo c'è **Configura un altro telefono**, come in Bolle: un QR porta indirizzo e codice su un altro dispositivo senza digitare nulla. Il link è **solo di questo modulo**, perché la destinazione è un'altra.

**Per i file che non stanno in una richiesta c'è il caricamento a blocchi**, da accendere nelle impostazioni del modulo (*Caricamento a blocchi per i file grandi*, **spento per default**). Il telefono chiede al flow **dove** mettere i byte (`azione: "preparaCaricamento"`), li manda a pezzi in `PUT` diretti a quell'indirizzo — senza passare dal flow, quindi senza limite di taglia del corpo — e alla fine avvisa il flow perché scriva le colonne (`azione: "completaCaricamento"`). Un caricamento interrotto **riprende da dove era**: al tentativo successivo l'app chiede al server quanti byte ha davvero e riparte da lì, invece di rispedire decine di megabyte. Con i blocchi attivi il tetto di peso è un altro, più alto (predefinito 200 MB): il vincolo non è più la richiesta, è il tempo. Su un flow che non sa rispondere il file **resta in coda** con un errore che si legge, non sparisce.

Collaudato in locale: un video da 28,9 MB passa in 16 blocchi e arriva **intero** (byte contati, non «esito verde»); interrotto al terzo blocco riprende da 5.898.240 e non da zero; un flow che risponde «inline» lascia il file in coda in Errore.

⚠️ **Oggi l'interruttore va lasciato spento, e l'app lo dice a video.** Il collaudo del 10/09/2026 ha trovato un gradino prima del CORS: la sessione di caricamento non si riesce ad aprire — `_api/v2.0/drives` risponde 200, ma `createUploadSession` risponde **403 accessDenied**. Il prossimo passo non è codice dell'app: è un flow di prova da due azioni (trigger HTTP + *Send an HTTP request to SharePoint* verso `createUploadSession`). Se torna 200 con `uploadUrl` si riparte; se torna 403 serve la registrazione applicativa su Entra con `Sites.Selected`. Dettagli in `docs/AppFotoCantiereSpecifica….md` §4-bis.

Misure **sul flow vero** (10/09/2026, telefono reale): avanzamento 1,49 MB → ~2,0 MB di corpo; archivio da fotocamera nativa 4,39 MB → ~5,9 MB. L'ipotesi «foto d'archivio da 12 MB, corpo da 16 MB» **non si è verificata**: un telefono non produce JPEG da 12 MB, e per l'archivio l'app spedisce i byte originali senza ricodificarli. Quindi **per le foto l'invio in una richiesta basta**, con margine largo dentro la finestra di 120 secondi del trigger. Se il flow rifiuta un corpo, l'app lo dice e la foto resta in coda.

Specifica completa e requisiti del flow: `docs/AppFotoCantiereSpecifica….md` (la revisione corrente è in testa al file). Quello che è stato **misurato sul tenant** sta in `docs/FotoCantiereBriefingRicevente.md`, e dove i due divergono **fa fede il briefing**. Il lavoro a valle — come le foto d'archivio arrivano dalla raccolta alle cartelle di commessa sul server — ha un runbook che **non sta in questo repo**: vive su `L:` accanto al file di conoscenza di progetto, perché nomina percorsi del server interno e qui verrebbe pubblicato su GitHub Pages. Si esegue in Cowork, il venerdì. **Punto aperto:** l'apertura della sessione di caricamento a blocchi.

## Modulo «Segnalazioni» (dalla 0.43.0)

I problemi negli alloggi e nelle parti comuni, dal primo che li vede a chi li risolve. Nasce dalla riunione del 26/10/2026 fra Francesco e Paolo e dalle otto decisioni di Francesco del 20/11/2026.

- **Chi apre:** Paolo, Domenico, Rosario, Enzo, Andrea Gondos, Florin, Roberto Borinschi e Francesco (gli ultimi tre dalla 0.43.1, correzione di Francesco del 20/11/2026). I clienti no. Per gli altri nomi la tessera non offre «Nuova segnalazione», e il flow rifiuta comunque (403).
- **Cosa si scrive:** cantiere, alloggio o parte comune (dall'anagrafica che l'app ha già, dalla 0.44.0 anche per SNZ2.1 e MRS; per una commessa senza anagrafica si scrive a parole), un testo libero e **le foto che servono, senza limite** (dalla 0.44.0; fino alla 0.43.1 al massimo 3 per segnalazione). Il testo si può **dettare** («Detta», riconoscimento vocale del browser): compare mentre si parla e si corregge prima di mandare; **l'audio non si conserva**. Dove il riconoscimento non c'è resta il microfono della tastiera. Le foto qui sono ricodificate in JPEG a 1600 px: servono a capire il problema, non sono le foto d'archivio dei lavori (quelle restano del modulo Foto, coi byte originali); dalla 0.44.0 anche loro arrivano su `L:`, nella cartella `Segnalazioni` del cantiere (vedi «Archivio su `L:`» più sotto).
- **Niente fase né attività:** le propone l'IA nel giro serale delle 20:00 sul PC dell'ufficio, Francesco le rivede, e il giro dopo le rende definitive insieme a «a carico di: noi / cliente / altri».
- **Poi:** chi l'ha in mano la **chiude** («Risolto, chiudi») o la **passa** («Ho fatto la mia parte, deve passare…»). Paolo e Francesco possono agire su tutte e **riaprire** quelle chiuse.
- **«Tocca a te» in cima all'app:** chi deve intervenire la vede appena apre l'app, sopra le tessere. Niente mail, niente Teams. È il primo modulo che **legge** dal server: alla home si chiede l'elenco al flow `SegnalazioniElenco` (al massimo una volta al minuto), e senza rete resta l'ultimo letto, con la sua ora. Un passo appena fatto si applica subito alla copia del telefono: una segnalazione passata sparisce dalla home di chi l'ha passata senza aspettare il server.
- **Due funzioni, un token** (Azure Functions, decisione di Francesco del 20/11/2026: niente flow): `segnalazioni` riceve i passi (apertura, passaggio, chiusura, riapertura), `segnalazioni-elenco` restituisce l'elenco e la storia di una segnalazione. Il codice sta in `funzioni/`: le regole (chi apre, chi riapre, doppioni, «già chiusa», foto una per richiesta, invii ripresi dopo un guasto a metà) sono in `funzioni/src/regole.js`, file puro con i suoi collaudi (`node --test funzioni/collaudi/`), e il collaudo 29 le fa girare contro l'app. Scrivono sulle due liste del sito con l'identità gestita della Function App, a cui è concesso il solo sito Cantieri LL. Il QR del modulo porta **tutti e due gli indirizzi** (`core/configurazione-link.js`, campo `secondoEndpoint`): un link senza il secondo si rifiuta.
- **Coda:** come Foto e Bolle, ogni passo esce dalla coda solo a conferma del server e riparte da solo. Un rifiuto che non cambia ritentando — «già chiusa», «già aperta», «nome non ammesso» — non resta in errore per sempre: va fra i **«Non registrati»** con la sua frase.
- **Foto, una per richiesta (dalla 0.44.0):** il passo parte senza foto; ogni foto è un elemento suo della coda, azione `foto`, col suo `idClient` (che è anche il nome dell'allegato), l'`idPasso` e operatore e data del passo. Passo e foto entrano in coda insieme o per niente. Una foto **parte dopo il suo passo**: se il passo è ancora in coda o in errore aspetta (e a video sta con le foto in coda, senza «Riprova»). Se il passo è stato rifiutato, la foto **parte lo stesso quando la segnalazione esiste** — «già chiusa», «già aperta», nome non ammesso su una riapertura: documenta il lavoro fatto, e il server la accetta anche su una chiusa — e va fra i «Non registrati» solo quando il passo rifiutato è un'apertura, cioè la segnalazione non esiste (decisione di Francesco del 20/11/2026). In «Da inviare» le foto dello stesso passo stanno in una riga sola («Foto della chiusura · 5 foto»); nella scheda la storia le conta nel loro passo («Apertura · … · 5 foto»), non in righe a sé. In Informazioni passi e foto si contano a parte («2 passi fatti, 2 arrivati · 12 foto, 12 arrivate», più «Foto in coda»). Un passo rimasto in coda da una 0.43.x parte come allora, con le sue foto dentro (nome `idClient8-n`). Il server non ha più «troppe foto»: accetta fino a 3 foto dentro un passo (le 0.43.x), una foto per richiesta con l'azione `foto`, e ricava `NumeroFoto` dagli allegati, così un invio ripreso non conta due volte.
- **Archivio su `L:`:** le foto delle segnalazioni le copia l'archiviatore dell'ufficio nella cartella foto del cantiere, sotto `Segnalazioni`, per alloggio o per piano. Gli allegati restano nella lista finché la copia non è collaudata.
- **Prova da telefono (0.44.0):** apri una segnalazione su un alloggio di MRS o di SNZ2.1 (l'alloggio si sceglie dal menù, non si scrive) con **5 foto o più**, e passala a qualcuno con altre 2; in «Da inviare» le foto stanno in una riga per passo, e senza rete restano lì e partono al ritorno. Nella scheda, a invio finito, la storia dice «Apertura · … · 5 foto» e «Passaggio · … · 2 foto», e il numero delle foto è 7. In Informazioni, «Oggi» conta passi e foto a parte. Sul server: 7 allegati sulla segnalazione e 7 righe `foto` negli interventi; dopo il giro dell'archiviatore, 7 file nella cartella `Segnalazioni\<alloggio>` del cantiere. Una foto scelta dalla galleria che il telefono non sa leggere (HEIC su Android) lo dice subito.
- **Titolo ed elenco per cantiere (dalla 0.46.0, specifica 0.46.0 §5):** chi apre scrive un **titolo** di al massimo 40 caratteri, sopra il testo e obbligatorio; arriva al server nella colonna `Titolo` della lista Segnalazioni (da creare, vedi i passi per Francesco). «Aperte» diventa un elenco di **cantieri**, ognuno col numero delle aperte e di quelle che toccano a te; il cantiere apre la sua vista (`#/segnalazioni/cantiere?c=`) con le righe per titolo, i filtri «tocca a» e «alloggio» (o parte comune) e «Solo le mie». Una segnalazione aperta da un telefono ancora alla 0.45.0 non ha titolo: si vede il testo tagliato a 40 caratteri con «…». Nessuna voce nuova «Tutto il cantiere» (decisione di Francesco del 02/12/2026, «meglio una sola per non creare confusione»): si usa quella che c'è, la scelta si chiama «Parti comuni o tutto il cantiere» e col piano «Tutto l'edificio» (e «Tutte le palazzine» dove ci sono) il luogo resta `TuttoEdificio`.
- **Le foto nell'app (dalla 0.47.0, specifica 0.47.0 §2, decisione 1 di Francesco del 02/12/2026):** nella scheda, sotto il testo, le foto arrivate **in piccolo**, tre per riga, al massimo 12; oltre, «Altre N foto», che si caricano al tocco. Toccandone una si apre la **foto intera** a tutto schermo, con «Indietro» (anche il tasto indietro del telefono la chiude). Le miniature si chiedono al server **solo quando si apre la scheda**, mai nell'elenco; la foto intera solo al tocco. Le funzioni le fanno **al momento** dalla foto originale (l'allegato), leggendo del JPEG i soli coefficienti DC (`funzioni/src/miniature.js`, senza librerie): niente copie su SharePoint, su `L:` o sul telefono (nessuna scrittura in IndexedDB, localStorage o cache dell'app; resta la cache normale del browser). Ogni miniatura sta sotto i 30 KB: una scheda con 6 foto da 1600 px pesa circa 25–46 KB. Ogni guasto ha la sua frase (`core/foto-server.js` dalla 0.48.0, `FRASI_FOTO`): allegato sparito, foto troppo grande, server lento (con «Riprova a leggere le foto»), funzioni vecchie, nessuna rete, server non raggiungibile con la rete presente, codice rifiutato, richiesta scartata, caso che l'app non conosce; sulla singola cella un file che non è un JPEG, un JPEG che il server non sa leggere (col motivo fra parentesi) e un guasto del server nel fare l'anteprima hanno frasi diverse. Il collaudo `funzioni/collaudi/frasi-foto.test.js` diventa rosso se le funzioni restituiscono un caso senza la sua frase. Un allegato messo a mano con un nome che il server non sa chiedere (barre, `#`, `%`…) non sparisce: la scheda dice quante sono e che si vedono solo in SharePoint; apostrofi e lettere accentate si leggono. Le foto appena scattate dal telefono restano come prima, nel loro passo. Passa dalla funzione `segnalazioni-elenco` col campo `foto`, con lo stesso indirizzo e lo stesso codice: niente da rifare sui telefoni.
- **«Ultime foto del cantiere» (dalla 0.47.0, decisione 2):** nella vista del cantiere (`#/segnalazioni/cantiere?c=`) il pulsante «📷 Ultime foto del cantiere» apre `#/segnalazioni/foto-cantiere?c=`: le foto arrivate nella raccolta `FotoCantiere` per quella commessa negli **ultimi 7 giorni**, dalla più recente, 30 per volta e poi «Mostra altre». Ogni riga porta fase, livello (palazzina, piano, alloggio, prospetto), operatore e data; miniatura e foto intera come nella scheda; un video compare solo come riga. Il server legge al massimo 1.000 righe: oltre, la pagina dice «Almeno 1000 foto». Con la raccolta oltre le 5.000 righe servono gli indici su `Created` e su `Commessa` in `FotoCantiere`. **Le vede chiunque ha le Segnalazioni configurate**, come l'elenco: è voluto (Paolo deve vedere le foto che manda Rosario).
- **Prova da telefono (0.47.0):** apri una segnalazione con almeno una foto arrivata: sotto il testo compaiono le miniature; toccane una, si apre intera; «Indietro» torna alla scheda. Con 13 foto ne vedi 12 e «Altre 1 foto». Da un cantiere, «Ultime foto del cantiere» mostra le foto degli ultimi 7 giorni. In modalità aereo la scheda dice «Senza rete le foto non si vedono».
- **Dalla 0.48.0 «Ultime foto del cantiere» sta in Foto cantiere (specifica 0.48.0 §1):** in Foto, sotto la coda, il pulsante «📷 Ultime foto del cantiere» apre `#/foto/ultime`: si sceglie il cantiere e si vede la stessa pagina della 0.47.0, con in più l'interruttore **«Solo le mie»** (filtro per l'operatore del telefono, fatto dal server: campo `operatore` nella richiesta, ripetuto nella risposta; funzioni di prima → «non ancora aggiornato», mai le foto di tutti spacciate per tue). Nelle Segnalazioni il pulsante non c'è più; un link vecchio `#/segnalazioni/foto-cantiere?c=` porta alla pagina nuova col cantiere. Indirizzo e codice sono quelli delle segnalazioni: un telefono senza segnalazioni configurate ha il pulsante spento con la frase che serve quella configurazione. Il codice comune sta nella shell: `core/foto-server.js` (richieste e `FRASI_FOTO`) e `core/foto-vista.js` / `.css` (miniature, foto intera, righe).
- **To do dalle segnalazioni (dalla 0.48.0, specifica §2; automatico dalla 0.48.2, decisione 1a di Francesco del 03/12/2026):** nei passi non c'è nessun campo: a ogni apertura, passaggio e riapertura il to do si accoda da solo, senza scadenza, per chi tocca dopo il passo (secondo task `-02` e seguenti). Fino alla 0.48.0 c'erano «Crea il to do» ed «Entro il» (la 0.48.1 era solo delle funzioni). Il to do è un elemento suo della coda (azione `todo`), mandato dopo il suo passo: le funzioni scrivono la riga nella lista `Task` (Pending, `IdTask = Segnalazione[8][AAAAMMGGHHMM]-NN`, Origine, Commessa, Assegnatario, Scadenza testo `AAAAMMGG`), poi `TaskRif` sulla segnalazione; il task in Planner lo crea il flusso del Cronoprogramma. L'indirizzo viene dalla tabella unica `core/indirizzi.js`; chi non ha indirizzo → Paolo, col nome nel titolo. SNU e TN1 (senza piano in Planner) e i cantieri fuori elenco: niente riga e nessuna frase. Nella scheda i to do letti dalle righe `Task`, l'Esito di una riga in Errore, e «Cambia la data», che è l'unico posto dove si mette una scadenza (richiesta diretta, MERGE del solo campo controllando stato, valore di prima ed etag). Alla riapertura (decisione di Francesco del 03/12/2026: «il to do si passa e si evolve») un to do nuovo col numero successivo a chi tocca adesso, chi riceve o chi riapre; quelli di prima non si riaprono.
- **Prova da telefono (0.48.2):** apri una segnalazione su un cantiere con piano (per esempio MAR): nel modulo non c'è né «Crea il to do» né «Entro il». Inviala, poi passala e infine chiudila e riaprila: neanche nel passaggio e in «Riapri» compare un campo del to do. Nella scheda, a ogni passo, si aggiunge una riga «To do per …» con «Entro il: nessuna data» e «Cambia la data»; mettendo una data, la riga la mostra. Su TN1 o SNU gli stessi passi non fanno comparire nessun to do e nessuna frase che ne parli. Un doppio tocco rapido su «Passa», «Risolto, chiudi» o «Riapri» registra un passo solo (i comandi si spengono al primo tocco e si riaccendono solo se il salvataggio non riesce): nella scheda compare un intervento e, dove serve, un to do.
- **Notifiche (dalla 0.48.0, specifica §3):** in Segnalazioni, «🔔 Attiva le notifiche»; il permesso si chiede solo al tocco. Le funzioni mandano una notifica Web Push (VAPID) a chi diventa «a chi tocca», all'apertura, al passaggio e alla riapertura, non a chi ha fatto il passo: «CANTIERE · titolo», «Tocca a te»; il tocco apre la scheda. Iscrizioni nella memoria tabelle di `AzureWebJobsStorage` (tabella `IscrizioniNotifiche`); 404 e 410 tolgono l'iscrizione; una notifica che fallisce non ferma mai il passo. Su iPhone servono l'app sulla schermata Home e iOS 16.4 o successivo: fuori dalla Home la sezione lo spiega. Le chiavi VAPID si generano al rilascio e stanno solo nelle impostazioni della Function App (`VAPID_PUBBLICA`, `VAPID_PRIVATA`, `VAPID_SOGGETTO`).
- **Storico delle bolle (0.46.1/0.47.0):** la raccolta `BolleInArrivo` non ha colonne per la bolla a più pagine: lo storico riletto dal server mostra **ogni pagina come una bolla a sé**. Il collaudo `funzioni/collaudi/campi-veri.test.js` tiene l'elenco dei campi veri delle due raccolte e diventa rosso se le funzioni ne chiedono uno che non c'è.
- **Telefoni ancora alla 0.43.x:** continuano a funzionare (fino a 3 foto dentro il passo); nella loro storia ogni foto mandata da una 0.44.0 compare come una riga «foto» a sé. Si risolve aggiornando l'app.

Lo script che crea le risorse su Azure e quello dei rilasci stanno fuori da questo repo, accanto alla configurazione: nominano la sottoscrizione e il sito.

## Collaudi

Le prove automatiche stanno in `collaudi/`: guidano l'app da un browser vero, come farebbe un telefono, e **dicono i numeri** invece di limitarsi a passare.

```
cd collaudi && npm install playwright && cd ..   # una volta sola
node collaudi/materiale.js                       # genera le foto di prova
node collaudi/esegui.js                          # tutti, esce 1 se qualcosa non torna
```

Playwright è una dipendenza di **sviluppo**: l'app resta senza dipendenze e senza build step. Le foto di prova si generano, non si committano.

Trentanove collaudi (dalla 0.48.2 il 39 prova il to do automatico: nessun campo nei passi, un to do per ogni apertura, passaggio e riapertura, niente su TN1; dalla 0.48.0: il 35 le ultime foto in Foto cantiere con «Solo le mie» e il link vecchio, il 36 il to do nella lista `Task`, il 37 le notifiche, il 38 l'aggiornamento dalla 0.47.0 senza azioni; dalla 0.47.0 il 34 prova le foto dal server: miniature con 0, 1, 12 e 13 foto, peso, foto intera, «Ultime foto del cantiere» con 0 e 31 foto, i cinque guasti con la loro frase, niente salvato sul telefono; dalla 0.46.0 il 32 prova lo storico riletto dal server e il 33 l'aggiornamento dalla 0.45.0 senza perdite e il QR completo; il 30, dalla 0.45.0, prova l'HEIC in Bolle e Segnalazioni: libreria, caricamento solo se serve, una frase per caso, cache offline; col file indicato da `COLLAUDO_HEIC_VERO` prova anche il caso felice, HEIC vero → JPEG; il 31 prova i guasti della decodifica: errore dei pixel che non resta in attesa, contesti di libheif liberati, una tela alla volta con più HEIC in Bolle): senza rete, versione in uso, pagina Informazioni, memoria piena, continuità delle bolle, bolle su più pagine, contratto di invio delle foto, errori del flow, elenco chiuso degli operatori, ora dello scatto, obiettivo e comandi della fotocamera in-app, fase di lavoro e barra dei comandi, gerarchia visiva, otto commesse, livelli dell'archivio, Rimanda, invii interrotti, JPEG riconosciuto dai byte, lettura negata dal telefono, **fase senza memoria**, **cantiere senza memoria**, **riservatezza**, **palazzina e parti comuni**, **contatori in fondo e avviso in cima**, **scorrimento fra le bolle inviate**, **Rimanda di una bolla che non perde la fase**, **cantiere o fase da correggere nelle bolle inviate** **foto HEIC dalla galleria** (0.42.0) e **segnalazioni** (0.43.0).

Due leve, dal 26/10/2026, per riprodurre a comando i rossi che compaiono solo quando tutto è più lento: `node collaudi/esegui.js --cpu=4` rallenta quattro volte la CPU del browser di prova, `--ritardo-letture=300` consegna all'app con 300 ms di ritardo le letture della coda. L'app non si tocca; le leve usate si leggono in testa all'uscita.

A parte, e **dopo** un rilascio: `node collaudi/pubblicato.js` legge `sw.js` e `core/versione.js` **dal sito pubblicato** e li confronta fra loro e col repo. Gli altri collaudi girano su un server locale che serve il repo: provano che il codice è coerente, non che sia arrivato in linea — fra «unito su main» e «lo prendono i telefoni» ci sono una build di Pages e qualche minuto. In `collaudi/LEGGIMI.md` c'è cosa prova ciascuno, **le trappole già pagate** (a partire da `page.waitForFunction` con predicato `async`, che non aspetta niente) e — soprattutto — **cosa questi collaudi non dimostrano**: il telefono vero, il flow vero, i video, il caricamento a blocchi.

## Controllo di riservatezza

Il repository è **pubblico**: niente percorsi del server e niente dati veri, nemmeno nei commenti o nei dati di prova (regola di gruppo, estratto in `CLAUDE.md`). Dal 07/10/2026 lo controlla una macchina, in tre posti e con lo stesso codice (`collaudi/riservatezza.js`, senza dipendenze):

- **prima del commit**, con l'hook `.githooks/pre-commit`, sui file in stage — quello che il commit conterrà davvero. Si attiva **una volta per clone**:
  ```
  git config core.hooksPath .githooks
  ```
- **su GitHub**, con il controllo `riservatezza` (`.github/workflows/riservatezza.yml`), su ogni push e ogni pull request, su tutto il repository: vale anche per i commit fatti da un clone senza l'hook;
- **nei collaudi**, col collaudo 22, che prova anche che l'hook blocca davvero.

Cosa blocca: i **percorsi UNC** (due barre rovesciate seguite da un nome di macchina, qualunque sia), i **percorsi sulle unità L: e A:** seguite dalla barra rovesciata, e **partite IVA, codici fiscali e IBAN**, riconosciuti dalla **cifra di controllo** — un numero di undici cifre qualsiasi non basta: per la partita IVA conta anche il codice dell'ufficio. Quello che trova lo scrive come tipo, file e riga, **mai il valore**: i log di GitHub di un repository pubblico sono pubblici. Nel controllo non c'è nessun nome di macchina né di condivisione, e i casi di prova sono inventati e composti a runtime.

**Perché sia obbligatorio prima di unire su `main`** serve un'impostazione del repository, che fa Francesco: *Settings → Rules → Rulesets → New ruleset → New branch ruleset*, bersaglio il ramo predefinito, regola **Require status checks to pass** con il controllo `riservatezza` (compare nell'elenco dopo la sua prima esecuzione), *Enforcement status* **Active**.

Se blocca, si toglie il dato dal file: il percorso vive nella configurazione sul server, il dato di prova si inventa. Saltare l'hook (`git commit --no-verify`) non serve a pubblicarlo: lo stesso controllo, su GitHub, non lascia unire.

## Struttura del repo

```
.gitattributes        a capo LF su ogni PC, come nel repository: un file letto dal disco
                      dà l'impronta del contenuto registrato (dal 26/10/2026)
index.html            shell: testata, outlet delle viste
manifest.webmanifest  manifest PWA "LL Italia"
sw.js                 service worker: precache e offline (bump di VERSIONE a ogni release)
icons/                icone dal logo ufficiale (logo.png = sorgente)
core/                 shell: router hash, home/launcher, impostazioni app, design system CSS
core/vendor/          codice di terzi incluso nel repo (vedi sotto)
core/cantieri.js      anagrafica cantieri, condivisa dai moduli
core/operatori.js     chi può firmare un invio: elenco chiuso, condiviso
core/fasi.js          le fasi di lavoro: 29 voci, elenco chiuso, codice + etichetta,
                      e la riga delle 3 che le app non offrono (menù a 26),
                      copia del master del gruppo controllata dall'impronta delle etichette
                      (chi ne aggiunge una tocca anche core/anagrafica.js: un
                      collaudo verifica che i due elenchi combacino)
core/anagrafica.js    piani, unità, prospetti, lotti, scale, parti comuni e cosa ogni fase pretende:
                      copia di un master su L:, si sostituisce in blocco
core/endpoint.js      api-version dei flow Power Automate, condivisa
core/fotocamera.js    fotocamera dentro l'app, multiscatto, condivisa dai moduli
core/dispositivo.js   identità dell'installazione, una per telefono, condivisa
core/informazioni.js  pagina per il supporto: i numeri li dichiarano i moduli
core/errori.js        messaggi d'errore verso l'operatore, una sola verità,
                      comprese le frasi dell'avviso in cima (0.41.0)
                      e della fase di una bolla da rivedere (0.41.1)
core/coda-invio.js    motore della coda: retry, backoff, «esce solo a conferma»;
                      accodatoIl e la soglia dei 10 minuti dell'avviso (0.41.0)
core/configurazione-link.js  link e QR che configurano un altro telefono, condivisi
core/versione.js      versione in uso, letta dalla cache attiva del service worker
modules/bolle/        modulo Bolle: vista, coda IndexedDB, compressione, invio, impostazioni
modules/foto/         modulo Foto cantiere: due categorie, coda propria, invio
modules/segnalazioni/ modulo Segnalazioni (0.43.0): apre, passa, chiude, riapre;
                      «Tocca a te» in cima alla home (inCima), dettatura
funzioni/             le due Azure Functions delle Segnalazioni: regole pure in src/regole.js,
                      archivio SharePoint in src/sharepoint.js, collaudi con node --test
collaudi/             prove automatiche su browser vero (node collaudi/esegui.js)
collaudi/riservatezza.js  controllo di riservatezza (vedi sopra), senza browser
.githooks/pre-commit  lo stesso controllo prima del commit (git config core.hooksPath .githooks)
.github/workflows/    pubblicazione su Pages, e il controllo riservatezza su ogni push e PR
docs/                 7 documenti, tutti correnti:
                      INDICE.md                         indice a nome stabile: i nomi completi
                                                        degli altri, per chi legge da fuori
                      AppBolleSpecificaFunzionale….md   specifica ufficiale (prevale su tutto)
                      AppBolleFlowRicezione….md         flow di ricezione e raccolta BolleInArrivo
                      AppBolleContinuita….md            cosa arriva dall'app e con quali garanzie
                      AppBolleLeggibilita….md           metodo e taratura del controllo di leggibilità
                      AppFotoCantiereSpecifica….md      modulo Foto cantiere
                      FotoCantiereBriefingRicevente.md  stato reale misurato sul tenant (prevale
                                                        sulla specifica dove divergono)
```

**Una deroga da ratificare:** `core/vendor/qrcode.mjs` è codice di terzi incluso nel repo — il generatore di QR `qrcode-generator` di Kazuhiko Arase, licenza MIT, copiato senza modifiche. Non è una dipendenza installata (nessun npm, nessun build step) e viene caricato **solo** dalla schermata di condivisione della configurazione, quindi non pesa sull'avvio. Scriverne uno da zero avrebbe significato implementare correzione d'errore Reed-Solomon e mascheratura: un QR sbagliato è peggio di nessun QR. La verifica è per decodifica: il collaudo rilegge col riconoscitore il codice generato e confronta il testo con il link atteso.

Un modulo nuovo = una cartella in `modules/` + l'import nel registro `moduli` di `core/app.js` (la tessera in home compare da sola). Nella shell sta ciò che è di tutti i moduli: anagrafica cantieri, normalizzazione degli endpoint, versione dell'app.

## Pipeline della foto

**HEIC in Bolle e Segnalazioni (dalla 0.45.0).** Questi due moduli mandano un JPEG, quindi il telefono deve disegnare la foto; Chrome per Android l'HEIC non lo disegna, e fino alla 0.44.0 la bolla o la segnalazione con una foto HEIC si fermava con un messaggio. Ora l'app **trasforma l'HEIC in JPEG sul telefono** con libheif (WebAssembly, `core/vendor/libheif/`, LGPL-3.0, versione 1.23.5 e impronta nel suo `LEGGIMI.md`): **solo quando serve**, cioè alla prima foto HEIC che il browser non sa disegnare da sé (circa 2 MB, scaricati allora e tenuti in una cache del service worker che non cambia a ogni rilascio: offline c'è se è stata scaricata una volta). Chi scatta con la fotocamera dell'app o manda JPEG non scarica niente. A valle arriva sempre e solo il JPEG, a 2500 px (Bolle) o 1600 px (Segnalazioni); l'orientamento lo applica la libreria. Se non riesce, la frase dice il caso: libreria non scaricabile (riprova con la rete), file che non si apre, libreria scaricata ma che non parte, immagine troppo grande (scattala con «Scatta foto»). **Memoria e guasti:** ogni decodifica libera subito la memoria WebAssembly di libheif (immagini e contesto), un errore dentro la libreria arriva come errore «decodifica» e non lascia Bolle ferma su «Elaborazione di N foto…», e con più HEIC scelti insieme in Bolle una sola foto a piena risoluzione sta in memoria alla volta. **Il modulo Foto non cambia**: l'HEIC parte coi byte originali, come dalla 0.42.0. *Prova da telefono:* scegli dalla galleria una foto HEIC in una bolla e in una segnalazione, con la rete la prima volta: l'anteprima compare e al server arriva un JPEG.

Compressione client-side prima dell'accodamento: conversione a JPEG, lato lungo max ~2500 px, qualità ~0,85 (la leggibilità per l'OCR del runbook prevale sul peso); HEIC gestito via canvas dove il dispositivo lo decodifica. *(Superato: dalla 0.37.0 niente compressione, e dalla 0.42.0 l'HEIC parte coi suoi byte, senza canvas — vedi «Modulo Foto cantiere».)* Una foto esce dalla coda **solo a conferma del server** (202 Accepted); ogni invio porta un `idClient` univoco, su cui il backend potrà deduplicare.

### La fotocamera dentro l'app

`<input type="file" capture>` passa il controllo alla fotocamera **di sistema**, che dopo ogni scatto torna al browser: per una bolla su tre fogli significa entrare e uscire tre volte, e chi ha poca dimestichezza si perde. La fotocamera interna (`getUserMedia`, in `core/fotocamera.js`, condivisa dai due moduli) risolve questo: video a tutto schermo, **scatto al centro** dove il pollice lo cerca, **Fine alla sua sinistra**, niente a destra (dalla 0.30.0; prima Fine riempiva tutto e lo scatto finiva in basso a sinistra), rullino delle miniature, contatore.

**Quale obiettivo apre** (dalla 0.30.0). Chiedere al browser «una fotocamera posteriore» su un telefono che ne ha tre significa lasciarlo scegliere, e su diversi Android sceglieva l'**ultra-grandangolare**: inquadra tutto il foglio ma distorce, perché il flusso che arriva all'app è grezzo, senza la correzione che l'app di sistema applica a quella lente. Il browser non dice la focale, ma dice il **nome** della fotocamera, e i nomi seguono due convenzioni — Android numera («camera2 0, facing back», dove la 0 è di norma la principale), iPhone nomina la lente («Back Camera», «Back Ultra Wide Camera»). L'app scarta le posteriori che si dichiarano ultra/wide/tele/macro e fra le altre prende quella col numero più basso e il nome più corto: **nessuna configurazione per modello**, funziona su qualunque telefono che segua una delle due convenzioni, e chi arriva domani con un telefono nuovo non deve dire niente a nessuno. Dove i nomi non aiutano si lascia fare al browser come prima, e la fotocamera di sistema resta a un tocco. Se una fotocamera «logica» parte con zoom sotto 1 — l'altro modo di trovarsi sull'ultra-grandangolare — si chiede zoom 1. **Cosa ha visto e cosa ha scelto** sta nella pagina Informazioni, riga *Fotocamera in-app*: è lì che si guarda se su un telefono la lente è sbagliata, invece di chiederlo a chi lo usa.

Verificato sui nomi che i telefoni dichiarano (Samsung e Pixel con Chrome, iPhone con Safari) e sulla meccanica con la fotocamera finta del collaudo; **la lente vera si verifica sul telefono vero**: l'inquadratura in-app deve coincidere con quella dell'app di sistema a 1×.

**Il compromesso, da conoscere:** `getUserMedia` dà il flusso video della fotocamera, non la foto elaborata dall'app di sistema — niente HDR, niente multiscatto, niente messa a fuoco assistita, e su alcuni telefoni una risoluzione inferiore allo scatto nativo. Per le bolle, dove la leggibilità del testo è il punto, **la fotocamera del telefono resta a un tocco**: su una bolla che esce poco leggibile è l'alternativa, e il controllo di leggibilità continua ad avvisare in entrambi i casi.

Due dettagli nati dal collaudo: il pulsante di scatto **nasce spento** e si accende quando il video ha dimensioni reali (`loadeddata` non basta, e senza l'attesa il primo scatto usciva vuoto **in silenzio**); uno scatto che comunque fallisce lo dice a video invece di sparire.

### Bolla su più pagine

Una bolla di consegna può essere su più fogli. La scelta è offerta **subito dopo la prima foto**, non dopo la seconda: il riquadro dice sempre cosa sta per partire (*una bolla di una pagina*, *una sola bolla di 3 pagine*, *3 bolle diverse*) e il pulsante **«+ Aggiungi pagina a questa bolla»** aggiunge il foglio successivo aprendo direttamente la fotocamera. Se l'operatore raggruppa per sbaglio, la via d'uscita è scritta lì: *«Non sono la stessa bolla: mandale separate»*.

**Il contratto non cambia — resta un file per richiesta**, quindi una bolla di tre pagine sono tre invii, ognuno col suo `idClient` e col suo `progressivo`, legati da `idBolla` (uguale per tutte le pagine) più `pagina` e `pagine`.

Anche una bolla di una pagina sola ha il suo `idBolla`, con `pagina` 1 e `pagine` 1: a valle la regola è una — si raggruppa per `idBolla` — senza casi particolari da ricordare. In *Coda invii* e nello storico ogni riga porta il marchio `pag. 2/3`.

**Il collaudo resta in pagine, non in bolle:** tre pagine sono tre file in raccolta e tre progressivi consumati. Il controllo di continuità non cambia — una pagina mai arrivata è un buco nella sequenza come qualunque altra foto — e un gruppo incompleto (`pagine` = 3 con due righe presenti) è un difetto da spiegare.

### Identificativo del dispositivo e numero progressivo

Ogni foto **accodata** riceve un intero incrementale, conservato in IndexedDB: parte da 1 alla prima installazione, non si azzera mai e sopravvive agli aggiornamenti dell'app. Viaggia nel payload come campo `progressivo` e compare a video accanto a ogni bolla — in *Coda invii* e nello storico — così l'operatore può leggerlo a voce quando serve un riscontro dall'ufficio. In *Informazioni sull'app* si vede il numero raggiunto.

Il titolare di quella sequenza è l'**`idDispositivo`**: un GUID generato alla prima apertura e salvato accanto al contatore, che identifica l'installazione e non la persona. Non cambia se l'operatore corregge il proprio nome; riparte solo con una reinstallazione, insieme al contatore. Si legge in *Impostazioni app → Questo dispositivo*, in sola lettura, con un pulsante per copiarlo.

Insieme rendono misurabile il tratto fra il telefono e la raccolta: **raggruppando le bolle per dispositivo, un numero mancante nella sequenza significa una foto scattata e mai arrivata.** Senza questi due campi quel tratto non sarebbe visibile in alcun modo. Raggruppare per `operatore` non basterebbe: è testo libero, quindi una grafia diversa del nome spezza una sequenza e due telefoni della stessa persona ne fondono due.

Perché il segnale resti affidabile, il numero si assegna **all'accodamento** (alla pressione di *Invia*), non allo scatto e non al tentativo di invio:

- una foto **scartata dalle anteprime** prima di inviare non brucia un numero: altrimenti si aprirebbero buchi finti, indistinguibili da una bolla persa;
- i **retry** riusano lo stesso numero, esattamente come `idClient`: il numero è dell'immagine, non della richiesta;
- il numero è assegnato anche **offline**, prima di qualunque rete: si vede in coda subito ed è già quello che arriverà al server.

La sequenza è **per dispositivo, non globale**: due telefoni hanno entrambi il proprio n. 1, e un telefono reinstallato riparte da 1 con un `idDispositivo` nuovo — evento atteso, e riconoscibile proprio perché l'identificativo cambia.

## Contratto con il backend (in vigore)

Il flow di ricezione è **già attivo e collaudato**: l'app si adegua, il contratto non si modifica dal lato app. Un file per richiesta, POST JSON:

```
POST {endpoint}?api-version=2024-10-01
Content-Type: application/json

{ "token": "collaudo",
  "commessa": "MAR",                       // solo il codice, vedi Cantieri
  "fase": "FinituraAlloggi",               // codice della fase senza spazi;
                                           //   per SNU e BRU è il lotto: "Lotto2".
                                           //   I livelli dell'archivio (piano, unità,
                                           //   prospetto) NON sono qui: sono solo
                                           //   nel modulo Foto
  "operatore": "Paolo Sanzarello",
  "idClient": "fe7e5c81-…",                // GUID dell'invio: chiave della deduplica
  "idDispositivo": "9b2c7f10-…",           // GUID dell'installazione: titolare della sequenza
  "progressivo": 137,                      // intero: sequenza di quel dispositivo
  "idBolla": "4c1a8e02-…",                 // GUID della bolla: uguale per ogni sua pagina
  "pagina": 2,                             // intero, da 1
  "pagine": 3,                             // intero: pagine che compongono la bolla
  "dataInvio": "2026-09-01T17:27:53+02:00",
  "versioneApp": "0.36.0",                 // versione che sta girando sul telefono
  "nomeFile": "BollaMAR20260901172753PaoloSanzarello.jpg",   // IGNORATO dal backend
  "contenutoBase64": "…" }

Risposta attesa: 202 Accepted senza corpo — è la conferma che fa uscire la foto dalla coda.
```

**Dalla 0.46.0 il modulo Foto aggiunge `correggeIdClient`**: `null` su un invio normale, l'`idClient` della foto sbagliata su una correzione. La raccolta deve avere la colonna `CorreggeIdClient` e il flow deve mapparla; finché non c'è, il campo non arriva in raccolta (da verificare sul flow vero che un campo in più non lo faccia rifiutare: lo schema del trigger non è nel repo) e l'archiviatore tratta la correzione come una foto nuova (comportamento della 0.45.0, nessun danno). Il contratto delle bolle non cambia.

**`api-version=2024-10-01` è obbligatoria**: l'URL mostrato dal designer di Power Automate riporta `api-version=1` e viene rifiutato con 400. L'app corregge da sola il parametro al salvataggio delle impostazioni, lasciando intatta la firma `sig=`.

## Configurazione dell'endpoint (mai nel repo)

L'URL contiene una firma di accesso: il repo è pubblico, quindi l'URL non vi entra mai. Due strade:

- **Sul telefono e sull'app pubblicata** — modulo Bolle → *Impostazioni del modulo Bolle*: si incollano endpoint e token, che restano in `localStorage` di quel dispositivo. È il modo previsto per le squadre.
- **In sviluppo locale** — copia `core/configurazione.esempio.js` in `core/configurazione.js` (escluso da git tramite `.gitignore`), inserisci i tuoi valori e apri l'app **una volta** su `http://127.0.0.1:8123/?config=locale`: i valori vengono copiati nelle impostazioni del dispositivo, poi bastano quelle. Senza quel parametro il file non viene mai richiesto, quindi l'app pubblicata non lo cerca e non genera errori.

## Cantieri

L'elenco è in `core/cantieri.js` — nella shell, perché è di tutti i moduli — e **non è modificabile dal dispositivo**: un codice commessa errato arriverebbe al magazzino come commessa inesistente. A video l'etichetta estesa, nel payload solo il codice.

**Otto commesse**, in ordine alfabetico di codice: sette dal 16/09/2026 (erano tre) e **TN1 dalla 0.39.0**:

| Codice nel payload | Etichetta a video |
|---|---|
| `BRU` | BRU - urbanizzazioni via Bardonecchia |
| `MAR` | MAR - Caselle Torinese |
| `MNG` | MNG - via Monginevro 181 |
| `MRS` | MRS - via Marsigli 11-13-15 |
| `SNU` | SNU - urbanizzazioni Settimo Torinese |
| `SNZ2.1` | SNZ2.1 - via Eva Mameli Calvino 7 |
| `SNZ2.2` | SNZ2.2 - Settimo Torinese |
| `TN1` | TN1 - San Maurizio Canavese |

**L'ordine del menù non dipende dall'ordine nel file:** lo impone un `sort()` sul codice al caricamento, così chi aggiunge una commessa la scrive dove capita e il menù resta in ordine. Il codice nel payload non cambia forma — è il lato ricevente a derivarne la cartella con una regola, non con una tabella, quindi una commessa nuova non richiede nient'altro nel contratto.

**Il cantiere non si ricorda e non si preseleziona** (dalla 0.38.0, decisione di Francesco del 06/10/2026), né nelle bolle né nelle foto. All'apertura del modulo e dopo ogni Invia il menù parte da `— scegli il cantiere —`, e Invia resta spento finché non lo si sceglie. Fino alla 0.37.9 l'ultimo cantiere usato si ricordava sul telefono (`ultimoCantiere` nelle bolle, `ultimaCommessa` nelle foto) e si riproponeva — e con un cantiere in memoria il menù non aveva nemmeno il segnaposto. Il cantiere è il dato più pesante della bolla, il magazzino lo prende per certo, e nella stessa sessione si mandano bolle di cantieri diversi: uno rimasto dall'invio prima porterebbe la bolla sulla commessa sbagliata senza che nessuno se ne accorga. Il giro delle bolle passa da tre a quattro tocchi: uno in più **per invio**, non per bolla. Non c'è un caso «a voce unica»: l'elenco è lo stesso per tutti gli operatori e i due moduli, e ha otto voci dalla 0.39.0. Le chiavi vecchie restano salvate sui telefoni che le avevano, e non le legge nessuno. Un elemento già in coda parte col cantiere che aveva.

**La fase non si ricorda e non si preseleziona** (dalla 0.37.9, decisione di Francesco del 06/10/2026), né nelle bolle né nelle foto. Il 05/10 sono partite 38 bolle di fila con la stessa fase, sbagliata: dopo Invia la pagina non si ricarica, il menù restava com'era e la bolla dopo partiva con la fase di quella prima — in più l'app la ricordava sul telefono e la riproponeva all'apertura, e la portava con sé al cambio di commessa. Ora la fase si sceglie **a ogni invio**: dopo Invia, all'apertura del modulo e al cambio di commessa il menù torna allo stato di partenza — «— nessuna fase —» nelle bolle, dove è facoltativa e il vuoto è un'informazione; «— scegli la fase —» nelle foto, dove è obbligatoria e Invia resta spento. Con la fase ripartono anche i livelli: il piano di un invio non diventa il piano di quello dopo. **Una scelta vale per un invio**, anche se l'invio porta più foto (scelta multipla dalla galleria, o una serie di scatti): è la decisione. Dalla 0.38.0 riparte anche il cantiere (sopra). Una fase scelta **prima** del cantiere si conserva quando lo si sceglie — lo completa, non lo cambia, e perderla in silenzio farebbe partire la bolla senza fase; da un cantiere a un altro, invece, la fase riparte.

## CORS: risolto il 03/09/2026

L'app gira in un browser, quindi ogni invio con `Content-Type: application/json` è preceduto da una richiesta **preflight `OPTIONS`**: perché l'app riceva la conferma, il flow deve rispondere al preflight e includere l'header `Access-Control-Allow-Origin`. Le tre azioni *Response* del flow lo portano, e da quel momento il verde dell'app significa **salvata** e non più soltanto **accettata** (senza Response esplicite Power Automate risponde `202` all'arrivo della richiesta, prima di eseguire il flow).

Verificato in laboratorio con endpoint finto, prima di toccare il flow reale: endpoint che risponde al preflight → 3 foto scattate, 3 inviate, 3 atterrate, 0 errori; endpoint che **non** risponde → 0 atterrate e **nessuna perdita**, le foto restano in coda in stato *Errore* con il messaggio «Invio bloccato: nessuna risposta dall'endpoint (rete assente o CORS)» e ripartono col retry appena il flow risponde correttamente. Poi verificato sul flow reale dal telefono: con token errato l'app riceve `401` e la foto **non** risulta inviata.

Dettaglio delle azioni e degli esiti: `docs/AppBolleFlowRicezione….md`.

## Sviluppo locale

```
python3 -m http.server 8123
# http://127.0.0.1:8123
```

A ogni modifica dei file dell'app vanno incrementate **due** costanti, insieme: `VERSIONE` in `sw.js` e `VERSIONE_CODICE` in `core/versione.js` (e va aggiornata la lista `RISORSE` in `sw.js` se si aggiungono file), altrimenti i dispositivi restano sulla cache vecchia.

**Perché la gerarchia visiva è un collaudo e non un'opinione.** Il pulsante più grande a video è quello che si preme: se non è l'azione principale, l'app sta dicendo una cosa e intendendone un'altra. `collaudi/13-gerarchia.js` lo misura in tutti e due i moduli — azione principale a **64 px**, azioni di contorno entro **54**, etichetta su una riga sola, nessun pulsante pieno di colore fuori dalla barra, corpo del testo più grande — e misura anche che l'avviso di *cosa manca per inviare* stia **dentro la barra**, a pochi pixel dal pulsante spento, e che l'avviso di aggiornamento non copra i comandi.

**E lo misura anche su uno schermo da 320 px**, non solo su quello di chi prova. Lì «Usa la fotocamera del telefono» in una riga non ci sta: con l'interlinea normale quel pulsante arriverebbe a 66 px, **più alto dei 64 dell'azione principale** — di nuovo il difetto di partenza, su un telefono che nessuno in ufficio ha in mano. L'interlinea stretta lo tiene a 57. È il motivo per cui le azioni di contorno non si possono alzare oltre i 52 px: non il gusto, il punto in cui l'etichetta va a capo.

**Perché due e non una.** `VERSIONE` dice cosa è *installato*, `VERSIONE_CODICE` cosa sta *girando*. Non sono la stessa cosa: il service worker fa `skipWaiting()`, quindi appena un pacchetto nuovo è sceso diventa attivo e cancella la cache vecchia, ma **la pagina già aperta continua a eseguire i moduli che aveva caricato** — il browser non li ricarica da solo. Finché non si ricarica, l'app sta eseguendo il codice vecchio con installato quello nuovo. Prima l'app leggeva la versione dal nome della cache e in quella finestra dichiarava la versione nuova: diceva di avere una correzione che non stava eseguendo, e stampava quel numero nella colonna `VersioneApp` della raccolta — falsando proprio il dato che serve a sapere con quale versione è stata mandata una foto. Ora le due si confrontano: quando non coincidono compare la barra **«Versione aggiornata pronta»** e Informazioni mostra sia quella in uso sia quella pronta. Se ci si dimentica di allineare le costanti, l'avviso resta acceso — rumoroso, ma non silenzioso.

Il precache non usa `cache.addAll`, che passa dalla cache HTTP del browser: ogni risorsa si chiede con `cache: 'reload'` e con la versione in coda all'indirizzo, così una versione nuova non può riempire la propria cache con i file della precedente. E a richiesta servita si guarda **solo** nella cache della propria versione, non in tutte, per non mettere in esecuzione un misto di due.

## Richieste aperte (raccolte il 14/09/2026, dopo il collaudo sul campo)

Quattro richieste di Francesco, emerse dall'uso in cantiere della 0.29.x. Si affrontano **una alla volta**, nell'ordine in cui sono state date; qui stanno perché non si perdano fra una sessione e l'altra. Nessuna è decisa: ogni punto porta le domande da chiudere prima di scrivere codice.

1. ~~**Obiettivo grandangolare nella fotocamera in-app.**~~ **Fatta nella 0.30.0.** Deciso da Francesco: scelta **automatica**, nessun pulsante, nessuna configurazione per modello di telefono — chi arriva con un telefono nuovo non deve dire niente. Come funziona: sezione *La fotocamera dentro l'app*. Resta da fare **la verifica sul telefono vero**: inquadratura in-app uguale a quella di sistema a 1×; se no, la riga *Fotocamera in-app* di Informazioni dice cosa il telefono ha dichiarato.
2. ~~**Disposizione dei comandi nella fotocamera in-app.**~~ **Fatta nella 0.30.0.** Deciso da Francesco: *Fine* a sinistra dello scatto, scatto al centro, **niente a destra**.
3. ~~**Fase di lavoro nel modulo Foto.**~~ **Fatta nella 0.31.0, in entrambi i moduli** (deciso da Francesco il 14/09, con l'elenco delle fasi: 26 dopo che ha tolto `CMC 128`). Deciso da Francesco: facoltativa nelle bolle e sull'avanzamento, **obbligatoria sulle foto da archiviare** (0.33.0), che sul server si smistano nella cartella della fase; ultima scelta preselezionata; campo `fase` nei due contratti e **colonna `Fase` da aggiungere** in entrambe le raccolte (Cowork). Resta da verificare `Impianto SEFCC` (in rosso nell'elenco originale).
4. ~~**Scatti in serie nel modulo Bolle.**~~ **Fatta nella 0.31.0** con la **barra fissa in basso** (Fotografa + Invia sempre visibili). Resta **proposto, non fatto**: il pulsante «Prossima bolla» dentro la fotocamera, che chiuderebbe e manderebbe la bolla corrente senza uscire — un tocco per bolla invece di tre, ma con invio implicito, senza vedere anteprima e avviso di leggibilità. Da decidere dopo aver provato la barra in cantiere.

## Decisioni del 18/09/2026, fatte nella 0.36.0

Sei punti dati da Francesco. Tutti fatti; le prime tre cambiano il contratto e **richiedono il lato ricevente prima della pubblicazione**.

1. **Il lotto al posto della fase** per le urbanizzazioni (`SNU`, `BRU`): viaggia nel campo `fase` col suo codice, selettore condiviso coi due moduli.
2. **`piano`, `unita`, `prospetto`** nel payload **del modulo Foto**, comparsa guidata dall'anagrafica fase per fase: obbligatorio, derivato, o assente. `null` dove non si applica, mai stringa vuota. **Nelle bolle no** (deciso il 18/09 alle 16:05, quando si è visto che `BolleInArrivo` non ha quelle colonne): un campo che arriva e viene scartato in silenzio è peggio di un campo che non parte.
3. **I due filtri su `Interrato`**: solo i piani sotto quota, e una commessa senza interrati non vede la fase. *(Tolti il 26/10/2026 con la 0.40.0: `Interrato` non è più una fase e l'interrato si legge dal piano. Resta qui perché è la storia della decisione.)*
4. **«Rimanda» su ogni elemento inviato**, nei suoi due casi distinti (sezione sopra).
5. **Le copie ridotte senza data di scatto si fermano** prima dell'invio, con la via d'uscita scritta.
6. **`scattoStimato` = `NO` per gli scatti dell'app.** Era **già così** per la fotocamera interna dalla 0.29.0, e il collaudo `10-ora-scatto.js` lo dimostrava; il caso che restava scoperto era la **fotocamera del telefono aperta dall'app** su una foto senza EXIF, che dichiarava `SI` pur essendo stata scattata un istante prima. Ora l'app distingue **da dove arriva il file**: quella strada dichiara `NO`, e `SI` resta alle copie di galleria senza data e ai video.

## Decisione del 29/09/2026: via la categoria (0.37.0)

La distinzione Avanzamento / Archivio è stata tolta: tutto quello che si manda dall'app va in archivio, e per le urgenze si usa WhatsApp. Cosa ne consegue:

- nel modulo Foto **non si sceglie più il tipo di foto**, e sparisce la compressione a 2500 px;
- la **fase diventa obbligatoria su ogni invio** del modulo Foto;
- il **campo `tipo` resta nel contratto**, sempre `ARCHIVIO`;
- **il modulo Bolle non è stato toccato**: è una catena separata;
- lato ricevente **non c'è niente da fare**. Due cose da sapere e basta: la vista `Avanzamento` in raccolta non riceverà più niente di nuovo, e il filtro `Tipo = ARCHIVIO` dello script archiviatore va lasciato dov'è — è la protezione contro gli elementi vecchi, ed è il motivo per cui il campo continua a viaggiare.

## Fuori perimetro (in capo a Francesco)

Sul flow e sulla raccolta: colonne `Progressivo`, `IdDispositivo`, `IdBolla`, `Pagina` e `Pagine` con le loro mappature, e la colonna della data (`DataScatto`) di tipo testo (dettaglio in `docs/AppBolleFlowRicezione….md`).

Per la 0.36.0: `Piano`, `Unita` e `Prospetto` **esistono in `FotoCantiere`** dal 18/09/2026 ore 16:05, mappate nel flow e verificate con un invio vero. Resta aperto lo **smistamento del venerdì** (specifica Foto, §6): finché non è riscritto, i livelli arrivano in raccolta e nessuno li usa. Il rilascio si fa **presidiato**, guardando in raccolta la prima foto di ognuna delle quattro famiglie — piano, unità, prospetto, nessun livello — perché l'invio di prova fatto con la 0.35.0 ha dimostrato che il ramo regge, non che la mappatura agganci quando i campi ci sono. Deciso e chiuso: token riservato al posto di `collaudo`, autori da elenco chiuso (dal 14/09/2026, prima a campo libero), deduplica lato flow lasciata come controllo inerte. Rinviato: hosting di produzione, compressione adattiva su rete lenta, OCR, login M365, notifiche push, moduli futuri.
