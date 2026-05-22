import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

export async function listRules(rl: Interface, args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  const first = args[0]?.trim().toLowerCase() ?? '';
  let operation: string | null = null;

  if (first === 'ocr') operation = 'ocr';
  else if (first === 'json' || first === 'extraction') operation = 'extraction';
  else if (first) {
    console.log('\n  Error: Operation must be "OCR" or "JSON" (or omit for all).\n');
    return;
  }

  if (!operation) {
    const ans = (await rl.question('  Operation (OCR / JSON / all): ')).trim().toLowerCase();
    if (ans === 'ocr') operation = 'ocr';
    else if (ans === 'json' || ans === 'extraction') operation = 'extraction';
    else if (ans === '' || ans === 'all') operation = null;
    else {
      console.log('\n  Error: Operation must be "OCR", "JSON", or "all".\n');
      return;
    }
  }

  try {
    const url = operation ? `${API_URL}/rules?operation=${operation}` : `${API_URL}/rules`;
    const response = await fetch(url, { headers: { 'x-api-key': apiKey } });

    const data = await response.json() as Record<string, unknown>;
    if (!response.ok) {
      throw new Error((data['message'] as string) ?? `HTTP ${response.status}`);
    }

    const payload = data['data'] as Record<string, unknown>;
    const rules = payload['rules'] as { id: number; text: string; operation: string }[];
    const label = operation ? operation.toUpperCase() : 'all';

    if (rules.length === 0) {
      console.log(`\n  No custom rules defined for ${label}.\n`);
      return;
    }

    console.log(`\n  Prompt rules — ${label} (${rules.length}):`);
    console.log('  ' + '─'.repeat(60));
    for (const rule of rules) {
      const tag = operation ? '' : ` [${rule.operation.toUpperCase()}]`;
      console.log(`  ${String(rule.id).padStart(3)}.${tag}  ${rule.text}`);
    }
    console.log('');
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
