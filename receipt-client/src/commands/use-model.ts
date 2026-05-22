import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

type ModelRole = 'ocr' | 'extraction';

async function resolveModel(apiKey: string, input: string): Promise<string | null> {
  const index = parseInt(input, 10);
  if (isNaN(index)) return input; // already a name

  const res = await fetch(`${API_URL}/status`, { headers: { 'x-api-key': apiKey } });
  if (!res.ok) throw new Error(`Could not fetch model list (HTTP ${res.status})`);
  const data = await res.json() as Record<string, unknown>;
  const payload = data['data'] as Record<string, unknown>;
  const models = payload['installedModels'] as string[];

  if (index < 1 || index > models.length) {
    throw new Error(`Model number ${index} is out of range (1–${models.length})`);
  }
  return models[index - 1];
}

export async function useModel(rl: Interface, args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  // Parse role from first arg: OCR / JSON (case-insensitive)
  let role: ModelRole | null = null;
  let modelInput = '';

  const first = args[0]?.trim().toLowerCase() ?? '';
  if (first === 'ocr') {
    role = 'ocr';
    modelInput = args[1]?.trim() ?? '';
  } else if (first === 'json' || first === 'extraction') {
    role = 'extraction';
    modelInput = args[1]?.trim() ?? '';
  } else {
    // Legacy: no role keyword — prompt for both
    modelInput = args[0]?.trim() ?? '';
  }

  if (!role) {
    const roleAnswer = (await rl.question('  Role (OCR or JSON): ')).trim().toLowerCase();
    if (roleAnswer === 'ocr') role = 'ocr';
    else if (roleAnswer === 'json' || roleAnswer === 'extraction') role = 'extraction';
    else {
      console.log('\n  Error: Role must be "OCR" or "JSON".\n');
      return;
    }
  }

  if (!modelInput) {
    modelInput = (await rl.question(`  Model name or number for ${role.toUpperCase()}: `)).trim();
  }

  if (!modelInput) {
    console.log('\n  Error: Model name or number is required.\n');
    return;
  }

  try {
    const model = await resolveModel(apiKey, modelInput);

    const response = await fetch(`${API_URL}/models/use`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
      },
      body: JSON.stringify({ role, model }),
    });

    const data = await response.json() as Record<string, unknown>;
    if (!response.ok) {
      throw new Error((data['message'] as string) ?? `HTTP ${response.status}`);
    }

    const payload = data['data'] as Record<string, unknown>;
    const label = role === 'ocr' ? 'OCR model' : 'Extraction model';
    console.log(`\n  ${label} is now: ${payload['model']}\n`);
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
