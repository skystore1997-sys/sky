import type {Transaction} from '../types.ts';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnLetter(indexZeroBased: number): string {
  let n = indexZeroBased + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

type CellValue =
  | {type: 'string'; value: string; style?: number}
  | {type: 'number'; value: number; style?: number};

function buildSheetXml(rows: CellValue[][], colWidths: number[]): string {
  const colsXml = colWidths
    .map(
      (width, i) =>
        `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`,
    )
    .join('');

  const rowsXml = rows
    .map((cells, rowIdx) => {
      const r = rowIdx + 1;
      const cellsXml = cells
        .map((cell, colIdx) => {
          const ref = `${columnLetter(colIdx)}${r}`;
          const styleAttr = cell.style !== undefined ? ` s="${cell.style}"` : '';
          if (cell.type === 'number') {
            const safeNum = Number.isFinite(cell.value) ? cell.value : 0;
            return `<c r="${ref}"${styleAttr}><v>${safeNum}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(cell.value)}</t></is></c>`;
        })
        .join('');
      return `<row r="${r}">${cellsXml}</row>`;
    })
    .join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<cols>${colsXml}</cols>` +
    `<sheetData>${rowsXml}</sheetData>` +
    '</worksheet>'
  );
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function createZipBlob(entries: Array<{name: string; content: string}>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // local file header signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // compression: store
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5421, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // central file header signature
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // compression: store
    cv.setUint16(12, 0, true); // mod time
    cv.setUint16(14, 0x5421, true); // mod date
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of localParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  output.set(eocd, cursor);
  return output;
}

export function buildTransactionsXlsxBytes(
  transactions: Transaction[],
  options: {
    communityName?: string;
    periodLabel?: string;
    filterLabel?: string;
  } = {},
): Uint8Array {
  const communityName = options.communityName || 'Kas Casper';
  const periodLabel = options.periodLabel || 'Semua Periode';
  const filterLabel = options.filterLabel || 'Semua Transaksi';
  const exportedAt = new Date().toLocaleString('id-ID');

  const totalIncome = transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = transactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const netBalance = totalIncome - totalExpense;

  // Styles:
  // 0: default
  // 1: table header (bold, light orange fill)
  // 2: currency (#,##0)
  // 3: bold currency (#,##0)
  // 4: bold label
  const rows: CellValue[][] = [
    [{type: 'string', value: `LAPORAN ALUR KAS — ${communityName.toUpperCase()}`, style: 4}],
    [
      {type: 'string', value: 'Periode', style: 4},
      {type: 'string', value: periodLabel},
      {type: 'string', value: 'Filter', style: 4},
      {type: 'string', value: filterLabel},
      {type: 'string', value: 'Diekspor pada', style: 4},
      {type: 'string', value: exportedAt},
    ],
    [],
    [
      {type: 'string', value: 'No', style: 1},
      {type: 'string', value: 'Tanggal', style: 1},
      {type: 'string', value: 'Jenis', style: 1},
      {type: 'string', value: 'Kategori', style: 1},
      {type: 'string', value: 'Keterangan', style: 1},
      {type: 'string', value: 'Anggota Terkait', style: 1},
      {type: 'string', value: 'Kas Masuk (Rp)', style: 1},
      {type: 'string', value: 'Kas Keluar (Rp)', style: 1},
      {type: 'string', value: 'Nominal Bersih (Rp)', style: 1},
      {type: 'string', value: 'Dicatat Oleh', style: 1},
      {type: 'string', value: 'Lampiran Nota', style: 1},
    ],
  ];

  transactions.forEach((trx, index) => {
    const isIncome = trx.type === 'income';
    rows.push([
      {type: 'number', value: index + 1},
      {type: 'string', value: trx.date},
      {type: 'string', value: isIncome ? 'Pemasukan' : 'Pengeluaran'},
      {type: 'string', value: trx.category},
      {type: 'string', value: trx.description},
      {type: 'string', value: trx.memberName || '-'},
      {type: 'number', value: isIncome ? trx.amount : 0, style: 2},
      {type: 'number', value: !isIncome ? trx.amount : 0, style: 2},
      {type: 'number', value: isIncome ? trx.amount : -trx.amount, style: 2},
      {type: 'string', value: trx.createdBy},
      {type: 'string', value: trx.receiptImage ? 'Ada' : 'Tidak Ada'},
    ]);
  });

  rows.push([]);
  rows.push([
    {type: 'string', value: ''},
    {type: 'string', value: ''},
    {type: 'string', value: ''},
    {type: 'string', value: ''},
    {type: 'string', value: 'TOTAL ALUR KAS', style: 4},
    {type: 'string', value: `${transactions.length} transaksi`, style: 4},
    {type: 'number', value: totalIncome, style: 3},
    {type: 'number', value: totalExpense, style: 3},
    {type: 'number', value: netBalance, style: 3},
  ]);

  const sheetXml = buildSheetXml(rows, [6, 13, 14, 22, 42, 22, 18, 18, 20, 20, 14]);

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '</Types>';

  const relsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets><sheet name="Alur Kas" sheetId="1" r:id="rId1"/></sheets>' +
    '</workbook>';

  const workbookRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>';

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0;(#,##0);&quot;-&quot;"/></numFmts>' +
    '<fonts count="2">' +
    '<font><sz val="11"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><name val="Calibri"/></font>' +
    '</fonts>' +
    '<fills count="3">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFEDD5"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="5">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="164" fontId="1" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '</cellXfs>' +
    '</styleSheet>';

  return createZipBlob([
    {name: '[Content_Types].xml', content: contentTypesXml},
    {name: '_rels/.rels', content: relsXml},
    {name: 'xl/workbook.xml', content: workbookXml},
    {name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml},
    {name: 'xl/styles.xml', content: stylesXml},
    {name: 'xl/worksheets/sheet1.xml', content: sheetXml},
  ]);
}

export function exportTransactionsToExcel(
  transactions: Transaction[],
  options: {
    communityName?: string;
    periodLabel?: string;
    filterLabel?: string;
    fileName?: string;
  } = {},
): void {
  const bytes = buildTransactionsXlsxBytes(transactions, options);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const safePeriod = (options.periodLabel || 'Semua').replace(/[^a-zA-Z0-9_-]+/g, '_');
  anchor.href = url;
  anchor.download = options.fileName || `Kas_Casper_Alur_Kas_${safePeriod}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
