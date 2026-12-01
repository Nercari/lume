"""Smoke for #68: extract a synthetic stamped scan end to end and print its gap and coverage."""
import subprocess
import sys
from pathlib import Path

JS = """
import { extractDocument, reconcile } from './src/index.js';
import { makePdf } from './test/fixtures.js';
const item = { id: 'SMOKE', version: '1', kind: 'document', expectedPages: 1 };
const bytes = makePdf([{ lines: ['Signed electronically. Page 1 of 1'], scan: true }]);
const r = await extractDocument(item, { bytes, contentType: 'application/pdf' });
const rep = reconcile({ status: 'complete', items: [{ ...item, state: 'processed' }] }, [r]);
console.log(`gaps: ${JSON.stringify(r.gaps.map((g) => [g.page, g.reason]))}`);
console.log(`document status: ${rep.documents[0].status}`);
console.log(`pagesTextPartial: ${rep.coverage.pagesTextPartial}`);
const detected = r.gaps.length === 1 && r.gaps[0].reason === 'text_layer_partial'
  && r.gaps[0].detail.startsWith('page is mostly an image');
if (!detected || rep.documents[0].status !== 'partial' || rep.coverage.pagesTextPartial !== 1) process.exit(1);
"""

extraction = Path(__file__).resolve().parent.parent / "extraction"
if not (extraction / "node_modules").is_dir():
    sys.exit("smoke: run `npm ci --prefix extraction` first")
sys.exit(subprocess.run(["node", "--input-type=module", "-e", JS], cwd=extraction).returncode)
