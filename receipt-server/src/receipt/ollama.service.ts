import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { spawn } from 'child_process';
import * as fs from 'fs';
import { Agent, fetch as undiciFetch } from 'undici';
import { ReceiptJson } from './receipt.types';
import { preprocessImageForOcr, cleanupTempImage } from '../common/preprocess-image';
import { SettingsService, SETTING_OCR_MODEL, SETTING_EXTRACTION_MODEL } from '../settings/settings.service';

const OLLAMA_BASE = 'http://localhost:11434';

/**
 * Undici agent with timeouts disabled — undici's default headersTimeout (5 min)
 * is shorter than large-model inference times. We rely solely on AbortSignal for
 * per-request cancellation.
 */
const OLLAMA_AGENT = new Agent({ headersTimeout: 0, bodyTimeout: 0 });

/** Drop-in replacement for fetch that bypasses undici's internal timeouts. */
function ollamaFetch(url: string, init: RequestInit): Promise<Response> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return undiciFetch(url, { ...init, dispatcher: OLLAMA_AGENT } as any) as unknown as Promise<Response>;
}

/**
 * Vision-capable models in preference order for OCR.
 * These accept base64 images directly — no Tesseract needed.
 * Suggested models to pull for best receipt OCR quality:
 *   ollama pull qwen2-vl:7b          (~5 GB)  — best receipt OCR accuracy
 *   ollama pull llama3.2-vision:11b  (~7.8 GB) — already installed
 *   ollama pull llava:13b            (~8 GB)  — solid general vision
 *   ollama pull minicpm-v            (~5 GB)  — compact, good accuracy
 *   ollama pull moondream            (~1.7 GB) — tiny, fast, lower accuracy
 *   ollama pull granite3.2-vision    (~2.5 GB) — IBM, good for documents
 */
const VISION_MODEL_PREFERENCE = [
  'qwen2-vl',
  'llama3.2-vision',
  'llava-llama3',
  'llava',
  'minicpm-v',
  'granite3.2-vision',
  'moondream',
];

const OCR_PROMPT =
  'You are a precise OCR engine. Transcribe ALL text visible in this receipt image ' +
  'exactly as it appears — every character, number, price, and symbol. ' +
  'Preserve the original layout and line breaks as closely as possible. ' +
  'Do not interpret, summarise, or add any commentary. Output only the raw transcribed text.';

const RECEIPT_JSON_SCHEMA = `
The JSON must conform to this schema exactly:
{
  "merchant": string or null,
  "date": string (ISO 8601) or null,
  "lineItems": [
    {
      "name": string,
      "quantity": number,
      "unitPrice": number,
      "discount": number,
      "total": number
    }
  ],
  "subtotal": number or null,
  "tax": number or null,
  "shipping": number or null,
  "total": number or null
}

Rules:
- All monetary values must be numbers (not strings).
- If a field cannot be determined, use null (or [] for lineItems).
- quantity defaults to 1 if not shown.
- discount defaults to 0 if not shown.
- unitPrice = total / quantity when only the line total is shown.`;

/** Used when a vision model does OCR + JSON extraction in a single step (image → JSON). */
const PARSE_FROM_IMAGE_PROMPT =
  `You are a receipt data extraction assistant. Look at this receipt image and return ONLY a valid JSON object — no markdown, no explanation, just raw JSON.\n` +
  RECEIPT_JSON_SCHEMA + '\n';

/** Used for the second stage of two-stage parsing: plain OCR text → JSON. */
const PARSE_FROM_TEXT_PROMPT =
  `You are a receipt data extraction assistant. The following text was transcribed from a receipt image. Return ONLY a valid JSON object — no markdown, no explanation, just raw JSON.\n` +
  RECEIPT_JSON_SCHEMA + '\n\nReceipt text:\n';

type OllamaGenerateResponse = {
  response: string;
  model: string;
  done: boolean;
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  prompt_eval_duration?: number;
  eval_count?: number;
  eval_duration?: number;
};

@Injectable()
export class OllamaService implements OnModuleInit {
  private readonly logger = new Logger(OllamaService.name);
  /** Vision model used for image → text OCR (must support images). */
  private _ocrModel: string | null = null;
  /** Text model used for OCR text → structured JSON (does not need vision). */
  private _extractionModel: string | null = null;

  constructor(private readonly settingsService: SettingsService) {}

  private get debug(): boolean {
    return process.env.OLLAMA_DEBUG === 'true';
  }

  async onModuleInit(): Promise<void> {
    await this.ensureOllamaRunning();
    const available = await this.listModels();

    // Restore persisted choices; fall back to auto-detection if the saved
    // model is no longer installed.
    const savedOcr        = await this.settingsService.get(SETTING_OCR_MODEL);
    const savedExtraction = await this.settingsService.get(SETTING_EXTRACTION_MODEL);

    const resolve = (saved: string | null): string | null => {
      if (saved && available.includes(saved)) return saved;
      if (saved) this.logger.warn(`Saved model "${saved}" is no longer installed — falling back to auto-detection`);
      return this.pickModel(available, VISION_MODEL_PREFERENCE);
    };

    this._ocrModel        = resolve(savedOcr);
    this._extractionModel = resolve(savedExtraction) ?? this._ocrModel;

    this.logger.log(`OCR model        : ${this._ocrModel        ?? 'none — install a vision model'}`);
    this.logger.log(`Extraction model : ${this._extractionModel ?? 'none'}`);
    if (this.debug) {
      this.logger.debug('OLLAMA_DEBUG=true — full request/response payloads will be logged');
    }
  }

  get ocrModel(): string | null { return this._ocrModel; }
  get extractionModel(): string | null { return this._extractionModel; }

  /** @deprecated use ocrModel */
  get visionModel(): string | null { return this._ocrModel; }

  /** Returns true if Ollama is reachable. */
  async isOllamaOnline(): Promise<boolean> {
    try {
      const res = await fetch(`${OLLAMA_BASE}/api/tags`, { signal: AbortSignal.timeout(3000) });
      return res.ok;
    } catch {
      return false;
    }
  }

  async getAvailableModels(): Promise<string[]> {
    return this.listModels();
  }

  /**
   * Pulls (downloads/installs) a model via `ollama pull`.
   * Resolves when the pull completes; rejects on failure.
   */
  async pullModel(modelName: string): Promise<void> {
    this.logger.log(`Pulling model: ${modelName}`);
    await new Promise<void>((resolve, reject) => {
      const child = spawn('ollama', ['pull', modelName], { stdio: ['ignore', 'pipe', 'pipe'] });
      child.stdout.on('data', (chunk: Buffer) => this.logger.log(`[pull] ${chunk.toString().trim()}`));
      child.stderr.on('data', (chunk: Buffer) => this.logger.log(`[pull] ${chunk.toString().trim()}`));
      child.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`ollama pull exited with code ${code}`));
      });
      child.on('error', reject);
    });
    this.logger.log(`Model pulled successfully: ${modelName}`);
  }

  /** Sets the OCR model (used for image → text). Must be a vision-capable model. */
  async setOcrModel(modelName: string): Promise<void> {
    const match = await this.resolveInstalledModel(modelName);
    this._ocrModel = match;
    await this.settingsService.set(SETTING_OCR_MODEL, match);
    this.logger.log(`OCR model set to: ${match}`);
  }

  /** Sets the extraction model (used for text → JSON). Any text LLM works. */
  async setExtractionModel(modelName: string): Promise<void> {
    const match = await this.resolveInstalledModel(modelName);
    this._extractionModel = match;
    await this.settingsService.set(SETTING_EXTRACTION_MODEL, match);
    this.logger.log(`Extraction model set to: ${match}`);
  }

  /** @deprecated use setOcrModel or setExtractionModel */
  async setActiveModel(modelName: string): Promise<void> {
    return this.setOcrModel(modelName);
  }

  private async resolveInstalledModel(modelName: string): Promise<string> {
    const available = await this.listModels();
    const match = available.find((m) => m === modelName || m.startsWith(modelName + ':'));
    if (!match) {
      throw new Error(`Model "${modelName}" is not available. Run install-model first.`);
    }
    return match;
  }

  private async ensureOllamaRunning(): Promise<void> {
    try {
      const res = await fetch(`${OLLAMA_BASE}/api/tags`, { signal: AbortSignal.timeout(3000) });
      if (res.ok) { this.logger.log('Ollama already running'); return; }
    } catch { /* not running */ }

    this.logger.log('Starting Ollama server...');
    const child = spawn('ollama', ['serve'], { detached: true, stdio: 'ignore', windowsHide: true });
    child.unref();

    for (let i = 0; i < 15; i++) {
      await sleep(1000);
      try {
        const res = await fetch(`${OLLAMA_BASE}/api/tags`, { signal: AbortSignal.timeout(2000) });
        if (res.ok) { this.logger.log('Ollama started successfully'); return; }
      } catch { /* keep waiting */ }
    }
    this.logger.warn('Ollama did not start within 15 s — receipt parsing may fail');
  }

  private async listModels(): Promise<string[]> {
    try {
      const res = await fetch(`${OLLAMA_BASE}/api/tags`, { signal: AbortSignal.timeout(5000) });
      if (!res.ok) return [];
      const body = await res.json() as { models: { name: string }[] };
      const names = (body.models ?? []).map((m) => m.name);
      this.logger.log(`Available models: ${names.join(', ') || 'none'}`);
      return names;
    } catch (err) {
      this.logger.warn(`Could not query Ollama models: ${(err as Error).message}`);
      return [];
    }
  }

  private pickModel(available: string[], preference: string[]): string | null {
    for (const pref of preference) {
      const match = available.find((n) => n.toLowerCase().includes(pref));
      if (match) return match;
    }
    return null;
  }

  // Vision OCR

  /**
   * Extract raw text from an image using the OCR model (image → text, no JSON).
   */
  async extractTextFromImage(imagePath: string, extraRules: string[] = []): Promise<string> {
    if (!this._ocrModel) {
      throw new Error('No OCR model set. Install a vision-capable model (e.g. ollama pull llama3.2-vision).');
    }

    // Preprocess: greyscale + contrast normalisation + noise removal
    const preprocessedPath = await preprocessImageForOcr(imagePath);
    let imageBuffer: Buffer;
    try {
      imageBuffer = fs.readFileSync(preprocessedPath);
    } finally {
      cleanupTempImage(preprocessedPath);
    }
    const base64Image = imageBuffer.toString('base64');

    const prompt = extraRules.length > 0
      ? `${OCR_PROMPT}\nAdditional rules:\n${extraRules.map(r => `- ${r}`).join('\n')}\n`
      : OCR_PROMPT;

    const requestBody = {
      model: this._ocrModel,
      prompt,
      images: [base64Image],
      stream: false,
      options: { temperature: 0 },
    };

    if (this.debug) {
      this.logger.debug('=== Ollama OCR REQUEST ===');
      this.logger.debug(`Model  : ${requestBody.model}`);
      this.logger.debug(`Image  : ${imagePath} → preprocessed (${(imageBuffer.length / 1024).toFixed(1)} KB)`);
      this.logger.debug(`Prompt :\n${prompt}`);
    } else {
      this.logger.log(`OCR request → model=${this._ocrModel} image=${imagePath} preprocessed=(${(imageBuffer.length / 1024).toFixed(1)} KB)`);
      this.logger.log(`OCR prompt : ${prompt.slice(0, 120)}${prompt.length > 120 ? '…' : ''}`);
    }

    const startMs = Date.now();
    const res = await ollamaFetch(`${OLLAMA_BASE}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });

    const elapsedMs = Date.now() - startMs;

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Ollama OCR request failed (${res.status}): ${text}`);
    }

    const body = await res.json() as OllamaGenerateResponse;
    this.logResponse('OCR', body, elapsedMs, res.status);
    return this.extractContent(body.response);
  }

  /**
   * Stage 2 of two-stage parsing: takes raw OCR text and extracts structured receipt JSON
   * using the extraction model (no vision needed — any capable text LLM works).
   */
  async extractReceiptFromText(ocrText: string, extraRules: string[] = []): Promise<ReceiptJson> {
    if (!this._extractionModel) {
      throw new Error('No extraction model set. Use "use-model JSON <model>" to configure one.');
    }

    const prompt = extraRules.length > 0
      ? `${PARSE_FROM_TEXT_PROMPT}${ocrText}\n\nAdditional rules:\n${extraRules.map(r => `- ${r}`).join('\n')}\n`
      : `${PARSE_FROM_TEXT_PROMPT}${ocrText}`;

    const requestBody = {
      model: this._extractionModel,
      prompt,
      stream: false,
      format: 'json',
      options: { temperature: 0 },
    };

    if (this.debug) {
      this.logger.debug('=== Ollama EXTRACT-FROM-TEXT REQUEST ===');
      this.logger.debug(`Model  : ${requestBody.model}`);
      this.logger.debug(`OCR text length: ${ocrText.length} chars`);
      this.logger.debug(`Prompt :\n${prompt}`);
    } else {
      this.logger.log(`Extraction request → model=${this._extractionModel} ocr-text=${ocrText.length} chars`);
      this.logger.log(`Extraction prompt : ${prompt.slice(0, 120)}${prompt.length > 120 ? '…' : ''}`);
    }

    const startMs = Date.now();
    const res = await ollamaFetch(`${OLLAMA_BASE}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });

    const elapsedMs = Date.now() - startMs;

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Ollama extraction request failed (${res.status}): ${text}`);
    }

    const body = await res.json() as OllamaGenerateResponse;
    this.logResponse('EXTRACT-FROM-TEXT', body, elapsedMs, res.status);

    const raw = this.extractContent(body.response);

    if (!raw) {
      throw new Error(
        `Extraction model "${body.model}" returned an empty response. ` +
        `If using a thinking model (e.g. qwen3), try a different model for JSON extraction.`,
      );
    }

    try {
      return JSON.parse(raw) as ReceiptJson;
    } catch {
      const stripped = raw.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
      if (!stripped) throw new Error('Extraction model returned no parseable JSON content.');
      return JSON.parse(stripped) as ReceiptJson;
    }
  }

  /**
   * Two-stage parse: OCR model reads the image, extraction model converts text to JSON.
   * Both requests go to separate models and can run concurrently with other in-flight requests.
   */
  async parseReceiptFromImage(
    imagePath: string,
    ocrRules: string[] = [],
    extractionRules: string[] = [],
  ): Promise<ReceiptJson> {
    if (!this._ocrModel) {
      throw new Error('No OCR model set. Install a vision-capable model (e.g. ollama pull llama3.2-vision).');
    }
    if (!this._extractionModel) {
      throw new Error('No extraction model set. Use "use-model JSON <model>" to configure one.');
    }

    // Stage 1: image → raw text (uses ocrModel)
    const ocrText = await this.extractTextFromImage(imagePath, ocrRules);

    if (!ocrText) {
      throw new Error(
        `OCR model "${this._ocrModel}" returned empty text. ` +
        `Ensure it is a vision-capable model (e.g. llama3.2-vision, glm-ocr).`,
      );
    }

    // Stage 2: raw text → structured JSON (uses extractionModel)
    return this.extractReceiptFromText(ocrText, extractionRules);
  }

  /**
   * Extracts usable text from a model response, stripping <think>…</think> blocks
   * produced by reasoning/thinking models (e.g. qwen3, deepseek-r1).
   */
  private extractContent(response: string): string {
    return response.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  }

  private logResponse(tag: string, body: OllamaGenerateResponse, elapsedMs: number, status: number): void {
    if (this.debug) {
      this.logger.debug(`=== Ollama ${tag} RESPONSE ===`);
      this.logger.debug(`HTTP status       : ${status}`);
      this.logger.debug(`Round-trip (wall) : ${elapsedMs} ms`);
      this.logger.debug(`Model             : ${body.model}`);
      this.logger.debug(`Done              : ${body.done}`);
      if (body.total_duration    != null) this.logger.debug(`total_duration    : ${(body.total_duration    / 1e6).toFixed(1)} ms`);
      if (body.load_duration     != null) this.logger.debug(`load_duration     : ${(body.load_duration     / 1e6).toFixed(1)} ms`);
      if (body.prompt_eval_count != null) this.logger.debug(`prompt_eval_count : ${body.prompt_eval_count} tokens`);
      if (body.prompt_eval_duration != null) this.logger.debug(`prompt_eval_dur   : ${(body.prompt_eval_duration / 1e6).toFixed(1)} ms`);
      if (body.eval_count        != null) {
        const tps = body.eval_duration != null
          ? (body.eval_count / (body.eval_duration / 1e9)).toFixed(1)
          : 'n/a';
        this.logger.debug(`eval_count        : ${body.eval_count} tokens  (${tps} tokens/s)`);
        if (body.eval_duration != null)
          this.logger.debug(`eval_duration     : ${(body.eval_duration / 1e6).toFixed(1)} ms`);
      }
      this.logger.debug(`Raw response (${body.response.length} chars):\n${body.response}`);
    } else {
      this.logger.log(
        `Ollama ${tag}: ${elapsedMs} ms | model=${body.model}` +
        (body.eval_count != null ? ` | tokens=${body.eval_count}` : '')
      );
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
