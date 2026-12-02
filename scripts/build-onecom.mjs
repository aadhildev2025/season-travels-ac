import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const tmpDir = path.join(root, '.tmp_onecom_build');
const outDest = path.join(root, 'out');
const backendUrl = (process.env.NEXT_PUBLIC_API_URL || 'https://season-travels-ac-backend.vercel.app').replace(/\/$/, '');
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '/account-system').replace(/\/$/, '');

console.log(`Building static frontend for One.com using backend: ${backendUrl} (basePath: ${basePath || '/'})`);

if (fs.existsSync(tmpDir)) {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
fs.mkdirSync(tmpDir, { recursive: true });

try {
  // Copy project config & public assets
  for (const item of ['package.json', 'tsconfig.json', 'next.config.mjs', 'tailwind.config.ts', 'postcss.config.mjs', 'public']) {
    const srcPath = path.join(root, item);
    if (fs.existsSync(srcPath)) {
      fs.cpSync(srcPath, path.join(tmpDir, item), { recursive: true });
    }
  }

  // Copy src/ excluding src/app/api
  const apiDir = path.join(root, 'src', 'app', 'api');
  fs.cpSync(path.join(root, 'src'), path.join(tmpDir, 'src'), {
    recursive: true,
    filter: (source) => !source.startsWith(apiDir),
  });

  // Junction node_modules so Next.js resolves dependencies without duplicating them
  fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmpDir, 'node_modules'), 'junction');

  execSync('npx next build', {
    cwd: tmpDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      STATIC_EXPORT: 'true',
      NEXT_PUBLIC_API_URL: backendUrl,
      NEXT_PUBLIC_BASE_PATH: basePath,
    },
  });

  if (fs.existsSync(outDest)) {
    fs.rmSync(outDest, { recursive: true, force: true });
  }
  fs.cpSync(path.join(tmpDir, 'out'), outDest, { recursive: true });

  console.log('\nStatic build complete! Upload the contents of the "out/" folder to One.com.');
} finally {
  if (fs.existsSync(tmpDir)) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
