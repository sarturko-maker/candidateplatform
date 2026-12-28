// Small PDF and Word files, made as the tests need them.
import { Document, Packer, Paragraph, Table, TableCell, TableRow } from 'docx';

// A PDF with one list of lines for each page. A page with none has no words on
// it, like a scan.
export function pdf(pages: string[][], extra = ''): Uint8Array {
  const font = 3 + pages.length * 2;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 2} 0 R`).join(' ')}] >>`,
    ...pages.flatMap((lines, i) => {
      const words = lines.map((line) => `(${line.replace(/[\\()]/g, '\\$&')}) Tj 0 -16 Td`).join('\n');
      const stream = lines.length ? `BT /F1 11 Tf 50 780 Td\n${words}\nET` : '0 0 100 100 re f';
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${4 + i * 2} 0 R /Resources << /Font << /F1 ${font} 0 R >> >> >>`,
        `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
      ];
    }),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];
  let file = '%PDF-1.4\n';
  const starts = objects.map((object, i) => {
    const start = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return start;
  });
  const table = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`;
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R ${extra}>>\nstartxref\n${table}\n%%EOF`;
  return new Uint8Array(Buffer.from(file, 'latin1'));
}

// The same, but it asks for a password.
export const lockedPdf = (lines: string[]) => pdf([lines],
  `/ID [<00112233445566778899aabbccddeeff> <00112233445566778899aabbccddeeff>] /Encrypt << /Filter /Standard /V 1 /R 2 /P -4 /O <${'ab'.repeat(32)}> /U <${'cd'.repeat(32)}> >> `);

// A Word file with paragraphs and, if there are any rows, a table after them.
export async function word(paragraphs: string[], rows: string[][] = []): Promise<Uint8Array> {
  const cell = (text: string) => new TableCell({ children: [new Paragraph(text)] });
  const table = rows.length ? [new Table({ rows: rows.map((row) => new TableRow({ children: row.map(cell) })) })] : [];
  const file = new Document({ sections: [{ children: [...paragraphs.map((text) => new Paragraph(text)), ...table] }] });
  return new Uint8Array(await Packer.toBuffer(file));
}
