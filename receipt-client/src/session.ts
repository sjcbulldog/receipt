/** In-memory session state (not persisted). */

let currentDir: string = process.cwd();

export function getWorkingDir(): string {
  return currentDir;
}

export function setWorkingDir(dir: string): void {
  currentDir = dir;
}
