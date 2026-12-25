import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FmcTextField } from './text-field';

@Component({
  imports: [ReactiveFormsModule, FmcTextField],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<fmc-text-field
    fieldId="job"
    label="Job"
    [suggestions]="suggestions()"
    [formControl]="job"
  />`,
})
class Host {
  readonly job = new FormControl('');
  readonly suggestions = signal<readonly string[] | null>(null);
}

describe('fmc-text-field: suggestions', () => {
  let fixture: ComponentFixture<Host>;
  let host: Host;
  let el: HTMLElement;

  const input = () => el.querySelector<HTMLInputElement>('#job')!;

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  it('has no list without suggestions', async () => {
    host.suggestions.set([]);
    await fixture.whenStable();
    expect(el.querySelector('datalist')).toBeNull();
    expect(input().getAttribute('list')).toBeNull();
  });

  it('ties a datalist to the input and still takes any text', async () => {
    host.suggestions.set(['Drain cleaning', 'Video inspection']);
    await fixture.whenStable();

    const list = el.querySelector('datalist')!;
    expect(input().getAttribute('list')).toBe(list.id);
    expect(list.id).toBe('job-suggestions');
    expect([...list.querySelectorAll('option')].map((option) => option.value)).toEqual([
      'Drain cleaning',
      'Video inspection',
    ]);

    input().value = 'Something else';
    input().dispatchEvent(new Event('input'));
    expect(host.job.value).toBe('Something else');
  });
});
