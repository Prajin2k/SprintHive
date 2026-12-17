import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('Redux labelSlice & store wiring', () => {
  it('registers labelReducer in client/src/store/store.js', () => {
    const storeSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/store/store.js'),
      'utf8'
    );
    assert.match(storeSrc, /import\s+labelReducer\s+from\s+['"]\.\/slices\/labelSlice['"]/);
    assert.match(storeSrc, /label:\s*labelReducer/);
  });

  it('wires LabelManager into OrgSettingsPage and ProjectDetailPage', () => {
    const orgPage = fs.readFileSync(
      path.resolve(process.cwd(), 'src/pages/app/OrgSettingsPage.jsx'),
      'utf8'
    );
    const projPage = fs.readFileSync(
      path.resolve(process.cwd(), 'src/pages/app/ProjectDetailPage.jsx'),
      'utf8'
    );
    assert.match(orgPage, /LabelManager/);
    assert.match(projPage, /LabelManager/);
  });
});
