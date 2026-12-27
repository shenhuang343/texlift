import { DOMParser, XMLSerializer } from '@xmldom/xmldom';

export const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export const M = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
export const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
export const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
export const NS = `xmlns:w="${W}" xmlns:m="${M}" xmlns:r="${R}"`;

const replacements = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

export function xml(value) {
  return String(value)
    .replace(/[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '\uFFFD')
    .replace(/[&<>"']/g, (ch) => replacements[ch]);
}

export function parseXML(source) {
  if (/<!DOCTYPE|<!ENTITY/i.test(source))
    throw new Error('XML declarations with DTDs are unsupported.');
  return new DOMParser({
    locator: false,
    onError(level, message) {
      if (level !== 'warning') throw new Error(`Invalid XML. ${message}`);
    },
  }).parseFromString(source, 'application/xml');
}

export function serialize(node) {
  return new XMLSerializer().serializeToString(node);
}

export function elements(node) {
  const result = [];
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.nodeType === 1) result.push(child);
  }
  return result;
}

export function isWord(node, name) {
  return node?.namespaceURI === W && node.localName === name;
}

export function wordChild(parent, name) {
  return parent && elements(parent).find((node) => isWord(node, name));
}
