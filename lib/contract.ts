// Writes a contract as a one-page Word file, one paragraph for each clause.
import { AlignmentType, Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { clauseLine, clauseStart } from './version-rules.ts';

export const wordType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const madeUpNumber = '1042'; // Signs changes on the practice page and in a preview.

export type Contract = {
  title: string;
  parties: string;
  clauses: { heading: string; text: string }[]; // The heading can be empty.
};

// Every paragraph as plain text. The numbers are typed out, so that deleting a
// clause doesn't renumber the rest and break "see clause 7".
export const paragraphs = ({ title, parties, clauses }: Contract) =>
  [title, parties, ...clauses.map(clauseLine)];

export async function writeContract(contract: Contract): Promise<Uint8Array<ArrayBuffer>> {
  const [title, parties, ...clauses] = paragraphs(contract);
  const spacing = { after: 120, line: 264 };
  const doc = new Document({
    title,
    creator: '', // Otherwise the file names the program that wrote it.
    lastModifiedBy: '',
    styles: { default: {
      document: { run: { font: 'Arial', size: 20 } },
      heading1: { run: { font: 'Arial', size: 28, bold: true, color: '000000' } },
    } },
    sections: [{
      properties: { page: {
        size: { width: 11906, height: 16838 }, // A4
        margin: { top: 1134, bottom: 1134, left: 1247, right: 1247 },
      } },
      children: [
        new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, spacing: { after: 200 },
          children: [new TextRun(title)] }),
        new Paragraph({ spacing, children: [new TextRun(parties)] }),
        ...clauses.map((text, i) => {
          const start = clauseStart(contract.clauses[i], i);
          return new Paragraph({ spacing, children: [
            new TextRun({ text: start, bold: true }), new TextRun(text.slice(start.length)),
          ] });
        }),
      ],
    }],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}
