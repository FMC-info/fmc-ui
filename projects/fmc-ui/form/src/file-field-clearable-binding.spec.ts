import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { FmcFileField } from './file-field';

// Quando il file salvato sparisce, il valore torna null anche senza un FormControl vero: con un
// FormControl senza segnare il form come modificato (vedi file-field-clearable.spec.ts), con
// ngModel e senza forms passando da onChange, perché `setValue` non arriverebbe al modello.
// I signal forms non sono legabili ai campi del pacchetto (field-base legge `control.events`,
// che l'interop non ha): nessun test, e clearRemoval comunque non chiama `setValue` su di loro.
type Value = File | '' | null;

@Component({
  imports: [FormsModule, FmcFileField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-file-field
      fieldId="logo"
      label="Logo"
      image
      clearable
      [currentUrl]="currentUrl()"
      [(ngModel)]="model"
    />
  `,
})
class NgModelHost {
  model: Value = null;
  readonly currentUrl = signal<string | null>('/media/logo.png');
}

@Component({
  imports: [FmcFileField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-file-field fieldId="logo" label="Logo" image clearable [currentUrl]="currentUrl()" />
  `,
})
class NoFormsHost {
  readonly currentUrl = signal<string | null>('/media/logo.png');
}

describe('fmc-file-field clearable, other ways of binding', () => {
  const removeButton = (el: HTMLElement) =>
    el.querySelector<HTMLButtonElement>('button.fmc-file-remove')!;

  it('with ngModel the model gets null, not the empty string left behind', async () => {
    const fixture = TestBed.createComponent(NgModelHost);
    const el = fixture.nativeElement as HTMLElement;
    const stable = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    await stable();
    removeButton(el).click();
    await stable();
    expect(fixture.componentInstance.model).toBe('');
    fixture.componentInstance.currentUrl.set(null);
    await stable();
    expect(fixture.componentInstance.model).toBeNull();
    expect(el.textContent).not.toContain('will be removed');
  });

  it('without forms the state is cleared on its own', () => {
    const fixture = TestBed.createComponent(NoFormsHost);
    const el = fixture.nativeElement as HTMLElement;
    const settle = () => {
      fixture.detectChanges();
      TestBed.tick();
      fixture.detectChanges();
    };
    settle();
    removeButton(el).click();
    settle();
    expect(el.textContent).toContain('will be removed');
    fixture.componentInstance.currentUrl.set(null);
    settle();
    expect(el.textContent).not.toContain('will be removed');
    expect(el.querySelector('button.fmc-file-remove')).toBeNull();
  });
});
