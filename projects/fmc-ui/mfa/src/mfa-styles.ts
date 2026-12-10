/**
 * Stile comune dei componenti della doppia chiave: sezione a colonna, titolo h2 di misura
 * contenuta (la pagina che li ospita ha già il suo h1) e paragrafi senza margini propri, così la
 * spaziatura la decide il `gap`. Il padding si azzera perché i siti danno spesso uno stile
 * globale ai `section` delle pagine pubbliche. Solo token --brand-*.
 */
export const FMC_MFA_BASE_STYLES = `
  .fmc-mfa-section {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 0;
    padding: 0;
  }
  .fmc-mfa-section p {
    margin: 0;
  }
  .fmc-mfa-title {
    margin: 0;
    font-family: var(--brand-font-heading);
    font-size: 1.25rem;
    font-weight: 700;
    line-height: 1.3;
    color: var(--brand-dark);
  }
  /* Il titolo riceve il focus solo dal codice, al cambio di passo: niente cornice */
  .fmc-mfa-title:focus {
    outline: none;
  }
`;
