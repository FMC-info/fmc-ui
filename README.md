# fmc-ui

Libreria Angular `@fmc/ui` con le parti comuni dei progetti FMC-info (regole K03-K09 di fmc-standards; elenco delle parti nella scheda **Pacchetti UI** del foglio). Pubblica: dentro solo codice generico, mai dati dei clienti, segreti o indirizzi.

## Installazione in un progetto

Dalla release, a versione fissata (K04), in `package.json`:

```
"@fmc/ui": "https://github.com/FMC-info/fmc-ui/releases/download/v0.9.0/fmc-ui-0.9.0.tgz"
```

L'hash lo scrive npm in `package-lock.json`. Una release pubblicata non si sostituisce mai: una correzione è una versione nuova.

In sviluppo, dalla cartella accanto al progetto (K08): `npm run watch` qui e `"@fmc/ui": "file:../fmc-ui/dist/fmc/ui"` nel progetto. Prima del commit il progetto torna all'indirizzo della release.

Si importa dai punti di ingresso separati, mai dal principale: `import { formatDuration } from '@fmc/ui/format';`.

Durate `HH:MM` (D48, `@fmc/ui/format`): `formatDuration(minuti)` → `01:30` (ore a due cifre, anche oltre 99, `-03:00` se negativa, `''` se non è un numero), `formatHours(ore)` → `01:45` da ore decimali, `parseDuration(testo)` → minuti da `HH:MM`, `HH:MM:SS` o `D HH:MM:SS` (`null` se non valido).

Importi (U36, `@fmc/ui/format`): `fmcParseAmount(testo, { locale, decimals })` e `fmcFormatAmount(valore, { locale, decimals })`, pure; `decimals` è 2 di default. Le regole di lettura sono nella sezione «Importi».

## Testi (`@fmc/ui/texts`)

Il pacchetto non usa `$localize`. Ogni testo di un componente (visibile, `aria-label`, segnaposto, messaggio) viene da un **token tipizzato** con il default in inglese; nessun testo è scritto fisso in un componente (due test del pacchetto lo controllano). Il progetto li fornisce **tutti, in un file solo**, a livello dell'applicazione, dove li vedono anche le finestre aperte da un servizio:

```ts
// core/ui/fmc-texts.ts
import { FMC_DIALOG_TEXTS, FMC_PAGINATOR_TEXTS, type FmcDialogTexts } from '@fmc/ui/texts';

const DIALOG_TEXTS: FmcDialogTexts = { close: 'Chiudi', cancel: 'Annulla' /* … tutte */ };
export const FMC_TEXT_PROVIDERS: Provider[] = [
  { provide: FMC_DIALOG_TEXTS, useValue: DIALOG_TEXTS },
  // lo stesso oggetto dei testi della pagina di gestione
  { provide: FMC_PAGINATOR_TEXTS, useValue: CRUD_TEXTS.paginator },
];

// app.config.ts
export const appConfig: ApplicationConfig = { providers: [...FMC_TEXT_PROVIDERS] };
```

`@fmc/ui/texts` contiene **solo** token, tipi e default e importa solo `@angular/core`: in `app.config.ts` non porta nel pacchetto iniziale il codice dei componenti. Gli altri punti di ingresso riesportano i loro token (lo stesso oggetto): gli import di prima continuano a valere. Un testo passato dalla pagina come input vince sempre sul token. I tipi sono completi: un testo nuovo è un errore di compilazione finché il progetto non lo fornisce. In un progetto multilingua i testi si scrivono con `$localize`.

| Token                                                            | Componenti                                                                                                      |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `FMC_DIALOG_TEXTS`                                               | `fmc-dialog`, `fmc-confirm-dialog`, `fmc-form-dialog`, `fmc-drawer`, `fmc-unsaved-changes-dialog` (dalla 0.7.0) |
| `FMC_PAGINATOR_TEXTS`                                            | `fmc-paginator` fuori dalla pagina di gestione (dalla 0.7.0)                                                    |
| `FMC_TOAST_TEXTS`                                                | la X di `fmc-toast` (dalla 0.7.0) e di `fmc-message`                                                            |
| `FMC_RECORD_TEXTS`                                               | `fmc-record-stamp`: «Created by … on …» e «Updated by … on …»                                                   |
| `FMC_LOG_TEXTS`                                                  | `fmc-log-detail` (dalla 0.7.0) e `fmc-logs-page` (dalla 0.8.0)                                                  |
| `FMC_MFA_TEXTS_TOKEN`                                            | doppia chiave (dalla 0.7.0; `FMC_MFA_TEXTS` resta l'oggetto di default)                                         |
| `FMC_APP_SETTINGS_TEXTS_TOKEN`                                   | impostazioni (dalla 0.7.0); il suo `saving` lo annuncia anche il form dai metadati (dalla 0.8.0)                |
| `FMC_USERS_TEXTS`, `FMC_AUTH_TEXTS`                              | utenti e password provvisoria, cambio obbligato e campo di accesso (dalla 0.7.0)                                |
| `FMC_AUTH_PAGES_TEXTS`                                           | le pagine di `@fmc/ui/auth-pages` e i titoli delle loro rotte (dalla 0.9.0); solo chi le usa                    |
| `FMC_PROFILE_TEXTS`                                              | la pagina di `@fmc/ui/profile` (dalla 0.9.0); solo chi la usa                                                   |
| `FMC_FORM_TEXTS`, `FMC_SEARCH_FIELD_TEXTS`                       | campi dei form, campi con ricerca                                                                               |
| `FMC_TABLE_TEXTS`, `FMC_CRUD_TEXTS`, `FMC_META_FORM_TEXTS`       | tabella, pagina di gestione (con il suo paginatore e le sue finestre), form dai metadati                        |
| `FMC_OPENING_HOURS_TEXTS`, `FMC_REORDER_TEXTS`, `FMC_CROP_TEXTS` | orari, riordino, ritaglio                                                                                       |
| `FMC_PERIOD_TEXTS`                                               | `fmc-period-picker`, con la griglia degli anni (dalla 0.8.3)                                                    |
| `FMC_COPY_TEXTS`                                                 | `fmc-copy-value` (dalla 0.8.5)                                                                                  |

### Chiavi nuove della 0.9.0

Chi fornisce l'oggetto intero di un token le aggiunge, o la compilazione si ferma (i default in inglese sono nel CHANGELOG):

- `FMC_AUTH_TEXTS`: `ruleUnchecked`, `uncheckedNote`.
- `FMC_LOG_TEXTS`: `redacted`.
- `FMC_META_FORM_TEXTS`: `rowMoved`.
- `FMC_MFA_TEXTS_TOKEN`: `methodOff`, `removeAppNamed`, `ownPasswordLabel`, `ownPasswordRequired`, `addMessage`, `continueLabel`, `continueTip`, `newCodesMessage`, `discardTip`, `codesNotShown`, `codesNotMade`, `removeFailed`, `removeUnknown`.
- `FMC_APP_SETTINGS_TEXTS_TOKEN`: `checkFields`.
- `FMC_TOAST_TEXTS`: `failedAfterClear`.

Token nuovi, solo per chi usa le pagine (se mancano la compilazione **non** si ferma e la pagina scrive in inglese):

- `FMC_AUTH_PAGES_TEXTS`: `loginTitle`, `recoveryTitle`, `forcedChangeTitle`, `passwordLabel`, `loginSubmit`, `loginSubmitting`, `forgotPassword`, `recoverPassword`, `passwordChanged`, `usernameRequired`, `emailRequired`, `passwordRequired`, `recoverySubmit`, `recoverySubmitting`, `backToLogin`, `checkFields`, `throttled`, `genericError`, `networkError`, `serverError`, `signOutFailed`, `loading`, `loginFieldFailed`, `retry`, `retryTip`, `legalIntro`, `legalAnd`, `privacyPolicy`, `cookiePolicy`, `resetTitle`, `resetIntro`, `resetNewLabel`, `resetConfirmLabel`, `resetNewRequired`, `resetConfirmRequired`, `resetMismatch`, `resetSubmit`, `resetSubmitting`, `resetInvalidLink`, `resetInvalidHint`, `resetAskAgain`, `loginSubmitTip`, `recoverySubmitTip`, `resetSubmitTip`.
- `FMC_PROFILE_TEXTS`: `title`, `subtitle`, `subtitleTwoStep`, `dataTitle`, `dataHelpUsername`, `dataHelpEmail`, `changeTitle`, `currentPasswordLabel`, `newPasswordLabel`, `confirmPasswordLabel`, `changeHint`, `changeSubmit`, `changeSubmitTip`, `saving`, `currentRequired`, `newRequired`, `confirmRequired`, `mismatch`, `checkFields`, `throttled`, `genericError`, `networkError`, `serverError`, `changed`, `notChanged`.

## Suggerimenti e pannelli flottanti (`@fmc/ui/tooltip`)

Base comune di suggerimenti, tendine e calendari (U41). Importa solo `@angular/core` e `@angular/common`, quindi ogni punto di ingresso può usarla. Nessun testo proprio: il testo lo passa chi la usa.

```ts
import { FmcFloatingPanel, FmcTip } from '@fmc/ui/tooltip';
```

Foglio da importare nel CSS globale, dopo i token (non serve nessun `@source`):

```css
@import '@fmc/ui/styles/tooltip.css';
```

**Suggerimento di un pulsante** (`fmcTip`):

```html
<button type="button" class="btn btn-primary" fmcTip="Salva le modifiche e chiude la scheda">
  Salva
</button>
```

- Fumetto scuro sopra il pulsante (sotto se sopra non c'è posto), con la freccia, lo stesso del «?» dei campi. Col mouse compare dopo 400 ms (`FMC_TIP_OPEN_MS`), con il focus da tastiera subito.
- **Con il tocco** (dalla 0.9.0) compare solo dove il tocco non fa altro: un controllo spento (`disabled` o `aria-disabled="true"`) o un elemento che non è un controllo (un testo tagliato, un segno). Si chiude toccando fuori, con un secondo tocco, scorrendo o con Esc. **Su pulsanti e link attivi non compare mai**: il tocco li aziona, e testo o `aria-label` devono bastare da soli. Non compare neanche dentro un pulsante, un link o una riga di tabella che si apre (salvo su un elemento `data-fmc-no-toggle` e nelle celle delle azioni e della selezione, `.fmc-table-actions` e `.fmc-table-select`, che non aprono la riga).
- **Un pulsante spento, perché il motivo si legga anche al tocco**: il `btn` di DaisyUI spento non riceve il puntatore, quindi il testo sta su un contenitore con `fmcTipSilent`, e il motivo è collegato al pulsante per i lettori di schermo:

  ```html
  <span class="inline-flex cursor-not-allowed" fmcTip="Non c'è niente da inviare." fmcTipSilent>
    <button type="button" class="btn" disabled aria-describedby="why">Invia</button>
  </span>
  <span class="sr-only" id="why">Non c'è niente da inviare.</span>
  ```

  Con `aria-disabled="true"` al posto di `disabled` il pulsante resta nel Tab e ha anche il suo `[fmcTip]` con lo stesso motivo (come le frecce del selettore del periodo).

- Si chiude con un clic, uscendo col focus, o 150 ms (`FMC_TIP_CLOSE_MS`) dopo che il puntatore esce; resta aperto con il puntatore sul fumetto (WCAG 1.4.13). Uno solo aperto alla volta.
- **Esc chiude il suggerimento e prosegue**: dentro una finestra lo stesso Esc chiude anche la finestra (U05). Il fumetto del «?» dei campi e gli elenchi invece fermano Esc.
- Per i lettori di schermo il testo sta sempre in `aria-description` sul pulsante (non se è identico all'`aria-label`); il fumetto visivo è nascosto a loro. Testo `null` o vuoto: nessun effetto.
- Il fumetto si crea solo quando si apre, dentro il `<dialog>` aperto attorno al pulsante o in `body`: una tabella con molti pulsanti non ha un nodo per ognuno.
- Un pulsante `disabled` non riceve il puntatore: il motivo lo dice il contenitore (UI65). Vale anche per un `btn` di DaisyUI con `aria-disabled` (da tastiera il suggerimento funziona, col mouse no): il contenitore ha un `fmcTip` con il motivo e `fmcTipSilent` (dalla 0.8.4: solo il fumetto, senza `aria-description`).
- `fmcTipPlacement="below"` lo apre sotto (sopra se sotto non c'è posto): per i pulsanti di una finestra di domanda, che hanno sopra il testo da leggere.

**Ogni pulsante del pacchetto ha il suggerimento** (U41): una frase che dice cosa fa, mai il nome ripetuto, dai testi del suo componente (chiavi `…Tip`). Non lo hanno gli elementi che sono campi (la select, l'interruttore degli orari, le schede), i pallini «?», che aprono il loro fumetto, e i pulsanti spenti con il motivo (UI65): lì il fumetto è il motivo, mai due insieme. I pulsanti in più che il sito scrive nei suoi modelli prendono `fmcTip` dal sito.

Perciò il foglio `tooltip.css` serve **a ogni componente con pulsanti**. `form.css` e `table.css` lo importano già; chi non importa nessuno dei due lo importa da sé (senza, il fumetto esce senza stile).

**Azioni configurate dal sito**: il pacchetto non inventa la frase di ciò che non conosce.

| Dove                                      | Campo                                        | Senza                                                                              |
| ----------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------- |
| `FmcCrudConfig`                           | `newTip`                                     | la frase generica di `FMC_CRUD_TEXTS.newTip`                                       |
| `rowActions[]` (tabella e gestione)       | `tip`: testo, o funzione della riga          | **nessun fumetto**, e in sviluppo un `console.warn` una volta per azione           |
| `confirm` di un'azione di riga (gestione) | `confirmTip`                                 | la frase generica di conferma                                                      |
| `fmc-confirm-dialog`                      | `confirmTip`, `cancelTip`, `closeTip`        | le frasi generiche di `FMC_DIALOG_TEXTS`                                           |
| `fmc-form-dialog`                         | `discardTip`, `keepTip`, `closeTip`          | come sopra                                                                         |
| `fmc-dialog`, `fmc-drawer`                | `closeTip`                                   | come sopra                                                                         |
| `fmc-meta-form`                           | `submitTip` (accanto a `submitLabel`)        | `saveTip`; con un `submitLabel` del sito, `submitTip` dei testi (promette l'invio) |
| `fmc-password-field`                      | `showTip`, `hideTip`                         | le frasi di `FMC_FORM_TEXTS`                                                       |
| `fmc-paginator`                           | `firstTip` … `lastTip`, `pageTip`, `gotoTip` | le frasi di `FMC_PAGINATOR_TEXTS`                                                  |
| `fmc-toast`, `fmc-message`                | `closeTip`                                   | la frase di `FMC_TOAST_TEXTS`                                                      |

**Il colore segue il ruolo** (U41), uguale in tutte le pagine:

| Ruolo      | Classe        | Pulsanti                                                                                              |
| ---------- | ------------- | ----------------------------------------------------------------------------------------------------- |
| principale | `btn-primary` | salva, conferma, nuovo (anche «Aggiungi passkey»)                                                     |
| secondario | `btn-outline` | annulla, indietro, chiudi, e le alternative di pari peso (riprova, «Reset», copia e scarica i codici) |
| pericolo   | `btn-error`   | elimina e conferma di eliminazione, chiudi o lascia senza salvare                                     |
| testo      | `btn-ghost`   | azioni minori, icone di riga e di finestra                                                            |

I pulsanti senza `btn` (calendario, orari, paginatore, riordino, ritaglio, file) seguono gli stessi ruoli con le classi del loro foglio.

**Riquadro visibile (U09).** `tooltip.css` porta con sé `buttons.css`: a riposo `btn-ghost` e `btn-outline` hanno un fondo tenue (da `--brand-text`) e `btn-ghost` anche il bordo (`--brand-border`), pure con la sola icona. Passaggio del puntatore, focus, pressione e pulsante spento restano quelli di DaisyUI (le regole stanno in `@layer utilities`, sotto-layer `daisyui.l1.l2`, a specificità zero: una utility o un `@utility` del sito vince).

**Barra dei pulsanti**: `fmc-form-actions` in una pagina, `fmcDialogActions` in una finestra. È la stessa barra, in fondo, sempre in vista mentre il contenuto scorre (`position: sticky`), con un solo spazio fra i pulsanti e una sola misura (quella di `btn-sm`, 44 px sul tocco, qualunque classe di misura abbia il pulsante). L'ordine è quello del DOM, quindi anche del Tab: eliminazione per prima, a sinistra, con `fmc-action-delete`; poi a destra annulla, le altre azioni e **salva sempre ultimo**. Le pagine di accesso, recupero e reimpostazione password non la usano: il loro pulsante resta a tutta larghezza.

```html
<div class="fmc-form-actions">
  <button type="button" class="btn btn-outline btn-error fmc-action-delete">Elimina</button>
  <button type="button" class="btn btn-outline">Annulla</button>
  <button type="submit" class="btn btn-primary">Salva</button>
</div>
```

La barra resta in vista finché lo è il suo genitore: va messa come figlia diretta del form (o del contenitore alto quanto il contenuto), non in un `div` tutto suo. Variabili facoltative: `--fmc-actions-bg` (fondo, di default `--brand-bg`; nelle finestre il colore del riquadro) e `--fmc-actions-bottom` (distanza dal fondo, per un sito con qualcosa di fisso in basso).

**Pannello flottante** (`fmcFloatingPanel`), per tendine, elenchi e calendari: si mette sull'elemento del pannello, creato con `@if` quando è aperto. Aprirlo e chiuderlo (Esc, clic fuori, focus) resta a chi lo usa.

```html
<div class="relative">
  <button #anchor type="button" (click)="open.set(!open())">Scegli</button>
  @if (open()) {
  <div fmcFloatingPanel class="fmc-floating" [anchor]="anchor">…</div>
  }
</div>
```

| Input        | Valori                 | Default   | Cosa fa                                                                                     |
| ------------ | ---------------------- | --------- | ------------------------------------------------------------------------------------------- |
| `anchor`     | `HTMLElement`          | richiesto | l'elemento a cui il pannello sta accanto                                                    |
| `align`      | `start`, `end`         | `start`   | bordo sinistro o destro allineato a quello dell'ancora (solo da sinistra a destra)          |
| `matchWidth` | `none`, `min`, `exact` | `min`     | `min`: largo almeno quanto l'ancora, fino al bordo della finestra; `exact`: quanto l'ancora |
| `placement`  | `below`, `above`       | `below`   | preferenza: si gira se non ci sta e dall'altra parte c'è più posto                          |
| `gap`        | numero (px)            | `4`       | distanza dall'ancora                                                                        |

- Usa l'API Popover nativa (`popover="manual"`), quindi sta nel top layer: sopra le finestre modali e mai tagliato da `overflow`. Resta nel DOM dove lo si scrive: dentro un `<dialog>` modale non è inerte.
- Resta a 8 px dai bordi dell'area visibile (anche con la tastiera del telefono aperta, `visualViewport`) e segue scorrimento e ridimensionamenti. Lo spazio che c'è sta in `--fmc-floating-max-height` e `--fmc-floating-max-width`, e oltre il contenuto scorre dentro il pannello. Un limite più stretto si scrive `min(18rem, var(--fmc-floating-max-height))`.
- `fmc-floating` dà l'aspetto del riquadro (fondo, bordo, ombra) dai token dei campi, o da `--brand-bg`, `--brand-text`, `--brand-border` e `--brand-dark` dove mancano.
- Dove `showPopover` manca il pannello è in posizione assoluta sotto l'ancora (classe `fmc-floating-fallback`): pannello e ancora devono stare nello stesso genitore con `position: relative`.
- La logica di posizione è la funzione pura `fmcFloatingPosition` (con `fmcFloatingWidth`), provata senza DOM.

Nei test (jsdom non ha l'API Popover): `stubPopover()` di `@fmc/ui/testing` nel file di setup, accanto a `stubNativeDialog()`.

## Campi dei form (`@fmc/ui/form`)

Un componente per tipo di campo, per i form reattivi (`formControlName`). L'errore lo sceglie il campo dai validatori del suo controllo, a campo toccato (anche con `markAllAsTouched()` all'invio):

```html
<fmc-text-field
  formControlName="email"
  type="email"
  label="Email"
  required
  [error]="serverErrors().email"
/>
```

Errori:

- Chiavi che il pacchetto conosce, in quest'ordine: `incomplete` (numero, data o ora scritti a metà: lo controlla il campo da sé), `required` (testo diverso per select, casella, gruppo di caselle e file), `email`, `minlength`, `maxlength`, `min`, `max`, `minDate` e `maxDate` (data fuori da `min` e `max` del campo: lo controlla il campo da sé). Limiti scritti nella lingua della pagina (`LOCALE_ID`; un mese come mese e anno; per un importo come importo, `1.000,00`). Il campo data ha in più `shortYear`, `noSuchDate` e `noSuchTime`, e il campo importo `tooManyDecimals` e `tooManyDigits`, che vengono prima di tutte; l'intervallo ha `dateRange`.
- L'errore passato con `error` (es. quello del server sul campo) vince sempre. È un testo o un elenco di testi (`FmcFieldError`: `string | readonly string[] | null`): con più messaggi il campo li mostra tutti, in elenco, e il controllo li riceve con `aria-describedby`. Stringhe ed elenchi vuoti valgono «nessun errore».
- **Annuncio**: il messaggio dato con `error` è un `role="alert"`, letto dal lettore di schermo quando compare; quelli che il campo trova da sé mentre si scrive no. `[announceError]="false"` spegne l'annuncio (per un campo dentro un altro, che ne ripete il messaggio). Il riquadro è `fmc-field-messages` (`div.fmc-field-error`, prima un `p`), usabile nei campi propri; `FmcFieldFrame` lo annuncia con `[announce]="true"`.
- Le chiavi proprie del progetto (es. i requisiti della password) restano al progetto, che le mostra con `error` o vicino al campo; una chiave sconosciuta non mostra niente, mai un messaggio generico.
- Aiuto ed errore restano visibili insieme, tutti e due in `aria-describedby`.
- Funzioni `fmcErrorMessage` (scelta del messaggio, senza DOM) e `formatIsoDate`; i limiti `minDate` e `maxDate` sono scritti come li scrive il campo (anno di quattro cifre, con l'ora se il limite ce l'ha). `fmc-date-field` e `fmc-date-range-field` ricontrollano il valore quando cambiano `min`, `max` o `years`.

Da sapere:

- `tooltip` mette accanto all'etichetta un pallino «?» (cerchio di 18 px in un'area cliccabile di 44 px) con il testo in un fumetto scuro sopra il campo. Il pallino sta fuori dal `<label>`, il testo è legato al campo con `aria-describedby` (letto anche a fumetto chiuso) e il pallino si chiama «More information about {label}» (`moreInfo` di `FMC_FORM_TEXTS`). Si apre con il puntatore, con il focus da tastiera e con il tocco; si chiude con Esc (che allora non chiude la finestra intorno), uscendo o con un secondo tocco; resta aperto con il puntatore sopra il fumetto (WCAG 1.4.13). Token facoltativi `--brand-field-tip-bg` e `--brand-field-tip-text`. Il fumetto sta sempre nel DOM; all'apertura si sposta dentro l'area visibile (schermo o contenitore che scorre, quindi anche in un `<dialog>`), si restringe se serve e si apre sotto il pallino se sopra non c'è posto; un testo lungo va a capo e un indirizzo senza spazi si spezza. Si chiude anche con un tocco fuori.
- **Aiuto (`help`)**: fino a 40 caratteri (`FMC_FIELD_HELP_MAX_LENGTH`, senza spazi ai lati, contati sul testo già tradotto) sta sotto il campo; più lungo, il campo mostra solo il pallino «?» con il testo nel fumetto, nello stesso pallino del `tooltip` (i due testi uno sotto l'altro, uno solo se uguali). La scelta è del componente e si ricalcola se il testo cambia. `aria-describedby` cita sempre il testo, sotto il campo o nel fumetto (mai due volte). Vale per tutti i campi, `fmc-checkbox-group-field` e `fmc-opening-hours-field` compresi; con `labelHidden` il pallino sta sopra il controllo. La regola la applicano i campi (`helpBelow()` e `tipText()` di `FmcFieldBase`, da usare nei campi propri): `FmcFieldFrame` da sola mostra `help` e `tooltip` come li riceve. Il `fieldset` di gruppi e orari prende il nome dal solo testo dell'etichetta (`aria-labelledby`), non dal pallino. Restano sotto il campo errori, contatori e i testi propri di `fmc-file-field`.
- `fmc-file-field limitText`: limiti di peso e formati («Massimo 5 MB»), sempre sotto il pulsante e in `aria-describedby`, qualunque lunghezza. Non vanno uniti all'aiuto: unito a un testo lungo finirebbe nel fumetto.
- `required` mette asterisco e `aria-required`; la validazione resta del form. Una casella da spuntare per forza (consenso) vuole `Validators.requiredTrue`; se il suo testo ha un link, lo si passa come `ng-template` in `labelTemplate` (`label` resta, in testo semplice).
- `labelHidden` nasconde l'etichetta alla vista e la lascia ai lettori di schermo: per i campi nelle righe di una tabella, dove il titolo sta in colonna. `label` resta obbligatoria. Vale per i campi con l'etichetta sopra; casella e gruppo di caselle non lo hanno.
- `fmc-select-field`: la select del pacchetto, con voci a capo e mai tagliate. Vedi «Select» qui sotto.
- Disabilitato solo dal form (`control.disable()`), non con un attributo.
- `fmc-date-field withTime` accetta e restituisce `YYYY-MM-DDTHH:mm` (senza secondi né fuso): un valore con il fuso va convertito prima. Con un fuso esplicito (`…Z`, `+02:00`) il campo resta **vuoto**, come il campo nativo, per non mostrare l'ora di un altro fuso come locale; il valore del form non cambia finché non lo si riscrive, i limiti non si controllano e in sviluppo un avviso lo dice.
- `fmc-date-field mode`: `date` (default, vedi «Data» qui sotto), `year-month` (valore `YYYY-MM`, vedi «Mese e anno»), `year` (numero) e `month` (da 1 a 12). `year` e `month` sono la select del pacchetto (vedi «Select»), con la stessa etichetta, gli stessi id ed errori del campo data: i mesi nella lingua della pagina (`LOCALE_ID`) con `Intl` e l'iniziale maiuscola; gli anni da `min` e `max` (anche `"2020"` o una data intera), altrimenti quest'anno −10…+10 (o `years`), dal più recente, con in più un anno già salvato che sta fuori. Funzioni `monthNames` e `yearRange`.
- La select in sola lettura si mostra disabilitata, con `aria-readonly`.
- `fmc-file-field` si vede come un pulsante tenue («Choose image», «Change file»… da `FMC_FORM_TEXTS`), che è una seconda etichetta del campo nativo: il campo resta nella pagina, fuori dalla vista ma raggiungibile da tastiera (Spazio o Invio aprono la scelta). Non accetta più un file trascinato sopra. Sotto il pulsante: nome e peso del file scelto (in `aria-describedby`) e, per ogni immagine scelta, l'anteprima, o il testo `previewUnavailable` se il browser non sa disegnarla (es. HEIC). Con `image`, prima della scelta, l'anteprima di `currentUrl`.
- `fmc-file-field` ha come valore il `File` scelto (o `null`): un file di un tipo che non rispetta `accept` (estensioni, tipi MIME, famiglie come `image/*`; funzione `fileMatchesAccept`) o oltre `maxSize` (byte) non entra nel form, mostra subito il suo errore (`fileWrongType` con `{types}`, `fileTooLarge` con `{max}`, o gli input `wrongTypeMessage` e `tooLargeMessage`) e lascia il controllo non valido (`fileType`, `fileTooLarge`) finché non se ne sceglie un altro. La finestra del browser filtra già con `accept`, ma «Tutti i file» la salta. Con `currentUrl` mostra il file già salvato e `required` non vale più. Limiti e formati li legge il progetto dai metadati del backend. Con `aspectRatio` (e `cropMaxSize`, default 1024) l'immagine scelta passa dalla finestra di ritaglio di `@fmc/ui/crop`, se il progetto la registra: vedi la sezione «Ritaglio delle immagini».
- `fmc-file-field clearable`: con un file salvato (`currentUrl`) compare «Remove»; premuto, il valore del controllo diventa `''` (= da togliere al salvataggio), l'anteprima sparisce, un testo lo dice e il pulsante diventa «Cancel», che rimette `null` (= invariato). Un file scelto dopo «Remove» vince; senza file salvato, con un file appena scelto, disabilitato o in sola lettura non c'è pulsante. Se `currentUrl` si svuota con la rimozione pendente, il valore torna `null` senza segnare il form come modificato. Il valore è quindi `File | '' | null`. Testi: `removeFile`, `undoRemoveFile`, `removeFileLabel`, `undoRemoveFileLabel` (`{label}`), `fileWillBeRemoved`, `fileRemovalCancelled`.
- `fmc-field-group` (`label`): `fieldset` con `legend` e il contenuto proiettato in un riquadro leggero (token `--brand-field-border`, `--brand-field-text`, `--brand-field-radius`). Non è flex né grid: la griglia dei campi (anche una sottogriglia) resta al contenuto, e `min-width: 0` evita che un contenuto largo allarghi la pagina.
- I testi propri dei campi (mostra/nascondi password, «seleziona tutti», file troppo grande, errori) hanno il default in inglese (`FMC_FORM_TEXTS_EN`). Il progetto li traduce una volta sola fornendo il token `FMC_FORM_TEXTS` con un oggetto `FmcFormTexts` completo: un testo nuovo del pacchetto diventa un errore di compilazione finché il progetto non lo traduce. Gli input dei singoli campi (`showLabel`, `hideLabel`, `emptyLabel`, `selectAllLabel`, `deselectAllLabel`, `tooLargeMessage`) restano e, se passati, vincono sul token.

```ts
providers: [{ provide: FMC_FORM_TEXTS, useValue: FORM_TEXTS_IT }],
```

### Suggerimenti di testo

```html
<fmc-text-field label="Mansione" formControlName="job" [suggestions]="jobNames()" />
```

`suggestions` è un elenco di testi che il browser propone mentre si scrive (`<datalist>` collegato con `list`, id `<fieldId>-suggestions`): il valore resta il testo scritto, anche se non è fra le proposte. L'evento `input` del campo nativo arriva sull'elemento `fmc-text-field`. Senza elenco, o con un elenco vuoto, il campo è quello di sempre.

### Select

`fmc-select-field` non è la `<select>` del browser, che non manda a capo le voci, ma il modello ARIA «select-only combobox», uguale su telefono e computer.

```html
<fmc-select-field
  label="Servizio"
  formControlName="service"
  [options]="services"
  [defaultValue]="1"
/>
```

- **Valore**: quello dell'opzione (`FmcOption`: `value`, `label`, `disabled`), col suo tipo. La voce vuota emette `null`. Senza `defaultValue` è «Select…» in cima (`selectPlaceholder`, o l'input `emptyLabel`). Con `defaultValue` l'opzione di default va in cima e la voce in cima sparisce; se il campo non è `required`, in fondo c'è «—» (`clearOption`) per svuotarlo. Il valore iniziale lo dà il form (di solito il default). `allowEmpty="false"` toglie ogni voce vuota quando un valore c'è sempre. Un valore che non è fra le opzioni lascia il campo vuoto; si aggiorna quando le opzioni arrivano. Aprire l'elenco non lo cambia: nessuna voce è attiva, Tab, Invio e Spazio chiudono senza scegliere, la freccia giù parte dalla prima voce e la freccia su dall'ultima.
- **Elenco**: pannello flottante, mai tagliato da finestre o contenitori che scorrono, largo almeno quanto il campo e fino a 40rem (mai oltre i bordi della finestra), voci a capo e alte almeno 44 px, spunta sulla voce scelta. Nel campo chiuso un valore lungo finisce con i puntini (solo lì). Si chiude con un clic fuori, uscendo col focus, se il campo si disabilita, va in sola lettura o si scorre fuori vista.
- **Tastiera** (ARIA APG): a elenco chiuso giù, su, Invio e Spazio lo aprono, Home e Fine lo aprono sulla prima e sull'ultima voce. A elenco aperto frecce, Home, Fine, PagSu e PagGiù (di 10); Invio, Spazio e Alt+su scelgono; Tab sceglie e passa oltre; Esc chiude senza cambiare e **non chiude la finestra** intorno. Le lettere cercano la voce (più lettere entro 500 ms, la stessa lettera ripetuta passa alla successiva, senza accenti né maiuscole), anche a elenco chiuso. Le voci disabilitate si saltano.
- **Nel DOM** non c'è più `<select>`: un `button role="combobox"` con classi `fmc-input fmc-select-button` (l'id è `fieldId`, il nome è l'etichetta, il valore letto è il suo testo) e, solo ad elenco aperto, un `ul role="listbox"` di `li role="option"` (`aria-selected` = voce scelta). Con `name` c'è un `input type="hidden"` con il valore. Un CSS o un test del progetto che cerca `select` va cambiato: nei test `chooseOption` di `@fmc/ui/testing`.
- **CSS**: classi `fmc-select*` in `form.css`, che importa da sé `tooltip.css`.

### Importi

`fmc-amount-field` (U36) è un campo di testo con la tastiera dei decimali (`inputmode="decimal"`), allineato a destra con cifre tabulari.

```html
<fmc-amount-field label="Compenso" formControlName="fee" suffix="€" [min]="0" />
```

- **Input** propri: `decimals` (default 2), `suffix` (un'unità corta, `€`, `%` o `h`, fino a 4 caratteri perché `0.000,00` resti intero nella colonna `fmc-col-amount`), `min` e `max` (errori `min` e `max`, col limite scritto come importo).
- **Nel DOM** il campo è un `label.input.fmc-amount` (schema di DaisyUI 5) con dentro `input.fmc-input.fmc-amount-input` e, a destra, `span.label.fmc-amount-suffix` con l'unità (id `<fieldId>-suffix`), che fa parte del nome del campo («Importo €»): con un'unità l'`input` ha `aria-labelledby` sull'etichetta del campo (id `<fieldId>-label`) e sull'unità. L'aspetto è tutto di `form.css` (in `@layer utilities`), con o senza le classi `input` e `label` di DaisyUI generate: non serve nessun `@source`. Bordo, fuoco, errore, sola lettura e disabilitato sono del riquadro `.fmc-amount`, non dell'`input`.
- **Valore** `number` o `null`. In scrittura accetta anche la stringa decimale di DRF (`"1234.50"`), che resta nel controllo finché l'utente non cambia il numero. Riscrivere lo stesso numero non segna modifiche. `0` è un valore.
- **Testo**: mentre si scrive non cambia; uscendo si vede `1.234,50`, e rientrando resta così e si modifica. `reset()` pulisce anche un testo non valido. Con `name` c'è un `input type="hidden"` con il numero col punto.
- **Testo scritto** (dalla 0.8.4): `typedText()`, signal di sola lettura con ciò che è nel campo, anche quando non è un importo (`<fmc-amount-field #price />` e `price.typedText()`, o `inject(FmcAmountField)` in una direttiva sul campo). È già aggiornato quando partono `ngModelChange` e `valueChanges`.
- **Errori del testo**: `incomplete` (non è un numero, testo `incompleteNumber`), `tooManyDecimals` (`{max}` sono i decimali) e `tooManyDigits` (più di 15 cifre, quante ne tiene un `number`). I decimali in più non si arrotondano mai: anche un valore scritto dal form con più decimali (`14.884`) si vede intero, con l'errore. Il rumore di una somma in virgola mobile (`0.1 + 0.2`) non conta.
- **Vuoto o illeggibile**: il valore è `null` in tutti e due i casi. Un campo vuoto non ha errori (salvo `required`); un testo che non dà un valore ha, accanto all'errore che dice perché, `unreadable: true`: `control.hasError('unreadable')`. Passando da vuoto a illeggibile e ritorno il form lo sa (`valueChanges`, `ngModelChange`, controllo `dirty`), anche se il valore non cambia. Un form che riscrive il `null` mentre si digita o all'uscita dal campo non cancella il testo; un valore diverso da `null` riscritto lì (per esempio `0`) lo sostituisce. Anche con `updateOn: 'blur'` il valore digitato arriva al controllo. **Limite con `updateOn: 'submit'`**: all'uscita il controllo ha ancora il valore di prima; un `valueChanges` che lo riscrive con `setValue` rimette quello, e quello digitato si perde. Un numero scritto dal form con troppi decimali resta il suo valore e non è `unreadable`.

Lettura in italiano (`it`); nelle lingue col punto decimale vale lo stesso con `.` e `,` scambiati (`1,234` in `en` è 1234). Separatori e gruppi vengono da `Intl`.

| Scritto                                | Valore        | Perché                                                   |
| -------------------------------------- | ------------- | -------------------------------------------------------- |
| `1234,5`, `1.234,5`, `1.234,50`        | 1234.5        | virgola decimale, punto delle migliaia facoltativo       |
| `1.234`                                | 1234          | un punto seguito da tre cifre separa le migliaia         |
| `1234.5`, `1234.50`                    | 1234.5        | un solo punto, non seguito da tre cifre, è decimale      |
| `1.234.567`                            | 1234567       |                                                          |
| `,5` / `12,`                           | 0.5 / 12      |                                                          |
| `€ 1 234,5`, `1.234,5 €`, `-€ 5`, `−5` | 1234.5, −5    | spazi (anche unificatori), `€` e segno meno sono ammessi |
| `1,000`, `1,234`, `1234.5678`          | troppi decim. | con 2 decimali                                           |
| `1.23.4`, `12,34,5`, `1234.567`, `12a` | non valido    | separatori fuori posto o lettere                         |

`fmcFormatAmount` scrive sempre `decimals` decimali (arrotondando, come `Intl`: è una vista) e separa le migliaia anche con quattro cifre (`1.234,50`, pure in `it` e `es`), lo stesso formato delle colonne `money` della tabella. Accetta un `number` o la stringa di DRF; per ciò che non è un numero dà `''`; ciò che ha troppe cifre lo restituisce com'è (la stringa, o `String(valore)` da 10¹⁵ in su), senza inventarne.

### Data

`fmc-date-field` (U31) è un campo di testo nel formato della lingua (`LOCALE_ID`), con dentro a destra il pulsante del calendario; con `withTime` il testo ha anche l'ora.

```html
<fmc-date-field label="Scadenza" formControlName="due" min="2026-01-01" />
```

- **Valore**: invariato, `YYYY-MM-DD` o `null`. C'è solo quando il testo è una data; altrimenti è `null` con l'errore `incomplete`, `shortYear` (anno a due cifre: rifiutato, il secolo non si indovina; testo `shortYearDate`) o `noSuchDate` (31/02; testo `noSuchDate`). Un valore con l'ora (`2026-03-05T10:30`) mostra la data e resta com'è finché l'utente non lo tocca.
- **Scrittura**: `it` → `gg/mm/aaaa`, `en-US` → `mm/dd/yyyy`, `de` → `dd.mm.yyyy`. Si accettano `/ . -` o spazi, una o due cifre per giorno e mese (`1/2/2026` è l'1 febbraio in `it`, il 2 gennaio in `en-US`), otto cifre attaccate (`05032026`) e una data ISO incollata; una con il fuso (`2026-03-05T23:30Z`) è rifiutata con `incomplete`, anche nel campo mese e anno, perché il giorno scritto può non essere quello locale. All'uscita un testo valido si riscrive (`01/02/2026`), uno sbagliato resta. Il segnaposto viene dai testi `dayPlaceholder`, `monthPlaceholder` e `yearPlaceholder`; `placeholder`, se passato, vince; `autocomplete` di default è `off`.
- **Calendario** (ARIA APG «Date Picker Dialog»), caricato con `@defer` alla prima apertura: un mese, sei righe, settimana secondo la lingua (lunedì in italiano), mese e anno avanti e indietro, «Today» e «Clear» in fondo. Si apre dal pulsante, o con giù (anche Alt+giù) dal campo. Frecce (giorno e settimana), Home e Fine (inizio e fine settimana), PagSu e PagGiù (mese), con Maiusc l'anno; Invio e Spazio scelgono, chiudono e riportano il focus da dove si era aperto; Tab resta nel pannello; Esc chiude senza scegliere e **non chiude la finestra** intorno. Si chiude anche con un clic fuori. I giorni fuori da `min` e `max` sono spenti e il focus non ci va.
- Il passaggio del focus al calendario non segna il campo come toccato: conta l'uscita da tutto il campo. `reset()` pulisce anche un testo scritto a metà.
- In sola lettura e disabilitato non c'è il pulsante.
- **«Oggi»** è il giorno locale del browser. Un sito dà il suo (es. il giorno della sede, D07) con `FMC_TODAY`, una funzione letta a ogni apertura:

```ts
// app.config.ts: da `@fmc/ui/texts` il token non porta i campi nel pacchetto iniziale
import { FMC_TODAY } from '@fmc/ui/texts'; // anche `@fmc/ui/form`, lo stesso token

providers: [{ provide: FMC_TODAY, useValue: () => office.today() /* 'YYYY-MM-DD' */ }],
```

- **Nel DOM** non ci sono `input type="date"` né `datetime-local`: un `input type="text"` con classi `fmc-input fmc-date-input` (l'id è `fieldId`), un `button.fmc-date-button` e, con `name`, un `input type="hidden"` con il valore ISO (l'invio nativo di un form resta in ISO). A pannello aperto, `[role="dialog"].fmc-calendar` con una `table[role="grid"]`, giorni `td[data-date]`, mesi `td[data-month]`. Un CSS o un test del progetto che cerca `input[type=date]` o `datetime-local` va cambiato: nei test `setDateField`. Vale anche per i campi `date` e `datetime` di `fmc-meta-form` e dei filtri di `fmc-crud-page`.
- **CSS**: classi `fmc-date*`, `fmc-calendar*`, `fmc-months*`, `fmc-time-spinners` e `fmc-spin*` in `form.css`; celle e pulsanti di 44 px. Il calendario è largo 326 px e alto 387; dove non ci sta (con l'ora è più alto) il pannello scorre, dal lato con più spazio e senza coprire il campo. Con l'ora, su schermi alti almeno 40rem, ore, minuti e pulsanti restano insieme in fondo e scorrono solo i giorni (`.fmc-calendar-end`).
- **Peso**: calendario, mesi e ore sono in file a parte, caricati alla prima apertura di un pannello.

**Con l'ora** (`withTime`):

- **Testo** `gg/mm/aaaa hh:mm` (nell'ordine della lingua), 24 ore in ogni lingua: ore di una o due cifre, minuti di due, separati da `:` o `.`; anche dodici cifre attaccate (`050320261430`) e una data e ora ISO incollata (secondi scartati). Un ISO incollato **con il fuso** (`…Z`, `+02:00`) è rifiutato con l'errore `incomplete` (testo `incompleteDate`) e valore `null`: la sua ora non è quella locale, e il testo resta da correggere.
- **L'ora non si inventa mai**: un giorno senza ora lascia il valore a `null` con l'errore `incomplete` (testo `missingTime`); `25:00` dà `noSuchTime`. Niente mezzanotte di ripiego.
- **Pannello**: sotto il calendario due campi «spinbutton» (ARIA APG), ore e minuti, scrivibili, con pulsanti su e giù di 44 px (frecce, Home, Fine; i pulsanti non sono soste del Tab). I minuti vanno di 5 in 5 (da 07 a 10 o a 05), ogni altro valore si scrive. Scelto il giorno il pannello resta aperto e il fuoco va alle ore; dare l'ora mette i minuti a 00; cambiare giorno conserva l'ora; «Today» mette il giorno e lascia l'ora; «Done» chiude.
- `min` e `max` con o senza ora: un limite di sola data vale per tutto il giorno.

### Mese e anno

`<fmc-date-field mode="year-month" />` (U35) è un campo solo: testo `mm/aaaa` (ordine e separatore della lingua), pulsante a destra e pannello con la griglia dei dodici mesi e le frecce dell'anno.

- **Valore** `YYYY-MM` o `null`. Si leggono anche `3/2026`, `032026` e `2026-03`; l'anno a due cifre è rifiutato (`shortYear`).
- **Anni**: da due anni prima a due dopo quest'anno (`FMC_TODAY`), o quelli dell'input `years` (`{ before: 1, after: 5 }`, tipo `FmcYearSpan`). `min` e `max` (`2026-03`, una data, o il solo anno) vincono su `years`. Un mese fuori intervallo scritto a mano dà `minDate` o `maxDate`.
- **Un valore già salvato** fuori intervallo resta scritto e valido finché non si cambia; le frecce dell'anno arrivano fino a lui.
- **Tastiera** della griglia: frecce (mese e riga), Home e Fine (riga), PagSu e PagGiù (anno), Invio e Spazio scelgono, Esc come nel calendario. In fondo «This month» e «Clear».

### Intervallo di date

```html
<fmc-date-range-field label="Periodo" formControlName="period" [withTime]="false" />
```

- **Valore** `FmcDateRange`: `{ from, to }` in ISO come `fmc-date-field`, `null` se i due estremi sono vuoti.
- Un gruppo con il nome di `label` e due campi data («From» e «To», o `fromLabel` e `toLabel`), affiancati e a capo dove non ci stanno, ognuno con il suo calendario. `withTime`, `min` e `max` valgono per tutti e due.
- **Errori del controllo**: `required` (un messaggio solo per i due estremi, `requiredRange`) e `dateRange` (il «dal» dopo l'«al») li dice il gruppo; `from` e `to` tengono gli errori di un estremo (testo a metà, ora mancante, fuori da `min` e `max`), detti sotto quell'estremo.
- Un intervallo aperto da un lato è valido, salvo `required`. Nel calendario di «al» i giorni prima di «dal» restano scegliibili (spenti bloccherebbero chi sposta il periodo partendo dalla fine): lo dice l'errore.
- Nel DOM gli input hanno id `<fieldId>-from` e `<fieldId>-to`; con `name`, i campi nascosti sono `<name>-from` e `<name>-to`.

### Campi con ricerca

Combobox ARIA: frecce per scorrere, **Invio sceglie senza inviare il form**, **Esc chiude l'elenco** e dentro una finestra non la chiude; il secondo Esc è della finestra.

- `fmc-autocomplete-field`: chiave esterna con ricerca al posto della tendina (UI63). `[options]` come la select (`FmcOption`), `[maxRows]` (default 10). Filtra in locale senza accenti né maiuscole; il valore è quello dell'opzione, col suo tipo. Scrivere non cambia il valore: si sceglie con clic o Invio, o uscendo con un testo identico a un'opzione. Un altro testo all'uscita dà l'errore `autocompleteNoMatch` e il valore non cambia; svuotare il testo mette il valore a `null`. **Opzioni dal server**: `(typedChange)` dà il testo a ogni tasto (anche vuoto; l'attesa fra i tasti e l'annullo della richiesta precedente sono della pagina, A18), `[loading]` mostra e annuncia `loading` di `FMC_SEARCH_FIELD_TEXTS` finché le opzioni non arrivano. Opzioni nuove a elenco aperto rimettono l'evidenza sulla prima, e Invio la sceglie. Con `serverFiltered` le opzioni si mostrano come arrivano, senza filtro locale (serve quando il server cerca anche in campi che l'etichetta non ha); `maxRows` vale sempre. Senza, l'etichetta di un'opzione deve contenere ciò che si è scritto. **`loading` si accende già in `typedChange`, non all'avvio della richiesta**: se no, nell'attesa fra i tasti e la richiesta il campo non sa di aspettare. Con `serverFiltered`, dopo un tasto nessuna riga del testo di prima è evidenziata finché non arriva un elenco nuovo (un array nuovo, anche con le stesse voci). Con `loading` e nessuna riga, o con `loading` e `serverFiltered`, Invio non fa niente (né errore né invio del form); un campo lasciato nell'attesa dà l'errore, che sparisce se arriva l'opzione scritta per intero, che viene scelta. Una risposta che non ha più l'opzione del valore lascia nel campo la sua etichetta.
- `fmc-address-field`: campo «via» con suggerimenti di indirizzo (UI62, I07). Non dipende da `HttpClient`: `[suggest]` è una funzione del progetto, `(q) => Observable<FmcAddressSuggestion[]>`, che chiama l'endpoint dove gira `suggest()` di fmc-django. `(picked)` emette il suggerimento scelto (`label`, `street`, `street_number`, `city`, `postal_code`, `province_name`); il valore del controllo resta il testo scritto e lo cambia chi ospita il campo, riempiendo gli altri campi. Si cerca da 3 caratteri, 250 ms dopo l'ultimo tasto, annullando la richiesta precedente. Se il servizio non risponde, sotto il campo compare un avviso e il campo resta scrivibile.

```html
<fmc-address-field
  label="Via"
  formControlName="street"
  [suggest]="suggest"
  (picked)="fill($event)"
/>
<fmc-autocomplete-field
  label="Amministratore"
  formControlName="administrator"
  [options]="administrators()"
/>
```

I testi dei due campi stanno in un token a parte, `FMC_SEARCH_FIELD_TEXTS` (`noResults`, `loading`, `unavailable`, `noMatch`, `resultsAvailable`, `moreResults`). Stile: classi `fmc-combobox*` in `form.css`, righe da 44 px. L'elenco è un pannello flottante largo quanto il campo, mai tagliato da finestre o contenitori che scorrono.

L'aspetto sta in un foglio da importare nel CSS globale del progetto, dopo i token:

```css
@import '@fmc/ui/styles/form.css';
```

Token che il progetto deve definire: `--brand-field-text`, `--brand-field-bg`, `--brand-field-border`, `--brand-field-placeholder`, `--brand-field-radius`, `--brand-field-focus`, `--brand-field-ring`, `--brand-field-error`, `--brand-field-disabled-bg`, `--brand-field-readonly-border` e, per il fumetto del tooltip, `--brand-dark`. Facoltativo `--brand-field-required`: il colore dell'asterisco dei campi obbligatori, che di default è quello del testo (il rosso resta all'errore). Le icone dell'errore sono di Bootstrap Icons, che il progetto importa già (C06).

I campi non usano i componenti di DaisyUI: il loro aspetto viene tutto da `form.css`. Un progetto può quindi spegnere `checkbox`, `select` e `textarea` di DaisyUI (fmcinfo lo fa: i nomi dei tipi di campo nel template del form generato facevano generare a Tailwind il CSS di quei componenti). **Finché un progetto li tiene spenti, i campi di `@fmc/ui/form` non devono usare le classi `checkbox`, `select` e `textarea` di DaisyUI**: resterebbero senza stile.

### Campo in errore

Un campo che mostra un errore ha la classe `fmc-field-invalid` sulla sua cornice (`fmc-field-frame`; l'host per gruppo di caselle e orari di apertura, che contano anche gli errori dei giorni). `form.css` ne fa un bordo di 2 px senza spostare il layout (pulsante della password e del file compresi; la casella ha un contorno) e l'etichetta nel colore `--brand-field-error`; l'asterisco resta del suo colore e l'anello del focus resta visibile. Le pagine non lo ridisegnano; un controllo scritto a mano prende il bordo con `class="fmc-input"` e `aria-invalid="true"`.

### Griglia a 12 colonne

Con `form.css`, anche senza il form dei metadati:

| Classe           | Cosa fa                                                                                                                                  |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `fmc-grid`       | 12 colonne; sotto i 40rem di larghezza della griglia (non dello schermo) una colonna sola                                                |
| `fmc-col`        | occupa `--fmc-span` colonne (1-12, default 6); figlia di `fmc-grid`                                                                      |
| `fmc-col-amount` | con `fmc-col`, per un importo: almeno 3 colonne sotto i 60rem della griglia, almeno 2 da 60rem in su, così `0.000,00` si vede per intero |
| `fmc-col-check`  | con `fmc-col`, per una casella accanto a dei campi: allineata ai controlli. Solo se non è a riga piena                                   |
| `fmc-col-action` | con `fmc-col`, per il pulsante di una riga (elimina): 1 colonna, centrato sulla riga dei controlli, 44 px sul tocco                      |

```html
<div class="fmc-grid">
  <fmc-text-field class="fmc-col" style="--fmc-span: 5" label="Voce" formControlName="item" />
  <div class="fmc-col fmc-col-amount" style="--fmc-span: 3">
    <fmc-amount-field label="Importo" suffix="€" formControlName="amount" />
  </div>
  <div class="fmc-col fmc-col-check" style="--fmc-span: 4">
    <fmc-checkbox-field label="Rinnovo automatico" formControlName="renews" />
  </div>
</div>
```

Le righe ripetute di una scheda (voci, contatti, avvisi) usano una `fmc-grid` per riga con le stesse colonne: restano allineate ai campi sopra. La griglia è un container: in una riga flex o in un contenitore che si stringe sul contenuto le serve una larghezza propria (prende il 100 % di quella che trova).

## Form dai metadati (`@fmc/ui/meta-form`)

Il form generato dai metadati `OPTIONS` di DRF (U04): segue il modello Django e non si riscrive nel frontend. Etichette, obbligatorietà, scelte, limiti, segnaposto e tooltip vengono dal backend (metadati di fmc-django); ogni campo è un componente di `@fmc/ui/form`. Nessuna peer nuova.

```html
<fmc-meta-form
  path="clients/"
  [recordId]="id"
  [record]="record"
  [cells]="cells"
  [dependencies]="dependencies"
  [groupNotes]="notes"
  (saved)="reload()"
  (cancelled)="close()"
  (dirtyChange)="dirty.set($event)"
>
  <ng-template fmcFormSection="place" let-form>…contenuto proprio…</ng-template>
  <ng-template fmcConflicts let-conflicts="conflicts">…elenco…</ng-template>
</fmc-meta-form>
```

- **Dati.** `path` (e `recordId` in modifica) carica `OPTIONS` e salva con `FmcCrudApi` (POST in creazione, PATCH in modifica); con `metadata` già pronto non fa richieste, e senza `path` non invia (`saved` emette il corpo). `record` dà i valori (le FK si leggono dall'oggetto annidato: `team_id` da `team.id`), `prefill` quelli di una copia.
- **Importi** (U36): un `decimal` con `decimal_places` (DRF lo dà sempre) è un `fmc-amount-field` con quei decimali; `max_digits` diventa un limite in più su `min` e `max` (fino a 15 cifre). Il corpo inviato è un numero. `integer`, `float` e un `decimal` senza `decimal_places` restano `fmc-number-field`: nessuna cifra si perde.
- **Sezioni** solo da `form_groups` (U23), con `fmc-field-group`. Senza gruppi, una sezione sola. Nota: `groupNotes[chiave]`. Contenuto proprio: `ng-template [fmcFormSection]="'chiave'"` (chiavi speciali `main` e `_other`).
- **Errori**: un `400` mette il testo sul campo che l'ha causato (con `aria-invalid` e `aria-describedby`); `detail`, `non_field_errors` e i campi non disegnati vanno nel messaggio generale (`role="alert"`). Degli altri 4xx si mostra solo un `detail` testuale; rete assente e 5xx danno il messaggio generico.
- **Conferma `409`**: `fmc-confirm-dialog` (focus su «Cancel») con il `detail` e il modello `fmcConflicts`; alla conferma si rimanda lo stesso corpo con `confirm: true` (`'true'` in `FormData`). fmc-django dà solo il `409` `confirm_required` con `detail`: leggere `confirm`, saltare il controllo e mettere `conflicts` nella risposta lo fa il backend del progetto.
- **Segreti** in sola scrittura (`<campo>_set` nel record) e campi password: mai precompilati, vuoti non partono. **File e immagini**: limiti e formati dai metadati, ritaglio con `aspect_ratio`, `clearable`; JSON, o `FormData` solo se c'è un file (D13). In `FormData` una selezione multipla svuotata non scrive nessuna chiave e DRF su un PATCH la lascia invariata: per svuotarla insieme a un file serve un secondo PATCH in JSON. **Orari** con `@defer`. Select a cascata con caricamento fallito: il valore resta, con un avviso sotto il campo.
- **Invio** protetto dal doppio clic; `hideActions` e `submit()` per chi tiene i pulsanti fuori; `dirtyChange` per `fmc-form-dialog` (U05). `cells`, `dependencies` e `lockedFields` costanti o signal: se cambiano a form aperto il form si ricostruisce.
- **Esito** (U10): dopo un salvataggio riuscito c'è `fmc-message` in cima («Saved.», chiave `saved` di `FMC_META_FORM_TEXTS`) e il toast; resta fino all'invio dopo, alla X o a un altro record. Dopo un rifiuto c'è il messaggio generale in cima e il toast; «Check the highlighted fields.» sparisce quando tutti i campi segnalati sono stati cambiati, un messaggio del server resta fino all'invio dopo. Si annuncia una volta sola: il toast è solo visivo dove il messaggio dice la stessa cosa (è annunciato se `(saved)` chiude subito il form). Senza `path` non c'è esito del successo: non si è salvato niente.
  - **Niente doppioni, a form aperto**: se il gestore di `(saved)` ha già mandato un suo toast, o l'interceptor del progetto ne ha mandato uno di errore per quella richiesta, il form non aggiunge il suo. Un gestore che manda il toast **più tardi** (dopo una seconda richiesta) mette `[toast]="false"`. `[savedMessage]="false"` toglie il messaggio del successo, come fa la pagina di gestione nella sua finestra: lì il successo lo dice lei.
  - **A componente distrutto** (dalla 0.8.4) il toast con il nome del record compare **comunque**, anche accanto a uno di un interceptor e con `[toast]="false"`: è l'unico che dice quale record. Vale anche per la pagina di gestione. Chi non vuole il doppione passa il `context` che fa tacere il suo interceptor.
- **Chi e quando** (U40): in modifica, in fondo al form, `fmc-record-stamp` con i campi del record, aggiornati con la risposta del salvataggio (vedi «Chi e quando»). Mai in creazione né in copia.
- **Dopo i campi** (dalla 0.8.4): il contenuto con l'attributo `fmcAfterFields` (righe della pagina che non stanno in una sezione) si disegna dopo i campi e prima di «chi e quando»: `<fmc-meta-form><section fmcAfterFields>…</section></fmc-meta-form>`. È dentro il `<form>`: niente `<form>` propri, pulsanti con `type`; Invio in un suo `input` non invia. Durante il salvataggio è `inert`.
- **Rifiuto prima dell'invio** (dalla 0.8.4): un `check` o un validatore che ferma l'invio dà anche il messaggio in testa e il toast, finché tutto passa.
- **Uscire mentre salva** (dalla 0.8.4): la richiesta non si annulla. Finché salva, `dirty` e `dirtyChange` dicono falso, quindi né la finestra né la guardia di uscita chiedono «le modifiche andranno perse» (se il salvataggio è rifiutato tornano veri). Chiudere la scheda, ricaricare o uscire dal sito annullerebbe invece la richiesta: in quel momento avvisa il browser, anche se il sito non usa la guardia e anche a form già lasciato (`FmcUnsavedChanges.holdUnload()`, che un sito può chiamare per una sua scrittura: restituisce la funzione che la dice finita). Un form distrutto non cambia il suo stato e non emette `(saved)`: un toast dice il nome del record (`recordName`: un testo o, dalla 0.9.0, una funzione dei valori inviati `(values) => string`; senza, o se è vuota, il primo testo del form; nella pagina di gestione `form.recordName`, la sola funzione) e l'esito; di un successo è avvisato `savedAway` (`(response) => string | void`, il testo restituito è la seconda riga del toast, mai un segreto). **Un sito che in `(saved)` fa una seconda richiesta** (allegati, righe a parte) la fa anche in `savedAway`, o a pagina lasciata non parte.
- **Griglia**: la stessa di `fmc-grid` (vedi «Griglia a 12 colonne»; le classi `fmc-meta-grid` e `fmc-meta-cell` restano), quindi una colonna sola quando la griglia, non lo schermo, è più stretta di 40rem (anche in una finestra stretta). Un campo `decimal` è una cella `fmc-col-amount` (almeno 3 colonne, 2 in una griglia di 60rem o più); una casella con `span` minore di 12 è una cella `fmc-col-check`.
- **Righe collegate** (U33): un serializer annidato con `many=True` è un elenco di righe, vedi «Righe annidate».
- **Funzioni pure** (provate senza DOM): `fmcAmountDecimals`, `fmcNumberLimits`, `fmcBuildFields`, `fmcSections`, `fmcEnabledFields`, `fmcBuildBody`, `fmcSplitServerErrors`, `fmcAddressFill`, più la classe `FmcServerErrors`. Testi: `FMC_META_FORM_TEXTS`. Foglio: `@fmc/ui/styles/meta-form.css`, dopo `form.css` (che ha la griglia), con `@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-meta-form.mjs';`.

Eccezioni per nome di campo (`cells`) e select a cascata (`dependencies`):

| Chiave          | Effetto                                                                              |
| --------------- | ------------------------------------------------------------------------------------ |
| `span`          | colonne su 12 (default 6; 12 per testo lungo, file, orari, scelta multipla, casella) |
| `enableWhen`    | `'altro'` o `{ field, equals }`; spento = disabilitato e svuotato (elenchi: sotto)   |
| `autocomplete`  | FK con `fmc-autocomplete-field` (non è l'attributo HTML `autocomplete` dei metadati) |
| `addressSearch` | `{ suggest, fill? }`, `fmc-address-field`                                            |
| `placeholder`   | esempio del valore atteso                                                            |
| `options`       | elenco chiuso: il campo diventa tendina                                              |
| `hidden`        | non disegnato, ma nel corpo                                                          |
| `years`         | `{ before, after }`: anni di un campo `year-month` (default 2 e 2) o `year`          |
| `suffix`        | unità dentro un campo importo (`€`, `h`): DRF non la dice                            |
| `rows`          | di un elenco di righe, vedi sotto                                                    |
| `check`         | controllo del progetto prima dell'invio, vedi «Controlli del progetto»               |

### Controlli del progetto (`check`)

```ts
valid_from: {
  check: (value, values) =>
    values['frequency'] === 'single' && value && value < today()
      ? $localize`:@@registry.validFrom.past:The date cannot be in the past.`
      : null,
},
```

`check(value, values)` riceve il valore del controllo del campo e quelli del form (o, in `rows.cells`, della riga), nella forma dei controlli (date ISO, scelte come testo), e dà un messaggio, un elenco di messaggi o `null`. Il form lo chiama prima dell'invio e, dopo un invio non riuscito (per i controlli o per il server), a ogni modifica: anche di un altro campo da cui dipende. Il messaggio sta sul campo, di ogni tipo, come un `error` (annunciato), e finché c'è non parte niente. Non si chiama per un campo disabilitato (bloccato, spento da `enableWhen`) né per uno che ha già un errore suo (obbligatorio vuoto, data a metà). Sui campi di una riga si scrive in `rows.cells`; sulla cella dell'elenco di righe non viene chiamato. Il backend resta la regola vera.

### Righe annidate (U33)

Una scheda con righe collegate (piano, avvisi, contatti) si salva con **una sola richiesta**: il serializer annida le righe, il backend le scrive in una sola transazione (D39). Il form non fa richieste in più.

**Contratto con il backend.**

- `OPTIONS`: l'elenco (`many=True`) è `{ "type": "field", "required", "read_only", "label", "child": { "type": "nested object", "children": { …campi… } } }` (DRF lo dà da sé). `min_length` e `max_length` dell'elenco diventano il minimo e il massimo di righe.
- Il corpo: `"contacts": [{…}, {…}]`, con i valori convertiti come i campi semplici (date, mese → primo giorno, decimali, segreti vuoti non inviati). Una riga salvata porta il suo `id`: **il backend riconosce le righe dall'`id`** (senza = nuova; non inviata = da eliminare). In una copia (`prefill`) gli `id` non ci sono.
- **`include` vale solo per le righe ancora da creare.** Una riga salvata (quella del record, o partita in un salvataggio riuscito) parte sempre, è sempre controllata e il focus va sui suoi errori, anche se l'utente l'ha svuotata: non inviarla la cancellerebbe. Si elimina solo con «Remove», secondo `canRemove` e `min`.
- **Una riga nuova è vuota solo se non ha errori oltre `required`.** Con un testo che non è un valore (data o importo scritti male) o un valore rifiutato, anche in una riga interna, parte, è controllata e blocca il salvataggio, con il focus sull'errore. Vale subito per un valore di `create` o `initial` che un validatore dei metadati rifiuta (lunghezze, email, minimo e massimo); per quelli che rifiuta solo il componente del campo (es. decimali di troppo) la riga conta dal cambio successivo di un valore nell'elenco, e un salvataggio prima la lascia fuori.
- **Un salvataggio fermo lo dice sempre**: se nessun errore è a video (un campo non disegnato o `hidden`) compare il messaggio generale `checkFields`.
- **Durante il salvataggio** i campi del form e delle righe sono `inert`: ciò che si scrivesse in quel momento andrebbe perso con la risposta. Una regione `role="status"` fuori dalla parte `inert` annuncia `saving` di `FMC_APP_SETTINGS_TEXTS_TOKEN`: **lo fornisce anche un sito senza la pagina delle impostazioni**, o l'annuncio esce in inglese. A risposta arrivata il focus torna dov'era, o va sul primo errore; se il campo non c'è più o è bloccato va sul messaggio che chiede di ricaricare, altrimenti sul primo campo del form. Vale anche per una richiesta che finisce senza risposta né errore (un interceptor che risponde `EMPTY`): il form torna usabile.
- La risposta: dovrebbe tornare l'elenco, con tutti i campi scrivibili delle righe. Le righe salvate si ritrovano per `id`, quelle nuove per i **valori inviati** (con la tolleranza delle conversioni: `10` e `"10.00"`, `10:30` e `10:30:00`, spazi intorno, data e ora con il fuso), in qualunque ordine: mai un `id` dato per posizione. Se non è certo (due righe nuove uguali, un valore che il server ha riscritto, righe in più) l'elenco si **ricostruisce dalla risposta**, nel suo ordine. Se la risposta non basta per ricostruirlo (senza elenco, righe senza `id` o senza un campo) e c'erano righe nuove, l'elenco resta visibile ma disabilitato, **non si invia più** (il server lo lascia com'è) e sotto compare «saved. Reload the page to change these rows» (`rowsStale`): inviarlo di nuovo creerebbe doppioni. Lo stesso, anche senza righe nuove, per una risposta con **meno righe** di quelle inviate, pure dentro le righe di un elenco da ricostruire: nessuna riga sparisce dallo schermo senza dirlo. Senza righe nuove e senza elenco nella risposta si continua a inviare. Una password o un segreto di una riga salvata non è più obbligatorio (`<campo>_set` se c'è).
- **`enableWhen` su un elenco**: spento, le righe restano (disabilitate, senza pulsanti) e **la chiave non parte**, quindi il server le lascia; riacceso, tornano modificabili. In creazione parte `[]` (non c'è niente da conservare, e DRF può pretendere la chiave).
- Il `400` nel formato nativo di DRF, con **l'indice delle righe inviate** e `{}` per quelle valide: `{"contacts": [{}, {}, {"email": ["…"]}]}`, a più livelli, `non_field_errors` dentro una riga, `{"contacts": ["…"]}` per l'elenco intero (lette anche le forme `{"2": {…}}` e `{"non_field_errors": […]}`).
- **Il record deve contenere l'elenco.** Se manca (es. la riga di una lista che non lo serializza) le righe non si disegnano né si inviano, con un avviso in sviluppo: un elenco vuoto cancellerebbe quelle salvate.
- **Con un file** il corpo è `FormData`, con i nomi che DRF legge (`contacts[0]email`, `visits[0]jobs[0]note`, `parse_html_list`). `FormData` non sa dire «elenco svuotato» né più valori di una scelta multipla dentro una riga: in quei casi il form non invia e lo scrive sotto l'elenco.

**Cosa fa il form.** Ogni riga è una `fmc-grid` con gli stessi campi, validatori e `dirty` del resto della scheda, un titolo («Contacts, row 2»), «Remove» e, sotto, «Add»; il focus va sul primo campo della riga nuova, o sulla vicina dopo una rimozione, e una regione `role="status"` lo annuncia. L'errore del server va sotto il campo della riga, sparisce quando quel campo cambia, segue la sua riga se se ne toglie un'altra o se la si sposta; «Salva» resta attivo. Le righe possono contenere altre righe. Il campo `id` e quelli `read_only` non si disegnano. Le righe del form non si riordinano (si può solo con `fmcFormRows`), niente `dependencies` dentro le righe. Un **oggetto singolo** annidato (`nested object`) non si disegna e non si invia (avviso in sviluppo): lo scrive il progetto, se serve.

```ts
const cells: Record<string, FmcFormCell> = {
  contacts: {
    rows: {
      cells: { name: { span: 5 }, email: { span: 7 }, fee: { suffix: '€' } },
      create: () => ({ primary: false }), // valori di una riga nuova
      include: (row) => !!(row['name'] || row['email']), // una riga nuova vuota e senza errori non parte
      canRemove: (row) => !row['locked'],
      addLabel: 'Aggiungi un contatto',
    },
  },
};
```

| Chiave di `rows` | Effetto                                                                               |
| ---------------- | ------------------------------------------------------------------------------------- |
| `cells`          | eccezioni dei campi della riga (`span`, `suffix`, `enableWhen` fra campi della riga…) |
| `create`         | valori di una riga nuova, sopra gli `initial` dei metadati                            |
| `include`        | `false` = riga **nuova** non inviata né controllata (riceve i valori dei controlli)   |
| `min`, `max`     | righe ammesse, al posto di `min_length` e `max_length`                                |
| `canAdd`         | booleano o funzione delle righe (default sì)                                          |
| `canRemove`      | booleano o funzione di riga e indice (default sì)                                     |
| `addLabel`       | testo del pulsante che aggiunge                                                       |
| `labelHidden`    | titolo dell'elenco solo per i lettori di schermo, senza aiuto né «?» (dalla 0.9.0)    |

**Righe disegnate dal progetto**: `ng-template fmcFormRows="contacts"` (`visits.jobs` per righe dentro righe), anche dentro `<fmc-crud-page>`. Titolo, errore dell'elenco e annuncio restano del form; `data-fmc-row` sull'elemento di ogni riga dà il focus dopo aggiunta, rimozione e spostamento.

```html
<ng-template
  fmcFormRows="visits"
  let-rows
  let-error="error"
  let-add="add"
  let-remove="remove"
  let-move="move"
  let-nested="nested"
>
  @for (row of rows.controls; track row; let i = $index) {
  <div data-fmc-row [formGroup]="row">
    …{{ error('[' + i + '].title') }}…
    <button type="button" (click)="move(i, i - 1)">Su</button>
    <button type="button" (click)="remove(i)">Togli</button>
    @if (nested(i, 'jobs'); as jobs) {
    <ng-container [ngTemplateOutlet]="jobs.template" [ngTemplateOutletContext]="jobs.context" />
    }
  </div>
  }
  <button type="button" (click)="add({ title: 'Nuova visita' })">Aggiungi</button>
</ng-template>
```

| Nel contesto             | Cosa fa                                                                                                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `$implicit`, `rows`      | il `FormArray` delle righe                                                                                                                                                     |
| `error(percorso)`        | relativo all'elenco (`'[2].email'`, `'[2]'`, `''`): il messaggio del `check` di un campo di riga, altrimenti quello del server. Gli errori dei validatori stanno sui controlli |
| `add(valori?)`           | aggiunge una riga: `initial` dei metadati, poi `create`, poi `valori` (la forma di un record, elenchi interni compresi)                                                        |
| `remove(i)`              | toglie la riga (una conferma la chiede la pagina, prima di chiamarlo)                                                                                                          |
| `move(da, a)`            | sposta una riga: i messaggi la seguono, il form risulta modificato, lo spostamento si annuncia e il focus resta sul pulsante (se si spegne, va sul primo campo della riga)     |
| `nested(i, nome)`        | l'elenco dentro la riga `i`, da disegnare dove si vuole con `ngTemplateOutlet`: ha titolo, annuncio, pulsanti del form, o il modello `fmcFormRows="visits.jobs"`               |
| `canAdd`, `canRemove(i)` | se si può aggiungere o togliere                                                                                                                                                |

### Errori per percorso nei form scritti a mano

`FmcServerErrors` (`@fmc/ui/form`, riesportata da `@fmc/ui/meta-form`) legge il corpo di un `400`. È immutabile: si tiene in un signal.

```ts
const errors = new FmcServerErrors(err.error, {
  fields: ['title', 'contacts[].email'], // ciò che il form mostra
  labels: { contacts: 'Contatti' },
}).mapRows('contacts', [0, 2, 3]); // indice della riga inviata → riga del form
errors.at('contacts[2].email'); // testo o null
errors.list('contacts'); // errore dell'elenco
errors.row('contacts', 2); // non_field_errors di una riga
errors.general; // ciò che non ha un campo, con la sua etichetta
this.errors.set(errors.without('contacts[2].email')); // il campo è cambiato
this.errors.set(errors.removeRow('contacts', 2)); // tolta una riga
```

Si passa solo il corpo di un `400`. Nessun errore si perde: un percorso non elencato in `fields` va in `general`.

## Periodo (`@fmc/ui/period`, `@fmc/ui/period-memory`, `@fmc/ui/segmented`)

`[ Mese | Anno ]  ‹ dicembre 2026 ›  Oggi` (dalla 0.8.3).

```ts
import { FmcPeriodPicker } from '@fmc/ui/period';
import {
  fmcPeriodFromParams,
  fmcPeriodParams,
  FmcPeriodMemory,
  type FmcPeriodValue,
} from '@fmc/ui/period-memory';

// Nella pagina: gli anni ammessi e il valore di apertura, una volta sola (non in un computed:
// `use` scrive)
protected readonly years = { min: 2024, max: 2028 };
protected readonly period = signal<FmcPeriodValue>(
  inject(FmcPeriodMemory).use(
    fmcPeriodFromParams(inject(ActivatedRoute).snapshot.queryParams),
    { years: this.years },
  ),
);

protected load(period: FmcPeriodValue): void {
  this.period.set(period);
  this.api.list(fmcPeriodParams(period)); // { year, month }, { year } o {}
}
```

```html
<fmc-period-picker remember [value]="period()" [years]="years" (periodChange)="load($event)" />
```

**Precedenza:** periodo nell'indirizzo della pagina (che diventa quello ricordato), poi `sessionStorage`, poi il mese corrente di `FMC_TODAY` (che non si scrive finché nessuno sceglie). La memoria dura quanto la scheda del browser; **il sito chiama `FmcPeriodMemory.clear()` al logout**. «Tutto» non si ricorda mai.

**Anni della pagina** (`years`). La memoria è una per tutto il sito: con un periodo ricordato (o un mese corrente) fuori dagli anni di una pagina, `use(address, { years })` dà quello ammesso più vicino **senza cambiare il ricordato** (per un anno futuro non ammesso, l'anno e il mese correnti). Un periodo che arriva dall'**indirizzo** resta invece com'è, visibile e scelto. La pagina passa quindi gli stessi `years` a `use` e al selettore.

**Selettore** `fmc-period-picker`:

| Ingresso o uscita  | Tipo                    | Default             | Cosa fa                                                                                                  |
| ------------------ | ----------------------- | ------------------- | -------------------------------------------------------------------------------------------------------- |
| `value`            | `FmcPeriodValue`        | richiesto           | `{ mode: 'month' \| 'year' \| 'all', year, month }`; con `all`, anno e mese sono quelli a cui si torna   |
| `modes`            | `FmcPeriodChoice[]`     | `['month', 'year']` | con un solo modo i bottoni di modalità non si mostrano; va dato come costante                            |
| `years`            | `FmcYearLimits \| null` | nessun limite       | `{ min, max }` (ognuno facoltativo) o un elenco (vuoto = nessun limite): frecce, griglie e «Oggi»        |
| `remember`         | booleano                | `false`             | ogni scelta, subito, anche in `FmcPeriodMemory`                                                          |
| `label`            | `string \| null`        | `group` dei testi   | nome accessibile del gruppo                                                                              |
| `(periodChange)`   | `FmcPeriodValue`        |                     | dalle frecce dopo 300 ms (`FMC_PERIOD_DEBOUNCE_MS`), una volta sola; dal resto subito; mai per lo stesso |
| `discardPending()` | metodo                  |                     | scarta una scelta delle frecce non ancora detta (un «Reset» della pagina)                                |

Il «Reset» di una pagina chiama `discardPending()`, rimette il suo `value` di partenza e `memory.resetTo(start)`: anno e mese si ricordano, la modalità scelta dalle altre pagine no (dalla 0.8.4).

- Il componente non legge lo storage: il valore glielo dà la pagina.
- **Altezza** (dalla 0.9.0): modi, frecce, periodo e «Oggi» sono alti 2,5rem (40 px) con il mouse, come un campo di DaisyUI, e 2,75rem (44 px) sul tocco; il sito non scrive niente. Nella barra dei filtri di `fmc-crud-page` sono alti 2,75rem con ogni puntatore, come i campi di `@fmc/ui/form` lì accanto (`.fmc-input`, 44 px anche con il mouse); accanto a quei campi altrove, `--fmc-period-size: 2.75rem` in un antenato. `--fmc-period-size` vince ovunque: con `2rem` tornano i pulsanti piccoli di prima (col tocco mai sotto 2,75rem).
- Il periodo al centro è un pulsante: in «Mese» apre i dodici mesi con l'anno in alto (la griglia di «Valido da»), in «Anno» solo gli anni, dodici per pagina. Esc e il clic fuori chiudono. Le griglie si caricano alla prima apertura.
- Il mese al centro si scrive come lo dà `Intl`, in italiano minuscolo («dicembre 2026»); il titolo del calendario resta con la maiuscola.
- Una freccia al limite ha `aria-disabled` (il focus resta) e dice il motivo; un anno fuori da `years` arrivato con `value` resta visibile e scelto, e le frecce portano solo verso l'intervallo. «Oggi» è spento se l'anno corrente non si può scegliere.
- Un selettore tolto dalla pagina entro 300 ms da una freccia non emette più l'evento: con `remember` la scelta è già in memoria, e la pagina nuova la legge da lì.
- **Pagina di solo mese** (`[modes]="['month']"`): apre con `memory.month(address, { years })`, che con un anno ricordato dà il mese ricordato di quell'anno e non cambia mai la modalità ricordata, neanche con un indirizzo. Lo stesso fa il selettore.

**`FmcPeriodMemory`** (senza componenti: il logout la può importare nel codice iniziale):

| Metodo                                 | Cosa fa                                                          |
| -------------------------------------- | ---------------------------------------------------------------- |
| `use(address?, { years?, keepMode? })` | il periodo di apertura, con la precedenza qui sopra              |
| `month(address?, { years? })`          | come `use`, ma come mese; la modalità ricordata non cambia       |
| `period()`                             | il ricordato, o il mese corrente                                 |
| `remembered()`                         | il ricordato, o `null`                                           |
| `set(period, { keepMode })`            | ricorda una scelta; `all` e ciò che non è un periodo si ignorano |
| `resetTo(start)`                       | «Reset»: anno e mese sopra una scelta già fatta, mai la modalità |
| `clear()`                              | dimentica (logout)                                               |

`fmcPeriodFromParams(params)` legge `year` e `month` di un indirizzo (`month=0` o assente con `year` = anno intero; senza anno di quattro cifre, o con un mese che non è un mese, `null`); `fmcPeriodParams(period)` dà `{ year, month }`, `{ year }` o `{}`; `fmcNearestPeriod(period, years, today)` è la regola degli anni della pagina. La chiave di `sessionStorage` è `fmc-period` (token `FMC_PERIOD_KEY`). Il tipo `FmcYearLimits` è `{ min?, max? }` o un elenco di anni.

**Bottoni uniti** `fmc-segmented`, per una scelta fra poche («Elenco | Calendario», «Giorno | Settimana | Mese»):

```html
<fmc-segmented label="Vista" [options]="views" [(value)]="view" />
```

```ts
protected readonly views: FmcSegmentedOption<'list' | 'calendar'>[] = [
  { value: 'list', label: 'Elenco', tip: 'Mostra una riga per intervento.', icon: 'list-ul' },
  { value: 'calendar', label: 'Calendario', tip: 'Li mostra nei loro giorni.', disabledReason: null },
];
```

`role="group"` con `aria-pressed`, frecce sinistra e destra fra le opzioni; con `disabledReason` il pulsante è spento e il motivo sta nel suggerimento e, per i lettori di schermo, in `aria-describedby` (UI65).

**Fogli**, dopo i token (i `join` di DaisyUI non servono; `btn` e `tooltip` non vanno nell'exclude):

```css
@import '@fmc/ui/styles/form.css'; /* il pannello dei mesi e degli anni */
@import '@fmc/ui/styles/segmented.css';
@import '@fmc/ui/styles/period.css';
@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-segmented.mjs';
@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-period.mjs';
```

## Tabella (`@fmc/ui/table`)

Scheletro della tabella guidato da una configurazione (U03, UI65), su `table`, `badge`, `tooltip`, `btn`, `checkbox`, `loading` e `link` di DaisyUI e con icone di Bootstrap Icons (`bi bi-*`). Nessuna peer nuova (niente CDK) e nessun dominio dei progetti.

```html
<fmc-data-table
  [columns]="columns"
  [rows]="rows()"
  [options]="options"
  [loading]="loading()"
  (edit)="openForm($event)"
  (remove)="confirmDelete($event)"
  (rowAction)="onAction($event)"
>
  <ng-template fmcCell="status" let-row let-value="value">…</ng-template>
  <ng-template fmcRowDetail let-row>…</ng-template>
</fmc-data-table>
```

- **Colonne** (`FmcColumn<T>`): `key` (con il punto per i campi annidati), `label`, `type` (`text`, `number`, `money`, `date`, `datetime`, `datetimestack`, `month`, `badge`, `state`, `dot`, `icon`, `image`, `link`, `download`, `downloads`, `list`), `align`, `minWidth`, `sub`, `mono`, `bold`, `suffix`, `preline`, `emptyLabel`, `states` e `labelKey` (con `FmcBadgeVariant`: `success`, `warning`, `error`, `info`, `neutral`, `primary`), `format`, `help`. Date, mesi e importi con le funzioni di Angular, nella lingua della pagina (`LOCALE_ID`): il progetto registra il locale con `registerLocaleData`. Formati nel token `FMC_TABLE_FORMATS`.
- **Un segno accanto al badge** (`badgeNote`, dalla 0.9.0), per le colonne `badge`, `state` e per il badge sotto la data di `datetimestack`: `(row) => { text?, icon?, tip?, below?, variant? } | null`, senza sostituire la cella con un `fmcCell`. `text` è il testo corto, `icon` un'icona di Bootstrap Icons (`info-circle`), almeno uno dei due; `below` lo mette su una riga sotto il badge; `variant` il colore (default `info`, dai token `--brand-*-text`). Con `tip` (la frase intera, obbligatoria se non c'è `text`) il segno ha il fumetto col mouse, con la tastiera (è una sosta del Tab) e col tocco (area di 44 px, senza cambiare la resa); il suo nome per i lettori di schermo (`role="img"` e `aria-label`) è testo e frase, o la sola frase, e un clic lì non apre la riga. Senza `tip` non è una sosta del Tab: si legge il `text`, e l'icona da sola è muta. Senza nota la cella è com'era.

  ```ts
  {
    key: 'status', label: 'Stato', type: 'state', states, labelKey: 'status_display',
    badgeNote: (row) =>
      row.outdated ? { text: 'Superato', icon: 'info-circle', tip: 'I dati sono cambiati.', below: true } : null,
  }
  ```

- **Opzioni** (`FmcTableOptions<T>`): `label` (nome accessibile della tabella e della regione), `rowKey` (default `id`), `rowName`, `expandable`, `expandableWhen`, `expandMode` (`single` o `multiple`), `selectable`, `selectableRow`, `rowClass`, `mobile` (`scroll` o `cards`), `canView`, `canCopy`, `canEdit`, `canDelete`, `rowActions`, `emptyText`, `leadingLabel`.
- **Azioni di riga** (`FmcRowAction<T>`: `key`, `label`, `tip` (il suggerimento, U41: testo o funzione della riga), `icon`, `variant`, `visible`, `disabledReason`, `reasonDisplay`). Un'azione disabilitata dice sempre il motivo (UI65): `disabledReason` dà il testo, che sta in un contenitore con il suggerimento di DaisyUI (raggiungibile da tastiera e col tocco) e in un testo nascosto collegato con `aria-describedby`, oppure, con `reasonDisplay: 'text'`, come testo visibile accanto. Mai solo `title`.
- **Tabelle larghe** (dalla 0.8.4; senza queste opzioni non cambia niente):
  - colonna `fit`: larga quanto il contenuto, senza larghezza minima (`minWidth`, se c'è, conta); celle su una riga, intestazione che va a capo. Lo spazio in più va alle colonne senza `fit`, quindi almeno una resta così. `maxWidth` (px) fa andare a capo oltre il tetto; con `truncate` taglia con «…» e, dove taglia davvero, la cella prende il fuoco e mostra nel fumetto ciò che contiene (anche il `sub`, un badge o il modello `fmcCell`). Col tocco non c'è niente da aprire: lì il testo non si taglia e va a capo;
  - colonna `group: 'importi'`: le vicine con lo stesso nome stanno come in una sotto-tabella (implica `fit`, a destra, cifre tabulari, un filo ai due lati);
  - opzione `stickyActions`: le azioni restano a destra mentre la tabella scorre. Sotto i 640 px i pulsanti vanno a capo in 8,5rem; con `mobile: 'cards'` non si fissa niente, ed è la scelta migliore per il telefono con molte azioni;
  - opzione `compactSelection`: colonna delle caselle più stretta.
- **Una sola barra di scorrimento orizzontale**, gemella e incollata in fondo allo schermo: nessun antenato della tabella deve avere `overflow`.
- Testi in inglese da tradurre con `FMC_TABLE_TEXTS`. Funzioni pure: `fmcTableMinWidth`, `FMC_COLUMN_MIN_WIDTH`, `fmcResolve`, `fmcActionState`, `fmcIsRowToggleClick`.
- Il riordino delle righe non è nella tabella: si usa `@fmc/ui/reorder` su una tabella propria.
- **Ordinamento** facoltativo: colonne con `sortable` (e `sortKey` se il backend usa un altro nome), input `ordering` e output `orderingChange` (nessuno → `campo` → `-campo` → nessuno, `aria-sort` sull'intestazione). La tabella non riordina le righe: lo fa chi le dà. Funzioni `fmcSortKey`, `fmcSortState`, `fmcNextOrdering`.

```css
@import '@fmc/ui/styles/table.css'; /* con tooltip.css, per i suggerimenti dei pulsanti */
@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-table.mjs';
```

Token: `--brand-bg`, `--brand-surface`, `--brand-border`, `--brand-text`, `--brand-text-muted`, `--brand-primary`, `--brand-primary-soft` (facoltativo), `--brand-{success,info,warning,error}-{bg,text}`, facoltativo `--brand-font-mono`.

## Pagina di gestione (`@fmc/ui/crud`)

La pagina di gestione guidata da una configurazione (U02): una tabella da gestire è un file di configurazione, non un componente. Compone `@fmc/ui/table`, `@fmc/ui/paginator`, `@fmc/ui/meta-form` dentro `fmc-form-dialog`, `fmc-confirm-dialog`, i campi di `@fmc/ui/form` per i filtri e `FmcToastService`, e parla solo con `FmcCrudApi`. Nessuna peer nuova e nessuna dipendenza da `@angular/router`: la funzione `crud(CONFIG)` che la monta nelle rotte resta al progetto.

```html
<fmc-crud-page [config]="CLIENTS" (rowAction)="onAction($event)">
  <ng-template fmcCell="status" let-row let-value="value">…</ng-template>
  <ng-template fmcRowDetail let-row>…</ng-template>
  <ng-template fmcFormSection="place" let-form>…</ng-template>
  <ng-template fmcFormRows="contacts" let-rows>…</ng-template>
  <ng-template fmcConflicts let-conflicts="conflicts">…</ng-template>
</fmc-crud-page>
```

```ts
export const CLIENTS: FmcCrudConfig<Client> = {
  title: 'Clienti',
  path: 'clients/',
  singular: 'cliente',
  newLabel: 'Nuovo cliente',
  columns: [{ key: 'name', label: 'Nome', bold: true, sortable: true }],
  filters: [
    { key: 'search', label: 'Cerca' },
    { key: 'status', label: 'Stato', type: 'select', options: STATUS },
  ],
  paginated: true,
};
```

- **Periodo** (`type: 'period'`, dalla 0.8.3): il selettore del periodo nella barra, con la memoria (vedi «Periodo»). `key` è il parametro del mese, `yearKey` quello dell'anno (default `year`); in «Anno» parte solo l'anno, con «Tutto» niente. `modes` (default mese e anno), `startMode` (default `month`), `years`. Si apre con il periodo di `initialFilters`, se c'è (e diventa il ricordato, anche fuori da `years`); se l'indirizzo filtra per altro e il filtro ha `all`, con «Tutto»; altrimenti con il ricordato (o quello ammesso più vicino, senza cambiarlo), o con `startMode` di oggi. «Reset» torna a `startMode` di oggi; in memoria vanno solo anno e mese, e solo se qualcuno aveva già scelto: la modalità ricordata dalle altre pagine non cambia (dalla 0.8.4). Il filtro ha l'etichetta visibile come gli altri. Un filtro di un solo modo non cambia la modalità ricordata. Un filtro `period` non prende `defaultFilters`; con `embedded` non c'è. Il selettore si carica solo nelle pagine con questo filtro, dopo il primo disegno (nel frattempo il suo posto resta occupato; un test del sito aspetta con `whenStable` o `waitFor`); se non arriva, al suo posto c'è `filterLoadError` di `FMC_PERIOD_TEXTS`. Servono anche `form.css`, `segmented.css` e `period.css` con i loro `@source`.

  ```ts
  { key: 'month', yearKey: 'year', label: 'Periodo', type: 'period',
    modes: ['month', 'year', 'all'], startMode: 'year', years: { min: 2024, max: 2027 } }
  ```

- **Uscire dalla pagina** (dalla 0.8.4): le letture (elenco, scelte dei filtri, download) si annullano; salvataggio, eliminazione e azioni di riga no, e a pagina lasciata li dice un toast con il nome del record. `(saved)` e `(removed)` allora non scattano: ciò che il sito fa lì va anche in `form.savedAway` (vedi «Form dai metadati») e in `removedAway` della configurazione (`(row) => void`, solo se l'eliminazione riesce). Un'azione di riga con `action` non ha un output neanche a pagina aperta.
- **Livello del titolo** (`titleLevel: 2`, default 1): il titolo è un `h2` in una pagina con due elenchi, che ha già il suo `h1`; l'aspetto viene dalla stessa classe `fmc-crud-title`.
- **Ricerca libera** (`type: 'search'`, U27): `{ key: 'search', label: 'Cerca', type: 'search', placeholder: 'Cerca per nome o codice' }` è un campo `type="search"` che mostra solo il segnaposto, usato anche come nome accessibile; `label` nomina il filtro solo in un errore del server. Il filtro `text` resta con la sua etichetta visibile.
- **Azioni non permesse su una riga**: `table.editDisabledReason(row)` e `table.deleteDisabledReason(row)` tengono il pulsante, spento, con il motivo (UI65). `form.lockedFieldsFor(record)` blocca campi secondo il record aperto (`null` in creazione), in più a `lockedFields`. `externalDelete` lascia l'eliminazione a chi ospita la pagina (`removeRequested`). `unsavedChanges` (segnale) dice se il form aperto ha modifiche non salvate, per `fmcTrackUnsavedChanges`. Chi esegue da sé un'azione di riga ricarica con `reload({ restoreFocus: true })` e, chiusa una sua finestra, chiama `restoreFocus()`.
- **Elenco**: `FmcCrudApi.list` con `fmcListParams`; una richiesta nuova annulla la precedente (A18); cambiare filtri, ordinamento, righe per pagina o `externalFilters` riporta alla pagina 1. `fixedParams` vincono su `defaultFilters`, filtri propri ed `externalFilters`, non su `page`, `page_size` e `ordering` quando la pagina li imposta (elenco paginato, ordinamento attivo; altrimenti passa il valore fisso; `defaultOrdering` è l'ordinamento di partenza, non fisso); `defaultFilters` sono i valori di partenza, anche dopo «Reset» (spento, con il motivo, finché i filtri non cambiano: UI65). Filtri `text` (con attesa), `select` (`options` o `optionsPath` + `optionMap`), `date`, `date-range` e `datetime-range` (`key` e `keyTo`: un `fmc-date-range-field`, con le etichette `rangeFrom` e `rangeTo` di `FMC_CRUD_TEXTS`; senza `keyTo`, il solo inizio). Un intervallo sbagliato (il «dal» dopo l'«al», un estremo scritto a metà) non parte, nemmeno quando cambia un altro filtro: resta l'ultimo chiesto. Lo stesso vale per una data sola (`date`, intervallo senza `keyTo`) mentre la si corregge; svuotata, parte senza data. Una data lasciata a metà accende «Reset», che la svuota. Ordinamento: colonne `sortable`, parametro `ordering`, `defaultOrdering`.
- **Scrittura**: nuovo, modifica e copia in `fmc-form-dialog` con `fmc-meta-form` (`form`: `cells`, `dependencies`, `groupNotes`, `lockedFields`, `width`, `ownPassword` per chiedere la password di chi agisce solo in alcune modifiche); con modifiche non salvate la chiusura chiede conferma (U05); esito e ricarica. Con `externalForm` la pagina emette `createRequested`, `editRequested` e `copyRequested` e non apre niente. Eliminazione con `fmc-confirm-dialog` (`danger`); un `400` mostra il `detail` del server nella finestra. Azioni di riga (`FmcCrudRowAction`): con `action` il POST a `<path><id>/<action>/` (con `confirm` facoltativo); senza `action` solo `(rowAction)`. Download delle colonne `download` e `downloads` con il nome del backend (D50): `<path><id>/download/` o `downloadPath`. `canView` apre il dettaglio in sola lettura, con in fondo `fmc-record-stamp` (U40): le colonne che il timbro mostra già (`created_by`, `created_by_name`, `created_at`, `updated_*`) non si ripetono fra le righe.
- **Esito di ogni azione** (U10): creazione, modifica, copia, eliminazione, azione di riga e download fallito danno un messaggio in testa alla pagina (con `embedded`, in testa al riquadro) **e** un toast, che è solo visivo perché l'annuncio lo fa il messaggio. Il messaggio resta fino all'azione dopo (nuovo, modifica, copia, elimina, azione di riga, download) o alla sua X; ordinamento, filtri e cambio pagina non lo tolgono. Ciò che fallisce dentro una finestra resta scritto nella finestra, con il toast sopra di lei. Un elenco che non si carica ha il suo riquadro con «Try again» (il messaggio non lo ripete) e il toast. Chi esegue da sé un'azione usa `showOutcome({ severity, summary, detail? })` e, quando ne comincia un'altra fuori dalla pagina, `clearOutcome()`.
- **Filtri dall'indirizzo** (U42): l'input `initialFilters` apre l'elenco già filtrato, con una sola richiesta, al posto di `defaultFilters`; «Reset» torna ai `defaultFilters` ed è acceso finché i filtri sono diversi. Se quello che si passa non ha nessun valore, valgono i `defaultFilters`; se ne ha almeno uno, sostituisce i default di **tutti** i filtri dichiarati (una scheda dice per intero che cosa conta: un filtro non nominato resta vuoto). Se il contenuto cambia a pagina aperta si riapplica; lo stesso contenuto in un oggetto nuovo non tocca quello che l'utente ha cambiato. L'indirizzo lo può scrivere chiunque: passano solo le chiavi di `filters` (le due di un intervallo comprese), con valori che si potrebbero dare a mano (date `AAAA-MM-GG`, con ora `AAAA-MM-GGTHH:mm`; in un filtro con l'ora un giorno da solo vale dalle 00:00 per `key` e fino alle 23:59 per `keyTo`, e i secondi si scartano; una scelta fra quelle di `options`, un intervallo non al contrario); il resto non parte e in sviluppo un avviso lo nomina. **Un valore scartato** (una scelta fuori da `options`, un intervallo al contrario, che cade con tutti e due gli estremi) **non filtra**: l'elenco è più largo di quanto chiede l'indirizzo, e in produzione niente lo dice. Se non resta nessun valore valido valgono i `defaultFilters`; senza, l'elenco è **non filtrato**. Le scelte di `optionsPath` non si conoscono all'apertura: il valore parte com'è e la tendina lo mostra quando arrivano. Di un parametro ripetuto vale l'ultimo. `fmcFiltersFromParams(queryParams, config.filters)` legge dai parametri solo le chiavi dei filtri, senza importare il router.
- **Filtri a scomparsa** (`collapsibleFilters: true`, facoltativo): la barra parte chiusa dietro il pulsante «Filters» (`texts.filters`), con `aria-expanded` e `aria-controls`, e «Reset» accanto. Il numero dei filtri impostati (un intervallo conta uno, i `defaultFilters` compresi) è sul pulsante e viene annunciato quando cambia (`activeFilters`, con `{count}`). Si apre da sola quando `initialFilters` porta almeno un filtro accettato, dall'indirizzo o scritto dal progetto (anche `initialFilters` di `FmcLogsConfig`); i `defaultFilters` non la aprono. Chiusa, la barra resta nella pagina. Il pulsante usa `badge` di DaisyUI.
- **Larghezze dei filtri** (`span` e `offset` del filtro, facoltativi): basta che un filtro ne abbia uno e la barra diventa una griglia di 12 colonne. `span` sono le colonne (senza, 3), `offset` le colonne lasciate vuote prima. Valgono solo quando la **barra** è larga almeno 56rem (container query, non lo schermo); fra 40rem e 56rem due filtri per riga e l'intervallo su una riga intera; sotto, uno per riga, senza scorrimento orizzontale a 390 px. L'ordine a schermo è quello di `filters`. Senza `span` né `offset` la barra è quella di sempre.
- `embedded`: senza intestazione né filtri propri, filtri dalla pagina con `externalFilters` (UI66). `deleteName(row)` dà il nome nelle conferme. `context` passa un `HttpContext` alle richieste, per l'interceptor degli errori. `reload()` e `clearSelection()` sono pubblici; output `saved` e `removed`.
- **Suggerimenti** (U41): `newTip`, `rowActions[].tip` e `confirm.confirmTip` nella configurazione; gli altri pulsanti li prendono da `FMC_CRUD_TEXTS` e da quelli delle parti che la pagina compone.
- Testi in inglese da tradurre con `FMC_CRUD_TEXTS` (43 chiavi, con il paginatore in `paginator`). Funzioni pure: `fmcListParams`, `fmcFiltersChanged`, `fmcActiveFilters`, `fmcListErrorText`, `fmcErrorDetail`, `fmcDetailRows`.
- Servono `provideFmcCrudApi({ prefix })` e `<fmc-toast>` nel layout.

```css
@import '@fmc/ui/styles/crud.css'; /* dopo table.css e meta-form.css */
@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-crud.mjs';
```

## Cruscotto (`@fmc/ui/dashboard`)

Grafici su Chart.js e numeri riassuntivi su `card` di DaisyUI: il progetto installa `chart.js`, dipendenza facoltativa che serve solo a questo punto di ingresso; il grafico la carica con `import()` solo nel browser, quindi resta fuori dal pacchetto iniziale e dal prerender.

```html
<fmc-stat-card label="Ore del mese" [value]="total()" icon="bi bi-clock" />
<fmc-chart
  type="bar"
  label="Ore per cliente e mese"
  [labels]="months"
  [series]="series()"
  stacked
  valueTitle="Ore"
  [valueFormat]="formatHours"
/>
```

Da sapere:

- `label` è obbligatoria: diventa la didascalia di una tabella nascosta con gli stessi dati, letta dagli screen reader al posto del canvas.
- I colori sono i token `--brand-chart-1` … `--brand-chart-8`, in ordine per serie (o per barra, con `colorByPoint`); senza token vale `--brand-primary`. Il font è `--brand-font-body`.
- `valueFormat` formatta i valori in tooltip, assi e tabella (es. ore in `hh:mm` con `formatHours` di `@fmc/ui/format`).
- `horizontal`: barre orizzontali (solo `type="bar"`), categorie in verticale e valori in orizzontale. L'altezza si dà con `height`, per esempio in base al numero di barre: `<fmc-chart type="bar" horizontal [height]="rows * 34 + 'px'" … />`.
- Nomi lunghi delle categorie (dalla 0.9.0): `[labelWrap]="18"` li manda a capo sulle parole, al massimo quel numero di caratteri per riga e `labelLines` righe (default 2), l'ultima con «…»; nessun nome viene saltato per fare spazio, e il nome intero resta nel fumetto del grafico e nella tabella per i lettori di schermo. `[labelRotation]="45"` inclina i nomi **sotto** il grafico (non quelli delle barre orizzontali). Senza, il grafico è com'era.
- La legenda c'è con più serie e in torta e ciambella; `[legend]="true"` la mostra anche con una serie sola.

### Scheda con il link (U42)

Con `path` la scheda è un link alla pagina dei record contati, con `filters` nella query: un vero `<a href>` (si apre in un'altra scheda, sta nell'HTML del prerender, segue `<base href>` e quindi il prefisso di lingua), grande quanto la scheda, con un solo Tab. Il nome accessibile è etichetta e valore, la nota e il suggerimento lo descrivono. Che è un link lo dicono la freccia e la sottolineatura sotto il puntatore o il focus, non solo il colore. Senza `path` la scheda è quella di sempre.

| Input     | Tipo                                                               | Note                                                                                     |
| --------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `path`    | `string \| (string \| number)[]` (`FmcStatPath`)                   | Dalla radice dell'app (`/preventivi`, `['/clienti', id]`), senza query.                  |
| `filters` | `Record<string, string \| number \| boolean \| null \| undefined>` | I valori vuoti (`''`, `null`, `undefined`) si tolgono; `0` e `false` restano.            |
| `tip`     | `string`                                                           | Suggerimento facoltativo del link (`fmcTip`); vuole `tooltip.css`. Senza `path` non c'è. |

Perché il clic passi dal router, senza ricaricare la pagina, l'app dà il suo `Router` una volta sola:

```ts
// app.config.ts
import { provideRouter, Router } from '@angular/router';
import { provideFmcStatLinks } from '@fmc/ui/dashboard';

export const appConfig: ApplicationConfig = {
  providers: [provideRouter(routes), provideFmcStatLinks(Router)],
};
```

`@angular/router` è una peer **facoltativa**: nessun punto di ingresso lo importa, quindi chi usa `@fmc/ui/dashboard` senza il router non deve installarlo. Senza `provideFmcStatLinks` il link funziona lo stesso, ma lo segue il browser caricando la pagina da capo, e in sviluppo un avviso lo dice. Ctrl, Cmd, Maiusc, Alt e tasto centrale restano sempre al browser.

Esempio completo, dalla dashboard all'elenco filtrato:

```html
<!-- dashboard: il conteggio e il link usano gli stessi filtri -->
<fmc-stat-card
  label="Preventivi in attesa"
  [value]="counts().waiting"
  icon="bi bi-file-earmark-text"
  path="/admin/preventivi"
  [filters]="{ status: 'sent' }"
  tip="Apre l’elenco dei preventivi in attesa di risposta."
/>
```

```ts
// pagina dell'elenco, sulla rotta 'admin/preventivi'
@Component({
  imports: [FmcCrudPage],
  template: `<fmc-crud-page [config]="config" [initialFilters]="initialFilters()" />`,
})
export class Quotes {
  protected readonly config = QUOTES; // ha il filtro { key: 'status', type: 'select', … }
  // queryParams risponde subito: l'elenco si apre con una sola richiesta, già filtrata, e si
  // riapplica quando cambia l'indirizzo restando sulla stessa rotta
  protected readonly initialFilters = toSignal(
    inject(ActivatedRoute).queryParams.pipe(
      map((params) => fmcFiltersFromParams(params, QUOTES.filters)),
    ),
    { requireSync: true },
  );
}
```

Con `withComponentInputBinding()` si può invece leggere ogni parametro da un `input()` con il suo nome: `computed(() => ({ status: this.status() }))`.

Il progetto carica DaisyUI con `card` non escluso e fa leggere a Tailwind il codice del pacchetto, altrimenti `card-body` non viene generato: `@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-dashboard.mjs';`. Nei test `FMC_CHART_LOADER` sostituisce Chart.js con una classe finta (jsdom non disegna su canvas). Se Chart.js non si carica, il grafico scrive un errore in console senza dati e la tabella resta.

```css
@import '@fmc/ui/styles/dashboard.css';
```

## Log di audit (`@fmc/ui/log`)

La pagina dei log (`fmc-logs-page`, dalla 0.8.0) e il dettaglio di una riga (`fmc-log-detail`), sulle API del log di fmc-django 0.8.0.

### Pagina dei log

```html
<fmc-logs-page [config]="LOGS" [initialFilters]="initialFilters()" />
```

```ts
protected readonly LOGS: FmcLogsConfig = { path: 'system/logs/' }; // il resto è facoltativo
```

**Solo staff**: lo garantiscono le API (`403` agli altri) e le rotte del progetto (guard, voce di menu nella sezione Sistema, U19). La pagina non controlla l'utente.

- Sta su `fmc-crud-page`, in sola lettura: niente nuovo, modifica, elimina. Colonne: data e ora, severità (`badge` pieno con il testo: il tema del sito dà ai `--color-*-content` un contrasto leggibile), codice, app e tipologia, messaggio, record, autore. La riga si apre su `fmc-log-detail`, con la frase della riga in cima, quando c'è qualcosa da vedere. Sul telefono ogni riga è una scheda (`mobile: 'cards'`).
- **Nessuna colonna si ordina**: l'ordine è quello del server (le righe più recenti prima), che non accetta `ordering`.
- **Record**: `record_name`, nelle eliminazioni con l'id (`Alfa (#12)`); senza nome, `entity_display` (o `entity`) e `#object_id`.
- **Autore**: `author_display`, poi `created_by_name`, poi un testo secondo `author_kind` (con `#id` se c'è l'utente): mai vuoto.
- **Filtri**: ricerca libera (`search`), periodo con ora (`date_from`, `date_to`), app (`domain`), tipologia (`object_code`, testo `object`), severità, entità, utente (`created_by`, con «senza utente» = `none`), codice (`code`, con i jolly `*` e `%` scritti nel segnaposto). `action` e `object_id` compaiono solo se li dà `initialFilters` (un collegamento alla storia di un record).
- **Disposizione su griglia** (`filterGrid: true`, facoltativa): due righe di 12 colonne, [ricerca 4, vuoto 2, periodo 6] e [utente 4, app 2, tipologia 2, severità 2, entità 2]; il campo del codice non c'è (la ricerca libera trova anche i codici, con i jolly da fmc-django 0.8.1) e compare solo se `code` arriva da `initialFilters`, da svuotare o togliere con «Reset». Un filtro del progetto con la `key` di uno del pacchetto ne tiene il posto, se non dà i suoi `span` e `offset`. Senza, la barra è quella di sempre. Le righe sono due con `collapsibleFilters` insieme: senza, «Reset» sta nella griglia e occupa una terza riga.
- **A scomparsa** (`collapsibleFilters: true`, facoltativo): come in `fmc-crud-page`. Perché si apra con i filtri dell'indirizzo il sito li passa a `[initialFilters]` (anche i `queryParams` della rotta così come sono).
- **Scelte dei filtri**: una sola richiesta, `GET <path>choices/`, prima dell'elenco, che parte quando risponde. Se fallisce la pagina lo dice e resta usabile con ricerca, periodo e codice; un filtro dato dall'indirizzo resta, con il suo valore come unica scelta. Anche con le scelte caricate, un valore dell'indirizzo che non è fra loro si aggiunge (etichetta = valore): toglierlo allargherebbe l'elenco. Con un backend 0.7.x (`choices/` risponde 404) app, oggetto, severità e `created_by=none` non si disegnano e non si mandano: quel server li ignora o li rifiuta. Ogni riga ha un nome proprio per i pulsanti (codice, data e ora, `#id`).
- **`config`** (`FmcLogsConfig`): `path` (obbligatorio), `title`, `subtitle`, `pageSize`, `initialFilters` (l'input con lo stesso nome vince), `collapsibleFilters`, `filterGrid`, `columns` e `filters` in più; una colonna o un filtro con la stessa `key` di uno del pacchetto ne prende il posto. L'input `context` passa un `HttpContext` a ogni richiesta.

**Contratto** (`FmcLogRow`, `FmcLogChoices`):

| Richiesta                                        | Risposta                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------ |
| `GET <path>?page&page_size` e i filtri qui sopra | `{ count, results: FmcLogRow[] }`                                              |
| `GET <path>choices/`                             | `{ domains, objects, severities, entities, users }`, ognuno `{value, label}[]` |

**fmc-django**: serve la 0.8.0. Con la 0.7.x le righe si leggono (`service`, `subsystem`, `type`, `type_display` al posto dei nomi nuovi, con le sigle al posto dei nomi di app e oggetto) e funzionano ricerca, codice con i jolly e periodo: `choices/` non c'è (`404`), quindi mancano i filtri a scelta, la pagina lo dice e chiede il periodo **per giorni**, l'unico che la 0.7.x accetta. `action`, `object_id` ed `entity` da `initialFilters` filtrano; `domain`, `object_code` e `severity` sono ignorati dal server, e `created_by=none` risponde `400`.

### Dettaglio di una riga

Frase della riga, azione su `badge` di DaisyUI con il colore della gravità («Created», «Updated», «Deleted» dai testi: `actionCreated`, `actionUpdated`, `actionDeleted`; le relazioni multiple contano come modifica, le altre azioni non mostrano niente), motivi di un rifiuto, tabella delle modifiche e copia dei dati. `action` e `info` non si scrivono mai così come arrivano. Lo usa la pagina; chi ha una lista sua lo mette nella riga espansa:

```html
<fmc-log-detail [detail]="row.detail" [severity]="row.severity" [message]="row.message" />
```

- `severity` (dalla 0.8.0); `type` è il vecchio nome e vale se `severity` manca.
- `message` (facoltativo, dalla 0.5.0): il testo della riga (`message` di fmc-django 0.4.0 e dopo), in cima come testo semplice; senza, o vuoto, non compare niente. Non conta per `hasFmcLogDetail`.
- `detail.reasons` (fmc-django 0.8.0): per ogni motivo campo (con la sua etichetta), messaggio, codice e numero dei record collegati. Il codice si legge con il testo di `reasonCodes` di `FMC_LOG_TEXTS` (`required` → «Missing required value»; i codici noti sono il tipo `FmcLogReasonCode`); un codice che non c'è resta com'è, in `code`. `detail.data_labels` dà i nomi leggibili della copia; oggetti ed elenchi si mostrano a elenco, mai come JSON; i vero e falso come «Yes» e «No».
- **Date** (dalla 0.8.3): un valore che è per intero una data o una data con ora in ISO (`2027-03-31`, `2026-12-25T10:00:00+01:00`) si scrive nel formato della pagina (`31/03/2027`, `25/12/2026 10:00`), con l'ora nel fuso del browser; il resto resta com'è.
- **Decimali** (dalla 0.8.5): il segno decimale è quello della pagina (`LOCALE_ID`), senza separatore delle migliaia. Il log non dice il tipo dei campi, quindi cambiano solo i numeri con la virgola e i testi con esattamente due decimali e senza zeri iniziali (`1234.50` → `1234,50`); interi, codici, CAP, numeri di fattura e testi con un altro numero di decimali (coordinate) restano com'erano.
- I **campi automatici** (`created_by`, `created_at`, `updated_by`, `updated_at` e i `…_id` e `…_by_name`) non si mostrano né fra le modifiche né nella copia, neanche nelle righe vecchie (L31). L'id del record resta nella copia.
- `changesLabel`, `fieldLabel`, `oldLabel`, `newLabel`: come prima, vincono sul token. Sul telefono ogni modifica sta in verticale.
- `hasFmcLogDetail(detail)` dice se c'è qualcosa da aprire (modifiche, copia o motivi).
- `FMC_LOG_SEVERITY` dà il colore del `badge` (`info`, `warning`, `error`, `neutral`) per ogni gravità (`I`, `W`, `E`, `S`, `F`; `C` nelle righe vecchie).
- **Record collegati** (dalla 0.9.0, fmc-django 0.9.0): per le chiavi esterne, al posto dell'id il nome (`old_display`, `new_display` nelle modifiche; `data_display` nella copia), con l'id piccolo fra parentesi: `Contratti (#3)`. Un record che non c'è più si legge `#12`, una volta sola; senza nome resta il valore com'è.
- `detail.data_labels` dà il nome anche alle chiavi annidate, con il punto (`documents.type`, negli oggetti e negli elementi degli elenchi).
- **Valori oscurati**: il backend manda il testo fisso `[REDACTED]`, il componente non oscura niente. Dalla 0.9.0 lo scrive con `redacted` di `FMC_LOG_TEXTS` («Hidden»): un valore intero oscurato ha l'icona dell'occhio barrato e il corsivo (`.fmc-log-redacted`), così non si confonde con un dato vero; dentro una frase (`message`, motivi, nome del record, riepilogo, anche nella pagina) si sostituisce solo il testo.

### Testi e stile

Testi: `FMC_LOG_TEXTS` (dettaglio e pagina); la pagina usa anche quelli di `crud`, `table` e `form`.

```css
/* Per la pagina, in quest'ordine dopo form.css: log.css corregge misure di crud.css e table.css */
@import '@fmc/ui/styles/table.css';
@import '@fmc/ui/styles/meta-form.css';
@import '@fmc/ui/styles/crud.css';
@import '@fmc/ui/styles/log.css'; /* da solo basta a chi usa solo fmc-log-detail */

@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-log.mjs';
/* La pagina: anche fmc-ui-crud.mjs, fmc-ui-table.mjs e gli altri della pagina di gestione */
```

Token: `--brand-text`, `--brand-text-muted`, `--brand-border`, `--brand-surface`, `--brand-error-text`, `--brand-success-text`, `--brand-font-mono` e `--brand-font-body` (facoltativi). `badge`, `alert` e `loading` di DaisyUI non vanno nell'exclude; le classi `badge-info`, `badge-warning`, `badge-error`, `badge-neutral` sono scritte per intero nel codice del pacchetto. La pagina vuole `provideHttpClient`, `provideFmcCrudApi({ prefix })` e `<fmc-toast>`.

**Peso per chi usa solo il dettaglio.** La pagina e il crud non finiscono nel pacchetto dell'app (`sideEffects`). Resta però qualche kB: i file caricati dopo dei campi (`import()` di `@fmc/ui/form`, che il crud porta con sé) fanno tenere a esbuild codice che condividono e producono file mai scaricati. In un'app di prova con il solo `fmc-log-detail`: 141,2 kB (41,8 compressi), contro 129,9 (38,8) senza la dipendenza dal crud. In un'app che usa già i campi dei form la differenza non c'è.

## Finestre e pannelli (`@fmc/ui/dialog`)

Su `<dialog>` nativo con `showModal()`: il browser tiene il focus dentro e rende inerte il resto della pagina. Aspetto da `modal` e `btn` di DaisyUI, che il progetto carica con il suo tema. Le regole di chiusura (U05) stanno in `decideClose` e `CloseGuard`, senza DOM.

`fmc-dialog`, finestra di conferma o di dettaglio: Esc, la X e il clic fuori emettono `closed` (con la causa) e la pagina mette `visible` a falso; `closable` falso (es. durante un'eliminazione) toglie la X e blocca la chiusura. All'apertura il focus va sull'elemento con l'attributo `fmcDialogInitialFocus`, altrimenti sul primo campo o pulsante del contenuto (niente `autofocus`, che il lint dei progetti vieta). `fmcDialogActions` è la barra dei pulsanti (vedi «Barra dei pulsanti»): il suo stile è in `buttons.css`, che arriva con `tooltip.css`. Quando `visible` diventa falso il focus torna a chi l'ha aperta; se la pagina toglie il componente con un `@if`, il focus lo riporta la pagina. Se il browser la chiude da sé (un `cancel` che non si può fermare) vale come Esc, e si riapre se la pagina non mette `visible` a falso. I pulsanti in fondo in un elemento con `fmcDialogActions`. `inline` la disegna aperta nella pagina senza `showModal()` (catalogo statico).

```html
<fmc-dialog [visible]="true" [header]="title" [closable]="!busy()" (closed)="cancel()">
  <p>Testo</p>
  <div fmcDialogActions>
    <button type="button" class="btn btn-outline" fmcDialogInitialFocus (click)="cancel()">
      Annulla
    </button>
    <button type="button" class="btn btn-error" (click)="confirm()">Elimina</button>
  </div>
</fmc-dialog>
```

`fmc-drawer`: lo stesso sul lato sinistro, alto come lo schermo (menu su mobile); colori con `panelClass`.

I pulsanti delle finestre hanno il suggerimento (U41): il foglio `tooltip.css` va importato. La X ha `closeTip`; il sito mette `fmcTip` sui pulsanti che scrive in `fmcDialogActions`.

`fmc-form-dialog`, per ogni finestra che contiene un form. Il clic fuori non la chiude; Esc, la X e «Annulla» la chiudono subito se non ci sono modifiche, altrimenti chiedono «Chiudere senza salvare?» con il focus su «Continua a modificare».

```html
<fmc-form-dialog
  #dialog
  [visible]="editing() !== null"
  [header]="title()"
  [dirty]="form.dirty"
  (cancelled)="editing.set(null)"
  (hidden)="restoreFocus()"
>
  <app-form (cancelled)="dialog.requestClose('cancel-button')" />
</fmc-form-dialog>
```

- `dirty` lo calcola la pagina (per un form reattivo `form.dirty`, che cambia solo con le azioni dell'utente).
- `cancelled`: l'utente chiude senza salvare (dopo la conferma, se serviva); la pagina mette `visible` a falso. Dopo un salvataggio la pagina chiude da sé, senza conferma.
- `hidden`: la finestra è chiusa, il momento di riportare il focus al pulsante che l'ha aperta.
- Testi da `FMC_DIALOG_TEXTS`; per una finestra sola gli input `closeLabel`, `discardTitle`, `discardMessage`, `discardLabel`, `keepLabel`. `width` (default `min(960px, 96vw)`).

`fmc-confirm-dialog`, finestra di conferma per eliminazione, conferma `409` e azioni di riga. `confirmed` e `cancelled` non chiudono da soli: la pagina mette `visible` a falso. Esc, X e clic fuori annullano (non c'è lavoro da perdere, a differenza di `fmc-form-dialog`).

```html
<fmc-confirm-dialog
  header="Conferma eliminazione"
  message="Eliminare il cliente?"
  confirmLabel="Elimina"
  cancelLabel="Annulla"
  closeLabel="Chiudi"
  [visible]="deleting()"
  danger
  [busy]="busy()"
  [error]="error()"
  (confirmed)="remove()"
  (cancelled)="deleting.set(false)"
>
  <!-- contenuto della feature: dati del record, conflitti del 409 -->
</fmc-confirm-dialog>
```

Con `danger` il focus iniziale è su «Annulla» e il pulsante di conferma è rosso; senza, il focus è sulla conferma. Con `busy` i pulsanti si spengono e la finestra non si chiude. `error` mostra il testo in un `role="alert"` (es. il `detail` del `400` di `ProtectedError`).

### Modifiche non salvate al cambio di pagina (U29)

Il guard chiede con la finestra dell'app, mai con `window.confirm`. Guard, registrazione e servizio si importano da `@fmc/ui/unsaved-changes` (dalla 0.7.2), che non contiene componenti: le rotte stanno nel pacchetto iniziale, e da `@fmc/ui/dialog` (che li esporta ancora) ci porterebbero le finestre. Tre pezzi:

```ts
import { fmcTrackUnsavedChanges, fmcUnsavedChangesGuard } from '@fmc/ui/unsaved-changes';

// la rotta
{ path: 'customers', component: Customers, canDeactivate: [fmcUnsavedChangesGuard] }

// la pagina: si legge solo quando serve, `form.dirty` va bene anche se non è un segnale
constructor() {
  fmcTrackUnsavedChanges(() => this.form.dirty);
}
```

```html
<!-- il layout, una volta sola, accanto al router-outlet -->
<fmc-unsaved-changes-dialog />
```

- Senza modifiche si esce subito. Con modifiche: il focus parte su «Resta», Esc e la X vogliono dire resta; una sola domanda anche con due navigazioni o due guard insieme.
- Alla chiusura della scheda o al ricaricamento il browser mostra il suo avviso (`beforeunload`), solo con modifiche: è l'unico caso in cui non permette altro.
- Una pagina con `fmc-crud-page` o `fmc-users-page`: `fmcTrackUnsavedChanges(() => this.page()?.unsavedChanges() ?? false)`, con `page` un `viewChild`. La pagina di gestione non si registra da sé: chi aggiorna il pacchetto senza mettere il guard non vede nessun cambiamento.
- **Uscita voluta** (sessione scaduta che riporta all'accesso, «Esci»): passa senza domanda e chiude quella eventualmente aperta. Vale solo finché la navigazione non finisce, poi la pagina è di nuovo protetta. Per «Esci» si usa sempre; per la sessione scaduta sceglie il sito (punto «Sessione scaduta» qui sotto):

  ```ts
  inject(FmcUnsavedChanges).leaveWithoutAsking(() => router.navigate(['/login']));
  // un indirizzo intero: la promessa non finisce, così non chiede nemmeno il browser. Solo se la
  // pagina esce davvero: per uno scaricamento il guard resterebbe spento fino alla ricarica
  changes.leaveWithoutAsking(() => new Promise(() => location.assign(url)));
  ```

- **Una risposta mostrata una volta sola** (dalla 0.9.0): `inject(FmcUnsavedChanges).holdPage()` trattiene la pagina finché non arriva (il cambio di rotta è rifiutato senza domanda, chiudere la scheda avvisa; `leaveWithoutAsking` passa lo stesso) e restituisce la funzione che la libera. La usa la doppia chiave per i codici di riserva, e la libera anche quando il componente è distrutto.
- **Sessione scaduta**: sceglie il sito. `leaveWithoutAsking` non chiede niente, e ciò che non è salvato si perde senza domanda; un `navigate` semplice chiede, ma mentre la pagina è trattenuta è rifiutato in silenzio.
- `<fmc-unsaved-changes-dialog />` sta **sempre** nel layout: mai in un `@if`, in un pannello chiuso o in un contenitore nascosto, o la domanda si apre dove nessuno la vede. Se manca, con modifiche si resta dove si è, con un errore in console in sviluppo.
- Contano le modifiche di **tutte** le pagine vive registrate, non solo di quella che si lascia: si registra la pagina della rotta, non un componente del layout. Una `RouteReuseStrategy` che tiene in memoria una pagina con modifiche la fa contare ancora.
- Con il tasto Indietro del browser e il router di Angular, `withRouterConfig({ canceledNavigationResolution: 'computed' })` tiene in ordine la cronologia quando l'utente resta.
- Il pacchetto non importa `@angular/router`: il guard è una funzione che il router accetta come `CanDeactivateFn`.

Nei test jsdom non ha tutto quello che serve. Gli stub di `@fmc/ui/testing` si chiamano nel file di setup (`setupFiles` del builder `@angular/build:unit-test`):

| Stub                 | Cosa aggiunge a jsdom                                                                                    | Per                               |
| -------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `stubNativeDialog()` | `showModal()` e `close()` di `<dialog>`                                                                  | finestre e pannelli               |
| `stubPopover()`      | `showPopover()`, `hidePopover()`, `togglePopover()`, l'attributo `data-popover-open` e l'evento `toggle` | suggerimenti e pannelli flottanti |

`stubPopover()` restituisce la funzione che lo toglie, per provare il ripiego senza Popover.

Per scegliere in `fmc-select-field` (e in un `fmc-autocomplete-field`), nei test:

```ts
chooseOption('.fmc-crud-filters [role="combobox"]', 'Attivi');
chooseOption(el.querySelector('#kind')!, /azienda/i);
expect(optionLabels(el.querySelector('fmc-select-field')!)).toEqual(['Select…', 'Uno', 'Due']);
```

- Il campo si dà come elemento (`fmc-select-field`, il suo `combobox` o un contenitore con un solo campo) o come selettore CSS cercato nel documento.
- `chooseOption` apre l'elenco, clicca la voce con quel testo (intero, o `RegExp`) e lo lascia chiuso; `optionLabels` dà i testi delle voci nell'ordine in cui si vedono. In un autocompletamento, una voce oltre le `maxRows` righe viene cercata scrivendone il testo.
- Sono **sincrone**, anche in un test zoneless: disegnano con `TestBed.tick()` prima e dopo, senza `detectChanges()`. Ciò che la scelta avvia (richieste, timer) resta al test.
- Lanciano un errore se la voce manca o è disabilitata, se il campo è disabilitato o in sola lettura, o se il selettore trova più campi.
- La scelta porta il focus sul campo, come un clic.

Un `fmc-amount-field` non ha bisogno di un aiuto proprio: si scrive nel suo `input` come in un campo di testo, e `blur` (o `change`) lo riscrive nel formato della pagina:

```ts
input.value = '1234,5';
input.dispatchEvent(new Event('input')); // il valore del controllo è già 1234.5
input.dispatchEvent(new Event('change')); // il testo diventa «1.234,50»
```

Per un `fmc-date-field` scritto come testo (data, data e ora, mese e anno) e per `fmc-date-range-field`:

```ts
setDateField('.fmc-crud-filters fmc-date-field', '2026-03-05');
setDateField(el.querySelector('#due')!, '31/02/2026'); // per provare un errore
setDateField('#due', null); // svuota
setDateField('#meeting', '2026-03-05T14:30'); // withTime
setDateField('#start', '2026-03'); // year-month
setDateField('fmc-date-range-field', '2026-03-05', 'from'); // o 'to', o l'input `#period-from`
```

- Il valore è quello ISO del campo (uguale in ogni lingua, la scelta più semplice) o il testo che scriverebbe la persona nel formato della pagina; `null` svuota. Scrive nel campo senza aprire il pannello; un testo valido resta nel formato della pagina.
- Il campo si dà come elemento (`fmc-date-field`, il suo `input` o un contenitore con un solo campo data) o come selettore CSS; di un intervallo si dà un estremo, o l'intervallo e il terzo argomento. È **sincrona** come `chooseOption`; non dà il focus e non segna il controllo come toccato. Lancia un errore se il campo è disabilitato o in sola lettura, o se trova zero o più campi. I modi `year` e `month` sono select: per loro `chooseOption`.

## Esito delle operazioni (`@fmc/ui/feedback`)

L'esito di un'azione è un messaggio in testa alla pagina o alla scheda (`fmc-message`) **e** un toast (U10). Gli scheletri (`crud`, `meta-form`, `users`, `settings`, `mfa`) lo fanno da sé.

```css
@import '@fmc/ui/styles/tooltip.css'; /* suggerimento della X di toast e messaggio */
/* classi `alert` di DaisyUI scritte nel pacchetto */
@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-feedback.mjs';
```

**Messaggio** (`fmc-message`): `severity` (`success`, `info`, `warn`, `error`; default `info`), `summary` (`null` = niente, e non occupa spazio), `detail`, `closable` (default sì), `closeLabel`, output `closed` (la X non toglie da sé: lo fa chi svuota `summary`, che sposta anche il focus). La regione `role="status"` è nella pagina anche vuota; un errore è un `role="alert"`. Il progetto non mette `alert` nell'exclude di DaisyUI.

```ts
protected readonly message = new FmcMessageState(); // success(), error(), show(), clear()
```

```html
<fmc-message
  [severity]="message.severity()"
  [summary]="message.summary()"
  [detail]="message.detail()"
  (closed)="message.clear()"
/>
```

`clear()` si chiama quando comincia l'azione dopo, così le stesse parole dette due volte si annunciano due volte.

**Toast**: senza PrimeNG. `fmc-toast` una volta nel layout (`top` per la distanza dall'alto; `align`, `start`, `center` o `end` di default, per il lato; `--fmc-toast-gutter`, 16px, per la distanza dai lati, es. `fmc-toast { --fmc-toast-gutter: 4rem; }`; il nome della X da `FMC_TOAST_TEXTS`); gli scheletri chiamano `FmcToastService.add()` con la stessa forma di `MessageService` di PrimeNG:

```ts
inject(FmcToastService).add({
  severity: 'success',
  summary: 'Salvataggio completato.',
  life: 4000,
});
```

`addForRecord(name, message)` (dalla 0.8.4) è il toast di qualcosa che riguarda un record, per chi non è più sulla sua pagina: il testo è `recordOutcome` di `FMC_TOAST_TEXTS` (`{name}: {outcome}`), e un errore o un avviso resta finché non si chiude.

**Al logout voluto il sito chiama `inject(FmcToastService).clear()`, mai alla scadenza della sessione**: un errore rimasto a schermo nomina un record e non deve comparire sulla pagina di accesso di un altro, mentre chi è fuori perché la sessione è scaduta deve ancora leggerlo. Dalla 0.9.0 toglie anche l'esito delle scritture ancora in viaggio di `fmc-meta-form`, `fmc-crud-page` e `fmc-app-settings` (non ancora quelle di `fmc-users-page`, doppia chiave e cambio obbligato della password). Un sito fa lo stesso per le sue scritture: `const since = toasts.mark()` quando la richiesta parte, poi `toasts.add(messaggio, since)` (o `addForRecord(nome, messaggio, since)`). Se nel frattempo c'è stato un `clear()`, un successo o un avviso non si mostra; un **errore** (`severity: 'error'`) non va perso: compare `failedAfterClear` di `FMC_TOAST_TEXTS` («A change did not complete.»), senza nome del record né dettaglio, una volta sola per `clear()`, finché non si chiude (serve `fmc-toast` fuori dal layout riservato).

Gravità `success`, `info`, `warn`, `error`; `life` in millisecondi (4000 se manca, 0 finché non si chiude con la X). Con il mouse o il focus sui messaggi la scadenza si ferma (`pause`, `resume`). Il contenitore ha `role="status"` ed esiste anche vuoto, così il lettore di schermo annuncia i messaggi; un errore ha anche `role="alert"`. `inline` lo mette nella pagina invece che fisso in alto a destra (catalogo statico). Token: `--brand-{success,info,warning,error}-{bg,text,border}`.

- **Sopra le finestre**: con un messaggio il contenitore è un `popover="manual"`, quindi sta nel top layer, anche sopra una finestra modale aperta dopo (si riapre; non tocca il focus). Vuoto è chiuso; la regione annunciata sta fuori dal popover e c'è sempre. Una regola del sito su `fmc-toast` (`position`, `z-index`) non lo sposta. Senza l'API Popover resta `position: fixed` come prima.
- **Dentro una finestra modale il toast è inerte**: si vede, non si annuncia e la sua X non riceve il clic, che passa a ciò che c'è sotto (lo sfondo della finestra: quelle che si chiudono con il clic fuori si chiudono). A finestra chiusa la X funziona. Ciò che va letto o fatto dentro una finestra si scrive nella finestra.
- **Limite noto: la X del toast sopra una finestra.** Con aperti una `fmc-confirm-dialog` o un `fmc-dialog` con `closeOnBackdrop` di default, il clic sulla X del toast **chiude la finestra** e ciò che vi era scritto si perde. Una conferma viene annullata, mai confermata. `fmc-form-dialog` non si chiude con il clic fuori.
- **`announce: false`**: toast solo visivo, per parole che annuncia già un altro elemento (`fmc-message`); è fuori dall'albero di accessibilità e la sua X fuori dal Tab, quindi vuole una `life`.

## Chi e quando (`@fmc/ui/record`)

`fmc-record-stamp` (U40): «Created by {name} on {date}» e «Updated by {name} on {date}» in piccolo, sola lettura. `fmc-meta-form` lo mette in fondo alla modifica e `fmc-crud-page` in fondo al dettaglio; una pagina con un dettaglio suo lo mette da sé:

```html
<fmc-record-stamp [record]="customer()" />
```

- **Campi del record** (contratto con il backend): `created_by` e `updated_by` **testo** (o `created_by_name` e `updated_by_name`, che vincono), `created_at` e `updated_at` in ISO. Un id numerico o un oggetto come autore non si mostrano (resta «Created on {date}»); senza data resta «Created by {name}»; una data non valida non si scrive; senza niente il componente non occupa spazio.
- **«Updated» si tace** quando non dice altro da «Created»: stesso autore (o nessuno) e meno di un secondo di distanza, o nessuna data. Così un record appena creato ha una riga sola.
- **Data** nel formato dei campi data (`LOCALE_ID`), con l'ora nel fuso del browser; un valore con il solo giorno resta quel giorno.
- **Testi** dal token `FMC_RECORD_TEXTS`; colore dal token `--brand-text-muted`. Lo stile è nel componente: nessun foglio da importare.
- Funzioni: `fmcStampKeys(record)` (i campi che il timbro ha preso, per non ripeterli) e `fmcStampFields(risposta)` (solo quei campi, per chi li conserva: una risposta può portare un segreto).

## Paginatore (`@fmc/ui/paginator`)

`fmc-paginator`, senza PrimeNG: resoconto («Page 1 of 2 · 86 items»), pulsanti prima, precedente, le cinque pagine attorno alla corrente (`aria-current="page"`), successiva, ultima e la scelta delle righe per pagina. Pagine numerate da 1. Con più di 5 pagine (`FMC_PAGINATOR_GOTO_FROM`) c'è anche il campo «Go to page», con il pulsante o Invio: un numero fuori da 1…ultima lo dice sotto il campo (`role="alert"`) e la pagina non cambia.

```html
<fmc-paginator
  [page]="page()"
  [pageSize]="pageSize()"
  [total]="count()"
  [pageSizeOptions]="[25, 50, 100]"
  (pageChange)="load($event.page, $event.pageSize)"
/>
```

Sul telefono (`pointer: coarse`) pulsanti, select e campo hanno un'area di tocco di 44×44 px senza cambiare aspetto (alti 40 px; select e campo stanno dentro un `label` senza testo, classe `fmc-paginator-field`).

I pulsanti hanno il suggerimento (U41; input `firstTip`, `prevTip`, `nextTip`, `lastTip`, `pageTip` con `{page}`, `gotoTip`): si importa `@import '@fmc/ui/styles/tooltip.css';`.

`pageChange` porta pagina e righe; cambiando le righe si riparte dalla prima. Testi da `FMC_PAGINATOR_TEXTS`; per un paginatore solo gli input `report`, `pageLabel` (segnaposto `{page}`, `{pages}`, `{total}`), `navLabel`, `firstLabel`, `prevLabel`, `nextLabel`, `lastLabel`, `sizeLabel`, `gotoLabel`, `gotoButton`, `gotoError` (segnaposto `{pages}`). Token: `--brand-bg`, `--brand-surface`, `--brand-text`, `--brand-text-muted`, `--brand-primary-soft`, `--brand-field-*` (facoltativi).

## Schede (`@fmc/ui/tabs`)

Due varianti, scelte con `variant`: `lift` (schede attaccate al contenuto, `tabs-lift` di DaisyUI: la scheda attiva ha colori pieni e il riquadro sotto ha il suo bordo) e `menu` (voci in fila, l'attiva sottolineata, contenuto separato sotto, `tabs-border`). Due modi d'uso. Il pacchetto non dipende da `@angular/router`.

Navigazione fra pagine: il progetto proietta i link e ci mette il router; lo stile della scheda attiva si aggancia a `aria-current="page"`.

```html
<nav fmcTabs variant="lift" label="Customer sections">
  <a fmcTab routerLink="info" routerLinkActive ariaCurrentWhenActive="page">Info</a>
  <a fmcTab routerLink="hours" routerLinkActive ariaCurrentWhenActive="page">Hours</a>
</nav>
<div fmcTabsPanel variant="lift"><router-outlet /></div>
```

- `nav[fmcTabs]` (`variant`, `label` obbligatoria): `nav` con `aria-label` e `aria-current`, **non** `role="tablist"` (sono link a pagine). `a[fmcTab]` o `button[fmcTab]` è la scheda; `[fmcTabsPanel]` (`variant`) il riquadro del contenuto con l'aspetto della variante.

Schede locali (il contenuto sta nella stessa pagina):

```html
<fmc-tab-group variant="menu" label="Customer" [(selectedIndex)]="index">
  <fmc-tab label="Info">...</fmc-tab>
  <fmc-tab label="Hours">...</fmc-tab>
</fmc-tab-group>
```

- `fmc-tab-group`: `variant`, `label` (nome del `tablist`), `selectedIndex` (da 0, `model`: indice iniziale e output `selectedIndexChange`; fuori intervallo si ferma ai bordi e emette l'indice vero; se una scheda si toglie o si aggiunge prima di quella aperta, resta aperta la stessa scheda). `label` è obbligatoria. `fmc-tab`: `label` obbligatoria, il contenuto è il pannello; le `fmc-tab` sono **solo figli diretti** del gruppo (anche dentro `@if` e `@for`), così due gruppi uno dentro l'altro non si confondono. Le combinazioni con Alt, Ctrl, Cmd o Maiusc non sono intercettate.
- ARIA completo: `tablist`, `tab`, `tabpanel`, `aria-selected`, `aria-controls` e `aria-labelledby`, una sola scheda nel Tab (`tabindex` mobile). Frecce sinistra e destra (con giro), Home e Fine. **Attivazione automatica** col focus: i pannelli sono già nella pagina, non c'è niente da aspettare; clic, Invio e Spazio aprono la scheda come sempre. I pannelli non attivi restano con `hidden`, così i campi tengono i valori.

Telefono: le schede non vanno a capo ma scorrono in orizzontale, l'area di tocco è di almeno 44 px, la scheda attiva si porta in vista dopo il rendering (solo nel browser e solo se le schede sono più larghe del contenitore) con `scrollTo` sul contenitore, calcolato a mano, senza `scrollIntoView` che sposterebbe anche la pagina; l'attiva resta fuori dalla sfumatura (margine di 32 px). Una sfumatura sul bordo compare solo dalla parte dove c'è altro da scorrere e segue schede aggiunte, tolte o rinominate e i font caricati dopo. Niente `select`. **Solo da sinistra a destra**: scorrimento e sfumature non gestiscono l'RTL.

Stile: un foglio da importare nel CSS globale del progetto, dopo i token (come `form.css`), in `@layer utilities` e a specificità zero con `:where()` (le regole scritte direttamente in `utilities` vincono sui sotto-layer di DaisyUI, dove sta `.tab`):

```css
@import '@fmc/ui/styles/tabs.css';
```

Nella variante `lift` la scheda attiva ha fondo `--brand-primary`, testo `--brand-on-primary` e una barra di 3 px in alto dello stesso colore del testo; col giallo `#ffc451` e il nero `#151515` il contrasto è 11,5:1.

Token: `--brand-bg`, `--brand-border`, `--brand-text`, `--brand-text-muted`, `--brand-primary`, `--brand-on-primary`, facoltativo `--brand-field-radius`. Il progetto fa leggere a Tailwind il codice del pacchetto, dove `tabs`, `tab`, `tabs-lift` e `tabs-border` sono scritti per intero: `@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-tabs.mjs';`, e **non mette `tab` e `tabs` nell'exclude di DaisyUI**. Un esempio per variante e modo d'uso sta nel catalogo.

Nei test di un sito (TestBed) i pulsanti delle schede ci sono dalla 0.8.5: si clicca `[role="tab"]` e il pannello aperto è il `[role="tabpanel"]` senza `hidden`.

## Valore da copiare (`@fmc/ui/clipboard`, dalla 0.8.5)

```html
<fmc-copy-value label="Server user" [value]="user()" placeholder="Not set" />
```

- `label` (obbligatoria), `value` (testo, `null` o vuoto), `placeholder` (ciò che si vede senza valore, di default `—`). Senza valore il pulsante è spento e descritto dal segnaposto.
- Il testo si seleziona intero con un clic. Il pulsante a icona si chiama «Copy {label}», ha il suggerimento e col tocco è di 44 px; l'esito («Copied.», o l'invito a copiare a mano) si scrive sotto ed è annunciato (`role="status"`).
- **Non è per i segreti**: il valore resta a schermo.
- `fmcCopyText(testo)` mette un testo negli appunti e dice `false` se il browser rifiuta; non scrive in console.

Testi: `FMC_COPY_TEXTS`. Stile: `@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-clipboard.mjs';` e `tooltip.css` (lo importa già `form.css`).

## Orari di apertura (`@fmc/ui/opening-hours`)

Campo `fmc-opening-hours-field` per gli orari settimanali, come nelle schede di Google Business. Estende `FmcFieldBase` (`label`, `help`, `tooltip`, `required`, `readonly`, `error`, disabilitato dal form) e si usa con i form reattivi. Nessuna peer nuova.

```html
<fmc-opening-hours-field
  formControlName="weekly_hours"
  label="Opening hours"
  [serverErrors]="serverErrors().weekly_hours"
/>
```

Valore, identico in lettura e in scrittura (contratto con il backend): sempre i sette giorni, dal lunedì.

```ts
{ monday: { all_day: false, intervals: [{ opens: '09:00', closes: '13:00' }, { opens: '14:00', closes: '18:00' }] },
  tuesday: { all_day: true, intervals: [] },       // aperto 24 ore
  wednesday: { all_day: false, intervals: [] },    // chiuso
  … sunday }
```

`null`, un valore incompleto o un giorno mancante valgono giorni chiusi. Un intervallo con `closes` prima di `opens` passa la mezzanotte (finisce il giorno dopo); `00:00` come chiusura è la fine della giornata; `opens` uguale a `closes` non è valido. Il campo emette a ogni modifica anche un valore incompleto (un'ora vuota `''`), e il controllo resta non valido finché c'è un errore.

- `allowCopy` (default `true`): a `false` non ci sono il pulsante «Copy to other days» né il riquadro; se si spegne a riquadro aperto (o col focus su un pulsante «Copia») il riquadro si chiude e il focus passa all'interruttore di quel giorno.
- Per ogni giorno: interruttore `role="switch"` (nome accessibile = il giorno, stato in `aria-checked`) con il testo visibile «Open»/«Closed», «Open 24 hours», uno o più intervalli con due campi `type="time"` (passo di 5 minuti, valori liberi ammessi), «Add interval», pulsante con la sola icona per toglierlo, «(next day)» quando passa la mezzanotte e «Copy to other days» (riquadro con le caselle dei giorni, «All days», «Monday to Friday», «Copy», «Cancel»). Aprendo un giorno chiuso compare 09:00-18:00; richiuderlo e riaprirlo nella stessa sessione restituisce gli intervalli di prima (anche le 24 ore); togliere l'ultimo intervallo chiude il giorno.
- Controlli immediati, gli stessi del piano (il backend deve fare gli stessi), accanto all'intervallo o al giorno: ora mancante, apertura uguale a chiusura, sovrapposizione fra intervalli dello stesso giorno e con ciò che sfora dal giorno prima (settimana circolare: domenica → lunedì; un giorno 24 ore si sovrappone a ciò che sfora dal giorno prima; intervalli che si toccano vanno bene). Le chiavi di errore del controllo sono `openingHours` (errori locali) e `openingHoursServer`. La logica è in funzioni pure (`hours-logic.ts`); il punto d'ingresso esporta solo `FMC_WEEKDAYS`, `emptyWeek`, `normalizeWeek`, `validateWeek`, `intervalSpan`, `crossesMidnight`, `copyDay`, `copyPreset`, `normalizeServerErrors`, `weekdayName`, i tipi (`FmcWeeklyHours`, `FmcDayHours`, `FmcHoursInterval`, `FmcWeekday`, `FmcHoursError`, `FmcHoursErrorCode`, `FmcHoursServerErrors`, `FmcDayServerErrors`), il componente e il token dei testi.
- `serverErrors`: per giorno una lista di testi (`{ friday: ['…'] }`) oppure un oggetto indice → lista (`{ tuesday: { '1': ['…'] } }`, indice **da 0**, come gli elementi di `intervals`). Si mostrano sul giorno e sull'intervallo giusto (un indice che non c'è finisce sul giorno: un errore non si perde) e spariscono quando l'utente modifica quel giorno; il controllo è non valido finché ce n'è uno visibile. Un nuovo valore di `serverErrors` li mostra di nuovo; quando il form scrive un valore (`reset`, `setValue`) spariscono, perché riguardavano il valore di prima (la prima scrittura, quella iniziale, no). Le ore si leggono a ogni `input` e a `change` (come `fmc-time-field`, per iOS); un'ora scritta a metà non si azzera mentre si scrive, e uscendo dal campo così vale «ora mancante».
- Accessibilità: un `fieldset` con `legend` per giorno; campi ora con nome «Tuesday, interval 2, opening time»; `aria-invalid` e `aria-describedby` sull'errore; il focus va al nuovo campo apertura dopo «Add interval», al campo dell'intervallo vicino (o all'interruttore se il giorno si chiude) dopo averne tolto uno, al pulsante «Copy…» dopo la copia (annunciata in una sola regione `aria-live`). Tastiera completa (Esc chiude il riquadro della copia senza chiudere una finestra intorno), aree di tocco di 44 px, nessuno scorrimento laterale a 390 px né in una finestra di circa 300 px; il layout segue la larghezza del campo (container query): da 34rem il giorno sta a sinistra e gli intervalli a destra. `prefers-reduced-motion` e `forced-colors` rispettati (la maniglia dell'interruttore cambia posizione, non solo colore).
- Sola lettura: un elenco leggibile dei giorni con gli orari. Zoneless, `OnPush`, senza API del browser fuori dagli eventi (SSR).
- Giorni della settimana da `Intl` con `LOCALE_ID` (lingua della pagina, iniziale maiuscola); gli altri testi dal token `FMC_OPENING_HOURS_TEXTS` (`FmcOpeningHoursTexts`, default in inglese `FMC_OPENING_HOURS_TEXTS_EN`, tipo completo): `open`, `closed`, `open24`, `openingLabel`, `closingLabel`, `nextDay`, `addInterval`, `addIntervalLabel`, `removeIntervalLabel`, `copy`, `copyLabel`, `copyTitle`, `copyAll`, `copyWeekdays`, `copyConfirm`, `copyCancel`, `copied`, `intervalRemoved`, `errorMissing`, `errorEqual`, `errorOverlap`, `errorOverlapPrevious` (segnaposto `{day}`, `{n}`, `{days}`).

Larghezza: l'host del campo ha `container-type: inline-size` (il layout segue la larghezza del campo, non quella della pagina), quindi vuole una larghezza definita dal contenitore. Il foglio gli dà `width: 100%`; in una riga flex o in una cella che si adatta al contenuto va messo in una colonna con la sua larghezza, altrimenti si restringe.

Stile: foglio da importare dopo `form.css` (riusa `.fmc-input`, `.fmc-checkbox`, errori e aiuto), in `@layer components` e a specificità zero:

```css
@import '@fmc/ui/styles/form.css';
@import '@fmc/ui/styles/opening-hours.css';
```

Token: quelli dei campi (`--brand-field-text`, `-bg`, `-border`, `-focus`, `-ring`, `-radius`), nessuno nuovo. Il catalogo ha un esempio per ogni caso (vuoto, compilato, 24 ore, oltre la mezzanotte, errori locali e del server, disabilitato, sola lettura).

## Riordino delle righe (`@fmc/ui/reorder`)

Per cambiare l'ordine delle righe di una tabella (o di un elenco) con il trascinamento e con i pulsanti Su e Giù. Usa il drag-drop di **Angular CDK**, ma il progetto non lo conosce: usa solo tre elementi del pacchetto.

```html
<tbody fmcReorderList [items]="items()" [disabled]="saving()" (reordered)="reorder($event)">
  @for (row of rows(); track row.id) {
  <tr [fmcReorderRow]="row.id">
    <td><fmc-reorder-buttons /></td>
    <td>{{ row.name }}</td>
  </tr>
  }
</tbody>
```

```ts
protected readonly saving = signal(false);
protected readonly items = computed(() => this.rows().map((r) => ({ id: r.id, name: r.name })));

protected reorder(event: FmcReorderEvent): void {
  const previous = this.rows();
  // Subito, così la tabella risponde; durante il salvataggio l'elenco è spento
  this.rows.set(event.ids.map((id) => previous.find((r) => r.id === id)!));
  this.saving.set(true);
  this.api
    .reorder(event.ids)
    .pipe(finalize(() => this.saving.set(false)))
    .subscribe({
      // Salvataggio fallito: si rimette l'ordine di prima; la libreria annuncia che la riga non
      // si è spostata e rimette il focus; l'errore lo dice il progetto
      error: () => {
        this.rows.set(previous);
        this.toasts.add({ severity: 'error', summary: 'Order not saved.' });
      },
    });
}
```

- `[fmcReorderList]` (sul contenitore: `tbody`, `ul`): `items` (obbligatorio, `{ id, name }[]` nell'ordine attuale: `name` è quello letto ai lettori di schermo), `disabled`, output `reordered` con `{ ids, previousIndex, currentIndex, id }` (`ids` è l'ordine nuovo; indici da 0). **La libreria non salva niente**: propone l'ordine, il progetto lo applica (e rimette il vecchio se il salvataggio fallisce). `items` va passato come elenco nuovo a ogni cambio, mai modificato sul posto. Un `name` vuoto si legge come il numero della riga.
- `[fmcReorderRow]="id"` sulla riga (`tr`, `li`): `id` unico, lo stesso di `items`. Gli id si confrontano con `===`: tutti numeri o tutte stringhe, mai misti (`1` e `'1'` sono righe diverse).
- Partenza e arrivo si ricavano dagli id delle righe nel DOM, non dagli indici del CDK. Se le righe nella pagina non sono quelle di `items` (stessi id, stesso ordine: per esempio una riga senza `[fmcReorderRow]` o un filtro applicato solo a una delle due), non esce nessuna proposta e in sviluppo la console dice perché (`console.error`).
- Clic ripetuti: dopo un clic sui pulsanti ogni altro clic si ignora fino al rendering successivo (non c'è un tempo): due clic nello stesso ciclo danno una sola proposta, e dopo un rifiuto si può riprovare subito. Il trascinamento non ha questo blocco. Non si cambia `items` durante un trascinamento.
- `[disabled]` durante il salvataggio è l'uso previsto: spegne pulsanti e trascinamento. Una proposta si collega a un cambio di `items` per 10 secondi (dalla proposta, dalla sua applicazione e dalla fine del salvataggio); con l'elenco spento (`[disabled]`) non c'è limite, e la finestra riparte quando si riaccende. Passata la finestra, un cambio di `items` non collegato non annuncia e non muove il focus.
- L'annuncio dell'errore di salvataggio («Order not saved») lo fa il progetto (toast o simili); la libreria annuncia solo che la riga è tornata al suo posto.
- `fmc-reorder-buttons` in una cella della riga: maniglia di trascinamento, «Su» e «Giù».
- `fmcMoveItem(items, from, to)`: funzione pura che sposta un elemento e restituisce un elenco nuovo (`to` si ferma ai bordi, `from` fuori dall'elenco lascia tutto com'è).
- Accessibilità: la tastiera usa i pulsanti (`type="button"`, nome «Move up: {name}»); la maniglia è `aria-hidden` e fuori dal Tab. Sulla prima e sull'ultima riga, e a elenco disabilitato, i pulsanti restano nel Tab con `aria-disabled="true"` (non `disabled`: un pulsante che ha il focus e si disabilita lo fa perdere) e il clic non fa niente. Dopo uno spostamento coi pulsanti il focus torna sullo stesso pulsante della stessa riga, anche se il progetto ridisegna tutte le righe o applica l'ordine dopo il salvataggio; solo se il focus era su quel pulsante o si è perso sul `body` (il pulsante è stato tolto o spostato nella pagina) e l'utente non ha toccato o cliccato altrove dopo il clic: se è su un altro elemento, anche della stessa tabella, o ha cliccato un'area vuota, non glielo si toglie. Lo spostamento si annuncia in una regione `aria-live="polite"` («{name}: position {position} of {total}», anche dopo un trascinamento) **quando `items` ha davvero l'ordine proposto**, non al clic; se poi il progetto rimette l'ordine di prima («{name}: not moved, position {position} of {total}») il focus torna anche in quel secondo cambio. Se `items` non cambia (ordine rifiutato) non si annuncia niente. Il focus non si rimette se l'utente ha cliccato o toccato altrove dopo il clic sul pulsante. Aree di tocco di 44 px; `touch-action: none` solo sulla maniglia, quindi sul telefono la pagina scorre dappertutto tranne che lì. Con `prefers-reduced-motion: reduce` niente animazioni. I pulsanti spenti sono attenuati nel colore (non con `opacity`), l'anello del focus resta pieno e ha il colore del testo.
- Testi (`moveUp`, `moveDown`, `moved`, `notMoved`, segnaposto `{name}`, `{position}`, `{total}`) in inglese, da tradurre con il token `FMC_REORDER_TEXTS` (tipo `FmcReorderTexts`, default `FMC_REORDER_TEXTS_EN`).
- **Peer facoltativa**: `@angular/cdk` (`>=22 <25`, la versione abbinata ad Angular) serve solo a chi importa `@fmc/ui/reorder`; gli altri punti di ingresso, catalogo compreso, non lo importano. Chi lo usa lo installa (`npm install @angular/cdk`). Licenza del CDK: MIT.
- L'anteprima del trascinamento di una riga di tabella è la riga stessa, con le larghezze delle celle conservate (il CDK la copia fuori dalla tabella e le celle altrimenti collasserebbero). Solo da sinistra a destra (niente RTL).

Stile: un foglio da importare nel CSS globale dopo i token, in `@layer components` e a specificità zero (come `form.css`); non serve nessun `@source`:

```css
@import '@fmc/ui/styles/tooltip.css'; /* suggerimenti di «Su» e «Giù» */
@import '@fmc/ui/styles/reorder.css';
```

Token: `--brand-bg`, `--brand-border`, `--brand-text`, `--brand-text-muted`, facoltativo `--brand-field-radius`.

Catalogo: la sezione «Row reorder» sta in `FmcReorderCatalog` (`fmc-reorder-catalog`), che il progetto mette nello slot `[fmcCatalogReorder]` di `fmc-catalog` solo se usa il riordino: così il catalogo non importa il CDK.

## Ritaglio delle immagini (`@fmc/ui/crop`)

Per le immagini che il backend vuole con una proporzione fissa (la foto di un dipendente, quadrata). Il campo `fmc-file-field` ha l'input `aspectRatio` (larghezza diviso altezza, per esempio `1`; dai metadati del backend arriva come `aspect_ratio`): quando c'è e l'utente sceglie un'immagine, si apre la finestra di ritaglio, e il valore del campo è il file ritagliato. Usa **ngx-image-cropper** (MIT) solo dentro la finestra.

```ts
// app.config.ts, o i provider della rotta lazy dei form con immagini
import { provideFmcImageCropper } from '@fmc/ui/crop';
providers: [provideFmcImageCropper()];
```

```html
<fmc-file-field
  fieldId="photo"
  label="Photo"
  image
  accept="image/*"
  [maxSize]="meta.max_size"
  [aspectRatio]="meta.aspect_ratio"
  [cropMaxSize]="1024"
  [formControl]="photo"
/>
```

- **Un fornitore, non un import**: `@fmc/ui/form` non importa `@fmc/ui/crop` (richiederebbe la peer a tutti): il campo cerca il token `FMC_IMAGE_CROPPER` (`FmcImageCropper`, tipi `FmcImageCropRequest` e `FmcImageCropResult`), che `provideFmcImageCropper()` registra. Senza fornitore il campo con `aspectRatio` funziona come prima (il file va com'è) e in sviluppo lo dice con `console.warn`, una volta. Il codice della finestra e la libreria si caricano con `import()` alla prima immagine scelta: un pezzo a parte, mai nel pacchetto iniziale; `provideFmcImageCropper()` da solo non carica niente.
- **La finestra** è `fmc-dialog` (focus dentro, Esc, focus che torna al campo; il clic fuori non la chiude). Il riquadro ha la proporzione del campo. Si sposta trascinandolo (mouse e dito) o con le frecce quando ha il focus (cifre 1-9 cambiano il passo; Maiusc + frecce lo ridimensionano); il pizzico con due dita lo ridimensiona. **Lo zoom è la misura del riquadro**: il cursore (da 1× a 4×, usabile da tastiera) e i pulsanti + e − lo rimpiccioliscono attorno al suo centro; l'immagine non si ingrandisce, così ogni punto resta raggiungibile e il file ha la risoluzione dell'originale. Le maniglie di ridimensionamento della libreria sono spente (6 px, inutili col dito). «Cancel», Esc e la X chiudono senza cambiare niente: restano il file e l'anteprima di prima. «Use this area» è spento finché l'immagine non è pronta (i testi sono quelli di `FMC_CROP_TEXTS`, in inglese di default).
- **Si apre sempre**, anche se l'immagine ha già la proporzione giusta: il file che esce è comunque nuovo (lato maggiore al massimo `cropMaxSize`, senza dati EXIF, quindi senza la posizione GPS della foto) e l'utente può voler inquadrare meglio. Saltare la finestra sarebbe più comodo solo nel caso raro di un quadrato già pulito.
- **Il file in uscita**: un `File` con il nome originale (l'estensione si corregge se non è quella del tipo); stesso tipo se è JPEG, PNG o WebP, altrimenti PNG; lato maggiore al massimo `cropMaxSize` (default 1024, mai ingrandito; un valore vuoto, zero, negativo o non numerico vale il default); **proporzione in pixel interi entro l'1 %** (per 1:1 i lati sono uguali; per le altre si cerca la coppia di interi che rispetta la tolleranza del backend, accorciando se serve il lato lungo; se nessuna la rispetta, l'immagine è troppo piccola e il campo lo dice); orientamento EXIF già applicato e metadati tolti; sfondo bianco sotto un JPEG. Qualità 0,92 per JPEG e WebP.
- **Controlli**: con il ritaglio attivo, sul file scelto (prima della finestra) valgono il tipo (`accept`) e un tetto di sicurezza di 50 MB (`FMC_CROP_MAX_INPUT_SIZE`), **non** `maxSize`: una foto da telefono pesa 3-12 MB e dopo il ritaglio ne pesa 200 KB, quindi il limite del backend è sul file ritagliato (insieme al tipo); un ritaglio che pesa troppo esce dal form con il messaggio del peso. Senza fornitore, `maxSize` vale sul file scelto come sempre. Un file che il browser non decodifica (o non è un'immagine) dà un errore sul campo (`fileCrop`, testo `unreadable`), non una finestra vuota; un'immagine con un lato di meno di 2 pixel, o troppo piccola perché esista una misura intera con la proporzione entro l'1 %, dà `tooSmall`; se il pezzo di codice della finestra non si carica (rete, sito aggiornato) dà `loadFailed`, che invita a ricaricare la pagina.
- **Foto grandi**: prima di darla alla libreria, l'immagine si riduce (`createImageBitmap` con `imageOrientation: 'from-image'`, o l'elemento `img` su un canvas) al lato che conserva `cropMaxSize` con lo zoom più spinto (`cropMaxSize` × 4), non oltre 4096 px e con meno di 16 milioni di pixel: una foto da 48 MP ritagliata a piena risoluzione blocca la pagina e su iOS, oltre circa 16,7 MP, il canvas resta vuoto e si caricherebbe un quadrato bianco. L'immagine ridotta ha già l'EXIF applicato; una già piccola non si ricomprime (resta il file scelto), una grande resta JPEG se era JPEG e altrimenti PNG (la trasparenza resta). Se la riduzione non riesce o il canvas esce vuoto, errore `failed` sul campo, mai un file bianco. **GIF e SVG non si ritagliano** (una GIF animata perderebbe l'animazione, un SVG i vettori): il campo li rifiuta con il testo `unsupported`; un progetto che vuole ammetterli li lascia fuori da `aspectRatio` o li toglie da `accept`. PNG e WebP animati si ritagliano sul primo fotogramma.
- **Memoria**: la libreria di ritaglio crea indirizzi `blob:` per l'immagine, non li libera e li comunica solo con l'evento `imageLoaded`. Non si tocca niente di globale (`URL.createObjectURL` resta quella del browser): la finestra libera gli indirizzi di `imageLoaded` quando viene distrutta, e quello del ritaglio finito subito dopo l'uso. Alla chiusura il risultato torna subito al campo e il focus torna al campo; la finestra sparisce dallo schermo (`<dialog>` chiuso, elemento `hidden`, `inert` e `aria-hidden`: né Tab né lettori di schermo lo raggiungono), ma il componente con la libreria si distrugge solo quando arriva `imageLoaded` o `loadImageFailed`, o dopo 10 secondi (`FMC_CROP_RELEASE_MS`): distrutto prima, l'indirizzo non si conoscerebbe mai. Se l'immagine non è ancora stata data alla libreria (riduzione in corso) non c'è niente da aspettare. **Limite**: se la libreria non riesce a caricare, o non risponde entro i 10 secondi, resta l'indirizzo `blob:` della copia (già ridotta) data alla libreria, fino alla chiusura della pagina.
- **Il ritaglio non lo fa la libreria**: su «Use this area» l'area scelta si calcola dal riquadro in pixel dell'immagine ridotta (dentro l'immagine anche con gli arrotondamenti, proporzione esatta) e si disegna direttamente sul canvas finale, con un solo `toBlob`: niente PNG intermedio né ridimensionamento in JavaScript. Se la riduzione supera 2× si passa per canvas a metà misura, per la qualità.
- **Il file in uscita** prende tipo ed estensione da ciò che il browser ha davvero prodotto (`blob.type`: Safari dà un PNG se non sa fare WebP), non da quello richiesto.
- **Accessibilità** della finestra: il riquadro ha `role="group"`, il nome e le istruzioni (`aria-describedby`); il cursore dice il valore («1.5×», `aria-valuetext`); durante il lavoro i pulsanti e il cursore restano nel Tab con `aria-disabled` (non `disabled`: il focus non si perde) e «Preparing the image…» è annunciato in una regione `role="status"`.
- Un campo che si disabilita (o va in sola lettura) a finestra aperta la fa chiudere; annullare dopo un errore di una scelta di prima toglie quell'errore.
- Testi (`title`, `hint`, `frameLabel`, `zoom`, `zoomIn`, `zoomOut`, `apply`, `cancel`, `loading`, `working`, `unreadable`, `unsupported`, `failed`, `tooSmall`, `loadFailed`) in inglese, da tradurre con il token `FMC_CROP_TEXTS` (tipo `FmcCropTexts`, default `FMC_CROP_TEXTS_EN`).
- **CSP**: serve `img-src blob:` (la libreria disegna l'immagine da un indirizzo `blob:`, come l'anteprima del campo file dalla 0.4.0); **non** serve `data:`, perché il ritaglio passa da `blob:`. Né `script-src` né `connect-src` cambiano; gli stili della libreria sono quelli dei componenti Angular, come per gli altri.
- **Peer facoltativa**: `ngx-image-cropper` (`>=9.1.7 <10`, licenza MIT, dipende solo da `tslib`) serve solo a chi importa `@fmc/ui/crop`; gli altri punti di ingresso, form e catalogo compresi, non la importano. Chi lo usa la installa (`npm install ngx-image-cropper`). È scritta per Angular 17 (compilata in modalità parziale, componente standalone, `OnPush`, segnali): il linker di Angular 22 la compila, e funziona senza zone.js. Solo da sinistra a destra (niente RTL).

Stile: un foglio da importare nel CSS globale dopo i token, in `@layer components` e a specificità zero; non serve nessun `@source` (il pacchetto non ha classi di DaisyUI nel template):

```css
@import '@fmc/ui/styles/tooltip.css'; /* suggerimenti dei pulsanti della finestra */
@import '@fmc/ui/styles/crop.css';
```

Token: `--brand-bg`, `--brand-border`, `--brand-text`, `--brand-text-muted`, `--brand-primary`, `--brand-on-primary`, facoltativo `--brand-field-radius`. Il riquadro e la zona scura attorno hanno i colori del sito (variabili `--cropper-*` della libreria); aree di tocco di 44 px; la finestra sta in 390 px; transizioni solo senza `prefers-reduced-motion`. Un solo `!important`, sull'altezza massima dell'immagine, perché lo stile della libreria è fuori dai livelli.

Catalogo: la sezione «Image crop» (il disegno della finestra e un campo per provarla) sta in `FmcCropCatalog` (`fmc-crop-catalog`), da mettere nello slot `[fmcCatalogCrop]` solo se il progetto usa il ritaglio.

## Indirizzo delle API (`@fmc/ui/http`)

I componenti che chiamano il backend (`@fmc/ui/mfa`, `@fmc/ui/settings`) usano indirizzi relativi (`api/...`). Se il progetto ha la lingua nel percorso delle API, o un `<base href>` diverso dal percorso delle API (in sviluppo è spesso `/`), dà il prefisso con il token:

```ts
{ provide: FMC_API_BASE, useFactory: () => inject(ApiService).baseUrl } // es. '/it'
```

`FmcCrudApi` è l'accesso alle API di una risorsa fmc-django usato dagli scheletri (`@fmc/ui/crud`, `@fmc/ui/meta-form`). Il pacchetto non conosce gli endpoint: ogni chiamata riceve il `path` (`'clients/'`, con la barra finale) e il progetto sceglie il prefisso.

```ts
provideFmcCrudApi({ prefix: 'api/manage/' }); // nei provider dell'app; default 'api/'

api.list<Client>('clients/', { page: 1, page_size: 50, search: '' }); // { count, results }
api.options('clients/', 3); // metadati OPTIONS del dettaglio (senza id: quelli della creazione)
api.update('clients/', 3, { name: 'Rossi' }); // PATCH
api.action('invoices/', 12, 'send', {}); // POST invoices/12/send/ (con id null: invoices/send/)
api.download('invoices/export/', { year: 2026 }); // { blob, filename }
```

Indirizzi relativi e senza `withCredentials` (A14). Un `FormData` va com'è, gli oggetti come JSON; i parametri `null`, `undefined` e `''` si tolgono dalla query. Ogni metodo accetta un `HttpContext` facoltativo (per esempio per gli interceptor del progetto). Per un accesso diverso: `provideFmcCrudApi({ api: MiaApi })` con `MiaApi extends FmcCrudApi`. Su un'altra origine il backend deve esporre `Content-Disposition` (CORS) perché `filename` non sia `null`; con `responseType: 'blob'` il corpo di un errore arriva come `Blob`.

## Doppia chiave (`@fmc/ui/mfa`)

Pagine sulle API della doppia chiave di fmc-django (`api/auth/mfa/`). Servono `provideHttpClient` con il CSRF di Django, `FMC_API_BASE` se serve e, per il QR, `qrcode` installato nel progetto (peer facoltativa, caricata con `import()` solo all'attivazione dell'app).

- `fmc-mfa-verify [ticket] [methods] (done) (backToLogin)`: secondo passo del login. Quando il login risponde con `mfa_required` (`isFmcMfaLoginStep`), la pagina tiene il ticket in memoria (mai nell'indirizzo) e mostra questo componente; `done` arriva a sessione aperta.
- `fmc-mfa-setup [ticket] [methods] (done) (cancelled) (backToLogin)`: attivazione dell'app di autenticazione o di una passkey. Con il ticket e `setup_required` è la prima configurazione obbligatoria, e la conferma apre la sessione. Alla prima attivazione mostra i codici di riserva una volta.
- `fmc-mfa-verify` e `fmc-mfa-setup` hanno l'input facoltativo `context` (`HttpContext`, dalla 0.9.0), passato alle loro richieste: per l'interceptor del sito quando l'errore lo dice già la pagina. Gli stessi metodi di `FmcMfaApi` lo prendono come ultimo argomento.
- `fmc-mfa-manage`: pagina dell'utente collegato (metodi, passkey, codici rimasti, codici nuovi, rimozione con conferma). L'esito di un'attivazione o di una rimozione è in cima (`fmc-message`) e in un toast: serve `fmc-toast` nel layout. Con `hideUnavailable` non disegna niente finché lo stato non si conosce, e con nessun metodo acceso e niente di registrato (`shown()` dice se c'è qualcosa): così la usa la pagina del Profilo.
- **Metodo spento o non ammesso con qualcosa di salvato** (dalla 0.9.0): passkey in elenco e app di autenticazione (`stored.totp` di `GET mfa/`, fmc-django 0.9.0) restano visibili con il testo `methodOff` e si possono solo togliere (nessun «aggiungi»), perché tornerebbero validi riaccendendo il metodo. I codici di riserva si mostrano solo se c'è un metodo acceso, e non quando quelli rimasti sono di un metodo spento (nessun metodo acceso e configurato). Dopo l'ultima rimozione la sezione resta, con l'esito, finché non si lascia la pagina; chiuso l'esito, al suo posto compare `unavailable`. **Con un backend 0.8.x** (`GET mfa/` senza `stored`) si vedono le passkey dell'elenco, mentre un'app il cui metodo è spento non compare: il componente non prova a indovinarla.
- **Password di chi è collegato** (dalla 0.9.0, con fmc-django 0.9.0). Senza ticket, aggiungere un metodo, toglierne uno e rifare i codici di riserva chiedono la password attuale in una finestra, la stessa del pannello Utenti, **una volta per azione** e prima di tutto: per l'app prima della chiave e del QR, per la passkey prima della richiesta del browser. Password sbagliata (`400` su `current_password`): il testo del server sotto il campo, che si svuota; troppi tentativi (`429`): messaggio nella finestra; altri rifiuti: la finestra si chiude e il motivo va in cima. Alla chiusura la password sparisce. Con il `ticket` (configurazione durante l'accesso) non si chiede niente. La rimozione ha la conferma nella stessa finestra. **Con un backend 0.8.x** la finestra compare lo stesso, ma la password non viene verificata dal server.
- `FmcMfaApi`: `totpSetup(ticket, context, currentPassword)`, `passkeyRegisterOptions(ticket, context, currentPassword)`, `newBackupCodes(currentPassword)`, `removeTotp(currentPassword)`, `removePasskey(id, currentPassword)`. La password è facoltativa e con il ticket non si manda.
- **Errori**: di uno stato `0` o `5xx` si mostra solo il testo generico dei token, mai il corpo (`fmcApiDetail` dà `null`).
- **Codici mostrati una volta sola** (dalla 0.9.0). Mentre è in corso la richiesta che li crea (codici nuovi, o il primo metodo attivato) la pagina è trattenuta (`holdPage`): il cambio di rotta è rifiutato senza domanda, chiudere la scheda avvisa e «Indietro» di `fmc-mfa-setup` è spento. Se la richiesta della passkey è ancora nel browser quando la pagina si lascia, non si registra niente. Con i codici a schermo, finché non si preme «I have saved the codes», uscire chiede conferma (U29). Servono quindi `canDeactivate: [fmcUnsavedChangesGuard]` sulla rotta che monta `fmc-mfa-manage` (il Profilo) e `<fmc-unsaved-changes-dialog />` nel layout; la rotta di accesso di `fmcAuthRoutes` chiede già da sé. Se la pagina si lascia lo stesso (rotta senza guard, uscita voluta), un toast che resta dice com'è finita: `codesNotShown` (codici creati e mai visti, o esito sconosciuto) o `codesNotMade` (nuovi codici rifiutati, valgono i vecchi). Una rimozione che fallisce a pagina lasciata dà il toast `removeFailed` se il server l'ha rifiutata (`4xx`), `removeUnknown` se non si sa (nessuna risposta, `5xx`). Senza risposta o con un `5xx` anche chi resta sulla pagina legge `codesNotShown` (dopo una rimozione `removeUnknown`), e l'elenco dei metodi si rilegge dopo un'attivazione o una rimozione. Aggiungendo un metodo in più, con codici ancora validi (`backup_codes_left`), il backend non ne crea di nuovi e i vecchi restano: lì il testo è quello generico, anche nel toast a pagina lasciata. Il backend invalida i codici vecchi appena crea i nuovi: chiudere comunque la scheda, o perdere la rete in quel momento, li perde, e si rimedia creandone altri.

Le passkey usano le funzioni WebAuthn del browser (`PublicKeyCredential.parse*OptionsFromJSON`); se mancano, la scelta della passkey non compare (e se era l'unico metodo permesso lo dice un avviso). Il QR è un SVG disegnato dal componente con i moduli di `qrcode.create`, senza `innerHTML`; `qrcode` è CommonJS: per togliere l'avviso della build si aggiunge `"allowedCommonJsDependencies": ["qrcode"]` alle opzioni di build. Nei test si sostituiscono i token `FMC_WEBAUTHN` e `FMC_QR_MATRIX`. I testi vengono dal token `FMC_MFA_TEXTS_TOKEN`; l'input `texts` (parziale) vince voce per voce (`FMC_MFA_TEXTS` è l'oggetto con i default inglesi). Al cambio di passo il focus va sul titolo del passo nuovo.

I pulsanti hanno il suggerimento (U41): si importa `tooltip.css` (lo fa già `form.css`, che serve ai campi di queste pagine).

I componenti di `mfa` e `settings` usano classi di DaisyUI e Tailwind nei template (`alert`, `btn`, `card`, `loading`, `sr-only`): il progetto le genera solo se legge i file del pacchetto, con `@source "../node_modules/@fmc/ui/fesm2022/fmc-ui-mfa.mjs";` (e `fmc-ui-settings.mjs`) nel suo CSS. Token usati: `--brand-bg`, `--brand-border`, `--brand-dark`, `--brand-primary`, `--brand-surface`, `--brand-text-muted`, `--brand-font-heading`, `--brand-font-mono`.

## Cambio obbligato della password e campo di accesso (`@fmc/ui/auth`)

Per le API di accesso di fmc-django 0.7.0 (U26, AU08). Le pagine di accesso, recupero e cambio obbligato sono in `@fmc/ui/auth-pages` (vedi «Pagine di accesso»); qui ci sono i pezzi comuni, per chi scrive una pagina sua. Il pacchetto non mette interceptor. `FmcAuthApi`, `isFmcPasswordChangeRequired`, `fmcMustChangePassword` e `FMC_LOGIN_FIELD` stanno in `@fmc/ui/auth-session` e sono riesportati qui: **nel codice del pacchetto iniziale** (app.config, guard, interceptor, servizio della sessione) si importano da `@fmc/ui/auth-session`, o entrano anche i componenti.

```ts
// interceptor: l'API risponde 403 `password_change_required` finché la password non si cambia
if (isFmcPasswordChangeRequired(error)) void router.navigate(['/change-password']);

// guard delle rotte riservate: il profilo lo dice con `password_change_required`
if (fmcMustChangePassword(user)) return router.createUrlTree(['/change-password']);

// la pagina, fuori dal layout dell'area riservata
@Component({
  imports: [FmcForcedPasswordChange],
  template: `<fmc-forced-password-change
    (changed)="backToLogin()"
    (signOut)="auth.logout()"
  />`,
})
```

- `fmc-forced-password-change`: password attuale, nuova e conferma, requisiti spuntati mentre si scrive (UI51), errori del server sul campo; unica altra azione «Sign out», che esegue il progetto (`[signingOut]` la spegne durante l'attesa). Dopo il cambio **il server chiude la sessione**: a `(changed)` il progetto pulisce la sessione locale e porta all'accesso. Nessuna password resta nella pagina. `[context]` passa un `HttpContext` per l'interceptor. Il 403 del cambio obbligato non va trattato come sessione scaduta.
- **Rifiuto** (dalla 0.8.5): con errori di campo, del server o trovati prima di inviare, il focus va sul primo e in testa compare `checkFields` di `FMC_AUTH_TEXTS`, come negli altri form (`role="alert"`), finché nessun campo è più in errore. Ogni rifiuto dà anche il toast solo visivo (serve `<fmc-toast>` fuori dal layout riservato per vederlo).
- **Requisiti** (dalla 0.9.0, con fmc-django 0.9.0): senza `[rules]`, `fmc-password-checklist` (`value`, `rules`; serve anche alle pagine del progetto) e `fmc-forced-password-change` mostrano `password_rules` di `GET api/auth/config/`, cioè i validatori attivi del backend. **Sono solo un'indicazione**: spuntano l'elenco e non fermano mai l'invio; decide il backend, e il suo rifiuto esce sotto il campo.
  - `minlength`, `uppercase`, `lowercase`, `digit` e `special` si spuntano mentre si scrive, con il minimo del server. Gli altri (`similarity`, `common`, `numeric`, `text`) il browser non li può verificare: stanno dopo, con un'icona «i», senza verde né rosso, e ai lettori di schermo dicono `ruleUnchecked`; sotto l'elenco una nota visibile (`uncheckedNote`), con la stessa icona e collegata all'elenco, dice che si controllano al salvataggio.
  - **La lingua dei testi del server è quella della richiesta** (`Accept-Language`), non il `LOCALE_ID` della pagina: un sito in una sola lingua la fissa nel backend (o manda l'header con un interceptor).
  - `config/` si legge **senza `HttpContext`** (lettura condivisa): l'interceptor degli errori del sito la vede come una richiesta qualsiasi, riconoscibile dall'indirizzo (`api/auth/config/`). Se fallisce l'elenco semplicemente non compare: il sito non mostra un errore per quella lettura.
  - Il testo di ogni voce è il `text` del server, già tradotto: una pagina non può scrivere una regola diversa da quella vera. I testi `ruleMinLength`, `ruleUppercase`, … di `FMC_AUTH_TEXTS` servono alle regole passate a mano.
  - Con un backend 0.8.x (manca `password_rules`) o se la lettura fallisce **l'elenco non compare**: nessun requisito inventato.
  - La lettura di `config/` è una sola per applicazione, la stessa del campo di accesso. `fmcPasswordRequirements()` (in un contesto di iniezione) restituisce le stesse regole come `Signal`, vuoto finché non arrivano.
  - `[rules]` vince sul server, senza richieste: `fmcPasswordRules({ minLength, uppercase, lowercase, digit, special })` (chiamata senza argomenti: 12 caratteri, maiuscola, minuscola, cifra, speciale) o un elenco scritto dal progetto. Un progetto che passa a mano le regole del backend può togliere `[rules]`.
- Campo di accesso: `fmcLoginField()` (in un contesto di iniezione) restituisce un `Signal<FmcLoginFieldView | null>` con `field`, `label`, `type`, `autocomplete`, `recoveryIntro` e `recoverySent`. Lo legge da `api/auth/config/` una volta sola per applicazione (`null` finché non arriva; se la richiesta fallisce vale l'email), o dal progetto senza richieste: `{ provide: FMC_LOGIN_FIELD, useValue: 'username' }`. **Si raccomanda di fornire `FMC_LOGIN_FIELD`**: nessuna richiesta, nessuna attesa, nessun caso di errore. Con il nome utente `recoverySent` è sempre lo stesso testo, che rimanda all'amministratore senza dire se l'utente esiste.
- `fmcLoginFieldState(context?)` (dalla 0.9.0), per chi scrive un modulo di accesso o di recupero: `view` (`null` in attesa e dopo un errore), `failed` e `retry()`. Non indovina il campo: un «Email» su un sito con il nome utente non lascia entrare nessuno. La usano le pagine del pacchetto.

```html
@if (login(); as l) {
<fmc-text-field [label]="l.label" [type]="l.type" [autocomplete]="l.autocomplete" … />
}
```

Testi: `FMC_AUTH_TEXTS`. Stile: `@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-auth.mjs';` e `form.css`.

## Pagine di accesso (`@fmc/ui/auth-pages`, dalla 0.9.0)

Le pagine uguali in tutti i siti (AU01), sopra le API di `fmc_django.auth`: un sito cambia testi, logo, campo di accesso, percorsi e link legali.

- **`@fmc/ui/auth-session`** (in app.config, rotte, guard e interceptor): `fmcAuthRoutes`, `FMC_AUTH_SESSION`, `FMC_AUTH_PAGES`, `FMC_LOGIN_FIELD`, `FmcAuthApi`, `isFmcPasswordChangeRequired`, `fmcMustChangePassword`, `isFmcCsrfFailure`. Nessun componente (`check:texts`).
- **`@fmc/ui/auth-pages`** (solo in modo pigro, dalle rotte): `FmcLoginPage` (`fmc-login-page`), `FmcRecoveryPage` (`fmc-recovery-page`), `FmcResetPasswordPage` (`fmc-reset-password-page`, il link dell'email), `FmcForcedChangePage` (`fmc-forced-change-page`), `FmcAuthCard` (`fmc-auth-card`, input `heading` e `subtitle`). È l'unico punto di ingresso che importa `@angular/router`.

### Come si montano

```ts
// core/auth/auth-pages.ts: ciò che il sito cambia delle pagine
import { type FmcAuthPagesConfig } from '@fmc/ui/auth-session';
import { shownByPage } from '@core/http/shown-by-page';

export const AUTH_PAGES: FmcAuthPagesConfig = {
  logo: { src: '/img/logo.png', alt: 'Acme', width: 560, height: 123 },
  home: '/home',
  context: shownByPage, // l'interceptor sa che l'errore lo dice la pagina
  // sessionContext: shownByPage, // per chi è collegato, se `context` salta il controllo della sessione
  // paths: { login: 'login', recovery: 'forgot-password', reset: 'reset-password', forcedChange: 'change-password' },
  // recovery: false,
  // legal: { privacy: 'https://…', cookies: 'https://…' },
};
```

```ts
// app.config.ts
import {
  FMC_AUTH_PAGES,
  FMC_AUTH_SESSION,
  FMC_LOGIN_FIELD,
  type FmcAuthSession,
} from '@fmc/ui/auth-session';

providers: [
  { provide: FMC_AUTH_PAGES, useValue: AUTH_PAGES },
  {
    provide: FMC_AUTH_SESSION,
    useFactory: () => {
      const auth = inject(Auth); // il servizio della sessione del sito
      return {
        user: auth.currentUser,
        load: (context) => auth.loadCurrentUser(context),
        clear: () => auth.clearSession(),
        signOut: () => auth.logout(),
      } satisfies FmcAuthSession;
    },
  },
  // raccomandato; senza, il campo di accesso si legge da api/auth/config/
  { provide: FMC_LOGIN_FIELD, useValue: 'username' },
];
```

```ts
// app.routes.ts
import { fmcAuthRoutes } from '@fmc/ui/auth-session';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  ...fmcAuthRoutes({
    pages: () => import('@fmc/ui/auth-pages'),
    config: AUTH_PAGES,
    guestGuards: [guestGuard],
    forcedChangeGuards: [passwordChangeGuard],
    pageTitle: (page) => `${page} - Acme`,
  }),
  // … le rotte del sito
];
```

```css
@import '@fmc/ui/styles/form.css';
@import '@fmc/ui/styles/auth-pages.css'; /* dopo i token */
@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-auth-pages.mjs';
@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-auth.mjs';
@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-mfa.mjs';

/* Facoltativi: il fondo delle pagine, le misure della scheda e del logo */
:root {
  --fmc-auth-background: linear-gradient(135deg, var(--brand-dark), var(--brand-dark-2));
}
```

**Testi.** `FMC_AUTH_PAGES_TEXTS` (le pagine), più quelli che le pagine compongono: `FMC_AUTH_TEXTS` (campo di accesso, recupero, cambio obbligato), `FMC_FORM_TEXTS`, `FMC_MFA_TEXTS_TOKEN`, `FMC_TOAST_TEXTS`.

**La rotta di accesso ha un `canDeactivate`** che chiede alla pagina: con i codici di riserva della prima configurazione a schermo, «Indietro» del browser apre la domanda delle modifiche non salvate. La finestra `<fmc-unsaved-changes-dialog />` va perciò messa **una volta sola, nel layout radice** (due finestre si aprirebbero insieme). Un sito con la doppia chiave spenta può lasciarla nel layout riservato: senza finestra, con i codici a schermo all'accesso si resta finché non si preme «I have saved the codes». Senza niente da perdere la rotta si lascia come prima.

**Cosa resta al sito:** il servizio della sessione (utente corrente, `me/`, uscita), i guard, l'interceptor degli errori, `<fmc-toast>` fuori dal layout riservato, la finestra delle modifiche non salvate (vedi sopra) e, nel backend, `users/me/` e l'indirizzo del link nelle email: la rotta `paths.reset` con uid e token nel frammento (`https://…/reset-password#uid=…&token=…`), mai in query string.

**Il servizio della sessione** usa `FmcAuthApi` per ciò che prima scriveva da sé: `csrf(context)` (chiamate insieme fanno una richiesta sola) e `logout(context)` (chiede il cookie se manca, riprova una volta sul CSRF scaduto, considera riuscita l'uscita da una sessione già chiusa). `signOut()` di `FMC_AUTH_SESSION` porta anche alla pagina di accesso.

**L'interceptor.** Gli indirizzi sono relativi, **senza barra iniziale** (`api/auth/…`, con `FMC_API_BASE` davanti): un'espressione che cerca `/api/auth/` non li riconosce. Le richieste di accesso, uscita, CSRF e recupero non sono mai «sessione scaduta».

**Comportamento.**

- **Accesso**: nessuna lunghezza minima della password (AU09); con `mfa_required` la pagina mostra il secondo passo o la prima configurazione di `@fmc/ui/mfa`, con il ticket solo in memoria; con la password provvisoria va al cambio obbligato; altrimenti al `returnUrl`, solo se è un percorso interno e non è una pagina di accesso, o a `home`.
- **Recupero**: la risposta è la stessa per ogni account; con il nome utente il testo rimanda a chi gestisce gli utenti (AU13).
- **Nuova password** (rotta `paths.reset`, con `guestGuards`; con `recovery: false` non c'è): uid e token si leggono dal frammento e l'indirizzo diventa subito `#link` (AU05), così ricaricando non resta niente da riusare; restano in memoria, partono solo nel corpo della richiesta. Due campi (`next` e `confirm`) con i requisiti del backend; il rifiuto della password va sotto il primo campo, una voce per regola. Senza link, o se il server rifiuta uid o token, al posto del modulo c'è `resetInvalidLink` con «chiedine uno nuovo». Dopo il cambio va all'accesso con `?notice=password-changed`, senza lasciare la pagina nella cronologia.
- **Cambio obbligato**: dopo il cambio il server chiude la sessione, la pagina chiama `clear()` e va all'accesso con `?notice=password-changed`; «Esci» chiama `signOut()`.
- **Pulsanti dentro la scheda** (`fmc-auth-card`): cambio obbligato, configurazione della doppia chiave e codici di riserva non hanno la barra `fmc-form-actions` incollata in fondo, ma i pulsanti uno sotto l'altro (`fmc-auth-stack` di `auth-pages.css`), il primario per primo anche nell'ordine del Tab. Fanno eccezione i codici di riserva: «Copia» e «Scarica» sopra e «I have saved the codes» per ultimo, perché un tocco sbagliato toglierebbe i codici per sempre. Gli stessi componenti fuori dalla scheda tengono la barra.
- **Errori**: 429, rete, 5xx e 400 hanno un testo; il corpo di un 5xx non si mostra mai. Con un campo mancante c'è il messaggio in testa e il focus va sul primo.
- **Campo di accesso non leggibile** (senza `FMC_LOGIN_FIELD`, se `api/auth/config/` fallisce): accesso e recupero non mostrano il modulo ma `loginFieldFailed` con il pulsante `retry`, che rilegge. **Si raccomanda di fornire `FMC_LOGIN_FIELD`**, e così non succede mai.
- **`context` di `FMC_AUTH_PAGES`** va a tutte le richieste delle pagine, lettura di `config/` e secondo passo della doppia chiave compresi (i componenti di `@fmc/ui/mfa` lo ricevono nell'input `context`).
- **`sessionContext`** (facoltativo) prende il posto di `context` per le richieste di chi ha già una sessione aperta: cambio obbligato (cambio, uscita, lettura di `config/`) e Profilo (cambio, lettura di `config/`). Serve al sito il cui `context` dice all'interceptor di saltare il controllo della sessione (utile in accesso e recupero): senza `sessionContext` una sessione scaduta, lì, non porta più all'accesso. Senza, vale `context`.

## Profilo (`@fmc/ui/profile`, dalla 0.9.0)

La pagina del Profilo dell'utente collegato (AU01): i suoi dati in sola lettura, il cambio della password con i requisiti del backend e, con la doppia chiave accesa o con qualcosa ancora registrato, `fmc-mfa-manage`. Sta **dentro** il layout dell'area riservata. È un punto di ingresso suo, non in `@fmc/ui/auth-pages`: quelle sono le pagine senza sessione, con la loro scheda, e `import('@fmc/ui/auth-pages')` porterebbe nella pagina di accesso anche la doppia chiave da collegati.

- `FmcProfilePage` (`fmc-profile-page`) e `FmcProfileCatalog`; `FMC_PROFILE` (tipi `FmcProfileConfig`, `FmcProfileField`) sta in `@fmc/ui/auth-session`, per `app.config.ts`.
- Importa `@angular/router` (con `auth-pages`, i soli).

```ts
// app.config.ts, con FMC_AUTH_SESSION e FMC_AUTH_PAGES delle pagine di accesso
import { FMC_PROFILE, type FmcProfileConfig } from '@fmc/ui/auth-session';

const PROFILE: FmcProfileConfig<User> = {
  // I campi li dichiara il sito; un valore vuoto si vede come «—»
  fields: (user) => [
    { label: $localize`:@@profile.data.username:Username`, value: user.username },
    { label: $localize`:@@common.email:Email`, value: user.email },
    { label: $localize`:@@common.name:Name`, value: `${user.first_name} ${user.last_name}`.trim() },
  ],
};

providers: [{ provide: FMC_PROFILE, useValue: PROFILE }];
```

```ts
// app.routes.ts, fra le rotte dell'area riservata
{
  path: 'admin/profile',
  title: () => inject(FMC_PROFILE_TEXTS).title,
  canDeactivate: [fmcUnsavedChangesGuard],
  loadComponent: () => import('@fmc/ui/profile').then((m) => m.FmcProfilePage),
}
```

```css
@import '@fmc/ui/styles/form.css';
@import '@fmc/ui/styles/profile.css'; /* dopo i token */
@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-profile.mjs';
@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-auth.mjs';
@source '../node_modules/@fmc/ui/fesm2022/fmc-ui-mfa.mjs';
```

- **Testi**: `FMC_PROFILE_TEXTS`, più `FMC_AUTH_TEXTS` (requisiti, campo di accesso), `FMC_FORM_TEXTS`, `FMC_MFA_TEXTS_TOKEN` e `FMC_TOAST_TEXTS`. Serve `<fmc-toast>`.
- **Dati**: sola lettura. L'email non si cambia dal Profilo (la cambia lo staff). Sotto i dati una frase dice a chi rivolgersi, secondo il campo di accesso (`FMC_LOGIN_FIELD` o `config/`); finché non si conosce non si scrive.
- **Password**: attuale, nuova con `fmc-password-checklist` (dal server: con un backend 0.8.x non compare) e ripetuta. Errori del server sul campo, messaggio in testa e toast (U10); di `0` e `5xx` mai il corpo. Dopo il cambio il server chiude la sessione: la pagina chiama `clear()` di `FMC_AUTH_SESSION` e va all'accesso con `?notice=password-changed`. Se la pagina è stata lasciata, l'esito arriva in un toast. Con qualcosa di scritto il guard chiede prima di uscire (U29).
- **Doppia chiave**: con nessun metodo acceso (`MFA_TOTP_ACT` e `MFA_PASSKEY_ACT` spenti) e niente di registrato la sezione non c'è e il sottotitolo non la nomina; con qualcosa di registrato c'è, solo per toglierlo. Le sue azioni chiedono la password (vedi «Doppia chiave»).
- **Interceptor**: il cambio password parte con il `sessionContext` di `FMC_AUTH_PAGES` (senza, il `context`), perché la pagina dice l'errore da sé. Le richieste della doppia chiave no.
- **Aspetto**: `profile.css` in `@layer components`, a specificità zero; variabili facoltative `--fmc-profile-width` (48rem), `--fmc-profile-card-bg` (`--brand-surface`), `--fmc-profile-card-shadow` (`--brand-shadow-panel`).

## Utenti (`@fmc/ui/users`)

Il pannello degli utenti per lo staff (U25, AU13) sulle basi `UserManageViewSetBase` e `UserManageSerializerBase` di fmc-django 0.7.0, sopra `fmc-crud-page`.

```html
<fmc-users-page [currentUser]="me()" [config]="USERS" (saved)="refreshMe($event)" />
```

```ts
protected readonly me = computed(() => this.auth.currentUser()); // { id, is_superuser } o null
protected readonly USERS: FmcUsersConfig = { path: 'account/users/' }; // tutto è facoltativo
```

```python
# il viewset del progetto: senza questi parametri il filtro non filtra
filter_map = {"search": ("username__icontains", "email__icontains"), "is_active": "is_active", "without_email": "email__isnull"}
```

- **Elenco**: campo di accesso, email (se il campo di accesso è un altro), colonne del progetto (`columns`), stato, staff, superuser, ultimo accesso. Filtri: ricerca, attivi e disattivati, senza email, più quelli del progetto (`filters`). Nomi dei parametri con `searchKey`, `activeKey`, `withoutEmailKey` (`false` toglie il filtro).
- **Form** dai metadati: il campo di accesso si adatta da solo. Bloccati `is_staff` e `is_superuser` per chi non è superuser e, su sé stessi, campo di accesso, email, stato e superuser.
- **Azioni** con conferma: disattiva e riattiva, elimina (se l'API risponde `user_has_traces` la stessa finestra propone di disattivare), reimposta la password (una conferma sola: per chi ha l'email dice già che è l'ultima risorsa e manda subito `confirm: true`; il 409 si vede solo se l'email è stata aggiunta dopo la lettura dell'elenco, o se il serializer del progetto non la espone), sblocca la doppia chiave (`mfaReset: false` la toglie). Eliminazione e password provvisoria (dalla 0.7.1, con fmc-django 0.7.2) chiedono nella finestra la password di chi agisce e la mandano in `current_password`, con `confirm: true` nella stessa richiesta per l'ultima risorsa: vuota non parte niente, sbagliata il messaggio del server va sotto il campo, che si svuota; alla chiusura sparisce come la password provvisoria. La disattivazione proposta dopo `user_has_traces` non la chiede. Dalla 0.7.2 (con fmc-django 0.7.3) la chiede anche il form di modifica, in fondo e solo finché l'email è diversa da quella caricata. Dalla 0.9.0 (con fmc-django 0.9.0) la chiede anche lo sblocco della doppia chiave. Il campo è `fmc-own-password-field` di `@fmc/ui/dialog` (`label`, `value`, `error`, `disabled`, `(typed)`, `(entered)`, con `fmcFocusOwnPassword(host)`), per le finestre di conferma di un sito. Quelle non permesse (un superuser per chi non lo è, sé stessi) si vedono spente con il motivo (UI65). Le regole vere restano quelle del server.
- **Password provvisoria** (creazione e reset): una volta sola, in una finestra con «Copy» e l'avviso che non si vedrà più; chiusa, sparisce. Non passa da toast, console, URL, archivi del browser (`localStorage`, `sessionStorage`) né da `(saved)`. «Copy» la mette negli appunti del sistema, che la pagina non può svuotare: con la cronologia degli appunti accesa (Windows) resta lì. Il progetto non registra i corpi delle risposte nel suo interceptor e non mette la pagina in un `@if` che si spegne mentre rilegge la sessione: la finestra sparirebbe con la password, e servirebbe un altro reset.
- `rowActions` del progetto: con `action` le esegue la pagina, senza arrivano in `(rowAction)`. `unsavedChanges` per il guard.
- **Uscire dalla pagina** (dalla 0.8.4): ciò che si sta scrivendo arriva in fondo e lo dice un toast. Una password provvisoria che torna a pagina lasciata non si mostra: il toast dice di reimpostarla. `form.savedAway` del progetto riceve la risposta senza la password; se chiusa è solo la finestra, con la pagina aperta, la password compare come sempre e scatta `(saved)`.
- `initialFilters` apre il pannello già filtrato, come in `fmc-crud-page` (U42): `[initialFilters]="{ is_active: '0' }"`, o i `queryParams` della rotta.
- Finestra da sola: `fmc-temporary-password` (`password`, `user`, `(closed)`).

Servono `provideFmcCrudApi({ prefix })` e `<fmc-toast>`. Testi: `FMC_USERS_TEXTS`, più quelli di `crud`, `table`, `meta-form`, `form` e `dialog`. Stile: gli stessi fogli della pagina di gestione e `@source` di `fmc-ui-users.mjs`.

## File (`@fmc/ui/files`)

`downloadBlob(blob, fileName)` scarica un file ricevuto dall'API (PDF, report) o creato nel browser:

```ts
this.http
  .get(url, { responseType: 'blob' })
  .subscribe((blob) => downloadBlob(blob, 'report-2026.pdf'));
```

Il link resta nella pagina mentre si clicca (Firefox non scarica da un link staccato) e l'indirizzo del Blob si libera dopo 40 secondi (`DOWNLOAD_BLOB_REVOKE_MS`, come FileSaver.js): liberato subito, alcuni browser interrompono lo scaricamento di un file grande. Usa `document` e `URL`: si chiama solo da un gestore di eventi, mai durante il prerender. La usano anche i codici di riserva di `@fmc/ui/mfa`.

`fileNameFromDisposition(header)` legge il nome del file dato dal backend nell'intestazione `Content-Disposition` (`filename*` UTF-8 prima di `filename`; del nome resta solo l'ultimo tratto del percorso), `null` se manca. Con `FmcCrudApi.download()`: `downloadBlob(blob, filename ?? 'download')`.

## Impostazioni (`@fmc/ui/settings`)

`fmc-app-settings`: pagina dello staff su `api/manage/system/settings/` (GET e PATCH), con posta in uscita e destinatari delle notifiche dei contatti. Invia solo i campi cambiati; la password non si rilegge mai (`mail_password_set` dice se c'è) e lasciata vuota resta quella salvata. Errori sotto il campo, `detail` in cima (dalla 0.9.0, con errori dei soli campi, in cima c'è `checkFields`), esito del salvataggio in cima (`fmc-message`) e in un toast. Dalla 0.8.4 un salvataggio non si annulla lasciando la pagina: a pagina lasciata l'esito arriva in un toast, con i motivi di un rifiuto sotto i nomi dei campi. Testi dal token `FMC_APP_SETTINGS_TEXTS_TOKEN`; l'input `texts` (parziale) vince voce per voce. I pulsanti hanno il suggerimento (U41): si importa `tooltip.css` (lo fa già `form.css`, che serve ai campi della pagina).

**Durate del log** (fmc-django 0.8.4; tipi dalla 0.8.5): `FmcAppSettingsData` ha `log_retention_days`, `log_error_retention_days`, `log_system_retention_days` (interi, `null` = la durata del sito) e, in sola lettura, `log_retention_defaults`, `log_retention_minimums` e `can_edit_log_retention`. La pagina non li mostra e non li invia: il progetto li legge e li scrive in una scheda sua, con un `PATCH` delle sole durate cambiate (chi non è superuser riceve `403`).

## Pagina-catalogo (`@fmc/ui/catalog`)

`fmc-catalog` mostra ogni componente del pacchetto in ogni stato con i token del sito (S11): ogni tipo di campo in sei stati (normale, compilato, obbligatorio con aiuto, errore, disabilitato, sola lettura), campi con ricerca (`fmc-autocomplete-field`, `fmc-address-field`), pulsanti, suggerimento e pannello flottante (`tooltip`), etichette, messaggi, tabella nativa, tabella dei dati (`table`: ogni tipo di colonna, azioni con il motivo, righe espandibili e scelte, attesa, tabella vuota, celle proprie, ordinamento, 360 px e schede), finestra con un form, finestre di conferma (`fmc-confirm-dialog`), form dai metadati (`meta-form`), pagina di gestione (`crud`: con filtri, con un filtro di partenza, vuota, incorporata), utenti (`users`), cambio obbligato della password (`auth`), domanda delle modifiche non salvate, paginatore, schede (`tabs`, le due varianti), riordino delle righe (`reorder`, sezione da proiettare), ritaglio delle immagini (`crop`, sezione da proiettare), messaggi in testa (le quattro gravità) e toast, bottoni uniti e selettore del periodo (`segmented`, `period`), chi e quando (`record`), schede numeriche, grafici (anche a barre orizzontali), durate (`format`) e log di audit (`log`: pagina e dettaglio). È una pagina per chi sviluppa: testi in inglese, mai servita ai visitatori.

Il form dai metadati, la pagina di gestione e la pagina dei log leggono da un `FmcCrudApi` finto che il catalogo fornisce da sé (`providers` del componente): risponde subito con cinque righe inventate, quindi il progetto che monta il catalogo non ha bisogno di `provideHttpClient` e la pagina non fa nessuna richiesta vera. Nell'app filtri, ordinamento, pagine e il form di «New customer» si provano; nel file statico (senza JavaScript) le righe sono già nella pagina ma le liste dei campi con ricerca, le righe aperte e le finestre restano chiuse.

Il progetto la monta in un'app di sola build (in fmcinfo `angular/catalog/`) con i suoi stili e DaisyUI; `prestart` ne fa il prerender in `design/preview/`, da aprire dal PC come file. I componenti del sito pubblico (DaisyUI) li mette il progetto:

```html
<fmc-catalog>
  <div fmcCatalogSite><!-- schede, avvisi, pulsanti del sito --></div>
  <!-- solo se il progetto usa @fmc/ui/reorder -->
  <fmc-reorder-catalog fmcCatalogReorder />
  <!-- solo se il progetto usa @fmc/ui/auth-pages; l'app del catalogo dà provideRouter([]) -->
  <fmc-auth-pages-catalog fmcCatalogAuthPages />
  <!-- solo se il progetto usa @fmc/ui/profile; l'app del catalogo dà provideRouter([]) -->
  <fmc-profile-catalog fmcCatalogProfile />
  <!-- solo se il progetto usa @fmc/ui/crop -->
  <fmc-crop-catalog fmcCatalogCrop />
</fmc-catalog>
```

Nel file statico non gira JavaScript: i grafici restano vuoti.

## Compatibilità (K09)

La libreria si costruisce con la versione principale di Angular più vecchia ancora usata da un progetto e vale fino a 2 versioni più avanti. La CI fa test e build con la versione con cui la libreria è costruita (job `library`) e prova un'app nuova per ogni versione della tabella già uscita (job `compat`).

| @fmc/ui      | Costruita con              | Progetti Angular                         |
| ------------ | -------------------------- | ---------------------------------------- |
| 0.5.0 e dopo | Angular 22, TypeScript 6   | 22 (dichiarato fino alla 24: `>=22 <25`) |
| 0.4.x        | Angular 22, TypeScript 6   | 22 (dichiarato fino alla 24: `>=22 <25`) |
| 0.2.x-0.3.x  | Angular 21, TypeScript 5.9 | 21, 22 (dichiarato fino alla 23)         |

`@angular/cdk` (peer facoltativa, solo per `@fmc/ui/reorder`) ha lo stesso intervallo di Angular e la versione abbinata a quella dell'app; il job `compat` costruisce l'app prima senza il CDK e senza `ngx-image-cropper` (tutto il resto, catalogo, `table`, `meta-form`, `crud`, `users` e `auth` compresi, con i loro fogli di stile) e poi con il CDK e `reorder`. Prima ancora costruisce l'app con i soli testi di `@fmc/ui/texts` in `app.config.ts` e controlla che nel pacchetto non ci sia il codice dei componenti, poi con il guard di `@fmc/ui/unsaved-changes` nelle rotte e controlla che le finestre non entrino nel pacchetto iniziale.

Dalla 0.9.0 la doppia chiave di `@fmc/ui/mfa` e lo sblocco di `@fmc/ui/users` sono fatti per fmc-django 0.9.0, che chiede e controlla la password di chi agisce: chi li usa aggiorna **i due pacchetti insieme** (fmc-django 0.9.0 con `@fmc/ui` 0.8.x rifiuta quelle operazioni; `@fmc/ui` 0.9.0 con fmc-django 0.8.x funziona, ma chiede una password che il server non controlla). `@fmc/ui/auth` e `@fmc/ui/users` (dalla 0.7.0) vogliono fmc-django 0.7.0 o dopo; `@fmc/ui/users` 0.7.1 è fatta per fmc-django 0.7.2, che controlla la password di chi agisce; con la 0.7.0 e la 0.7.1 funziona, ma il server ignora `current_password`. `@fmc/ui/users` 0.7.2 è fatta per fmc-django 0.7.3, che la controlla anche nel cambio dell'email di un altro utente; con la 0.7.2 funziona, ma lì il server la ignora. Gli altri punti di ingresso non cambiano richieste, salvo `fmc-logs-page` di `@fmc/ui/log` (dalla 0.8.0): vuole fmc-django 0.8.0 per i filtri a scelta; con la 0.7.x elenco, ricerca, codice e periodo per giorni (vedi «Log di audit»).

`@angular/router` (peer facoltativa dalla 0.8.0, per la scheda con il link di `@fmc/ui/dashboard`, U42, e dalla 0.9.0 per le pagine di accesso e il Profilo) ha lo stesso intervallo di Angular. Lo importano **solo** `@fmc/ui/auth-pages` e `@fmc/ui/profile`, che sono pagine di un router; per la scheda il progetto passa il suo `Router` a `provideFmcStatLinks`. Il job `compat` controlla che `Router` vada bene a quella funzione e alla fine toglie il pacchetto e costruisce un'app con la scheda con il link.

`ngx-image-cropper` (peer facoltativa, solo per `@fmc/ui/crop`) ha un intervallo suo, `>=9.1.7 <10` (la versione con cui il ritaglio è stato scritto e provato fino alla prossima MAJOR: è una libreria di terzi, non segue Angular); il job `compat` prova l'app senza la libreria e poi con la libreria e `crop`.

Quando esce una versione nuova di Angular dentro l'intervallo, si aggiunge alla matrice di `compat` in `ci.yml`. Quando nessun progetto usa più la versione più vecchia: si alza Angular qui (`ng update`), si aggiornano `peerDependencies`, `scripts/check-version.mjs`, la matrice di `ci.yml` e questa tabella, e si esce con una versione che lo dice nel CHANGELOG («Per aggiornare»). Node: quello che chiede Angular 22 (`^22.22.3 || ^24.15.0 || >=26`).

## Struttura

- `projects/fmc-ui/src/`: punto di ingresso principale, quasi vuoto.
- `projects/fmc-ui/<parte>/`: un punto di ingresso per parte (`format`, `form`, `meta-form`, `table`, `crud`, `dialog`, `paginator`, `segmented`, `period`, `period-memory`, `tabs`, `opening-hours`, `reorder`, `crop`, `feedback`, `record`, `dashboard`, `log`, `mfa`, `auth`, `auth-session`, `auth-pages`, `profile`, `users`, `settings`, `files`, `http`, `texts`, `tooltip`, `unsaved-changes`, `clipboard`, `testing`, `catalog`), ognuno con `ng-package.json` e `src/public-api.ts`.
- Grafica solo con i token `--brand-*` e le classi `fmc-`. Testi solo dai token di `projects/fmc-ui/texts/`, con il default in inglese, senza `$localize`.
- Un componente nuovo vuole uno scenario in `projects/fmc-ui/testing/texts/scenarios/` che lo mostri in ogni stato: senza, `texts-coverage.spec.ts` fallisce con il suo nome; con un testo scritto fisso, fallisce con il testo. `fixed-texts.spec.ts` controlla i sorgenti.

## Sviluppo

```
npm ci
npm test
npm run build
npm run test:jit
npm run check:texts
npm run format:check
```

`test:jit` prova il pacchetto costruito come lo caricano i test di un sito (dichiarazioni parziali compilate dal JIT): le query trovano le loro classi e le schede si disegnano.

`check:texts`, dopo la build, controlla che `@fmc/ui/texts` importi solo `@angular/core`, `@fmc/ui/unsaved-changes` solo `@angular/core` e `@angular/common`, `@fmc/ui/period-memory` anche solo `@fmc/ui/texts`, che `@fmc/ui/auth-session` (con `http` e `files`, che importa) non abbia componenti né le pagine, che nessun altro punto di ingresso crei un token di testi e che solo `@fmc/ui/auth-pages` e `@fmc/ui/profile` importino `@angular/router`.

## Rilascio

1. Versione in `projects/fmc-ui/package.json` e sezione `## X.Y.Z (data)` in `CHANGELOG.md`, sul ramo `main`.
2. Tag `vX.Y.Z` su `main` e push del tag: `release.yml` prova, costruisce, crea `fmc-ui-X.Y.Z.tgz` e lo pubblica nella release con `SHA256SUMS`.
3. Nei progetti la versione si cambia con `/fmc:aggiorna-standard` (K07).

Quando si crea il repository da questo modello: `npm install`, poi si committa anche `package-lock.json` (la CI usa `npm ci`).

`npm run check:version` controlla che la versione abbia la sua sezione nel `CHANGELOG.md` e che `peerDependencies` corrisponda alla tabella di compatibilità. Una release già pubblicata non si sostituisce: `release.yml` si ferma se esiste già.

## Licenza

Tutti i diritti riservati (vedi `LICENSE`, incluso anche nel pacchetto): il repository è pubblico solo perché le build non abbiano bisogno di credenziali.
