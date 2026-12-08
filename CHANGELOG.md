# Changelog

## 0.2.0 (non pubblicata)

- Punto di ingresso `@fmc/ui/form` con i primi campi per i form reattivi: `fmc-text-field` (testo, email, telefono), `fmc-textarea-field`, `fmc-number-field`, `fmc-date-field` (data e data-ora), `fmc-select-field`, `fmc-checkbox-field`. Etichetta sopra, asterisco con `aria-required`, aiuto ed errore collegati con `aria-describedby`, stati disabilitato e sola lettura. La casella accetta un'etichetta con markup (`labelTemplate`), per i consensi con un link.
- Foglio `@fmc/ui/styles/form.css` con l'aspetto dei campi dai token `--brand-field-*`, in `@layer components` e a specificità zero.
- `@angular/forms` fra le `peerDependencies`.

## 0.1.0 (2026-12-03)

- Prima versione di prova: struttura della libreria, punto di ingresso `@fmc/ui/format` con `formatDuration`, CI con le app di prova Angular 21 e 22, rilascio.
