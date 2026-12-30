import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANDROID_PROJECT_FILES, PROJECT_ROOT_NAME } from '../src/androidProject/index.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'generated-android');
let written = 0;

for (const file of ANDROID_PROJECT_FILES) {
  const destination = resolve(root, file.path);
  if (!destination.startsWith(root + '/')) {
    throw new Error(`Unsafe generated path: ${file.path}`);
  }
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, file.content, 'utf8');
  written += 1;
}

console.log(`Exported ${written} Android project files to ${root} (${PROJECT_ROOT_NAME}).`);
