import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

export async function jobStatus(rl: Interface, args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  let jobId = args[0]?.trim() ?? '';
  if (!jobId) {
    console.log('');
    jobId = (await rl.question('  Job ID: ')).trim();
  }
  if (!jobId) {
    console.log('\n  Error: Job ID is required.\n');
    return;
  }

  try {
    const res = await fetch(`${API_URL}/jobs/${jobId}`, { headers: { 'x-api-key': apiKey } });
    const data = await res.json() as Record<string, unknown>;
    if (!res.ok) throw new Error((data['message'] as string) ?? `HTTP ${res.status}`);

    const job = data['data'] as Record<string, unknown>;
    console.log('');
    console.log(`  Job ID  : ${job['jobId']}`);
    console.log(`  File ID : ${job['fileId']}`);
    console.log(`  Status  : ${job['status']}`);
    console.log(`  Created : ${new Date(job['createdAt'] as string).toLocaleString()}`);
    console.log(`  Updated : ${new Date(job['updatedAt'] as string).toLocaleString()}`);
    console.log('');
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
