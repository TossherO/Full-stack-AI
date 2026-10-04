import { accessSync, constants } from 'node:fs';
if (process.platform !== 'win32' || process.arch !== 'x64' || process.version !== 'v24.21.0' || !process.cwd().toLowerCase().endsWith('\\.local\\ops\\windows-e2e')) throw new Error('Native Windows private client cwd mismatch.');
accessSync(process.cwd(), constants.R_OK | constants.W_OK);
console.info(JSON.stringify({ platform: process.platform, arch: process.arch, cwd: 'repo-private-UNC-client', readWrite: true, posixPermissions: 'not-provable-on-Windows; WSL-controller-required' }));
