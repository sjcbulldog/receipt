import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

async function resolveFileId(apiKey: string, input: string): Promise<string> {
  // #N — resolve to the Nth upload
  const match = input.match(/^#(\d+)$/);
  if (!match) return input;

  const index = parseInt(match[1], 10);
  const res = await fetch(`${API_URL}/uploads`, { headers: { 'x-api-key': apiKey } });
  if (!res.ok) throw new Error(`Could not fetch uploads (HTTP ${res.status})`);
  const data = await res.json() as Record<string, unknown>;
  const files = (data['data'] as Record<string, unknown>)['files'] as { id: string }[];

  if (index < 1 || index > files.length) {
    throw new Error(`Upload #${index} is out of range (1–${files.length})`);
  }
  return files[index - 1].id;
}

export async function parseReceipt(rl: Interface, args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  let input = args[0]?.trim() ?? '';
  if (!input) {
    console.log('');
    input = (await rl.question('  File ID or #number: ')).trim();
  }

  if (!input) {
    console.log('\n  Error: File ID is required.\n');
    return;
  }

  try {
    const fileId = await resolveFileId(apiKey, input);

    const response = await fetch(`${API_URL}/parse-receipt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
      body: JSON.stringify({ fileId }),
    });

    const data = await response.json() as Record<string, unknown>;
    if (!response.ok) {
      throw new Error((data['message'] as string) ?? `HTTP ${response.status}`);
    }

    const jobId = (data['data'] as Record<string, unknown>)['jobId'] as string;
    console.log('');
    console.log(`  Parse job started.`);
    console.log(`  Job ID  : ${jobId}`);
    console.log(`  Use "job-status ${jobId}" to check progress.`);
    console.log(`  Use "fetch-result ${jobId}" to retrieve results when complete.`);
    console.log('');
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
