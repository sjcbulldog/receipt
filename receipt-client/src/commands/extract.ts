import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

export async function extract(rl: Interface, args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  let fileId = args[0]?.trim() ?? '';
  if (!fileId) {
    console.log('');
    fileId = (await rl.question('  File ID: ')).trim();
  }

  if (!fileId) {
    console.log('\n  Error: File ID is required.\n');
    return;
  }

  try {
    console.log('\n  Running OCR extraction (this may take a moment)…');

    const response = await fetch(`${API_URL}/extract`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify({ fileId }),
    });

    const data = await response.json() as Record<string, unknown>;
    if (!response.ok) {
      const msg = (data['message'] as string) ?? `HTTP ${response.status}`;
      throw new Error(msg);
    }

    const payload = data['data'] as Record<string, unknown>;
    console.log(`\n  Status:        ${data['status']}`);
    console.log(`  API:           ${data['api']}`);
    console.log(`  Extraction ID: ${payload['id']}`);
    console.log(`  File ID:       ${payload['fileId']}\n`);
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
