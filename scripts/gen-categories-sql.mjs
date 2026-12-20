// Gera supabase/migrations/0002_categories.sql a partir de src/data/categories.ts
// Uso: node scripts/gen-categories-sql.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'src/data/categories.ts'), 'utf8');

// Extrai o array literal e avalia como JS (o arquivo só tem dados).
const start = src.indexOf('[', src.indexOf('= [', src.indexOf('CATEGORY_TREE')));
const tree = Function(`"use strict"; return (${src.slice(start).replace(/;\s*$/, '')});`)();

const q = (s) => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`);
const lines = [
  '-- GERADO AUTOMATICAMENTE por scripts/gen-categories-sql.mjs — não edite à mão.',
  '-- Pode rodar várias vezes: atualiza nomes/ícones e insere o que faltar.',
  '',
];

function walk(nodes, parentSlug) {
  nodes.forEach((n, i) => {
    const parent = parentSlug
      ? `(select id from public.categories where slug = ${q(parentSlug)})`
      : 'null';
    lines.push(
      `insert into public.categories (parent_id, name, slug, icon, sort) values (${parent}, ${q(n.name)}, ${q(n.slug)}, ${q(n.icon)}, ${i})`,
      `  on conflict (slug) do update set parent_id = excluded.parent_id, name = excluded.name, icon = excluded.icon, sort = excluded.sort;`,
    );
    if (n.children) walk(n.children, n.slug);
  });
}
walk(tree, null);

writeFileSync(join(root, 'supabase/migrations/0002_categories.sql'), lines.join('\n') + '\n');
console.log(`OK: ${lines.filter((l) => l.startsWith('insert')).length} categorias`);
