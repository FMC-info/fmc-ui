import { Component, signal, ChangeDetectionStrategy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { FmcCheckboxGroupField, type FmcGroupOption } from './checkbox-group-field';
import { FmcFileField, fileMatchesAccept, formatFileSize } from './file-field';
import { FmcPasswordField } from './password-field';
import { FmcTimeField } from './time-field';

@Component({
  imports: [
    ReactiveFormsModule,
    FmcPasswordField,
    FmcTimeField,
    FmcCheckboxGroupField,
    FmcFileField,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <form [formGroup]="form">
      <fmc-password-field
        fieldId="pwd"
        label="Password"
        autocomplete="new-password"
        hideLabel="Hide"
        showLabel="Show"
        formControlName="pwd"
      />
      <fmc-time-field fieldId="at" label="Ora" formControlName="at" />
      <fmc-checkbox-group-field
        fieldId="perms"
        label="Permessi"
        help="Scegli"
        [options]="options()"
        formControlName="perms"
      />
      <fmc-file-field
        fieldId="logo"
        label="Logo"
        image
        accept="image/*"
        [maxSize]="1024"
        [currentUrl]="currentUrl()"
        tooLargeMessage="Troppo grande, max {max}"
        formControlName="logo"
      />
    </form>
  `,
})
class Host {
  readonly options = signal<FmcGroupOption<number>[]>([
    { value: 1, label: 'Vedere', group: 'Clienti' },
    { value: 2, label: 'Cambiare', group: 'Clienti' },
    { value: 3, label: 'Log' },
  ]);
  readonly currentUrl = signal<string | null>(null);
  readonly form = new FormGroup({
    pwd: new FormControl<string | null>(null),
    at: new FormControl<string | null>('09:30'),
    perms: new FormControl<number[] | null>([3]),
    logo: new FormControl<File | null>(null),
  });
}

function setup() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const el: HTMLElement = fixture.nativeElement;
  const q = <T extends Element>(selector: string) => el.querySelector(selector) as T;
  const all = <T extends Element>(selector: string) => [...el.querySelectorAll(selector)] as T[];
  return { fixture, host: fixture.componentInstance, el, q, all };
}

/** Immagine di prova con il tipo che il browser ricava dall'estensione. */
function png(content: string, name: string): File {
  return new File([content], name, { type: 'image/png' });
}

function choose(input: HTMLInputElement, ...files: File[]) {
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  input.dispatchEvent(new Event('change'));
}

describe('@fmc/ui/form extra fields', () => {
  const originals = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  const createUrl = vi.fn((file: File) => `blob:${file.name}`);
  const revokeUrl = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = createUrl as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = revokeUrl;
  });

  afterEach(() => {
    URL.createObjectURL = originals.create;
    URL.revokeObjectURL = originals.revoke;
  });

  it('shows and hides the password with a pressed button', () => {
    const { fixture, q } = setup();
    const input = q<HTMLInputElement>('#pwd');
    const button = q<HTMLButtonElement>('.fmc-input-addon');
    expect(input.type).toBe('password');
    expect(input.getAttribute('autocomplete')).toBe('new-password');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('Show');
    expect(button.getAttribute('aria-controls')).toBe('pwd');
    button.click();
    fixture.detectChanges();
    expect(input.type).toBe('text');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe('Hide');
  });

  it('writes and reads the time, empty as null', () => {
    const { host, q } = setup();
    const input = q<HTMLInputElement>('#at');
    expect(input.type).toBe('time');
    expect(input.value).toBe('09:30');
    input.value = '';
    input.dispatchEvent(new Event('input'));
    expect(host.form.value.at).toBeNull();
  });

  it('keeps the checked values in the order of the options, with their type', () => {
    const { fixture, host, all } = setup();
    const boxes = all<HTMLInputElement>('.fmc-checkbox');
    expect(boxes.map((b) => b.checked)).toEqual([false, false, true]);
    boxes[1].click();
    boxes[0].click();
    fixture.detectChanges();
    expect(host.form.value.perms).toEqual([1, 2, 3]);
  });

  it('groups the options with a count and selects or clears a whole group', () => {
    const { fixture, host, q, all } = setup();
    expect(q('legend').textContent).toContain('Permessi');
    expect(q('fieldset').getAttribute('aria-describedby')).toBe('perms-help');
    expect(all('details summary').map((s) => s.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Clienti 0/2',
    ]);
    q<HTMLButtonElement>('.fmc-check-all').click();
    fixture.detectChanges();
    expect(host.form.value.perms).toEqual([1, 2, 3]);
    expect(q('.fmc-check-all').textContent?.trim()).toBe('Deselect all');
    q<HTMLButtonElement>('.fmc-check-all').click();
    expect(host.form.value.perms).toEqual([3]);
  });

  it('puts the chosen image in the form with one preview, freed when replaced', () => {
    const { fixture, host, q } = setup();
    const input = q<HTMLInputElement>('#logo');
    expect(input.accept).toBe('image/*');
    choose(input, png('a', 'a.png'));
    fixture.detectChanges();
    expect(host.form.value.logo?.name).toBe('a.png');
    expect(q('.fmc-file-preview').getAttribute('src')).toBe('blob:a.png');
    expect(q('.fmc-file-info').textContent).toContain('a.png');
    choose(input, png('b', 'b.png'));
    fixture.detectChanges();
    expect(revokeUrl.mock.calls).toEqual([['blob:a.png']]);
    expect(createUrl).toHaveBeenCalledTimes(2);
  });

  it('keeps a file heavier than the limit out of the form and says why', () => {
    const { fixture, host, q } = setup();
    const input = q<HTMLInputElement>('#logo');
    choose(input, png('x'.repeat(2048), 'big.png'));
    fixture.detectChanges();
    expect(host.form.value.logo).toBeNull();
    expect(q('#logo-error').textContent).toContain('Troppo grande, max 1 KB');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe('logo-error');
    expect(createUrl).not.toHaveBeenCalled();
  });

  it('keeps the form invalid while the file is too heavy, until another choice or a reset', () => {
    const { fixture, host, q } = setup();
    const input = q<HTMLInputElement>('#logo');
    choose(input, png('x'.repeat(2048), 'big.png'));
    fixture.detectChanges();
    expect(host.form.get('logo')!.errors).toEqual({ fileTooLarge: { max: 1024 } });
    choose(input, png('a', 'a.png'));
    expect(host.form.get('logo')!.valid).toBe(true);
    choose(input, png('x'.repeat(2048), 'big.png'));
    host.form.reset();
    expect(host.form.get('logo')!.valid).toBe(true);
  });

  it('keeps a file of another type out of the form and says it at once', () => {
    const { fixture, host, q } = setup();
    const input = q<HTMLInputElement>('#logo');
    choose(input, new File(['%PDF'], 'invoice.pdf', { type: 'application/pdf' }));
    fixture.detectChanges();
    expect(host.form.value.logo).toBeNull();
    expect(input.value).toBe('');
    expect(host.form.get('logo')!.errors).toEqual({ fileType: { accept: 'image/*' } });
    expect(q('#logo-error').textContent).toContain(
      'This type of file is not accepted. Choose one of: image/*.',
    );
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(createUrl).not.toHaveBeenCalled();
    choose(input, png('a', 'a.png'));
    fixture.detectChanges();
    expect(host.form.get('logo')!.valid).toBe(true);
    expect(q('#logo-error')).toBeNull();
  });

  it('matches accept like the browser: extensions, types and families, any case', () => {
    const pdf = new File([''], 'Invoice.PDF', { type: 'application/pdf' });
    const jpg = new File([''], 'photo.jpeg', { type: 'image/jpeg' });
    expect(fileMatchesAccept(pdf, '.pdf')).toBe(true);
    expect(fileMatchesAccept(pdf, 'application/pdf')).toBe(true);
    expect(fileMatchesAccept(pdf, 'image/*, .png')).toBe(false);
    expect(fileMatchesAccept(jpg, 'image/*')).toBe(true);
    expect(fileMatchesAccept(jpg, '.jpg,.png')).toBe(false);
    expect(fileMatchesAccept(jpg, null)).toBe(true);
    expect(fileMatchesAccept(jpg, ' ')).toBe(true);
  });

  it('forgets the file when the choice is cancelled or the form is reset', () => {
    const { fixture, host, q } = setup();
    const input = q<HTMLInputElement>('#logo');
    choose(input, png('a', 'a.png'));
    choose(input);
    fixture.detectChanges();
    expect(host.form.value.logo).toBeNull();
    expect(q('.fmc-file-preview')).toBeNull();
    choose(input, png('b', 'b.png'));
    host.form.reset();
    fixture.detectChanges();
    expect(q('.fmc-file-preview')).toBeNull();
    expect(revokeUrl.mock.calls).toEqual([['blob:a.png'], ['blob:b.png']]);
  });

  it('shows the saved image until another is chosen and frees the preview at the end', () => {
    const { fixture, host, q } = setup();
    host.currentUrl.set('/media/logo.png');
    fixture.detectChanges();
    expect(q('.fmc-file-preview').getAttribute('src')).toBe('/media/logo.png');
    expect(q<HTMLInputElement>('#logo').required).toBe(false);
    choose(q<HTMLInputElement>('#logo'), png('a', 'a.png'));
    fixture.detectChanges();
    expect(q('.fmc-file-preview').getAttribute('src')).toBe('blob:a.png');
    fixture.destroy();
    expect(revokeUrl.mock.calls).toEqual([['blob:a.png']]);
  });

  it('writes the size for people', () => {
    expect(formatFileSize(820)).toBe('820 B');
    expect(formatFileSize(120 * 1024)).toBe('120 KB');
    expect(formatFileSize(1.5 * 1024 * 1024)).toBe('1,5 MB');
    expect(formatFileSize(1.5 * 1024 * 1024, 'en')).toBe('1.5 MB');
  });
});
