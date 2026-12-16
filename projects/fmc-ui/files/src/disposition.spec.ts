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

  it('gives null for a name that is only a folder entry: ., .. or a path ending with one', () => {
    expect(fileNameFromDisposition('attachment; filename="."')).toBeNull();
    expect(fileNameFromDisposition('attachment; filename=".."')).toBeNull();
    expect(fileNameFromDisposition('attachment; filename="../.."')).toBeNull();
    expect(fileNameFromDisposition('attachment; filename="a/.."')).toBeNull();
    expect(fileNameFromDisposition('attachment; filename=" .. "')).toBeNull();
    // un nome che solo comincia con un punto è un nome vero
    expect(fileNameFromDisposition('attachment; filename=".htaccess"')).toBe('.htaccess');
    expect(fileNameFromDisposition('attachment; filename="..a.pdf"')).toBe('..a.pdf');
  });

  it('falls back to filename when filename* is only a folder entry', () => {
    expect(fileNameFromDisposition(`attachment; filename="a.pdf"; filename*=UTF-8''..`)).toBe(
      'a.pdf',
    );
  });

  it('drops the control characters of the name', () => {
    expect(fileNameFromDisposition(`attachment; filename*=UTF-8''a%00b%0D%0Ac%7F.pdf`)).toBe(
      'abc.pdf',
    );
    expect(fileNameFromDisposition(`attachment; filename*=ISO-8859-1''x%85y.pdf`)).toBe('xy.pdf');
    // il segmento fatto di soli caratteri di controllo non è un nome
    expect(fileNameFromDisposition(`attachment; filename*=UTF-8''%00%0A`)).toBeNull();
    // un separatore nascosto dietro un carattere di controllo non passa: `.\0.` diventa `..`
    expect(fileNameFromDisposition(`attachment; filename*=UTF-8''.%00.`)).toBeNull();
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
