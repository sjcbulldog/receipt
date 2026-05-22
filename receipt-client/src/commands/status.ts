import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

export async function status(_rl: Interface, _args: string[]): Promise<void> {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.log('\n  No API key stored. Run "get-api-key" first.\n');
    return;
  }

  try {
    const response = await fetch(`${API_URL}/status`, {
      headers: { 'x-api-key': apiKey },
    });

    const data = await response.json() as Record<string, unknown>;
    if (!response.ok) {
      throw new Error((data['message'] as string) ?? `HTTP ${response.status}`);
    }

    const payload = data['data'] as Record<string, unknown>;
    const installedModels = payload['installedModels'] as string[];
    const ocrModel = payload['ocrModel'] as string | null;
    const extractionModel = payload['extractionModel'] as string | null;

    console.log('\n  Server Status');
    console.log('  ' + '─'.repeat(50));
    console.log(`  Ollama           : ${payload['ollama']}`);
    console.log(`  OCR model        : ${ocrModel ?? '(none — install a vision model)'}`);
    console.log(`  Extraction model : ${extractionModel ?? '(none)'}`);
    console.log('');
    console.log(`  Installed models (${installedModels.length}):`);
    if (installedModels.length === 0) {
      console.log('    (none — run "install-model <name>" to install one)');
    } else {
      installedModels.forEach((model, i) => {
        const isOcr = model === ocrModel;
        const isExtraction = model === extractionModel;
        const tags = [isOcr && 'OCR', isExtraction && 'JSON'].filter(Boolean).join('+');
        const marker = tags ? `◀ ${tags}` : '';
        console.log(`    ${String(i + 1).padStart(2)}.  ${marker ? marker.padEnd(10) : '          '} ${model}`);
      });
    }
    console.log('');
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
