import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FMC_COPY_TEXTS, FMC_COPY_TEXTS_EN } from '@fmc/ui/texts';
import { fmcCopyText } from './copy-text';
import { FmcCopyValue } from './copy-value';

describe('@fmc/ui/clipboard', () => {
  let fixture: ComponentFixture<FmcCopyValue>;
  let host: HTMLElement;
  let writeText: ReturnType<typeof vi.fn>;

  const button = () => host.querySelector('button')!;
  const text = () => host.querySelector('.fmc-copy-text')!;
  const status = () => host.querySelector('[role="status"]')!.textContent!.trim();

  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  async function create(inputs: Record<string, unknown>): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FMC_COPY_TEXTS,
          useValue: {
            copy: '«copy {label}»',
            copyTip: '«copyTip»',
            copied: '«copied»',
            copyFailed: '«copyFailed»',
          },
        },
      ],
    });
    fixture = TestBed.createComponent(FmcCopyValue);
    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }
    host = fixture.nativeElement as HTMLElement;
    await settle();
  }

  beforeEach(() => {
    writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('shows the label and the value, in a group named by the label', async () => {
    await create({ label: 'User', value: 'nas-site' });
    const label = host.querySelector('.fmc-copy-label')!;
    expect(label.textContent).toBe('User');
    expect(host.getAttribute('role')).toBe('group');
    expect(host.getAttribute('aria-labelledby')).toBe(label.id);
    expect(text().textContent).toBe('nas-site');
    expect(text().getAttribute('translate')).toBe('no');
  });

  it('names the button with the label, with a suggestion that is not the name', async () => {
    await create({ label: 'Price $& list', value: 'a' });
    expect(button().getAttribute('type')).toBe('button');
    expect(button().getAttribute('aria-label')).toBe('«copy Price $& list»');
    expect(button().getAttribute('aria-description')).toBe('«copyTip»');
    expect(button().disabled).toBe(false);
  });

  it('copies the value and says so', async () => {
    await create({ label: 'User', value: 'nas-site' });
    expect(status()).toBe('');
    button().click();
    await settle();
    expect(writeText).toHaveBeenCalledWith('nas-site');
    expect(status()).toBe('«copied»');
    expect(host.querySelector('button i')!.classList).toContain('bi-check-lg');
  });

  // A live region reads only a change: the same words twice in a row would be silent
  it('changes the words of the region at every copy in a row, to have each one read', async () => {
    await create({ label: 'User', value: 'nas-site' });
    const said: string[] = [];
    for (let copy = 0; copy < 3; copy++) {
      button().click();
      await settle();
      // Not trimmed: the difference is a non-breaking space
      said.push(host.querySelector('[role="status"]')!.textContent!);
    }
    expect(said).toEqual(['«copied»', '«copied»\u00a0', '«copied»']);
  });

  it('says that it was not copied when the clipboard refuses or is missing', async () => {
    writeText.mockImplementation(() => Promise.reject(new Error('denied')));
    await create({ label: 'User', value: 'nas-site' });
    button().click();
    await settle();
    expect(status()).toBe('«copyFailed»');
    vi.stubGlobal('navigator', {});
    expect(await fmcCopyText('x')).toBe(false);
  });

  it('shows the placeholder with no value, with the button off and described by it', async () => {
    await create({ label: 'User', value: '', placeholder: 'Not set' });
    expect(text().textContent).toBe('Not set');
    expect(text().hasAttribute('translate')).toBe(false);
    expect(button().disabled).toBe(true);
    expect(button().getAttribute('aria-describedby')).toBe(text().id);
    fixture.componentRef.setInput('value', null);
    await settle();
    expect(button().disabled).toBe(true);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('forgets the outcome when the value changes, also of a copy still running', async () => {
    let finish!: () => void;
    writeText.mockImplementation(() => new Promise<void>((resolve) => (finish = resolve)));
    await create({ label: 'User', value: 'one' });
    button().click();
    fixture.componentRef.setInput('value', 'two');
    await settle();
    finish();
    await settle();
    expect(status()).toBe('');
    button().click();
    finish();
    await settle();
    expect(status()).toBe('«copied»');
    fixture.componentRef.setInput('value', 'three');
    await settle();
    expect(status()).toBe('');
  });

  it('has a default in English for every text', () => {
    expect(TestBed.inject(FMC_COPY_TEXTS)).toBe(FMC_COPY_TEXTS_EN);
  });
});
