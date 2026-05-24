import { createInterface, Interface } from 'readline/promises';
import { stdin as input, stdout as output } from 'process';
import { getApiKey } from './commands/get-api-key';
import { hello } from './commands/hello';
import { status } from './commands/status';
import { loadHistory, saveHistory } from './store';
import { uploadFile } from './commands/upload-file';
import { extract } from './commands/extract';
import { listUploads } from './commands/list-uploads';
import { listExtracted } from './commands/list-extracted';
import { parseReceipt } from './commands/parse-receipt';
import { deleteUploads } from './commands/delete-uploads';
import { deleteExtractions } from './commands/delete-extractions';
import { installModel } from './commands/install-model';
import { useModel } from './commands/use-model';
import { listModels } from './commands/list-models';
import { addRule } from './commands/add-rule';
import { listRules } from './commands/list-rules';
import { deleteRule } from './commands/delete-rule';
import { changeDir } from './commands/cwd';
import { listFiles } from './commands/list-files';
import { getWorkingDir } from './session';
import { listJobs } from './commands/list-jobs';
import { jobStatus } from './commands/job-status';
import { fetchResult } from './commands/fetch-result';
import { showText } from './commands/show-text';

type CommandHandler = (rl: Interface, args: string[]) => Promise<void>;

const commands: Record<string, CommandHandler> = {
  'get-api-key': getApiKey,
  'hello': hello,
  'status': status,
  'upload-file': uploadFile,
  'upload': uploadFile,
  'extract': extract,
  'list-uploads': listUploads,
  'list-extracted': listExtracted,
  'parse-receipt': parseReceipt,
  'parse': parseReceipt,
  'delete-uploads': deleteUploads,
  'delete-extractions': deleteExtractions,
  'install-model': installModel,
  'use-model': useModel,
  'list-models': listModels,
  'add-rule': addRule,
  'list-rules': listRules,
  'delete-rule': deleteRule,
  'cwd': changeDir,
  'cd': changeDir,
  'list-files': listFiles,
  'ls': listFiles,
  'list-jobs': listJobs,
  'job-status': jobStatus,
  'fetch-result': fetchResult,
  'show-text': showText,
};

function printHelp(): void {
  console.log('');
  console.log('  Available commands:');
  console.log('    get-api-key              Request a new API key (saved locally for reuse)');
  console.log('    hello                    Call GET /hello using the stored API key');
  console.log('    status                   Show Ollama status and installed models');
  console.log('    upload[-file] [path]     Upload a file to the server');
  console.log('    extract [fileId]         OCR-extract text from an uploaded image file');
  console.log('    list-uploads             List all files uploaded with this API key');
  console.log('    list-extracted           List all OCR extractions for this API key');
  console.log('    parse-receipt [fileId]    Parse receipt image into structured JSON via Ollama');
  console.log('    parse [fileId]            Alias for parse-receipt');
  console.log('    install-model [model]        Install an Ollama model (e.g. llama3.2-vision:11b)');
  console.log('    use-model OCR [model]        Set the OCR model (vision, for image → text)');
  console.log('    use-model JSON [model]       Set the extraction model (text → JSON)');
  console.log('    list-models                  List all installed Ollama models');
  console.log('    add-rule OCR|JSON [text]     Add a custom rule to the OCR or extraction prompt');
  console.log('    list-rules OCR|JSON          List custom prompt rules (OCR, JSON, or all)');
  console.log('    delete-rule OCR|JSON [id]    Delete a rule by ID, or all rules for that stage');
  console.log('    cwd (cd) [dir]               Show or change the current working directory');
  console.log('    pwd                          Print the current working directory');
  console.log('    list-files (ls)              List files in the current working directory');
  console.log('    list-jobs [-a]               List parse jobs (active only; -a for all)');
  console.log('    job-status [jobId]           Show status of a parse job');
  console.log('    fetch-result [jobId]         Retrieve results of a complete or errored job');
  console.log('    show-text <jobId>            Display the raw OCR text from a parse job');
  console.log('    delete-uploads           Delete all uploaded images for this API key');
  console.log('    delete-extractions       Delete all parsed receipts/extractions for this API key');
  console.log('    help                     Show this help');
  console.log('    exit                     Quit');
  console.log('');
}

async function main(): Promise<void> {
  const rl = createInterface({
    input,
    output,
    history: loadHistory(),
    historySize: 500,
  });

  console.log('');
  console.log('  Receipt API Client');
  console.log('  Type "help" for available commands.');
  console.log('');

  rl.on('close', () => {
    saveHistory((rl as unknown as { history: string[] }).history);
    console.log('\n  Goodbye!\n');
    process.exit(0);
  });

  while (true) {
    const line = (await rl.question('> ')).trim();
    if (!line) continue;

    const [cmd, ...args] = line.split(/\s+/);

    if (cmd === 'exit' || cmd === 'quit') {
      rl.close();
      break;
    }

    if (cmd === 'help') {
      printHelp();
      continue;
    }

    if (cmd === 'pwd') {
      console.log(`\n  ${getWorkingDir()}\n`);
      continue;
    }

    const handler = commands[cmd];
    if (handler) {
      await handler(rl, args);
    } else {
      console.log(`  Unknown command: "${cmd}". Type "help" for available commands.\n`);
    }

    saveHistory((rl as unknown as { history: string[] }).history);
  }
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
