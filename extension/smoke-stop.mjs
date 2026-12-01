// Offline smoke check of the #69 contract: every collectCase stop reason
// publishes nothing — studyStop names a failure line, and study.js applies it
// before the case is processed or the view is published. Synthetic data only.
// Prints one JSON line and exits 1 if any check fails.
import { readFileSync } from 'node:fs';
import { STOP_REASON_TEXT, studyStop } from './src/page-trigger.js';

const REASONS = ['session_expired', 'incompatible_layout', 'invalidated', 'inventory_changed', 'stopped_by_user', 'error'];
const text = (stopReason) => studyStop({ status: 'stopped', stopReason });
const study = readFileSync(new URL('./src/study.js', import.meta.url), 'utf8');
const collect = readFileSync(new URL('./src/collect.js', import.meta.url), 'utf8')
  + readFileSync(new URL('./src/core.js', import.meta.url), 'utf8');
const guard = study.indexOf('studyStop(msg)');
const checks = {
  everyReasonFails: REASONS.every((r) => typeof text(r) === 'string' && text(r).length > 0),
  unknownReasonFails: text('reason_not_yet_named') === STOP_REASON_TEXT.error,
  notStoppedPublishes: studyStop({ status: 'complete', stopReason: null }) === null,
  guardBeforeProcess: guard > 0 && guard < study.indexOf('processCollected(bundle'),
  guardBeforeView: guard > 0 && guard < study.indexOf("type: 'view'"),
  reasonsInSource: REASONS.filter((r) => r !== 'error').every((r) => collect.includes(`'${r}'`)),
};
const failed = Object.keys(checks).filter((k) => !checks[k]);
console.log(JSON.stringify({ study_stop_smoke: failed.length ? 'FAIL' : 'PASS', ...checks }));
process.exit(failed.length ? 1 : 0);
