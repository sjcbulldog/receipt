import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const STORE_FILE = path.join(os.homedir(), '.receipt-client.json');
const HISTORY_FILE = path.join(os.homedir(), '.receipt-history');
const MAX_HISTORY = 500;

interface Store {
  apiKey?: string;
}

function load(): Store {
  try {
    if (fs.existsSync(STORE_FILE)) {
      return JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) as Store;
    }
  } catch {
    // ignore corrupt file
  }
  return {};
}

function save(data: Store): void {
  fs.writeFileSync(STORE_FILE, JSON.stringify(data, null, 2), 'utf8');
}

export function saveApiKey(apiKey: string): void {
  save({ ...load(), apiKey });
}

export function loadApiKey(): string | undefined {
  return load().apiKey;
}

/** Load command history from ~/.receipt-history (most-recent-first, matching readline's format). */
export function loadHistory(): string[] {
  try {
    if (fs.existsSync(HISTORY_FILE)) {
      return fs.readFileSync(HISTORY_FILE, 'utf8')
        .split('\n')
        .map(l => l.trimEnd())
        .filter(l => l.length > 0);
    }
  } catch {
    // ignore
  }
  return [];
}

/** Save history to ~/.receipt-history (most-recent-first). */
export function saveHistory(history: string[]): void {
  try {
    const lines = history.slice(0, MAX_HISTORY).join('\n');
    fs.writeFileSync(HISTORY_FILE, lines, 'utf8');
  } catch {
    // ignore write errors
  }
}
