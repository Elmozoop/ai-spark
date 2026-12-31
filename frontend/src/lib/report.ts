import type { AnalysisResult, Review } from './api';
import { DECISIONS, DOC_LABELS, STATUS_LABELS, VERDICTS, formatDate } from './display';

const MARGIN = 48;
const WIDTH = 595 - MARGIN * 2; // A4 in points
const BOTTOM = 842 - 64;

/** The PDF's built-in fonts cover Latin text only, so other characters are swapped for plain ones. */
const plain = (text: string) =>
  text.replace(/•/g, '*').replace(/₹/g, 'Rs ').replace(/[–—]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\n\x20-\x7e\xa0-\xff]/g, '?');

async function imageSize(source: string) {
  const image = new Image();
  image.src = source;
  await image.decode();
  return { width: image.naturalWidth, height: image.naturalHeight };
}

/** Builds the report in the browser and downloads it. Nothing is sent to the server. */
export async function downloadReport(result: AnalysisResult, review: Review) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  let y = MARGIN;

  const room = (height: number) => {
    if (y + height > BOTTOM) {
      pdf.addPage();
      y = MARGIN;
    }
  };
  const write = (text: string, { size = 10, bold = false, grey = false, indent = 0, after = 0 } = {}) => {
    const leading = size * 1.5;
    pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size);
    for (const line of pdf.splitTextToSize(plain(text), WIDTH - indent) as string[]) {
      room(leading);
      pdf.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(grey ? 100 : 20);
      pdf.text(line, MARGIN + indent, y + size);
      y += leading;
    }
    y += after;
  };
  const heading = (text: string) => {
    y += 16;
    room(64); // keeps a heading together with the first lines below it
    write(text, { size: 13, bold: true, after: 4 });
  };

  write('Satya KYC document check', { size: 10, grey: true, after: 8 });
  write(VERDICTS[result.verdict].label, { size: 28, bold: true });
  write(`${VERDICTS[result.verdict].note}. Risk score ${result.score} out of 100.`, { size: 12, after: 8 });
  write(`Document: ${DOC_LABELS[result.doc_type]}`);
  write(`Checked: ${formatDate(result.created_at)}`);
  write(`Scan ID: ${result.id}`);
  write(`Checks that could run: ${Math.round(result.coverage * 100)}%`);

  heading('Reviewer decision');
  if (review.decision) {
    write(`${DECISIONS[review.decision]}${review.decided_at ? ` on ${formatDate(review.decided_at)}` : ''}`, { bold: true });
    if (review.note) write(review.note);
  } else {
    write('No decision has been recorded.');
  }

  heading('Why this result');
  write(result.explanation);

  heading('Checks');
  for (const signal of result.signals) {
    room(32);
    write(`${signal.title}: ${STATUS_LABELS[signal.status]}`, { bold: true });
    write(signal.summary, { indent: 12 });
    if (signal.evidence.length) write(signal.evidence.join('; '), { size: 9, grey: true, indent: 12 });
    y += 4;
  }

  if (result.cross_checks.length) {
    heading('Printed text against QR code');
    for (const check of result.cross_checks) {
      write(`${check.field}: printed "${check.printed ?? 'not found'}", QR code "${check.qr ?? 'not found'}" (${check.status})`);
    }
  }
  const fields = Object.entries(result.fields);
  if (fields.length) {
    heading('Text read from the document');
    for (const [label, value] of fields) write(`${label}: ${value}`);
  }

  // The document itself is left out, because its picture shows the full ID number.
  if (result.heatmap) {
    const { width, height } = await imageSize(result.heatmap);
    const scale = Math.min(WIDTH / width, 300 / height);
    y += 16;
    room(height * scale + 32);
    write('Error level heatmap', { size: 13, bold: true, after: 4 });
    pdf.addImage(result.heatmap, 'JPEG', MARGIN, y, width * scale, height * scale);
    y += height * scale;
  }

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page).setFont('helvetica', 'normal').setFontSize(8).setTextColor(100);
    pdf.text('Automated screening aid, not legal proof. This report contains personal data.', MARGIN, 842 - 32);
    pdf.text(`Page ${page} of ${pages}`, 595 - MARGIN, 842 - 32, { align: 'right' });
  }
  pdf.save(`satya-kyc-report-${result.id}.pdf`);
}
