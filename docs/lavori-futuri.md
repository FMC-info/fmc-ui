# Lavori futuri

Lavori decisi ma rinviati a una versione successiva alla 0.6.0. Ogni voce dice dove, qual è il problema, perché è rinviata e come si corregge.

Il punto sul testo «Retry» del CHANGELOG (era «Try again» in `crud-texts.ts`) è stato corretto nella 0.6.0 e non è qui.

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
