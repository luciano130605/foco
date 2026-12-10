import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : Promise.resolve([join(dir, e.name)]),
    ),
  );
  return nested.flat();
}

/** Toma todo lo que salió del build y lo deja guardado para usar sin internet. */
export function serviceWorker(): AstroIntegration {
  return {
    name: 'foco-service-worker',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const out = fileURLToPath(dir);
        const files = (await walk(out))
          .map((f) => '/' + relative(out, f).split(sep).join('/'))
          .filter((f) => f !== '/sw.js' && !f.endsWith('.map') && f !== '/og.png')
          // De las fuentes alcanza con el alfabeto latino en woff2 (el resto el navegador no lo pide).
          .filter((f) => !/\.woff2?$/.test(f) || /-latin-\d+-normal\.[\w-]+\.woff2$/.test(f));
        const urls = files.map((f) =>
          f.endsWith('/index.html') ? f.slice(0, -'index.html'.length) : f,
        );

        const template = await readFile(new URL('./sw-template.js', import.meta.url), 'utf8');
        const hash = createHash('sha256').update(template);
        for (const f of files.sort()) hash.update(f).update(await readFile(join(out, f)));
        const version = hash.digest('hex').slice(0, 12);

        const sw = template
          .replace('__VERSION__', version)
          .replace('/* __PRECACHE__ */ []', JSON.stringify(urls, null, 2));
        await writeFile(join(out, 'sw.js'), sw);
        logger.info(`sw.js: ${urls.length} archivos, versión ${version}`);
      },
    },
  };
}
