import { createHash } from 'node:crypto';
import { build } from 'esbuild';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe } from '../src/lib/data/load';
import { sample } from '../src/lib/data/sample';

/** Build a closed set of assets. Do not copy a working tree, environment file or user data. */
async function main() {
  const outdir = 'demo-dist';
  const info = describe(sample(), 'Synthetic data');
  await mkdir(outdir, { recursive: true });
  const buildResult = await build({
    entryPoints: { app: 'demo/main.tsx' },
    outdir,
    bundle: true,
    minify: true,
    format: 'esm',
    platform: 'browser',
    target: ['es2022'],
    metafile: true,
    legalComments: 'eof',
    jsx: 'automatic',
    loader: { '.woff2': 'file' },
    define: {
      'process.env.NODE_ENV': '"production"',
      STATIC_SAMPLE: 'true',
      SAMPLE_INFO: JSON.stringify(info),
    },
    plugins: [
      {
        name: 'browser-data',
        setup(ctx) {
          ctx.onResolve({ filter: /^\.\/api$/ }, (args) =>
            args.importer.replaceAll('\\', '/').includes('/src/components/')
              ? { path: resolve('demo/api.ts') }
              : undefined,
          );
        },
      },
    ],
  });
  const forbidden = Object.keys(buildResult.metafile.inputs).filter((p) =>
    /duckSnapshotStore|operations\/(?:repository|adapters)\.ts|data\/load\.ts|notebook\.ts|adHocAgentRun\.ts|agent\/provider\.ts|components\/api\.ts|\/\.env/.test(
      p,
    ),
  );
  if (forbidden.length) throw new Error('Unexpected server module in the demo.');
  await copyFile('src/app/icon.svg', outdir + '/icon.svg');
  await copyFile('public/wordmark.svg', outdir + '/wordmark.svg');
  await copyFile('LICENSE', outdir + '/LICENSE.txt');
  await copyFile('NOTICE', outdir + '/NOTICE.txt');
  const packages = [
    'react',
    'react-dom',
    'scheduler',
    'lucide-react',
    'zod',
    'papaparse',
    '@fontsource-variable/inter',
  ];
  const licenses = await Promise.all(
    packages.map(
      async (name) => name + '\n\n' + (await readFile('node_modules/' + name + '/LICENSE', 'utf8')),
    ),
  );
  await writeFile(outdir + '/third-party.txt', licenses.join('\n\n'));
  const html = await readFile('demo/index.html', 'utf8');
  const revision = async (file: string) =>
    createHash('sha256')
      .update(await readFile(outdir + '/' + file))
      .digest('hex')
      .slice(0, 12);
  await writeFile(
    outdir + '/index.html',
    html
      .replaceAll('app.js', 'app.js?v=' + (await revision('app.js')))
      .replaceAll('app.css', 'app.css?v=' + (await revision('app.css')))
      .replaceAll('icon.svg', 'icon.svg?v=' + (await revision('icon.svg'))),
  );
  console.log('Browser demo built with synthetic snapshot', info.version);
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
