import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

export async function listUploads(_rl: Interface, _args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  try {
    const response = await fetch(`${API_URL}/uploads`, {
      headers: { 'x-api-key': apiKey },
    });

    const data = await response.json() as Record<string, unknown>;
    if (!response.ok) {
      throw new Error((data['message'] as string) ?? `HTTP ${response.status}`);
    }

    const payload = data['data'] as Record<string, unknown>;
    const files = payload['files'] as { id: string; originalName: string; createdAt: string }[];

    if (files.length === 0) {
      console.log('\n  No uploads found for this API key.\n');
      return;
    }

    console.log(`\n  Uploads (${files.length}):`);
    console.log('  ' + '─'.repeat(80));
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const ts = new Date(f.createdAt).toLocaleString();
      console.log(`  ${String(i + 1).padStart(3)}.  ${f.id}  ${f.originalName.padEnd(30)}  ${ts}`);
    }
    console.log('');
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
