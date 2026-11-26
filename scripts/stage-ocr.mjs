import { cp, mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const pdfjs = dirname(require.resolve("pdfjs-dist/package.json"));
const tesseract = dirname(require.resolve("tesseract.js/package.json"));
const core = dirname(
  createRequire(join(tesseract, "package.json")).resolve(
    "tesseract.js-core/package.json",
  ),
);
const english = dirname(require.resolve("@tesseract.js-data/eng/package.json"));
const target = new URL("../public/ocr/", import.meta.url);
const lock = JSON.parse(
  await readFile(new URL("../package-lock.json", import.meta.url), "utf8"),
);
const repo = new URL("../", import.meta.url);

for (const [folder, name] of [
  [pdfjs, "pdfjs-dist"],
  [tesseract, "tesseract.js"],
  [core, "tesseract.js-core"],
  [english, "@tesseract.js-data/eng"],
]) {
  const pkg = JSON.parse(await readFile(join(folder, "package.json"), "utf8"));
  const allowed = Object.entries(lock.packages).some(
    ([path, metadata]) =>
      (path === `node_modules/${name}` ||
        path.endsWith(`/node_modules/${name}`)) &&
      metadata.version === pkg.version,
  );
  if (!allowed)
    throw new Error(
      `OCR asset version is missing from the lockfile: ${name} ${pkg.version} (${repo.pathname})`,
    );
}

await mkdir(new URL("tesseract/", target), { recursive: true });
const files = [
  [join(pdfjs, "build/pdf.worker.min.mjs"), "pdf.worker.min.mjs"],
  ...["cmaps", "standard_fonts", "wasm"].map((directory) => [
    join(pdfjs, directory),
    directory,
  ]),
  [join(pdfjs, "LICENSE"), "pdfjs-LICENSE"],
  [join(tesseract, "dist/worker.min.js"), "tesseract/worker.min.js"],
  [join(tesseract, "LICENSE.md"), "tesseract/tesseract-LICENSE"],
  [join(core, "LICENSE"), "tesseract/core-LICENSE"],
  [
    join(english, "4.0.0_best_int/eng.traineddata.gz"),
    "tesseract/eng.traineddata.gz",
  ],
  ...["tesseract-core-lstm", "tesseract-core-simd-lstm"].flatMap((variant) =>
    [".wasm.js", ".wasm"].map((suffix) => [
      join(core, variant + suffix),
      "tesseract/" + variant + suffix,
    ]),
  ),
];
await Promise.all(
  files.map(([source, destination]) =>
    cp(source, new URL(destination, target), { recursive: true }),
  ),
);
