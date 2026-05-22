import { Interface } from 'readline/promises';
import * as fs from 'fs';
import * as path from 'path';
import { getWorkingDir } from '../session';

export async function listFiles(_rl: Interface, _args: string[]): Promise<void> {
  const dir = getWorkingDir();

  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    console.log(`\n  ${dir}`);
    console.log('  ' + '─'.repeat(60));

    if (entries.length === 0) {
      console.log('  (empty)');
    } else {
      for (const entry of entries) {
        if (entry.isDirectory()) {
          console.log(`  [dir]  ${entry.name}`);
        } else {
          const size = fs.statSync(path.join(dir, entry.name)).size;
          const kb = (size / 1024).toFixed(1);
          console.log(`  [file] ${entry.name.padEnd(40)} ${kb.padStart(8)} KB`);
        }
      }
    }
    console.log('');
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
