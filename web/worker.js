// All parsing and ZIP work stays off the UI thread. This worker is compiled
// into the standalone HTML and loaded from an in-memory Blob URL.
import { inspectMarkdown, inspectDocx, convertLatex } from '../src/index.js';
import { decodeText } from '../src/archive.js';

let plan = null;
self.onmessage = ({ data }) => {
  const { type, id } = data;
  try {
    if (type === 'read') {
      const { kind, bytes, text, singleDollar } = data;
      const options = { singleDollar, formula: kind === 'formula' };
      const source = bytes && kind !== 'docx' ? decodeText(bytes) : text;
      const next = kind === 'docx' ? inspectDocx(bytes, options) : inspectMarkdown(source, options);
      plan = next;
      self.postMessage({
        id,
        result: { equations: plan.equations, existing: plan.existing, source },
      });
    } else if (type === 'preview') {
      self.postMessage({ id, result: convertLatex(data.latex, { display: data.display }) });
    } else if (type === 'export') {
      const result = plan.render(data.selection);
      self.postMessage({ id, result }, [result.buffer]);
    }
  } catch (error) {
    self.postMessage({ id, error: error.message.trim().split('\n')[0].slice(0, 280) });
  }
};
