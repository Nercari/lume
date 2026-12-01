import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DOCUMENT_PAUSE_MS,
  STUDY_BUTTON_ID,
  STUDY_BUTTON_LABEL,
  SESSION_EXPIRED_TEXT,
  createViewStore,
  failedTitle,
  holdCaseView,
  readyTitle,
  samePage,
  studyingTitle,
} from '../src/page-trigger.js';

test('the page button status titles and the case guard', () => {
  assert.equal(DOCUMENT_PAUSE_MS, 300);
  assert.equal(STUDY_BUTTON_ID, 'lume-estudar');
  assert.equal(STUDY_BUTTON_LABEL, 'Lume: Estudar processo');
  assert.equal(studyingTitle(3, 50), 'Lume: estudando · 3/50');
  assert.equal(readyTitle({ documents: 50, gaps: 2, part: 1, total: 3 }), 'Lume: pronto · 50 docs · 2 lacunas · parte 1 de 3');
  assert.equal(failedTitle('outra página'), 'Lume: falhou · outra página');
  assert.equal(samePage('https://pje1g.trf1.jus.br/a?id=1', 'https://pje1g.trf1.jus.br/a?id=1#lume-autos'), true);
  assert.equal(samePage('https://pje1g.trf1.jus.br/a?id=2', 'https://pje1g.trf1.jus.br/a?id=1#lume-autos'), false);

  const store = createViewStore();
  store.put({ pageUrl: 'https://court/a', parts: [{ n: 1, text: 'A' }], allText: 'A', documents: 1, gaps: 0 });
  store.put({ pageUrl: 'https://court/b#later', parts: [{ n: 1, text: 'B' }], allText: 'B', documents: 2, gaps: 1 });
  assert.equal(store.take('https://court/a#lume-autos').allText, 'A');
  assert.equal(store.take('https://court/b').documents, 2);

  const mismatch = holdCaseView(store.take('https://court/b'), 'https://court/a');
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.retry, false);
  assert.equal(mismatch.reason, 'outra página');
  const match = holdCaseView(store.take('https://court/a'), 'https://court/a#lume-autos');
  assert.equal(match.ok, true);
  assert.equal(match.held.parts[0].text, 'A');
  assert.equal(match.held.pageUrl, 'https://court/a');
  const waiting = holdCaseView({ pageUrl: null, parts: [] }, 'https://court/a');
  assert.equal(waiting.ok, false);
  assert.equal(waiting.retry, true);
});

test('the content script injects the fixed button and study does not attach', () => {
  const content = readFileSync(new URL('../src/content.js', import.meta.url), 'utf8');
  assert.match(content, /lume:study-here/);
  assert.match(content, /position = 'fixed'/);
  assert.match(content, /STUDY_BUTTON_ID/);
  const study = readFileSync(new URL('../src/study.js', import.meta.url), 'utf8');
  assert.equal(study.includes('data-lume-composer'), false);
  assert.equal(study.includes('chatgpt.com'), false);
  assert.match(study, /dataset\.attach = attach === '0' \|\| attach == null \? '0' : '0'/);
  const worker = readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8');
  assert.match(worker, /lume:study-here/);
  assert.match(worker, /study\.html\?id=\$\{studyId\}&attach=0/);
  const ci = readFileSync(new URL('../../scripts/ci-test-package.sh', import.meta.url), 'utf8');
  assert.match(ci, /npx playwright-core install chromium/);
  assert.equal(/npx playwright-core install[^\n]*--with-deps/.test(ci), false);
});

test('a study that stopped on an expired session is not published as a ready case', async () => {
  const { studyStop } = await import('../src/page-trigger.js');
  assert.equal(studyStop({ status: 'stopped', stopReason: 'session_expired' }), SESSION_EXPIRED_TEXT);
  assert.equal(studyStop({ status: 'complete', stopReason: null }), null);
  assert.equal(studyStop({ status: 'incomplete', stopReason: null }), null);
});

// Every reason collectCase can stop with: the Stop reasons it throws, the Stop
// reasons it relays from parseListPage, and 'error' for a non-Stop throw.
const COLLECT_STOP_REASONS = [
  'session_expired',
  'incompatible_layout',
  'invalidated',
  'inventory_changed',
  'stopped_by_user',
  'error',
];

for (const stopReason of COLLECT_STOP_REASONS) {
  test(`a study stopped with ${stopReason} publishes nothing, or a case marked partial with the reason`, async () => {
    const { studyStop } = await import('../src/page-trigger.js');
    const text = studyStop({ status: 'stopped', stopReason });
    assert.equal(typeof text, 'string', `${stopReason}: publish nothing (a failure line) or a case marked partial`);
    assert.ok(text.length > 0, `${stopReason}: the failure line must name a readable reason`);
    const study = readFileSync(new URL('../src/study.js', import.meta.url), 'utf8');
    const guard = study.indexOf('studyStop(msg)');
    assert.ok(guard > 0, 'study.js must call studyStop');
    assert.ok(guard < study.indexOf('processCollected(bundle'), 'the guard runs before the case is processed');
    assert.ok(guard < study.indexOf("type: 'view'"), 'the guard runs before the view is published');
  });
}

test('the stop-reason list still covers every reason the collect path can emit', () => {
  const src = readFileSync(new URL('../src/collect.js', import.meta.url), 'utf8')
    + readFileSync(new URL('../src/core.js', import.meta.url), 'utf8');
  for (const stopReason of COLLECT_STOP_REASONS.filter((reason) => reason !== 'error')) {
    assert.ok(src.includes(`'${stopReason}'`), `'${stopReason}' no longer appears in the collect path`);
  }
});

test('a stop reason not yet named still publishes nothing', async () => {
  const { studyStop, STOP_REASON_TEXT } = await import('../src/page-trigger.js');
  assert.equal(studyStop({ status: 'stopped', stopReason: 'reason_not_yet_named' }), STOP_REASON_TEXT.error);
  assert.equal(studyStop({ status: 'stopped' }), STOP_REASON_TEXT.error);
});
