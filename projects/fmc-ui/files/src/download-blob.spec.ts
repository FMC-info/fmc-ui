import { DOWNLOAD_BLOB_REVOKE_MS, downloadBlob } from './download-blob';

describe('downloadBlob', () => {
  const originals = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };

  afterEach(() => {
    URL.createObjectURL = originals.create;
    URL.revokeObjectURL = originals.revoke;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('clicks a link inside the page, removes it and frees the address afterwards', () => {
    vi.useFakeTimers();
    const blob = new Blob(['%PDF'], { type: 'application/pdf' });
    URL.createObjectURL = vi.fn(() => 'blob:report') as unknown as typeof URL.createObjectURL;
    const revoke = vi.fn();
    URL.revokeObjectURL = revoke;
    let inPage = false;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      // Al clic il link è nel documento: senza, Firefox può non scaricare.
      inPage = document.body.contains(this);
    });

    downloadBlob(blob, 'report-2026.pdf');

    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    expect(click).toHaveBeenCalledTimes(1);
    const link = click.mock.contexts[0] as HTMLAnchorElement;
    expect(inPage).toBe(true);
    expect(link.href).toBe('blob:report');
    expect(link.download).toBe('report-2026.pdf');
    expect(document.body.contains(link)).toBe(false);
    // L'indirizzo resta valido per 40 secondi, anche per un file grande, poi si libera.
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(DOWNLOAD_BLOB_REVOKE_MS - 1);
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(revoke).toHaveBeenCalledWith('blob:report');
    expect(DOWNLOAD_BLOB_REVOKE_MS).toBe(40_000);
  });
});
