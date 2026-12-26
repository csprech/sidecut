// From your own computer: packs the game, copies it to your server over SSH and installs it there. Run it again for every new version.
//   node server/deploy/send.mjs root@203.0.113.5 ride.example.com
import { spawnSync } from 'node:child_process'; import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
const [to, domain] = process.argv.slice(2), root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'), stop = s => { console.error(s); process.exit(1); };
if (!/^\w[\w.-]*@[\w.:-]+$/.test(to || '') || !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(domain || '')) stop('Like this: node server/deploy/send.mjs root@203.0.113.5 ride.example.com');
const run = (what, cmd, args, o = {}) => { console.log(what); const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: root, ...o }); if (r.error) stop(`${cmd} is missing on this computer`); if (r.status) stop('That did not work, see above. Nothing on the server was changed unless it says so.'); };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sidecut-')), pack = path.join(dir, 'sidecut.tgz'); process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
run('Packing', 'tar', ['--exclude=node_modules', '--exclude=.env', '--exclude=.DS_Store', '-czf', 'sidecut.tgz', '-C', root, 'index.html', 'src', 'assets', 'vendor', 'server'], { cwd: dir });
console.log(`${(fs.statSync(pack).size / 1e6).toFixed(0)} MB`); run('Copying', 'scp', ['sidecut.tgz', `${to}:sidecut.tgz`], { cwd: dir });
run('Installing', 'ssh', ['-t', to, `set -e; D=$(mktemp -d); trap 'rm -rf "$D" sidecut.tgz' EXIT; tar -xzf sidecut.tgz -C "$D"; if [ "$(id -u)" = 0 ]; then sh "$D/server/deploy/install.sh" ${domain}; else sudo sh "$D/server/deploy/install.sh" ${domain}; fi`]);
