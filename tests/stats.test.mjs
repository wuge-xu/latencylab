import test from "node:test";
import assert from "node:assert/strict";
import {
  BENCHMARK_SUITES,
  percentile,
  summarizeRun,
  computeParetoFrontier,
  compareRuns,
  exportBenchmarkMarkdown,
} from "../docs/stats.mjs";

test("percentile interpolates accurately on sorted and unsorted arrays", () => {
  assert.equal(percentile([100, 200, 300, 400, 500], 50), 300);
  assert.equal(percentile([500, 100, 400, 200, 300], 0), 100);
  assert.equal(percentile([500, 100, 400, 200, 300], 100), 500);
  assert.equal(percentile([], 95), 0);
});

test("Pareto frontier excludes low-pass-rate runs and dominated high-cost runs", () => {
  const summaries = BENCHMARK_SUITES.json_extractor.runs.map(summarizeRun);
  const pareto = computeParetoFrontier(summaries, 90);
  // r_ultra_cheap has 66.7% pass rate -> excluded; r_fast_small dominates r_cot_heavy & r_frontier_pro
  assert.ok(pareto.has("r_fast_small"), "Expected r_fast_small on Pareto frontier");
  assert.ok(!pareto.has("r_ultra_cheap"), "Expected low-accuracy run excluded from Pareto frontier");
  assert.ok(!pareto.has("r_frontier_pro"), "Expected strictly dominated high-cost run excluded");
});

test("compareRuns flags REGRESSION when p95 or cost exceeds CI thresholds", () => {
  const summaries = BENCHMARK_SUITES.json_extractor.runs.map(summarizeRun);
  const base = summaries.find((s) => s.id === "r_fast_small");
  const heavy = summaries.find((s) => s.id === "r_cot_heavy");
  const diff = compareRuns(base, heavy);
  assert.equal(diff.verdict, "REGRESSION");
  assert.ok(diff.p95DeltaPct > 50);
  assert.ok(diff.reasons.length >= 2);
});

test("exportBenchmarkMarkdown produces valid GitHub table and gate summary", () => {
  const summaries = BENCHMARK_SUITES.rag_support.runs.map(summarizeRun);
  const pareto = computeParetoFrontier(summaries, 90);
  const diff = compareRuns(summaries[0], summaries[1]);
  const md = exportBenchmarkMarkdown(BENCHMARK_SUITES.rag_support.title, summaries, pareto, diff);
  assert.ok(md.includes("| Run | Model | p50 (ms) |"));
  assert.ok(md.includes("CI Regression Gate Verdict"));
  assert.ok(md.includes("★"));
});
