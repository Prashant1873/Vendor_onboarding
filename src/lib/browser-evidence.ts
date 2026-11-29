"use client";

import type { Worker } from "tesseract.js";
import { browserTiming } from "./run-events";
import {
  maxFileBytes,
  maxPages,
  maxPageText,
  type PageTranscript,
} from "./intake-model";

const maxDimension = 2000;
export type ReadingProgress = (page: number, stage: "reading" | "ocr" | "readable" | "unreadable") => void;

type ReadingStage = "file-read" | "pdf-load" | "pdf-probe" | "pdf-raster" | "image-decode" | "ocr-worker" | "ocr-recognize";

async function measureReading<T>(stage: ReadingStage, work: () => Promise<T>, started = performance.now()) {
  if (performance.getEntriesByName("ps2:capture", "mark").length === 0) return work();
  let result = "failed";
  try {
    const value = await work();
    result = "ok";
    return value;
  } finally {
    performance.measure(`ps2:${stage}`, { start: started, detail: result });
  }
}

const usable = (text: string) =>
  (text.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 12;

function canvasFor(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(width));
  canvas.height = Math.max(1, Math.floor(height));
  const context = canvas.getContext("2d");
  if (!context) throw Error("Image reading is unavailable in this browser.");
  return { canvas, context };
}

function interruptible<T>(operation: Promise<T>, signal: AbortSignal) {
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    void operation
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", abort));
  });
}

async function loadBrowserPdf(file: Blob, signal: AbortSignal) {
  const [pdfjs, bytes] = await Promise.all([import("pdfjs-dist"), file.arrayBuffer()]);
  signal.throwIfAborted();
  pdfjs.GlobalWorkerOptions.workerSrc = "/ocr/pdf.worker.min.mjs";
  return pdfjs.getDocument({
    data: new Uint8Array(bytes),
    cMapUrl: "/ocr/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/ocr/standard_fonts/",
    wasmUrl: "/ocr/wasm/",
    enableHWA: false,
    maxImageSize: 16_000_000,
  });
}

export async function renderEvidencePage(file: Blob, number: number, signal: AbortSignal) {
  const loading = await loadBrowserPdf(file, signal);
  try {
    const pdf = await interruptible(loading.promise, signal);
    const page = await interruptible(pdf.getPage(number), signal);
    const natural = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({
      scale: Math.min(2, 1600 / Math.max(natural.width, natural.height)),
    });
    const { canvas, context } = canvasFor(viewport.width, viewport.height);
    const render = page.render({ canvas, canvasContext: context, viewport });
    try {
      await interruptible(render.promise, signal);
      return await interruptible(new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((image) => {
          if (image) resolve(image);
          else reject(Error("The PDF page could not be rendered."));
        });
      }), signal);
    } finally {
      render.cancel();
      page.cleanup();
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    await loading.destroy();
  }
}

export function createEvidenceReader() {
  let worker: Promise<Worker> | undefined;

  async function close() {
    const previous = worker;
    worker = undefined;
    if (previous)
      await previous
        .then((active) => active.terminate())
        .catch(() => undefined);
  }

  async function ocr(
    canvas: HTMLCanvasElement,
    page: number,
    signal: AbortSignal,
  ): Promise<PageTranscript> {
    const startedAt = Date.now();
    const started = performance.now();
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(45_000)]);
    try {
      worker ??= measureReading("ocr-worker", async () => {
        const { createWorker } = await import("tesseract.js");
        return createWorker("eng", 1, {
          workerPath: "/ocr/tesseract/worker.min.js",
          corePath: "/ocr/tesseract",
          langPath: "/ocr/tesseract",
          workerBlobURL: false,
          cacheMethod: "none",
        });
      });
      const active = await interruptible(worker, deadline);
      const result = await measureReading("ocr-recognize", () =>
        interruptible(active.recognize(canvas), deadline),
      );
      const text = result.data.text.trim().slice(0, maxPageText);
      return {
        page,
        text,
        readable: usable(text) && result.data.confidence >= 35,
        method: "browser-ocr",
        timing: browserTiming(startedAt, started),
      };
    } catch {
      void close();
      signal.throwIfAborted();
      return { page, text: "", readable: false, method: "browser-ocr", timing: browserTiming(startedAt, started) };
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  async function readFile(
    file: File,
    signal: AbortSignal,
    progress: ReadingProgress,
  ) {
    signal.throwIfAborted();
    function completed(transcript: PageTranscript) {
      progress(transcript.page, transcript.readable ? "readable" : "unreadable");
      return transcript;
    }
    if (file.size > maxFileBytes) throw Error("Choose a file up to 10 MiB.");
    if (file.type !== "application/pdf") {
      progress(1, "ocr");
      const image = await measureReading("image-decode", () => createImageBitmap(file));
      try {
        signal.throwIfAborted();
        const scale = Math.min(
          1,
          maxDimension / Math.max(image.width, image.height),
        );
        const { canvas, context } = canvasFor(
          image.width * scale,
          image.height * scale,
        );
        context.fillStyle = "white";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return [completed(await ocr(canvas, 1, signal))];
      } finally {
        image.close();
      }
    }

    const loadStarted = performance.now();
    const loading = await loadBrowserPdf(file, signal);
    const pages: PageTranscript[] = [];
    try {
      const pdf = await measureReading("pdf-load", () => interruptible(loading.promise, signal), loadStarted);
      if (pdf.numPages > maxPages)
        throw Error(`Choose a PDF with up to ${maxPages} pages.`);
      for (let number = 1; number <= pdf.numPages; number++) {
        progress(number, "reading");
        const startedAt = Date.now();
        const started = performance.now();
        const page = await interruptible(pdf.getPage(number), signal);
        try {
          const content = await measureReading("pdf-probe", () =>
            interruptible(page.getTextContent(), signal),
          );
          const text = content.items
            .map((item) =>
              "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
            )
            .join("")
            .trim()
            .slice(0, maxPageText);
          const pdfTiming = browserTiming(startedAt, started);
          if (usable(text)) {
            pages.push(completed({
              page: number,
              text,
              readable: true,
              method: "pdf-text",
              timing: pdfTiming,
            }));
            continue;
          }
          progress(number, "ocr");
          const dimensions = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({
            scale: Math.min(
              2.5,
              maxDimension / Math.max(dimensions.width, dimensions.height),
            ),
          });
          const { canvas, context } = canvasFor(
            viewport.width,
            viewport.height,
          );
          const render = page.render({
            canvas,
            canvasContext: context,
            viewport,
          });
          try {
            await measureReading("pdf-raster", () => interruptible(render.promise, signal));
            pages.push(completed({ ...await ocr(canvas, number, signal), pdfProbeTiming: pdfTiming }));
          } catch {
            render.cancel();
            signal.throwIfAborted();
            pages.push(completed({
              page: number,
              text,
              readable: false,
              method: "pdf-text",
              timing: pdfTiming,
            }));
          }
        } finally {
          page.cleanup();
        }
      }
      return pages;
    } finally {
      await loading.destroy();
    }
  }

  function read(file: File, signal: AbortSignal, progress: ReadingProgress) {
    return measureReading("file-read", () => readFile(file, signal, progress));
  }

  return { read, close };
}
