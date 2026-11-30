import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractDocument, reconcile } from '../src/index.js';
import { makePdf, TEXT } from './fixtures.js';

const FOOTER = ['Signed electronically. Ref 0001. Page 2 of 3'];
const item = { id: 'DOC7', version: '1', kind: 'document', expectedPages: 3 };
const pdf = () => ({ bytes: makePdf([TEXT.p1, { lines: FOOTER, scan: true }, { lines: [...TEXT.p1, ...TEXT.p2, ...TEXT.p1, ...TEXT.p2, ...TEXT.p1, ...TEXT.p2, ...TEXT.p1, ...TEXT.p2], scan: true }]), contentType: 'application/pdf' });

test('a page-sized image with only a footer text layer is a visible partial-text gap', async () => {
  const r = await extractDocument(item, pdf());
  assert.deepEqual(r.gaps.map((g) => [g.page, g.reason]), [[2, 'text_layer_partial']]);
  assert.equal(r.pages[1].text, FOOTER[0]); // the footer stays a readable passage with its provenance
  assert.equal(r.pages[0].passages.length, 2);
  assert.equal(r.pages[2].passages.length > 0, true); // a searchable scan with a full text layer is not flagged
});

test('coverage does not count a partial-text page as complete', async () => {
  const r = await extractDocument(item, pdf());
  const inv = { status: 'complete', items: [{ ...item, state: 'processed' }] };
  const rep = reconcile(inv, [r]);
  assert.deepEqual(rep.silentOmissions, []);
  assert.equal(rep.coverage.pagesTextPartial, 1);
  assert.equal(rep.documents[0].status, 'partial');
  assert.equal(rep.quality.recognitionAccuracy, 'unmeasured');
});
