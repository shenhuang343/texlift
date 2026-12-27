import { convertLatex, reviewEquation } from './latex.js';

export function makeReview() {
  const equations = [];
  let total = 0;
  function add(span, location) {
    if (equations.length >= 2500)
      throw new Error('Please split the document into files with at most 2,500 equations each.');
    const item = reviewEquation(span, location, equations.length + 1);
    total += (item.omml?.length || 0) + (item.mathml?.length || 0);
    if (total > 16000000)
      throw new Error('This document contains too much math. Split it into smaller files.');
    equations.push(item);
    return item;
  }
  return { equations, add };
}

// Return replacement markup by id. Invalid and deselected spans stay as
// literal source text. An explicit edit must parse successfully.
export function resolve(equations, { skip = [], edits = {} } = {}) {
  const excluded = new Set(skip);
  const replacements = new Map();
  for (const item of equations) {
    if (excluded.has(item.id)) continue;
    const revised = Object.hasOwn(edits, item.id)
      ? convertLatex(edits[item.id], { display: item.display })
      : item;
    if (revised.omml) replacements.set(item.id, revised.omml);
  }
  return replacements;
}

export function context(text, { start, end }) {
  return {
    before: text.slice(Math.max(0, start - 60), start).trimStart(),
    after: text.slice(end, end + 60).trimEnd(),
  };
}
