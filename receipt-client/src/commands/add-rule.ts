import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

type RuleOperation = 'ocr' | 'extraction';

export async function addRule(rl: Interface, args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  // First arg is the operation: OCR or JSON
  const first = args[0]?.trim().toLowerCase() ?? '';
  let operation: RuleOperation | null = null;
  let textArgs: string[];

  if (first === 'ocr') {
    operation = 'ocr';
    textArgs = args.slice(1);
  } else if (first === 'json' || first === 'extraction') {
    operation = 'extraction';
    textArgs = args.slice(1);
  } else {
    textArgs = args;
  }

  if (!operation) {
    const ans = (await rl.question('  Operation (OCR or JSON): ')).trim().toLowerCase();
    if (ans === 'ocr') operation = 'ocr';
    else if (ans === 'json' || ans === 'extraction') operation = 'extraction';
    else {
      console.log('\n  Error: Operation must be "OCR" or "JSON".\n');
      return;
    }
  }

  let text = textArgs.join(' ').trim();
  if (!text) {
    text = (await rl.question('  Rule text: ')).trim();
  }

  if (!text) {
    console.log('\n  Error: Rule text is required.\n');
    return;
  }

  try {
    const response = await fetch(`${API_URL}/rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
      body: JSON.stringify({ operation, text }),
    });

    const data = await response.json() as Record<string, unknown>;
    if (!response.ok) {
      throw new Error((data['message'] as string) ?? `HTTP ${response.status}`);
    }

    const payload = data['data'] as Record<string, unknown>;
    const rule = payload['rule'] as { id: number; text: string; operation: string };
    console.log(`\n  [${rule.operation.toUpperCase()}] Rule #${rule.id} added: "${rule.text}"\n`);
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
