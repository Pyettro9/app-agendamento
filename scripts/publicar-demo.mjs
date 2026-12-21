// Publica o site em MODO DEMONSTRAÇÃO no GitHub Pages (branch gh-pages).
// Uso: npm run publicar:demo
// Endereço: https://<usuario>.github.io/<repositorio>/
import { execSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const sh = (cmd, opts = {}) => execSync(cmd, { stdio: 'inherit', ...opts });
const out = (cmd) => execSync(cmd).toString().trim();

const remote = out('git remote get-url origin');
const repo = basename(remote).replace(/\.git$/, '');
const dist = join(process.cwd(), 'dist');

rmSync(dist, { recursive: true, force: true });
sh('npx expo export --platform web', {
  env: { ...process.env, EXPO_BASE_URL: `/${repo}`, EXPO_PUBLIC_DEMO: '1' },
});
copyFileSync(join(dist, 'index.html'), join(dist, '404.html')); // links diretos (/e/barbearia...)
writeFileSync(join(dist, '.nojekyll'), '');

// Monta um repositório temporário só com o site e envia para a branch gh-pages.
const tmp = mkdtempSync(join(tmpdir(), 'gh-pages-'));
cpSync(dist, tmp, { recursive: true });
const git = (c) => sh(`git ${c}`, { cwd: tmp });
git('init -q -b gh-pages');
git('add -A');
git('commit -q -m "Site de demonstração"');
git(`push -f ${remote} gh-pages`);
rmSync(tmp, { recursive: true, force: true });
console.log(`\nPublicado. Em 1–2 minutos abre em https://<usuario>.github.io/${repo}/`);
