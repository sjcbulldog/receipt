import { Interface } from 'readline/promises';
import * as fs from 'fs';
import * as path from 'path';
import { loadApiKey } from '../store';
import { getWorkingDir } from '../session';
import { API_URL } from '../config';

export async function uploadFile(rl: Interface, args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  let filePath = args[0]?.trim() ?? '';
  if (!filePath) {
    console.log('');
    filePath = (await rl.question('  File path: ')).trim();
  }

  // Resolve relative to the session working directory
  filePath = path.resolve(getWorkingDir(), filePath);

  if (!fs.existsSync(filePath)) {
    console.log(`\n  Error: File not found: ${filePath}\n`);
    return;
  }

  try {
    const fileBuffer = fs.readFileSync(filePath);
    const fileName = path.basename(filePath);

    const form = new FormData();
    form.append('file', new Blob([fileBuffer]), fileName);

    const response = await fetch(`${API_URL}/upload`, {
      method: 'POST',
      headers: { 'x-api-key': apiKey },
      body: form,
    });

    const data = await response.json() as Record<string, unknown>;
    if (!response.ok) {
      throw new Error((data['message'] as string) ?? `HTTP ${response.status}`);
    }

    const payload = data['data'] as Record<string, unknown>;
    console.log(`\n  Status:  ${data['status']}`);
    console.log(`  API:     ${data['api']}`);
    console.log(`  File ID: ${payload['id']}\n`);
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
