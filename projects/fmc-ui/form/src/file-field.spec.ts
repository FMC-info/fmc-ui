import { Component, signal, ChangeDetectionStrategy } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FmcFileField } from './file-field';

// Campo file come pulsante: il campo nativo resta per tastiera e lettori di schermo, l'anteprima
// la decide il file scelto
@Component({
  imports: [ReactiveFormsModule, FmcFileField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-file-field fieldId="doc" label="Document" help="PDF or image" [formControl]="doc" />
    <fmc-file-field
      fieldId="photo"
      label="Photo"
      image
      accept="image/*"
      [currentUrl]="currentUrl()"
      [formControl]="photo"
    />
    <fmc-file-field fieldId="pic" label="Picture" accept="image/*" [formControl]="pic" />
    <fmc-file-field
      fieldId="scan"
      label="Scan"
      image
      [maxSize]="1024"
      [currentUrl]="currentUrl()"
      [readonly]="locked()"
      [formControl]="scan"
    />
  `,
})
class Host {
  readonly doc = new FormControl<File | null>(null);
  readonly photo = new FormControl<File | null>(null);
  readonly pic = new FormControl<File | null>(null);
  readonly scan = new FormControl<File | null>(null);
  readonly currentUrl = signal<string | null>(null);
  readonly locked = signal(false);
}

function choose(input: HTMLInputElement, ...files: File[]) {
  Object.defineProperty(input, 'files', { value: files, configurable: true });
  input.dispatchEvent(new Event('change'));
}

describe('fmc-file-field as a button', () => {
  let fixture: ComponentFixture<Host>;
  let el: HTMLElement;
  const originals = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  const input = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;
  const field = (id: string) => input(id).closest('fmc-file-field')!;
  const button = (id: string) =>
    el.querySelector<HTMLLabelElement>(`label.fmc-file-button[for="${id}"]`)!;

  beforeEach(() => {
    URL.createObjectURL = vi.fn((file: File) => `blob:${file.name}`) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    fixture = TestBed.createComponent(Host);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    URL.createObjectURL = originals.create;
    URL.revokeObjectURL = originals.revoke;
  });

  it('shows a button that is a label of the real input, which stays reachable by keyboard', () => {
    expect(button('doc').textContent!.trim()).toBe('Choose file');
    expect(button('photo').textContent!.trim()).toBe('Choose image');
    const real = input('doc');
    expect(real.type).toBe('file');
    expect(real.hidden).toBe(false);
    expect(real.tabIndex).not.toBe(-1);
    expect(real.classList).toContain('fmc-file-input');
    expect(el.querySelector('label[for="doc"]:not(.fmc-file-button)')!.textContent).toContain(
      'Document',
    );
  });

  it('shows the preview of any image chosen, even in a plain file field', () => {
    choose(input('doc'), new File(['a'], 'shot.png', { type: 'image/png' }));
    fixture.detectChanges();
    expect(field('doc').querySelector('img.fmc-file-preview')!.getAttribute('src')).toBe(
      'blob:shot.png',
    );
    expect(field('doc').querySelector('.fmc-file-info')!.textContent).toContain('shot.png');
    expect(button('doc').textContent!.trim()).toBe('Change file');
  });

  it('shows no preview for a document, only its name, described with the field', () => {
    choose(input('doc'), new File(['%PDF'], 'offer.pdf', { type: 'application/pdf' }));
    fixture.detectChanges();
    expect(field('doc').querySelector('img')).toBeNull();
    expect(input('doc').getAttribute('aria-describedby')).toBe('doc-help doc-file');
    expect(el.querySelector('#doc-file')!.textContent).toContain('offer.pdf');
  });

  it('says so when the browser cannot draw the image chosen (e.g. HEIC)', () => {
    choose(input('photo'), new File(['x'], 'IMG_0001.heic', { type: 'image/heic' }));
    fixture.detectChanges();
    field('photo').querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(field('photo').querySelector('img')).toBeNull();
    expect(field('photo').textContent).toContain(
      'No preview for IMG_0001.heic: the browser cannot show this image.',
    );
  });

  it('treats a field that accepts only images as an image field', () => {
    expect(button('pic').textContent!.trim()).toBe('Choose image');
  });

  it('cannot be used when read-only: the real input is disabled', () => {
    fixture.componentInstance.locked.set(true);
    fixture.detectChanges();
    expect(input('scan').disabled).toBe(true);
  });

  it('drops name and preview of a refused file', () => {
    choose(input('scan'), new File(['x'.repeat(2048)], 'big.png', { type: 'image/png' }));
    fixture.detectChanges();
    expect(field('scan').querySelector('img')).toBeNull();
    expect(field('scan').querySelector('.fmc-file-info')).toBeNull();
  });

  it('shows only the name of a document chosen in an image field, not the saved image', () => {
    fixture.componentInstance.currentUrl.set('/media/old.jpg');
    fixture.detectChanges();
    choose(input('scan'), new File(['%PDF'], 'scan.pdf', { type: 'application/pdf' }));
    fixture.detectChanges();
    expect(field('scan').querySelector('img')).toBeNull();
    expect(field('scan').querySelector('.fmc-file-info')!.textContent).toContain('scan.pdf');
  });

  it('hides a saved image that does not load, without a text, and tries a new address again', () => {
    fixture.componentInstance.currentUrl.set('/media/gone.jpg');
    fixture.detectChanges();
    field('photo').querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(field('photo').querySelector('img')).toBeNull();
    expect(field('photo').textContent).not.toContain('No preview');
    fixture.componentInstance.currentUrl.set('/media/new.jpg');
    fixture.detectChanges();
    expect(field('photo').querySelector('img')!.getAttribute('src')).toBe('/media/new.jpg');
  });

  it('shows the saved image first, then the one chosen in its place', () => {
    fixture.componentInstance.currentUrl.set('/media/me.jpg');
    fixture.detectChanges();
    expect(field('photo').querySelector('img')!.getAttribute('src')).toBe('/media/me.jpg');
    expect(button('photo').textContent!.trim()).toBe('Change image');
    choose(input('photo'), new File(['a'], 'new.jpg', { type: 'image/jpeg' }));
    fixture.detectChanges();
    expect(field('photo').querySelectorAll('img')).toHaveLength(1);
    expect(field('photo').querySelector('img')!.getAttribute('src')).toBe('blob:new.jpg');
  });
});
