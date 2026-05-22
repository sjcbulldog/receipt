import { Interface } from 'readline/promises';
import { get } from '../client';
import { loadApiKey } from '../store';

export async function hello(_rl: Interface, _args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  try {
    const result = await get('/hello', apiKey);
    console.log('\n  Response:', JSON.stringify(result, null, 2), '\n');
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
