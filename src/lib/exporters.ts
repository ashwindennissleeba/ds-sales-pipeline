// Excel / CSV / PDF exports. Libraries are loaded on demand to keep the first load fast.
export interface Col<T> { header: string; value: (r: T) => string | number | null | undefined; width?: number }

const stamp = () => new Date().toISOString().slice(0, 10);
const safe = (s: string) => s.replace(/[^\w\- ]+/g, '').replace(/\s+/g, '_');

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

const toMatrix = <T,>(rows: T[], cols: Col<T>[]) => [cols.map((c) => c.header), ...rows.map((r) => cols.map((c) => c.value(r) ?? ''))];

export function exportCSV<T>(name: string, rows: T[], cols: Col<T>[]) {
  const esc = (v: unknown) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = toMatrix(rows, cols).map((r) => r.map(esc).join(',')).join('\r\n');
  download(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), `${safe(name)}_${stamp()}.csv`);
}

export interface Sheet { name: string; rows: (string | number | null | undefined)[][]; widths?: number[] }

export async function exportXLSX(name: string, sheets: Sheet[]) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(s.rows);
    ws['!cols'] = (s.widths ?? s.rows[0]?.map(() => 18) ?? []).map((w) => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
  }
  XLSX.writeFile(wb, `${safe(name)}_${stamp()}.xlsx`);
}
export const tableSheet = <T,>(name: string, rows: T[], cols: Col<T>[]): Sheet => ({ name, rows: toMatrix(rows, cols), widths: cols.map((c) => c.width ?? 18) });

export interface PdfSection { title: string; head: string[]; body: (string | number)[][]; summary?: [string, string][] }

export async function exportPDF(title: string, subtitle: string, sections: PdfSection[], landscape = true) {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;
  const doc = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const header = () => {
    doc.setFillColor(11, 31, 75); doc.rect(0, 0, W, 56, 'F');
    doc.setFillColor(200, 16, 46); doc.rect(0, 56, W, 3, 'F');
    doc.setFillColor(255, 255, 255); doc.roundedRect(24, 12, 32, 32, 5, 5, 'F');
    doc.setTextColor(11, 31, 75); doc.setFont('times', 'bold'); doc.setFontSize(15); doc.text('DS', 40, 33, { align: 'center' });
    doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.text('Dennis Sleeba Sales Pipeline', 66, 28);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.text('Connect. Follow Up. Convert. Grow.', 66, 42);
  };
  header();
  doc.setTextColor(11, 31, 75); doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text(title, 24, 86);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90, 100, 120); doc.text(subtitle, 24, 101);
  let y = 118;
  for (const s of sections) {
    if (y > doc.internal.pageSize.getHeight() - 90) { doc.addPage(); header(); y = 80; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor(200, 16, 46); doc.text(s.title, 24, y); y += 6;
    if (s.summary?.length) {
      autoTable(doc, { startY: y, body: s.summary, theme: 'plain', styles: { fontSize: 9, cellPadding: 3 }, columnStyles: { 0: { fontStyle: 'bold', cellWidth: 180 } }, margin: { left: 24, right: 24 } });
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
    }
    if (s.body.length) {
      autoTable(doc, {
        startY: y, head: [s.head], body: s.body, margin: { left: 24, right: 24, top: 72 },
        styles: { fontSize: 8, cellPadding: 4, overflow: 'linebreak' },
        headStyles: { fillColor: [11, 31, 75], textColor: 255, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [243, 246, 252] },
        didDrawPage: (d: { pageNumber: number }) => { if (d.pageNumber > 1) header(); },
      });
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;
    } else y += 16;
  }
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120);
    doc.text(`Generated ${new Date().toLocaleString('en-GB', { timeZone: 'Asia/Riyadh' })} (Riyadh) · Page ${i} of ${pages}`, 24, doc.internal.pageSize.getHeight() - 16);
  }
  doc.save(`${safe(title)}_${stamp()}.pdf`);
}

/** Read an .xlsx / .xls / .csv file into an array of row objects keyed by header. */
export async function readSpreadsheet(file: File): Promise<Record<string, unknown>[]> {
  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: false });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '', raw: true });
}

export async function downloadTemplate(name: string, headers: string[], example: (string | number)[]) {
  await exportXLSX(name, [{ name: 'Template', rows: [headers, example], widths: headers.map(() => 22) }]);
}
