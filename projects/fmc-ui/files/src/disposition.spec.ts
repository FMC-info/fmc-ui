import { fileNameFromDisposition } from './disposition';

describe('fileNameFromDisposition', () => {
  it('reads a quoted name', () => {
    expect(fileNameFromDisposition('attachment; filename="fattura 12.pdf"')).toBe('fattura 12.pdf');
  });

  it('reads a name without quotes', () => {
    expect(fileNameFromDisposition('attachment; filename=report.xlsx')).toBe('report.xlsx');
    expect(fileNameFromDisposition('attachment; filename=report.xlsx; size=10')).toBe(
      'report.xlsx',
    );
  });

  it('keeps a semicolon and an escaped quote inside the quotes', () => {
    expect(fileNameFromDisposition('attachment; filename="a;b \\"c\\".pdf"')).toBe('a;b "c".pdf');
  });

  it('decodes filename* (RFC 5987) and prefers it to filename', () => {
    const header = `attachment; filename="caffe.pdf"; filename*=UTF-8''caff%C3%A8%20 2026.pdf`;
    expect(fileNameFromDisposition(header)).toBe('caffè  2026.pdf');
    // l'ordine dei parametri non conta
    expect(
      fileNameFromDisposition(`attachment; filename*=utf-8''%E2%82%AC.txt; filename="x.txt"`),
    ).toBe('€.txt');
  });

  it('decodes iso-8859-1 in filename*', () => {
    expect(fileNameFromDisposition(`attachment; filename*=ISO-8859-1'it'caff%E8.pdf`)).toBe(
      'caffè.pdf',
    );
  });

  it('falls back to filename when filename* is unusable', () => {
    expect(fileNameFromDisposition(`attachment; filename="a.pdf"; filename*=UTF-8''%E0%A4%A`)).toBe(
      'a.pdf',
    );
    expect(fileNameFromDisposition(`attachment; filename="a.pdf"; filename*=KOI8-R''%C1.pdf`)).toBe(
      'a.pdf',
    );
  });

  it('matches the parameter names without distinguishing case', () => {
    expect(fileNameFromDisposition('ATTACHMENT; FileName="a.pdf"')).toBe('a.pdf');
  });

  it('keeps only the last segment of a path', () => {
    expect(fileNameFromDisposition('attachment; filename="../../etc/passwd"')).toBe('passwd');
    expect(fileNameFromDisposition('attachment; filename=C:\\temp\\a.pdf')).toBe('a.pdf');
  });

  it('returns null for a missing, empty or malformed header', () => {
    expect(fileNameFromDisposition(null)).toBeNull();
    expect(fileNameFromDisposition('')).toBeNull();
    expect(fileNameFromDisposition('attachment')).toBeNull();
    expect(fileNameFromDisposition('inline; filename=')).toBeNull();
    expect(fileNameFromDisposition('attachment; filename=""')).toBeNull();
    expect(fileNameFromDisposition('attachment; filename="aperto.pdf')).toBeNull();
    expect(fileNameFromDisposition('nonsense;;;===')).toBeNull();
  });
});
