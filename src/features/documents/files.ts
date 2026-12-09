import { checksum } from '@/features/document-processing/demo';
import { DocumentError, formats, type DocumentVersion, type Format } from './model';

export const maxFileSize = 25 * 1024 * 1024;
export const acceptedFiles = formats.map((extension) => '.' + extension).join(',');
const types: Record<Format, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
  xml: 'application/xml',
};
const signatures = {
  pdf: [37, 80, 68, 70, 45],
  jpg: [255, 216, 255],
  png: [137, 80, 78, 71, 13, 10, 26, 10],
  zip: [80, 75, 3, 4],
  riff: [82, 73, 70, 70],
  webp: [87, 69, 66, 80],
};

function readFile(file: File, signal: AbortSignal, progress: (value: number) => void) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DocumentError('cancelled'));
      return;
    }
    const reader = new FileReader();
    const abort = () => reader.abort();
    signal.addEventListener('abort', abort, { once: true });
    reader.onprogress = ({ loaded, total }) =>
      progress(total ? Math.round((loaded / total) * 75) : 0);
    reader.onloadend = () => signal.removeEventListener('abort', abort);
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) resolve(reader.result);
      else reject(new DocumentError('storage'));
    };
    reader.onerror = () => reject(new DocumentError('storage'));
    reader.onabort = () => reject(new DocumentError('cancelled'));
    reader.readAsArrayBuffer(file);
  });
}

function matchesFormat(bytes: Uint8Array, format: Format) {
  const starts = (signature: number[], offset = 0) =>
    signature.every((value, index) => bytes[index + offset] === value);
  switch (format) {
    case 'pdf':
      return starts(signatures.pdf);
    case 'jpg':
    case 'jpeg':
      return starts(signatures.jpg);
    case 'png':
      return starts(signatures.png);
    case 'webp':
      return starts(signatures.riff) && starts(signatures.webp, 8);
    case 'docx':
    case 'xlsx': {
      if (!starts(signatures.zip)) return false;
      const archive = new TextDecoder('latin1').decode(bytes);
      const entry = format === 'docx' ? 'word/document.xml' : 'xl/workbook.xml';
      return (
        archive.includes('[Content_Types].xml') &&
        archive.includes(entry) &&
        !/vbaProject\.bin/i.test(archive)
      );
    }
    case 'csv':
    case 'xml': {
      const utf16 = starts([255, 254]) ? 'utf-16le' : starts([254, 255]) ? 'utf-16be' : undefined;
      if (utf16 && format === 'csv') return false;
      const text = new TextDecoder(utf16).decode(bytes.subarray(0, 4096)).trimStart();
      return (
        !text.includes('\0') && (format === 'xml' ? text.startsWith('<') : !text.startsWith('<'))
      );
    }
  }
}

export async function prepareFile(
  file: File,
  signal: AbortSignal,
  progress: (value: number) => void,
): Promise<{ version: DocumentVersion; bytes: Blob }> {
  if (!file.size || file.size > maxFileSize) throw new DocumentError('size');
  const extension = file.name.split('.').at(-1)?.toLowerCase();
  const format = formats.find((value) => extension === value && file.name.includes('.'));
  if (!format) throw new DocumentError('format');
  const buffer = await readFile(file, signal, progress);
  if (!matchesFormat(new Uint8Array(buffer), format)) throw new DocumentError('format');
  progress(80);
  const hash = await checksum(buffer);
  if (signal.aborted) throw new DocumentError('cancelled');
  const mediaType = types[format];
  return {
    version: {
      id: crypto.randomUUID(),
      originalName: file.name,
      size: file.size,
      format,
      mediaType,
      checksum: hash,
      addedAt: new Date().toISOString(),
    },
    bytes: new Blob([buffer], { type: mediaType }),
  };
}
