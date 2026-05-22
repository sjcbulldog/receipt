import { Interface } from 'readline/promises';
import { loadApiKey } from '../store';
import { API_URL } from '../config';

export async function fetchResult(rl: Interface, args: string[]): Promise<void> {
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
    const res = await fetch(`${API_URL}/jobs/${jobId}/result`, { headers: { 'x-api-key': apiKey } });
    const data = await res.json() as Record<string, unknown>;
    if (!res.ok) throw new Error((data['message'] as string) ?? `HTTP ${res.status}`);

    const result = data['data'] as Record<string, unknown>;
    const status = result['status'] as string;

    console.log('');

    if (status === 'running') {
      console.log('  Status : running  (job not yet complete)\n');
      return;
    }

    if (status === 'error') {
      const errors = result['errors'] as string[];
      console.log('  Status : error');
      console.log('  Errors:');
      for (const e of errors) console.log(`    • ${e}`);
      console.log('');
      return;
    }

    // complete
    const payload = result['payload'] as Record<string, unknown>;
    const receipt = payload as {
      merchant: string | null;
      date: string | null;
      lineItems: { name: string; quantity: number; unitPrice: number; discount: number; total: number }[];
      subtotal: number | null;
      tax: number | null;
      shipping: number | null;
      total: number | null;
    };

    console.log(`  Status   : complete`);
    console.log(`  Merchant : ${receipt.merchant ?? 'unknown'}`);
    console.log(`  Date     : ${receipt.date ?? 'unknown'}`);
    console.log('');
    console.log('  Line Items:');
    console.log('  ' + '─'.repeat(70));
    if (receipt.lineItems?.length) {
      for (const item of receipt.lineItems) {
        const disc = item.discount ? `  discount: -$${item.discount.toFixed(2)}` : '';
        console.log(
          `  ${item.name.padEnd(28)} qty:${String(item.quantity).padStart(4)}  ` +
          `@$${item.unitPrice.toFixed(2).padStart(8)}  = $${item.total.toFixed(2).padStart(9)}${disc}`,
        );
      }
    } else {
      console.log('  (no line items detected)');
    }
    console.log('  ' + '─'.repeat(70));
    if (receipt.subtotal != null) console.log(`  Subtotal : $${receipt.subtotal.toFixed(2)}`);
    if (receipt.tax      != null) console.log(`  Tax      : $${receipt.tax.toFixed(2)}`);
    if (receipt.shipping != null) console.log(`  Shipping : $${receipt.shipping.toFixed(2)}`);
    if (receipt.total    != null) console.log(`  Total    : $${receipt.total.toFixed(2)}`);
    console.log('');
  } catch (err) {
    console.error(`\n  Error: ${(err as Error).message}\n`);
  }
}
