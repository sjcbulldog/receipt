import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

export async function installModel(rl: Interface, args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  let model = args[0]?.trim() ?? '';
  if (!model) {
    console.log('');
    model = (await rl.question('  Model name (e.g. qwen2-vl:7b): ')).trim();
  }

  if (!model) {
    console.log('\n  Error: Model name is required.\n');
    return;
  }

  try {
    console.log(`\n  Installing model "${model}" via Ollama (this may take several minutes)…\n`);

    const response = await fetch(`${API_URL}/models/install`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify({ model }),
    });

    const data = await response.json() as Record<string, unknown>;
    if (!response.ok) {
      throw new Error((data['message'] as string) ?? `HTTP ${response.status}`);
    }

    const payload = data['data'] as Record<string, unknown>;
    console.log(`  Model "${payload['model']}" installed successfully.`);
    console.log(`  Run "use-model ${model}" to activate it.\n`);
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
