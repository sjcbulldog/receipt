import { Interface } from 'readline/promises';
import { post } from '../client';
import { saveApiKey } from '../store';

export async function getApiKey(rl: Interface, _args: string[]): Promise<void> {
  console.log('');
  const firstName = (await rl.question('  First name:    ')).trim();
  const lastName  = (await rl.question('  Last name:     ')).trim();
  const phone     = (await rl.question('  Phone number:  ')).trim();
  const email     = (await rl.question('  Email address: ')).trim();

  try {
    const result = await post('/genkey', { firstName, lastName, phone, email }) as { apiKey: string };
    saveApiKey(result.apiKey);
    console.log(`\n  API key generated and saved:`);
    console.log(`  ${result.apiKey}\n`);
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
