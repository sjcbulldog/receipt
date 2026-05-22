import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

export async function listModels(_rl: Interface, _args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  try {
    const response = await fetch(`${API_URL}/models`, {
      headers: { 'x-api-key': apiKey },
    });

    const data = await response.json() as Record<string, unknown>;
    if (!response.ok) {
      throw new Error((data['message'] as string) ?? `HTTP ${response.status}`);
    }

    const payload = data['data'] as Record<string, unknown>;
    const active = payload['active'] as string | null;
    const available = payload['available'] as string[];

    if (available.length === 0) {
      console.log('\n  No models installed. Run "install-model <name>" to install one.\n');
      return;
    }

    console.log(`\n  Ollama models (${available.length}):`);
    console.log('  ' + '─'.repeat(50));
    for (const model of available) {
      const marker = model === active ? ' ◀ active' : '';
      console.log(`  ${model}${marker}`);
    }
    console.log('');
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
