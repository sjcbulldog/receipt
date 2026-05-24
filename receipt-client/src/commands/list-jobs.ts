import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

type JobSummary = {
  jobId: string;
  fileId: string;
  status: string;
  createdAt: string;
  updatedAt: string;
};

export async function listJobs(_rl: Interface, args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  const showAll = args.includes('-a');

  try {
    const res = await fetch(`${API_URL}/jobs`, { headers: { 'x-api-key': apiKey } });
    const data = await res.json() as Record<string, unknown>;
    if (!res.ok) throw new Error((data['message'] as string) ?? `HTTP ${res.status}`);

    let jobs = (data['data'] as Record<string, unknown>)['jobs'] as JobSummary[];
    if (!showAll) {
      jobs = jobs.filter(j => j.status === 'running');
    }

    console.log('');
    if (!jobs.length) {
      console.log(showAll ? '  No jobs found.\n' : '  No active jobs. Use "list-jobs -a" to see all jobs.\n');
      return;
    }

    const idW = 16, statusW = 8;
    console.log(
      `  ${'#'.padStart(3)}  ${'Job ID'.padEnd(idW)}  ${'Status'.padEnd(statusW)}  ${'Created'.padEnd(24)}  File ID`,
    );
    console.log('  ' + '─'.repeat(90));
    jobs.forEach((j, i) => {
      const created = new Date(j.createdAt).toLocaleString();
      console.log(
        `  ${String(i + 1).padStart(3)}  ${j.jobId.padEnd(idW)}  ${j.status.padEnd(statusW)}  ${created.padEnd(24)}  ${j.fileId}`,
      );
    });
    console.log('');
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
