# Changelog

## 0.4.0 (in preparazione)

- Testi di default in inglese in tutti i componenti (form, finestre, toast, paginatore, log, doppia chiave, impostazioni) e nel catalogo. **Cambia il comportamento**: un progetto che contava sui default italiani deve passare i suoi testi.
- Token `FMC_FORM_TEXTS` (tipo `FmcFormTexts`, default `FMC_FORM_TEXTS_EN`) per i testi propri dei campi; gli input dei singoli campi restano e, se passati, vincono sul token.
- Input `tooltip` su tutti i campi: pallino «?» accanto all'etichetta (fuori dal `<label>`, area di 44 px) con il fumetto sopra il campo, testo legato con `aria-describedby`; si apre con puntatore, focus e tocco, si chiude con Esc, resta aperto con il puntatore sopra (WCAG 1.4.13). Componente `fmc-field-tip`, testo nuovo `moreInfo`, stili in `form.css`.
- Errori precisi decisi dal campo, a campo toccato: obbligatorio (testi diversi per select, casella, gruppo di caselle e file), email, lunghezza minima e massima, minimo e massimo, valore scritto a metà (numero, data, ora: chiave `incomplete`, controllata dal campo anche all'uscita) e data fuori da `min` e `max` (`minDate`, `maxDate`). L'errore passato con `error` vince sempre; le chiavi del progetto e quelle sconosciute non mostrano niente. Funzioni `fmcErrorMessage` e `formatIsoDate`, testi nuovi in `FmcFormTexts`. **Cambia il comportamento**: un campo con un validatore noto e senza `error` ora mostra un messaggio.

## 0.3.0 (2026-12-11)

- Punto di ingresso `@fmc/ui/files`: `downloadBlob(blob, fileName)`, scaricamento di un file ricevuto dall'API o creato nel browser con il link nella pagina mentre si clicca (Firefox non scarica da un link staccato) e l'indirizzo del Blob liberato dopo 40 secondi (`DOWNLOAD_BLOB_REVOKE_MS`, come FileSaver.js). `fmc-mfa-backup-codes` la usa per il file `.txt` dei codici di riserva, al posto della sua copia.

## 0.2.1 (2026-12-10)

- `@fmc/ui/mfa`: il codice dell'app parte da solo alla sesta cifra, nel secondo passo e nella prima configurazione; un invio mentre il precedente è in corso si ignora. Codici di riserva anche come file `.txt` (testi nuovi `backupDownload`, `backupFileName`).

## 0.2.0 (2026-12-10)

- Punto di ingresso `@fmc/ui/form` con i primi campi per i form reattivi: `fmc-text-field` (testo, email, telefono), `fmc-textarea-field`, `fmc-number-field`, `fmc-date-field` (data e data-ora), `fmc-select-field`, `fmc-checkbox-field`. Etichetta sopra, asterisco con `aria-required`, aiuto ed errore collegati con `aria-describedby`, stati disabilitato e sola lettura. La casella accetta un'etichetta con markup (`labelTemplate`), per i consensi con un link.
- Altri campi: `fmc-password-field` (pulsante mostra/nascondi con `aria-pressed`), `fmc-time-field`, `fmc-checkbox-group-field` (scelta multipla a caselle, con gruppi apribili e «seleziona tutti»), `fmc-file-field` (anteprima per le immagini, nome e dimensione per gli altri file, limite di peso `maxSize` con errore sul campo, `accept`). Funzione `formatFileSize`. I testi dei campi sono input con il default in italiano, da tradurre nel progetto.
- Input `allowEmpty` della select (default `true`): con `false` niente voce vuota, per le scelte che hanno sempre un valore.
- Input `labelHidden` sui campi con l'etichetta sopra (non casella e gruppo di caselle): etichetta solo per i lettori di schermo (campi nelle righe di una tabella).
- Foglio `@fmc/ui/styles/form.css` con l'aspetto dei campi dai token `--brand-field-*`, in `@layer components` e a specificità zero.
- Punto di ingresso `@fmc/ui/dashboard`: `fmc-chart` (barre, linee, torta e ciambella su Chart.js caricato con `import()` solo nel browser, colori dai token `--brand-chart-*`, tabella nascosta per gli screen reader) e `fmc-stat-card` (numero riassuntivo su `card` di DaisyUI), con il foglio `@fmc/ui/styles/dashboard.css`. La legenda compare con più serie e in torta e ciambella; l'input `legend` la forza.
- Punto di ingresso `@fmc/ui/log`: `fmc-log-detail` (dettaglio di una riga del log di fmc-django, con azione su `badge` di DaisyUI, modifiche e istantanea), `hasFmcLogDetail`, `FMC_LOG_SEVERITY` e il foglio `@fmc/ui/styles/log.css`.
- Punto di ingresso `@fmc/ui/dialog`, su `<dialog>` nativo con `showModal()` e l'aspetto di `modal` di DaisyUI (niente PrimeNG): `fmc-dialog` (finestra di conferma o di dettaglio: Esc, X e clic fuori chiudono, `closable` falso la blocca mentre è occupata, focus su `fmcDialogInitialFocus` o sul primo campo e ritorno a chi l'ha aperta, riapertura se il browser la chiude da sé, `inline` per il catalogo statico), `fmc-drawer` (pannello sul lato sinistro) e `fmc-form-dialog` (finestra per i form: il clic fuori non la chiude, Esc, X e «Annulla» con `requestClose('cancel-button')` chiedono conferma solo se ci sono modifiche). Le regole di chiusura stanno in `decideClose` e `CloseGuard`, provate senza DOM.
- Punto di ingresso `@fmc/ui/feedback`: `FmcToastService` (`add` con la stessa forma di `MessageService` di PrimeNG: `severity`, `summary`, `detail`, `life`; `remove`, `clear`) e `fmc-toast`, da mettere una volta nel layout, con i colori dai token di stato `--brand-*-bg`, `-text`, `-border`, la regione annunciata sempre presente (`role="alert"` per gli errori), la scadenza ferma con il mouse o il focus sopra (`pause`, `resume`) e `inline` per il catalogo.
- Punto di ingresso `@fmc/ui/paginator`: `fmc-paginator` (resoconto, prima, precedente, pagine vicine, successiva, ultima e righe per pagina; `pageChange` con pagina e righe, che riparte dalla prima se cambiano le righe; testi da tradurre con i segnaposto `{page}`, `{pages}`, `{total}`) e le funzioni `pageCount` e `pageWindow`.
- Punto di ingresso `@fmc/ui/http`: token `FMC_API_BASE` (prefisso delle API dei componenti che chiamano il backend, vuoto per gli indirizzi relativi; es. `/it` per i progetti con la lingua nel percorso delle API) e funzione `fmcApiUrl`.
- Punto di ingresso `@fmc/ui/mfa`, sulle API della doppia chiave di fmc-django (`api/auth/mfa/`): `fmc-mfa-verify` (secondo passo del login con il ticket: passkey, codice dell'app o codice di riserva), `fmc-mfa-setup` (attivazione dell'app con QR e chiave da scrivere a mano, o di una passkey; con il ticket è la prima configurazione obbligatoria del login), `fmc-mfa-manage` (metodi dell'utente collegato, aggiunta, rimozione con conferma, codici di riserva nuovi), `fmc-mfa-backup-codes` (codici mostrati una volta), il servizio `FmcMfaApi` e `isFmcMfaLoginStep`. Passkey con le funzioni WebAuthn del browser (token `FMC_WEBAUTHN`), QR in SVG con `qrcode` caricato con `import()` solo quando serve (token `FMC_QR_SVG`). Testi da tradurre con l'input `texts`.
- Punto di ingresso `@fmc/ui/settings`: `fmc-app-settings`, la pagina delle Impostazioni dello staff su `api/manage/system/settings/` (posta in uscita e destinatari delle notifiche): salva solo i campi cambiati, la password non si rilegge mai e vuota resta quella salvata, errori sotto il campo. Testi da tradurre con l'input `texts`.
- Punto di ingresso `@fmc/ui/testing`: `stubNativeDialog()`, da chiamare nel setup dei test, aggiunge a jsdom solo `showModal()` e `close()`.
- Punto di ingresso `@fmc/ui/catalog`: `fmc-catalog`, pagina con ogni componente in ogni stato (S11), da montare in un'app di sola build del progetto e da prerenderizzare in `design/preview/`; slot `[fmcCatalogSite]` per i componenti del sito pubblico.
- `@angular/forms` fra le `peerDependencies`; `chart.js` e `qrcode` fra quelle facoltative. Nessuna dipendenza da PrimeNG: i componenti stanno su DaisyUI, che il progetto carica con il suo tema, e su elementi nativi.

## 0.1.0 (2026-12-03)

- Prima versione di prova: struttura della libreria, punto di ingresso `@fmc/ui/format` con `formatDuration`, CI con le app di prova Angular 21 e 22, rilascio.
