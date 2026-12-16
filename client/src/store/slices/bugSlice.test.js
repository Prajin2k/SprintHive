import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Redux store & bugSlice wiring', () => {
  it('registers bugReducer in client/src/store/store.js', () => {
    const storeSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/store/store.js'),
      'utf8'
    );
    assert.match(storeSrc, /import\s+bugReducer\s+from\s+['"]\.\/slices\/bugSlice['"]/);
    assert.match(storeSrc, /bug:\s*bugReducer/);
  });

  it('uses bugSlice thunks in BugTracker and ReportBugForm', () => {
    const trackerSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/bugs/BugTracker.jsx'),
      'utf8'
    );
    const formSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/bugs/ReportBugForm.jsx'),
      'utf8'
    );
    assert.match(trackerSrc, /fetchBugs/);
    assert.match(trackerSrc, /updateBug/);
    assert.match(formSrc, /reportBug/);
  });
});
