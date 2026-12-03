/**
 * LatencyLab — Core Statistical, Pareto Frontier & Regression Gate Engine.
 * Zero-dependency ES module shared between Node.js tests and GitHub Pages UI.
 */

export function percentile(values, p) {
  if (!Array.isArray(values) || values.length === 0) return 0;
  const sorted = [...values].map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const clamped = Math.max(0, Math.min(100, p));
  const idx = (clamped / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] + (sorted[hi] - sorted[lo]) * frac;
}

export function summarizeRun(run) {
  const samples = Array.isArray(run.samples) ? run.samples : [];
  const totals = samples.map((s) => Number(s.totalMs));
  const ttfts = samples.map((s) => Number(s.ttftMs));
  const costs = samples.map((s) => Number(s.costUsd));
  const tokens = samples.map((s) => Number(s.outputTokens || 0));
  const validCount = samples.filter((s) => s.schemaValid !== false).length;

  const p50Ms = Math.round(percentile(totals, 50));
  const p95Ms = Math.round(percentile(totals, 95));
  const p99Ms = Math.round(percentile(totals, 99));
  const meanTtftMs = samples.length ? Math.round(ttfts.reduce((a, b) => a + b, 0) / samples.length) : 0;
  const meanTotalMs = samples.length ? Math.round(totals.reduce((a, b) => a + b, 0) / samples.length) : 0;
  const costPer1kUsd = samples.length
    ? Number(((costs.reduce((a, b) => a + b, 0) / samples.length) * 1000).toFixed(4))
    : 0;
  const totalSec = totals.reduce((a, b) => a + b, 0) / 1000;
  const totalTok = tokens.reduce((a, b) => a + b, 0);
  const tokensPerSec = totalSec > 0 ? Number((totalTok / totalSec).toFixed(1)) : 0;
  const schemaPassRate = samples.length ? Number(((validCount / samples.length) * 100).toFixed(1)) : 0;

  return {
    id: run.id,
    name: run.name,
    model: run.model,
    sampleCount: samples.length,
    meanTtftMs,
    meanTotalMs,
    p50Ms,
    p95Ms,
    p99Ms,
    costPer1kUsd,
    tokensPerSec,
    schemaPassRate,
  };
}

/**
 * Computes Pareto-optimal runs minimizing both p95Ms and costPer1kUsd
 * while requiring schemaPassRate >= minPassRate.
 */
export function computeParetoFrontier(summaries, minPassRate = 90) {
  const eligible = summaries.filter((s) => s.schemaPassRate >= minPassRate);
  const frontierIds = new Set();

  for (const cand of eligible) {
    let dominated = false;
    for (const other of eligible) {
      if (other.id === cand.id) continue;
      const betterOrEqLatency = other.p95Ms <= cand.p95Ms;
      const betterOrEqCost = other.costPer1kUsd <= cand.costPer1kUsd;
      const strictlyBetter = other.p95Ms < cand.p95Ms || other.costPer1kUsd < cand.costPer1kUsd;
      if (betterOrEqLatency && betterOrEqCost && strictlyBetter) {
        dominated = true;
        break;
      }
    }
    if (!dominated) {
      frontierIds.add(cand.id);
    }
  }
  return frontierIds;
}

/**
 * Compares candidate vs baseline with explicit CI regression thresholds.
 */
export function compareRuns(baseline, candidate, thresholds = { maxP95IncreasePct: 15, maxCostIncreasePct: 20, minPassRate: 95 }) {
  const p95DeltaPct = baseline.p95Ms > 0 ? Number((((candidate.p95Ms - baseline.p95Ms) / baseline.p95Ms) * 100).toFixed(1)) : 0;
  const costDeltaPct = baseline.costPer1kUsd > 0 ? Number((((candidate.costPer1kUsd - baseline.costPer1kUsd) / baseline.costPer1kUsd) * 100).toFixed(1)) : 0;
  const passDeltaPts = Number((candidate.schemaPassRate - baseline.schemaPassRate).toFixed(1));

  const reasons = [];
  if (p95DeltaPct > thresholds.maxP95IncreasePct) {
    reasons.push(`p95 latency regressed by +${p95DeltaPct}% (limit +${thresholds.maxP95IncreasePct}%)`);
  }
  if (costDeltaPct > thresholds.maxCostIncreasePct) {
    reasons.push(`cost/1k regressed by +${costDeltaPct}% (limit +${thresholds.maxCostIncreasePct}%)`);
  }
  if (candidate.schemaPassRate < thresholds.minPassRate) {
    reasons.push(`schema pass rate ${candidate.schemaPassRate}% below ${thresholds.minPassRate}% floor`);
  }

  let verdict = "PASS";
  if (reasons.length > 0) {
    verdict = "REGRESSION";
  } else if (p95DeltaPct > 5 || costDeltaPct > 8) {
    verdict = "WARN";
  }

  return {
    baselineId: baseline.id,
    candidateId: candidate.id,
    p95DeltaPct,
    costDeltaPct,
    passDeltaPts,
    verdict,
    reasons,
  };
}

export function exportBenchmarkMarkdown(suiteTitle, summaries, paretoIds, diff) {
  const lines = [
    `# LatencyLab Benchmark Report — ${suiteTitle}`,
    "",
    "| Run | Model | p50 (ms) | p95 (ms) | TTFT (ms) | Cost / 1k ($) | Tok/s | Schema % | Pareto |",
    "|---|---|---:|---:|---:|---:|---:|---:|:---:|",
  ];
  for (const s of summaries) {
    lines.push(
      `| ${s.name} | \`${s.model}\` | ${s.p50Ms} | ${s.p95Ms} | ${s.meanTtftMs} | $${s.costPer1kUsd.toFixed(3)} | ${s.tokensPerSec} | ${s.schemaPassRate}% | ${paretoIds.has(s.id) ? "★" : "—"} |`
    );
  }
  if (diff) {
    lines.push("");
    lines.push(`## CI Regression Gate Verdict: **${diff.verdict}**`);
    lines.push(`- p95 Latency Delta: ${diff.p95DeltaPct >= 0 ? "+" : ""}${diff.p95DeltaPct}%`);
    lines.push(`- Cost / 1k Delta: ${diff.costDeltaPct >= 0 ? "+" : ""}${diff.costDeltaPct}%`);
    lines.push(`- Schema Pass Delta: ${diff.passDeltaPts >= 0 ? "+" : ""}${diff.passDeltaPts} pts`);
    if (diff.reasons.length) {
      for (const r of diff.reasons) lines.push(`- Blocker: ${r}`);
    }
  }
  return lines.join("\n");
}

export const BENCHMARK_SUITES = {
  json_extractor: {
    title: "Structured JSON Extraction (Invoice & Contract Fields)",
    runs: [
      {
        id: "r_fast_small",
        name: "Prompt v1 (Zero-Shot)",
        model: "deepseek-chat",
        samples: [
          { ttftMs: 210, totalMs: 740, outputTokens: 145, costUsd: 0.00042, schemaValid: true },
          { ttftMs: 230, totalMs: 810, outputTokens: 150, costUsd: 0.00044, schemaValid: true },
          { ttftMs: 195, totalMs: 690, outputTokens: 138, costUsd: 0.00040, schemaValid: true },
          { ttftMs: 260, totalMs: 920, outputTokens: 162, costUsd: 0.00048, schemaValid: true },
          { ttftMs: 215, totalMs: 780, outputTokens: 149, costUsd: 0.00043, schemaValid: true },
          { ttftMs: 245, totalMs: 860, outputTokens: 154, costUsd: 0.00045, schemaValid: true },
        ],
      },
      {
        id: "r_cot_heavy",
        name: "Prompt v2 (Verbose CoT)",
        model: "gpt-4.1-mini",
        samples: [
          { ttftMs: 320, totalMs: 1580, outputTokens: 410, costUsd: 0.0019, schemaValid: true },
          { ttftMs: 350, totalMs: 1740, outputTokens: 440, costUsd: 0.0021, schemaValid: true },
          { ttftMs: 310, totalMs: 1490, outputTokens: 390, costUsd: 0.0018, schemaValid: true },
          { ttftMs: 410, totalMs: 2110, outputTokens: 485, costUsd: 0.0024, schemaValid: true },
          { ttftMs: 340, totalMs: 1660, outputTokens: 425, costUsd: 0.0020, schemaValid: true },
          { ttftMs: 365, totalMs: 1820, outputTokens: 455, costUsd: 0.0022, schemaValid: true },
        ],
      },
      {
        id: "r_frontier_pro",
        name: "Frontier Reasoning",
        model: "claude-sonnet-4.5",
        samples: [
          { ttftMs: 480, totalMs: 2290, outputTokens: 320, costUsd: 0.0068, schemaValid: true },
          { ttftMs: 520, totalMs: 2480, outputTokens: 340, costUsd: 0.0072, schemaValid: true },
          { ttftMs: 460, totalMs: 2150, outputTokens: 310, costUsd: 0.0065, schemaValid: true },
          { ttftMs: 590, totalMs: 2890, outputTokens: 365, costUsd: 0.0079, schemaValid: true },
          { ttftMs: 505, totalMs: 2380, outputTokens: 332, costUsd: 0.0070, schemaValid: true },
          { ttftMs: 530, totalMs: 2560, outputTokens: 350, costUsd: 0.0074, schemaValid: true },
        ],
      },
      {
        id: "r_ultra_cheap",
        name: "Tiny Local 3B",
        model: "llama-3.2-3b",
        samples: [
          { ttftMs: 95, totalMs: 380, outputTokens: 130, costUsd: 0.00011, schemaValid: true },
          { ttftMs: 110, totalMs: 420, outputTokens: 140, costUsd: 0.00012, schemaValid: false },
          { ttftMs: 102, totalMs: 405, outputTokens: 132, costUsd: 0.00011, schemaValid: true },
          { ttftMs: 130, totalMs: 490, outputTokens: 155, costUsd: 0.00013, schemaValid: false },
          { ttftMs: 98, totalMs: 390, outputTokens: 128, costUsd: 0.00010, schemaValid: true },
          { ttftMs: 115, totalMs: 445, outputTokens: 142, costUsd: 0.00012, schemaValid: true },
        ],
      },
    ],
  },
  rag_support: {
    title: "Customer Support RAG Answering (With Citation Check)",
    runs: [
      {
        id: "rag_base",
        name: "Baseline Hybrid RAG",
        model: "gemini-2.5-flash",
        samples: [
          { ttftMs: 190, totalMs: 650, outputTokens: 190, costUsd: 0.00055, schemaValid: true },
          { ttftMs: 205, totalMs: 710, outputTokens: 205, costUsd: 0.00059, schemaValid: true },
          { ttftMs: 180, totalMs: 610, outputTokens: 185, costUsd: 0.00052, schemaValid: true },
          { ttftMs: 240, totalMs: 820, outputTokens: 225, costUsd: 0.00064, schemaValid: true },
          { ttftMs: 198, totalMs: 685, outputTokens: 195, costUsd: 0.00057, schemaValid: true },
        ],
      },
      {
        id: "rag_rerank",
        name: "Cross-Encoder + Rerank",
        model: "deepseek-chat",
        samples: [
          { ttftMs: 310, totalMs: 890, outputTokens: 210, costUsd: 0.00048, schemaValid: true },
          { ttftMs: 335, totalMs: 960, outputTokens: 220, costUsd: 0.00051, schemaValid: true },
          { ttftMs: 295, totalMs: 840, outputTokens: 198, costUsd: 0.00046, schemaValid: true },
          { ttftMs: 380, totalMs: 1090, outputTokens: 235, costUsd: 0.00054, schemaValid: true },
          { ttftMs: 320, totalMs: 915, outputTokens: 214, costUsd: 0.00049, schemaValid: true },
        ],
      },
      {
        id: "rag_heavy",
        name: "Full-Context Stuffing",
        model: "gpt-4.1",
        samples: [
          { ttftMs: 640, totalMs: 2420, outputTokens: 260, costUsd: 0.0094, schemaValid: true },
          { ttftMs: 710, totalMs: 2710, outputTokens: 280, costUsd: 0.0102, schemaValid: true },
          { ttftMs: 620, totalMs: 2310, outputTokens: 255, costUsd: 0.0091, schemaValid: true },
          { ttftMs: 810, totalMs: 3120, outputTokens: 295, costUsd: 0.0115, schemaValid: true },
          { ttftMs: 675, totalMs: 2560, outputTokens: 270, costUsd: 0.0098, schemaValid: true },
        ],
      },
    ],
  },
};
