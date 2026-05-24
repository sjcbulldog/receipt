import { execFile } from 'child_process';
import { promisify } from 'util';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const execFileAsync = promisify(execFile);

/**
 * Preprocesses an image to improve OCR accuracy:
 *   1. Convert to greyscale
 *   2. Normalize contrast (stretch histogram to full dynamic range)
 *   3. Remove noise with a median filter
 *   4. Output as 24-bit Truecolor PNG (PNG24:) so Ollama/llama.cpp accepts it —
 *      greyscale-type or corrupt PNGs are rejected with "unknown format".
 *
 * Writes the result to a temporary PNG file and returns its path.
 * The caller is responsible for deleting the temp file when done.
 */
export async function preprocessImageForOcr(imagePath: string): Promise<string> {
  const magick = process.env.PDF_RENDERER ?? 'magick';
  const tmpPath = path.join(os.tmpdir(), `ocr-preproc-${crypto.randomUUID()}.png`);

  await execFileAsync(magick, [
    imagePath,
    '-colorspace', 'Gray',       // greyscale (improves contrast operations)
    '-normalize',                  // stretch histogram → full contrast range
    '-statistic', 'Median', '1',  // 3×3 median filter to suppress noise (-median is deprecated)
    '-colorspace', 'sRGB',        // back to sRGB colour space
    `PNG24:${tmpPath}`,            // force 24-bit Truecolor PNG — required by Ollama
  ]);

  return tmpPath;
}

/** Deletes a temp file produced by preprocessImageForOcr, ignoring missing-file errors. */
export function cleanupTempImage(tmpPath: string): void {
  try {
    fs.unlinkSync(tmpPath);
  } catch {
    // ignore
  }
}
