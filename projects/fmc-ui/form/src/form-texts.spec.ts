import { Component, ChangeDetectionStrategy } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FmcCheckboxGroupField } from './checkbox-group-field';
import { FMC_FORM_TEXTS, FMC_FORM_TEXTS_EN, type FmcFormTexts } from '@fmc/ui/texts';
import { FmcPasswordField } from './password-field';

// Testi del progetto dal token; l'input del campo, se c'è, vince sul token
const ITALIAN: FmcFormTexts = {
  ...FMC_FORM_TEXTS_EN,
  showPassword: 'Mostra password',
  hidePassword: 'Nascondi password',
  noOptions: 'Nessuna opzione',
};

@Component({
  imports: [ReactiveFormsModule, FmcPasswordField, FmcCheckboxGroupField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <fmc-password-field fieldId="a" label="A" [formControl]="a" />
    <fmc-password-field fieldId="b" label="B" showLabel="Vedi" [formControl]="b" />
    <fmc-checkbox-group-field fieldId="c" label="C" [options]="[]" [formControl]="c" />
  `,
})
class Host {
  readonly a = new FormControl<string | null>(null);
  readonly b = new FormControl<string | null>(null);
  readonly c = new FormControl<number[] | null>([]);
}

describe('FMC_FORM_TEXTS', () => {
  const render = (texts?: FmcFormTexts) => {
    TestBed.configureTestingModule({
      providers: texts ? [{ provide: FMC_FORM_TEXTS, useValue: texts }] : [],
    });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };
  const toggle = (host: HTMLElement, id: string) =>
    host.querySelector(`[aria-controls="${id}"]`)!.getAttribute('aria-label');

  it('uses the English defaults without the token', () => {
    const host = render();
    expect(toggle(host, 'a')).toBe('Show password');
    expect(host.textContent).toContain('No options available');
  });

  it('uses the texts of the project, but an input wins over the token', () => {
    const host = render(ITALIAN);
    expect(toggle(host, 'a')).toBe('Mostra password');
    expect(toggle(host, 'b')).toBe('Vedi');
    expect(host.textContent).toContain('Nessuna opzione');
  });
});
