# Lavori futuri

Lavori decisi ma rinviati a una versione successiva alla 0.7.0. Ogni voce dice dove, qual è il problema, perché è rinviata e come si corregge.

## Campo data con il selettore del giorno (U31)

- **File**: `projects/fmc-ui/form/src/date-field.ts`.
- **Problema**: `fmc-date-field` usa i controlli nativi (`date`, `datetime-local`), che hanno la lingua e il formato del browser e non della pagina.
- **Perché è rinviata**: deciso per la 0.8.0; fino ad allora i progetti tengono i campi nativi come deroga temporanea.
- **Correzione proposta**: calendario accessibile da tastiera, valore ISO solo verso l'API, anche con l'ora e come intervallo.

## Requisiti della password letti dal backend

- **File**: `projects/fmc-ui/auth/src/password-rules.ts`, `password-checklist.ts`, `forced-password-change.ts`, `auth-api.ts` (`FmcAuthConfig`).
- **Problema**: i requisiti dell'elenco sono scritti nel frontend (default di fmc-django, o `[rules]` del progetto); se il backend li cambia (in bartolomeo la lunghezza minima viene dal `.env`), l'elenco indica cose sbagliate. Non blocca l'invio: decide il backend.
- **Perché è rinviata**: prima fmc-django deve esporli nella configurazione pubblica (`GET api/auth/config/`).
- **Correzione proposta**: il frontend legge i requisiti da `config/`, nella stessa lettura del campo di accesso; `[rules]` resta per chi li vuole diversi, e senza risposta l'elenco non si mostra.

## Il nome dei pulsanti «Remove» della doppia chiave è composto nel codice

- **File**: `projects/fmc-ui/mfa/src/mfa-manage.ts` (`aria-label` = `t().remove` più il nome della passkey).
- **Problema**: il nome dipende dall'ordine delle parole della lingua; per alcune lingue serve un testo intero con `{name}`.
- **Perché è rinviata**: una chiave nuova in `FmcMfaTexts` è un errore di compilazione per i progetti che la traducono; in italiano e in inglese l'ordine è giusto.
- **Correzione proposta**: chiave `removeNamed` («Remove {name}») nella prima versione che cambia già `FmcMfaTexts`.

## La finestra di conferma non può nascondere il pulsante di conferma

- **File**: `projects/fmc-ui/dialog/src/confirm-dialog.ts`, usata da `projects/fmc-ui/users/src/users-page.ts`.
- **Problema**: quando un utente già disattivato non si può eliminare non c'è niente da confermare, ma la finestra disegna sempre i due pulsanti: lì sono «Cancel» e «Close», e chiudono tutti e due.
- **Perché è rinviata**: nessun flusso si blocca, e un input nuovo in una finestra usata ovunque va pensato con le altre.
- **Correzione proposta**: `confirmLabel` a `null` = solo «Annulla», rinominato «Chiudi».

## Il guard delle modifiche conta tutte le pagine vive

- **File**: `projects/fmc-ui/unsaved-changes/src/unsaved-changes.ts` (`hasChanges`, `confirmLeave`, `leaveWithoutAsking`).
- **Problema**: il guard chiede se una qualunque pagina registrata ha modifiche, non solo quella che si lascia: con una `RouteReuseStrategy` che tiene in memoria una pagina con modifiche, ogni altra navigazione protetta chiede di nuovo. Una finestra messa in un contenitore nascosto conta come presente. `leaveWithoutAsking` con una promessa che non finisce, se la pagina non esce davvero, spegne il guard fino alla ricarica.
- **Perché è rinviata**: nessun progetto usa una `RouteReuseStrategy`, e gli altri due casi sono usi sbagliati, scritti nel README.
- **Correzione proposta**: legare la registrazione al componente che il router passa al guard; un metodo a parte per l'uscita con un indirizzo intero, che vale per un solo `beforeunload`.

## I test dei testi non guardano le direttive

- **File**: `projects/fmc-ui/testing/texts/sources.ts` (`componentsOfSource`).
- **Problema**: si cercano solo le classi con `@Component`: un `aria-label` fisso nell'`host` di una `@Directive` si vede solo se uno scenario la monta.
- **Perché è rinviata**: oggi nessuna direttiva del pacchetto ha testi nell'`host`.
- **Correzione proposta**: leggere anche `@Directive` nel solo controllo statico.

## Il suggerimento disabilitato non ha ruolo né nome

- **File**: `projects/fmc-ui/table/src/data-table.html` righe 180-184 e lo span del «Reset» in `projects/fmc-ui/crud/src/crud-page.html`.
- **Problema**: `<span tabindex="0">` senza ruolo né nome accessibile: un lettore di schermo lo annuncia come un elemento vuoto che prende il focus.
- **Perché è rinviata**: il motivo è già letto dal pulsante (`aria-describedby`, testo `sr-only`); cambiare il markup tocca i test di accessibilità e l'aspetto del suggerimento, e non blocca nessun flusso.
- **Correzione proposta**: `role="group"` con `aria-describedby` verso il motivo, oppure `role="note"`.

## Le schede su telefono perdono la semantica di tabella in WebKit

- **File**: `projects/fmc-ui/styles/table.css` righe 423-425.
- **Problema**: con `mobile: 'cards'`, `display: block` toglie a `table`, `tr` e `td` la semantica di tabella in WebKit (Safari, iOS): il lettore di schermo non annuncia più righe e colonne.
- **Perché è rinviata**: riguarda solo la modalità `cards` su WebKit e va provata con VoiceOver; serve un dispositivo.
- **Correzione proposta**: aggiungere `role="table"`, `role="row"` e `role="cell"` (e `columnheader`) quando `cards()` è attivo.

## `parseDuration` scarta i secondi in modo diverso per i negativi con i giorni

- **File**: `projects/fmc-ui/format/src/duration.ts` righe 44-47.
- **Problema**: i secondi si scartano troncando verso lo zero solo per i positivi. Con i giorni negativi il resto (ore e minuti) si somma ai giorni e i secondi cadono dal lato sbagliato: `-1 23:59:59` vale -1 secondo e dà -1 minuto, mentre troncando verso lo zero darebbe 0.
- **Perché è rinviata**: i secondi di un `DurationField` di Django sono quasi sempre zero e il caso limite non si è presentato; cambiare il risultato di una funzione già pubblicata chiede una nota di versione.
- **Correzione proposta**: troncare verso lo zero per ogni segno, oppure scrivere nel commento e nel CHANGELOG che i secondi si scartano in modo diverso per i negativi.

## L'id della passkey entra nel percorso senza `fmcPathSegment`

- **File**: `projects/fmc-ui/mfa/src/mfa-api.ts` riga 113 (`passkeys/${id}/`).
- **Problema**: la 0.6.0 rifiuta `.` e `..` negli id delle API di gestione (`fmcPathSegment`), ma l'API della doppia chiave compone ancora il percorso a mano.
- **Perché è rinviata**: l'id viene dal server ed è un numero (fmc-django), quindi oggi non può valere `.` o `..`; `@fmc/ui/mfa` non è toccato dalla 0.6.0.
- **Correzione proposta**: comporre il percorso con `fmcPathSegment(id)`, con un test per `.` e `..`.

## Dopo `saved` la password senza `_set` è già vuota nel form

- **File**: `projects/fmc-ui/meta-form/src/meta-form.ts` riga 759 (anche senza `path`, ramo `finish`).
- **Problema**: dopo il salvataggio il campo password si svuota (correzione della 0.6.0), anche quando il form non invia (`metadata` senza `path`): chi legge il controllo dopo `saved` trova `''`. Il valore inviato è nel corpo emesso da `saved`.
- **Perché è rinviata**: è lo stesso comportamento dei segreti con `_set` e nessun progetto legge il controllo dopo `saved`; manca solo la frase nella documentazione.
- **Correzione proposta**: una riga nella documentazione di `saved` (README e commento dell'output).
