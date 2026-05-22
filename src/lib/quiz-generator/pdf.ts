import { createRequire } from "module";
import { pathToFileURL } from "url";

const MAX_PDF_TEXT_LENGTH = 2000;

type PdfParseResult = {
  text: string;
};

type PdfParseFn = (data: Buffer) => Promise<PdfParseResult>;

function getPdfParse(): PdfParseFn {
  const require = createRequire(import.meta.url);

  // Turbopack can struggle resolving some packages via ESM import in route handlers.
  // Using require() avoids the static module graph issue.
  // Some builds of pdf-parse export a function, others expose a PDFParse class.
  const loadModule = () => {
    return require("pdf-parse");
  };

  const mod = loadModule();
  const candidate = (mod?.default ?? mod) as unknown;

  if (typeof candidate === "function") {
    return candidate as PdfParseFn;
  }

  const PDFParseCtor = (mod?.PDFParse ?? (candidate as any)?.PDFParse) as unknown;
  if (typeof PDFParseCtor === "function") {
    return async (data: Buffer) => {
      const parser = new (PDFParseCtor as any)({ data } as any);
      try {
        const result = await parser.getText();
        return { text: String(result?.text ?? "") };
      } finally {
        if (typeof parser.destroy === "function") {
          await parser.destroy();
        }
      }
    };
  }

  throw new Error("Unable to load pdf-parse module.");
}

function ensurePdfJsWorkerConfigured() {
  try {
    // Webpack statically analyzes all require/require.resolve calls.
    // Using eval("require") bypasses static analysis, preventing build warnings/errors,
    // while resolving dependencies correctly at runtime in the Node server environment.
    const req = eval("require");
    
    let workerPath = "";
    try {
      workerPath = req.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs");
    } catch {
      workerPath = req.resolve("pdfjs-dist/build/pdf.worker.js");
    }

    let pdfjs;
    try {
      pdfjs = req("pdfjs-dist/legacy/build/pdf.mjs");
    } catch {
      pdfjs = req("pdfjs-dist/build/pdf.js");
    }

    if (pdfjs?.GlobalWorkerOptions) {
      pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).toString();
    }
  } catch {
    // If this fails, pdfjs will try its default worker resolution (may still fail).
  }
}

export async function extractPdfText(fileBuffer: Buffer): Promise<string> {
  // Next.js (Turbopack) can fail to bundle/locate the pdfjs worker on the server.
  // Disabling the worker avoids "Setting up fake worker failed" at runtime.
  ensurePdfJsWorkerConfigured();
  const pdfParse = getPdfParse();
  const pdf = await pdfParse(fileBuffer);
  return normalizePdfText(pdf.text);
}

export function normalizePdfText(text: string): string {
  const rawLines = text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  // Drop lines that repeat frequently (common headers/footers/page numbers)
  const freq = new Map<string, number>();
  for (const line of rawLines) {
    freq.set(line, (freq.get(line) ?? 0) + 1);
  }

  const repeatedThreshold = Math.max(3, Math.floor(rawLines.length * 0.08));
  const cleaned = rawLines
    .filter((line) => {
      const count = freq.get(line) ?? 0;
      if (count >= repeatedThreshold) return false;
      // Remove page-number-only lines
      if (/^\d{1,4}$/.test(line)) return false;
      return true;
    });

  const merged = cleaned.join(" ").replace(/\s+/g, " ").trim();
  return merged.slice(0, MAX_PDF_TEXT_LENGTH);
}

export function getPdfTextLimit(): number {
  return MAX_PDF_TEXT_LENGTH;
}
