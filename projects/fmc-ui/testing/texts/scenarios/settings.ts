import { FmcAppSettings, type FmcAppSettingsData } from '@fmc/ui/settings';
import type { Scenario } from '../scenario';
import { must, typeInto } from './helpers';

/*
 * Le impostazioni dello staff: attesa, errore di caricamento, il form (password salvata o no,
 * invio simulato), salvataggio in corso, errori del server sul campo e nel messaggio generale,
 * errore generico, salvato. I valori delle impostazioni sono dati marcati.
 */

const URL_SETTINGS = 'api/manage/system/settings/';

const DATA: FmcAppSettingsData = {
  mail_host: '‹smtp.example.org›',
  mail_port: 587,
  mail_username: '‹mailer›',
  mail_password_set: true,
  mail_use_tls: true,
  mail_use_ssl: false,
  mail_from_email: '‹noreply@example.org›',
  notify_recipients: '‹a@example.org›',
  simulate_send: false,
  updated_at: '2026-12-10T10:00:00Z',
};

const settings: Scenario = {
  component: 'FmcAppSettings',
  async run(ctx) {
    // Attesa e caricamento che fallisce
    let fixture = await ctx.mount(FmcAppSettings);
    await ctx.check('loading the settings');
    ctx.http.expectOne(URL_SETTINGS).flush({}, { status: 500, statusText: 'Server error' });
    await ctx.check('the settings could not be loaded');
    fixture.destroy();

    // Nessuna password salvata
    fixture = await ctx.mount(FmcAppSettings);
    ctx.http.expectOne(URL_SETTINGS).flush({ ...DATA, mail_password_set: false });
    await ctx.check('the form, with no password saved');
    fixture.destroy();

    // Il form con la password salvata; poi l'invio simulato acceso
    fixture = await ctx.mount(FmcAppSettings);
    const root = fixture.nativeElement as HTMLElement;
    ctx.http.expectOne(URL_SETTINGS).flush(DATA);
    await ctx.check('the form, with a password saved');
    must<HTMLButtonElement>(root, '.fmc-input-addon').click();
    await ctx.check('the password is shown');
    must<HTMLInputElement>(root, '#fmc-settings-simulate').click();
    await ctx.check('simulated sending is on: its notice is always visible');

    // Salvataggio: in corso, rifiutato dal server, fallito, riuscito
    typeInto(must<HTMLInputElement>(root, '#fmc-settings-host'), '‹smtp.other.org›');
    must<HTMLButtonElement>(root, 'button[type="submit"]').click();
    await ctx.check('saving');
    ctx.http
      .expectOne({ method: 'PATCH', url: URL_SETTINGS })
      .flush(
        { mail_host: ['‹Not a valid host›'], other: ['‹General problem›'] },
        { status: 400, statusText: 'Bad request' },
      );
    await ctx.check('the server refused a field and said something general (400)');
    must<HTMLButtonElement>(root, 'button[type="submit"]').click();
    await ctx.settle();
    ctx.http
      .expectOne({ method: 'PATCH', url: URL_SETTINGS })
      .flush({}, { status: 500, statusText: 'Server error' });
    await ctx.check('the server failed (500)');
    must<HTMLButtonElement>(root, 'button[type="submit"]').click();
    await ctx.settle();
    ctx.http
      .expectOne({ method: 'PATCH', url: URL_SETTINGS })
      .flush({ ...DATA, simulate_send: true });
    await ctx.check('saved: a toast says so');
  },
};

export const settingsScenarios: readonly Scenario[] = [settings];
