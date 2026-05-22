import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

export async function listExtracted(_rl: Interface, _args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  try {
    const response = await fetch(`${API_URL}/extractions`, {
      headers: { 'x-api-key': apiKey },
    });

    const data = await response.json() as Record<string, unknown>;
    if (!response.ok) {
      throw new Error((data['message'] as string) ?? `HTTP ${response.status}`);
    }

    const payload = data['data'] as Record<string, unknown>;
    const extractions = payload['extractions'] as { id: string; fileId: string | null; createdAt: string }[];

    if (extractions.length === 0) {
      console.log('\n  No extractions found for this API key.\n');
      return;
    }

    console.log(`\n  Extractions (${extractions.length}):`);
    console.log('  ' + '─'.repeat(80));
    for (const e of extractions) {
      const ts = new Date(e.createdAt).toLocaleString();
      console.log(`  ${e.id}  fileId: ${(e.fileId ?? 'n/a').padEnd(36)}  ${ts}`);
    }
    console.log('');
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
