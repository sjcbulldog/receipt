import { Interface } from 'readline/promises';
import * as fs from 'fs';
import * as path from 'path';
import { getWorkingDir, setWorkingDir } from '../session';

export async function changeDir(rl: Interface, args: string[]): Promise<void> {
  let dir = args[0]?.trim() ?? '';
  if (!dir) {
    console.log('');
    dir = (await rl.question(`  Directory (current: ${getWorkingDir()}): `)).trim();
  }

  if (!dir) {
    console.log(`\n  Current directory: ${getWorkingDir()}\n`);
    return;
  }

  // Resolve relative to the current working dir
  const resolved = path.resolve(getWorkingDir(), dir);

  if (!fs.existsSync(resolved)) {
    console.log(`\n  Error: Directory not found: ${resolved}\n`);
    return;
  }

  if (!fs.statSync(resolved).isDirectory()) {
    console.log(`\n  Error: Not a directory: ${resolved}\n`);
    return;
  }

  setWorkingDir(resolved);
  console.log(`\n  Working directory: ${resolved}\n`);
}
