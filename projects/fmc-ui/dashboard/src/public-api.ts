/*
 * @fmc/ui/dashboard: grafici e schede numeriche delle dashboard (C08), su Chart.js e su card di
 * DaisyUI; i progetti usano solo questi componenti, così la libreria sotto si può cambiare qui
 * dentro senza toccarli.
 */
export * from './chart';
export * from './stat-card';
export {
  FMC_STAT_ROUTER,
  provideFmcStatLinks,
  type FmcStatFilters,
  type FmcStatPath,
  type FmcStatRouter,
} from './stat-link';
