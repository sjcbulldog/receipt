import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

export async function deleteRule(rl: Interface, args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  // First arg must be operation: OCR or JSON
  const first = args[0]?.trim().toLowerCase() ?? '';
  let operation: string | null = null;
  let idArg: string;

  if (first === 'ocr') {
    operation = 'ocr';
    idArg = args[1]?.trim() ?? '';
  } else if (first === 'json' || first === 'extraction') {
    operation = 'extraction';
    idArg = args[1]?.trim() ?? '';
  } else {
    idArg = args[0]?.trim() ?? '';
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

  // No ID — clear all rules for this operation
  if (!idArg) {
    const confirm = (await rl.question(`  Delete ALL ${operation.toUpperCase()} rules? (yes/no): `)).trim().toLowerCase();
    if (confirm !== 'yes') {
      console.log('\n  Cancelled.\n');
      return;
    }

    try {
      const response = await fetch(`${API_URL}/rules?operation=${operation}`, {
        method: 'DELETE',
        headers: { 'x-api-key': apiKey },
      });

      const data = await response.json() as Record<string, unknown>;
      if (!response.ok) throw new Error((data['message'] as string) ?? `HTTP ${response.status}`);

      const payload = data['data'] as Record<string, unknown>;
      console.log(`\n  Deleted ${payload['deleted']} ${operation.toUpperCase()} rule(s).\n`);
    } catch (err) {
      console.error(`\n  Error: ${(err as Error).message}\n`);
    }
    return;
  }

  // ID provided — delete specific rule
  const id = parseInt(idArg, 10);
  if (isNaN(id)) {
    console.log('\n  Error: Rule ID must be a number.\n');
    return;
  }

  try {
    const response = await fetch(`${API_URL}/rules/${id}`, {
      method: 'DELETE',
      headers: { 'x-api-key': apiKey },
    });

    const data = await response.json() as Record<string, unknown>;
    if (!response.ok) throw new Error((data['message'] as string) ?? `HTTP ${response.status}`);

    console.log(`\n  Rule #${id} deleted.\n`);
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
