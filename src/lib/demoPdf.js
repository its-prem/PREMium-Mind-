/** A tiny one-page PDF writer for the demo page (Helvetica, plain ASCII text). */
const clean = (s) => String(s).replace(/[^\x20-\x7e]/g, '?').replace(/([\\()])/g, '\\$1');
const text = (x, y, size, value, bold) => `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${y} Td (${clean(value)}) Tj ET`;

export function demoCardPdf(card) {
  const lines = [
    // the watermark goes first, so it sits behind the text
    'q 0.88 g BT /F2 54 Tf 0.707 0.707 -0.707 0.707 110 180 Tm (SAMPLE - NOT REAL) Tj ET Q',
    text(50, 780, 22, card.university, true),
    text(50, 758, 11, 'Practice document for learning. It is not an admit card and has no value.'),
    '1 w 50 744 m 545 744 l S',
  ];
  let y = 712;
  [
    ['Roll No.', card.reg],
    ['Student', card.name],
    ['Course', card.course],
    ['Semester', card.semester],
    ['Exam centre', card.center],
  ].forEach(([label, value]) => {
    lines.push(text(50, y, 12, label, true), text(180, y, 12, value));
    y -= 24;
  });
  y -= 14;
  lines.push(text(50, y, 14, 'Exam dates', true));
  y -= 24;
  card.subjects.forEach((s) => {
    lines.push(text(50, y, 11, s.code), text(130, y, 11, s.name), text(360, y, 11, `${s.date}  ${s.time}`));
    y -= 20;
  });

  const stream = lines.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((body, i) => {
    const at = pdf.length;
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((at) => (pdf += `${String(at).padStart(10, '0')} 00000 n \n`));
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(pdf).buffer; // ASCII only, so string positions are byte positions
}
