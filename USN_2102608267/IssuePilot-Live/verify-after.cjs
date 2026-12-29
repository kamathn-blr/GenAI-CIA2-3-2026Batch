// Run from the extracted After repository root after reviewing its npm test script.
const { spawnSync } = require('node:child_process');
const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { stripVTControlCharacters } = require('node:util');

function verify() {
  const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
  if (typeof manifest.scripts?.test !== 'string') {
    throw new Error('This repository needs an npm test script in package.json.');
  }
  const reportPath = path.resolve('issuepilot-test-report.json');
  const windows = process.platform === 'win32';
  const test = spawnSync(windows ? 'cmd.exe' : 'npm',
    windows ? ['/d', '/c', 'npm.cmd test'] : ['test'],
    { encoding: 'utf8', timeout: 180000, maxBuffer: 1024 * 1024 });
  const output = stripVTControlCharacters([
    test.stdout, test.stderr, test.error?.message
  ].filter(Boolean).join('\n')).slice(-30000);
  const exitCode = test.status ?? 1;
  writeFileSync(reportPath, JSON.stringify({
    format: 'issuepilot-npm-test-v1', exitCode, output
  }, null, 2));
  console.log(output);
  console.log('Test report saved at ' + reportPath);
  process.exitCode = exitCode;
}

try {
  verify();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
