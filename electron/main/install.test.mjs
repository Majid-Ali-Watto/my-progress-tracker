import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import install from './install.js';

const { dataDir, isInstalled } = install;
const RES = '/opt/my-progress-tracker/resources';

test('a checkout keeps its data in the repo', () => {
  assert.equal(dataDir('/code/app', undefined, {}), '/code/app');
  assert.equal(dataDir('/code/app', '/code/app/node_modules/electron/dist/resources', {}), '/code/app');
});

test('the installed app keeps its data with the user', () => {
  assert.equal(isInstalled(`${RES}/app`, RES), true);
  assert.equal(dataDir(`${RES}/app`, RES, {}), path.join(os.homedir(), '.local/share/my-progress-tracker'));
  assert.equal(dataDir(`${RES}/app`, RES, { XDG_DATA_HOME: '/x' }), '/x/my-progress-tracker');
});
