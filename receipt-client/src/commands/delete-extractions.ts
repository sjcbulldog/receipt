import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

export async function deleteExtractions(rl: Interface, _args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  const confirm = (await rl.question('  Delete ALL parsed receipts/extractions? This cannot be undone. (yes/no): ')).trim().toLowerCase();
  if (confirm !== 'yes') {
    console.log('\n  Cancelled.\n');
    return;
  }

  try {
    const response = await fetch(`${API_URL}/extractions`, {
      method: 'DELETE',
      headers: { 'x-api-key': apiKey },
    });

    const data = await response.json() as Record<string, unknown>;
    if (!response.ok) {
      throw new Error((data['message'] as string) ?? `HTTP ${response.status}`);
    }

    const payload = data['data'] as Record<string, unknown>;
    console.log(`\n  Deleted ${payload['deleted']} extraction(s).\n`);
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
