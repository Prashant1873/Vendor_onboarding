import { readFile } from "node:fs/promises";

const paths = process.argv.slice(2);
if (!paths.length) throw Error("Provide one or more release-timings.json paths.");
const groups = new Map();
const finite = (value) => typeof value === "number" && Number.isFinite(value);
const stats = (observations) => {
  const ordered = [...observations].sort((a, b) => a - b);
  if (!ordered.length) return { n: 0 };
  const percentile = (p) => ordered[Math.ceil(ordered.length * p) - 1];
  return { n: ordered.length, p50: percentile(0.5), p95: percentile(0.95), max: ordered.at(-1) };
};

for (const path of paths) {
  const samples = JSON.parse(await readFile(path, "utf8"));
  if (!Array.isArray(samples) || !samples.length) throw Error(`Expected timing samples in ${path}.`);
  for (const sample of samples) {
    const { revision, scenario, category, caseKey, runKey, revisionKey, outcome, fixtureVersion, attempts, stages, browserStages } = sample;
    if (![revision, scenario, category, caseKey, runKey, revisionKey, outcome, fixtureVersion, sample.publicationClock].every((value) => typeof value === "string" && value) ||
        ![sample.acknowledgementMs, sample.decisionMs, sample.publicationToProcurementMs].every(finite) ||
        sample.acknowledgementMs < 0 || sample.decisionMs < 0 || !Array.isArray(attempts) || !Array.isArray(stages) || !Array.isArray(browserStages))
      throw Error(`Invalid sample in ${path}.`);
    const groupKey = JSON.stringify([revision, scenario, category, fixtureVersion]);
    if (!groups.has(groupKey)) groups.set(groupKey, []);
    groups.get(groupKey).push(sample);
  }
}

function summarizeSeries(items, labelKey, durationKey) {
  const series = new Map();
  for (const item of items) {
    if (typeof item[labelKey] !== "string" || (item[durationKey] !== undefined && (!finite(item[durationKey]) || item[durationKey] < 0)))
      throw Error("Invalid timing series.");
    if (!series.has(item[labelKey])) series.set(item[labelKey], []);
    series.get(item[labelKey]).push(item);
  }
  return Object.fromEntries([...series].map(([label, entries]) => [label, {
    ...stats(entries.flatMap((entry) => entry[durationKey] === undefined ? [] : [entry[durationKey]])),
    outcomes: counts(entries.map(({ state, outcome }) => state ?? outcome ?? "observed")),
    unknownUsage: entries.filter(({ usage }) => usage?.unknown === true).length,
    unmeasured: entries.filter((entry) => entry[durationKey] === undefined).length,
  }]));
}

function counts(values) {
  const counter = new Map();
  for (const value of values) counter.set(value, (counter.get(value) ?? 0) + 1);
  return Object.fromEntries(counter);
}

const report = [...groups].map(([groupKey, samples]) => {
  const [revision, scenario, category, fixtureVersion] = JSON.parse(groupKey);
  if (new Set(samples.map(({ runKey }) => runKey)).size !== samples.length) throw Error("Duplicate run timing sample.");
  return { revision, scenario, category, fixtureVersion, outcomes: counts(samples.map(({ outcome }) => outcome)),
    acknowledgementMs: stats(samples.map((s) => s.acknowledgementMs)),
    decisionMs: stats(samples.map((s) => s.decisionMs)),
    publicationToProcurementMs: { ...stats(samples.map((s) => s.publicationToProcurementMs)), clock: counts(samples.map((s) => s.publicationClock)) },
    browser: summarizeSeries(samples.flatMap(({ browserStages }) => browserStages), "label", "durationMs"),
    stages: summarizeSeries(samples.flatMap(({ stages }) => stages), "label", "durationMs"),
    providers: summarizeSeries(samples.flatMap(({ attempts }) => attempts), "provider", "providerDurationMs") };
});
console.log(JSON.stringify(report, null, 2));
