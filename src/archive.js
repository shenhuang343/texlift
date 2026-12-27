import { strToU8, unzipSync, zipSync } from 'fflate/browser';
import { parseXML } from './xml.js';

const MiB = 1024 * 1024;
export const MAX_DOCX = 32 * MiB;
export const MAX_TEXT = 2 * MiB;
const story = /^word\/(?:document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
const primary = 'word/document.xml';

export function decodeText(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('Please save text and document XML as UTF-8.');
  }
}

export function pack(parts) {
  const files = Object.create(null);
  for (const [name, value] of Object.entries(parts)) {
    files[name] = typeof value === 'string' ? strToU8(value) : value;
  }
  // ZIP timestamps use local time. A constant makes fixture builds reproducible.
  return zipSync(files, { level: 6, mtime: new Date(2000, 0, 1) });
}

export function readDocx(bytes) {
  if (!(bytes instanceof Uint8Array))
    throw new TypeError('Pass a Uint8Array containing a DOCX file.');
  if (bytes.byteLength > MAX_DOCX) throw new Error('The maximum DOCX size is 32 MiB.');
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error(
      'Open an unencrypted .docx file. Legacy .doc and password-protected files are unsupported.',
    );
  }

  let size = 0;
  let xmlSize = 0;
  const seen = new Set();
  const files = unzipSync(bytes, {
    filter(entry) {
      const { name, originalSize } = entry;
      if (!name || seen.has(name) || /(^\/|\\|\0|(?:^|\/)\.\.(?:\/|$)|^[A-Za-z]:)/.test(name)) {
        throw new Error('Invalid or duplicate part name in this DOCX.');
      }
      seen.add(name);
      if (/^_xmlsignatures\/|vbaProject\.bin$/i.test(name)) {
        throw new Error('Signed documents and macro-enabled files cannot be edited.');
      }
      size += Math.max(entry.size, originalSize);
      if (story.test(name) || name === '[Content_Types].xml') xmlSize += originalSize;
      if (size > 96 * MiB || xmlSize > 12 * MiB || seen.size > 4096) {
        throw new Error('This DOCX exceeds the expanded size or part limit.');
      }
      if (entry.compression === 0 && entry.size !== originalSize)
        throw new Error('Invalid stored part size.');
      return true;
    },
  });
  const content = files['[Content_Types].xml'];
  if (!files[primary] || !content || !files['_rels/.rels']) {
    throw new Error('Missing Word document parts. Please choose a .docx file.');
  }
  const types = parseXML(decodeText(content));
  const doc = Array.from(types.getElementsByTagNameNS('*', 'Override')).find(
    (el) => el.getAttribute('PartName') === '/' + primary,
  );
  if (
    doc?.getAttribute('ContentType') !==
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml'
  ) {
    throw new Error('Use a standard .docx document, without macros or templates.');
  }
  const names = Object.keys(files)
    .filter((key) => story.test(key) && key !== primary)
    .sort();
  return { files, stories: [primary, ...names] };
}
