import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

export async function showText(_rl: Interface, args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  const jobId = args[0];
  if (!jobId) {
    console.log('\n  Usage: show-text <jobId>\n');
    return;
  }

  try {
    const res = await fetch(`${API_URL}/jobs/${jobId}/ocr-text`, {
      headers: { 'x-api-key': apiKey },
    });
    const data = await res.json() as Record<string, unknown>;
    if (!res.ok) throw new Error((data['message'] as string) ?? `HTTP ${res.status}`);

    const payload = data['data'] as Record<string, unknown>;
    const status = payload['status'] as string;
    const ocrText = payload['ocrText'] as string | null;

    if (status === 'running') {
      console.log('\n  Job is still running — OCR text not yet available.\n');
      return;
    }

    if (!ocrText) {
      console.log('\n  No OCR text available for this job.\n');
      return;
    }

    console.log('');
    console.log(ocrText);
    console.log('');
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
