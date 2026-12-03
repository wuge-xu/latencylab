import {
  BENCHMARK_SUITES,
  summarizeRun,
  computeParetoFrontier,
  compareRuns,
  exportBenchmarkMarkdown,
} from "./stats.mjs";

let currentSuiteKey = "json_extractor";
let customRuns = [];

const selBaseline = document.getElementById("selBaseline");
const selCandidate = document.getElementById("selCandidate");
const verdictBox = document.getElementById("verdictBox");
const paretoSvg = document.getElementById("paretoSvg");
const waterfallBox = document.getElementById("waterfallBox");
const metricsBody = document.getElementById("metricsBody");
const statusMsg = document.getElementById("statusMsg");

function esc(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function getActiveRuns() {
  return [...BENCHMARK_SUITES[currentSuiteKey].runs, ...customRuns];
}

function populateSelectors(summaries) {
  const prevBase = selBaseline.value;
  const prevCand = selCandidate.value;
  selBaseline.innerHTML = summaries.map((s) => `<option value="${esc(s.id)}">${esc(s.name)} (${esc(s.model)})</option>`).join("");
  selCandidate.innerHTML = selBaseline.innerHTML;
  selBaseline.value = summaries.some((s) => s.id === prevBase) ? prevBase : summaries[0]?.id || "";
  selCandidate.value = summaries.some((s) => s.id === prevCand) ? prevCand : summaries[1]?.id || summaries[0]?.id || "";
}

function renderPareto(summaries, paretoIds) {
  const W = 560, H = 280, pad = 48;
  const maxLat = Math.max(...summaries.map((s) => s.p95Ms), 500) * 1.15;
  const maxCost = Math.max(...summaries.map((s) => s.costPer1kUsd), 0.5) * 1.15;

  const xOf = (lat) => pad + (lat / maxLat) * (W - pad * 1.5);
  const yOf = (cost) => H - pad - (cost / maxCost) * (H - pad * 1.6);

  const frontierPts = summaries
    .filter((s) => paretoIds.has(s.id))
    .sort((a, b) => a.p95Ms - b.p95Ms)
    .map((s) => `${xOf(s.p95Ms).toFixed(1)},${yOf(s.costPer1kUsd).toFixed(1)}`)
    .join(" ");

  let svg = `
    <line x1="${pad}" y1="${H - pad}" x2="${W - 20}" y2="${H - pad}" stroke="#334155" stroke-width="1.5"/>
    <line x1="${pad}" y1="20" x2="${pad}" y2="${H - pad}" stroke="#334155" stroke-width="1.5"/>
    <text x="${W / 2}" y="${H - 12}" fill="#94a3b8" font-size="11" text-anchor="middle">p95 Latency (ms)</text>
    <text x="14" y="${H / 2}" fill="#94a3b8" font-size="11" transform="rotate(-90 14 ${H / 2})" text-anchor="middle">Cost / 1k ($)</text>
  `;
  if (frontierPts) {
    svg += `<polyline points="${frontierPts}" fill="none" stroke="#22d3ee" stroke-width="2" stroke-dasharray="5,4"/>`;
  }
  for (const s of summaries) {
    const cx = xOf(s.p95Ms);
    const cy = yOf(s.costPer1kUsd);
    const isP = paretoIds.has(s.id);
    const fill = s.schemaPassRate < 90 ? "#fb7185" : isP ? "#22d3ee" : "#818cf8";
    svg += `
      <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${isP ? 7 : 5.5}" fill="${fill}" stroke="#090d16" stroke-width="2"/>
      <text x="${(cx + 9).toFixed(1)}" y="${(cy + 4).toFixed(1)}" fill="#e2e8f0" font-size="11">${esc(s.name)}</text>
    `;
  }
  paretoSvg.innerHTML = svg;
}

function renderWaterfall(summaries) {
  const maxTotal = Math.max(...summaries.map((s) => s.meanTotalMs), 1);
  waterfallBox.innerHTML = summaries
    .map((s) => {
      const ttftPct = Math.max(4, (s.meanTtftMs / maxTotal) * 100);
      const genPct = Math.max(4, ((s.meanTotalMs - s.meanTtftMs) / maxTotal) * 100);
      return `
        <div class="waterfall-row">
          <div><strong>${esc(s.name)}</strong><div style="font-size:11px;color:var(--muted);">${esc(s.model)}</div></div>
          <div class="bar-track">
            <div class="bar-ttft" style="width:${ttftPct.toFixed(1)}%" title="TTFT ${s.meanTtftMs}ms"></div>
            <div class="bar-gen" style="width:${genPct.toFixed(1)}%" title="Gen ${s.meanTotalMs - s.meanTtftMs}ms"></div>
          </div>
          <div style="text-align:right;font-family:monospace;">${s.meanTotalMs}ms</div>
        </div>
      `;
    })
    .join("");
}

function renderAll(resetSelectors = false) {
  const summaries = getActiveRuns().map(summarizeRun);
  if (resetSelectors || !selBaseline.value) populateSelectors(summaries);
  const paretoIds = computeParetoFrontier(summaries, 90);

  const base = summaries.find((s) => s.id === selBaseline.value) || summaries[0];
  const cand = summaries.find((s) => s.id === selCandidate.value) || summaries[1] || summaries[0];
  const diff = compareRuns(base, cand);

  verdictBox.innerHTML = `
    <div>
      <span class="pill ${diff.verdict}">CI GATE: ${diff.verdict}</span>
      <strong style="margin-left:10px;">${esc(base.name)} → ${esc(cand.name)}</strong>
      <div style="font-size:12px;color:var(--muted);margin-top:4px;">
        p95: <strong>${diff.p95DeltaPct >= 0 ? "+" : ""}${diff.p95DeltaPct}%</strong> ·
        Cost/1k: <strong>${diff.costDeltaPct >= 0 ? "+" : ""}${diff.costDeltaPct}%</strong> ·
        Schema Pass: <strong>${diff.passDeltaPts >= 0 ? "+" : ""}${diff.passDeltaPts} pts</strong>
        ${diff.reasons.length ? ` · ${esc(diff.reasons.join("; "))}` : ""}
      </div>
    </div>
    <div style="font-size:12px;color:var(--cyan);">Pareto Optimal: ${paretoIds.size} of ${summaries.length} runs</div>
  `;

  renderPareto(summaries, paretoIds);
  renderWaterfall(summaries);

  metricsBody.innerHTML = summaries
    .map(
      (s) => `
      <tr>
        <td><strong>${esc(s.name)}</strong></td>
        <td><code>${esc(s.model)}</code></td>
        <td>${s.p50Ms}</td>
        <td><strong>${s.p95Ms}</strong></td>
        <td>${s.meanTtftMs}</td>
        <td>$${s.costPer1kUsd.toFixed(3)}</td>
        <td>${s.tokensPerSec}</td>
        <td>${s.schemaPassRate}%</td>
        <td>${paretoIds.has(s.id) ? '<span class="pill PARETO">★ OPTIMAL</span>' : "—"}</td>
      </tr>
    `
    )
    .join("");
}

document.getElementById("btnSuiteJson").addEventListener("click", () => {
  currentSuiteKey = "json_extractor";
  renderAll(true);
});
document.getElementById("btnSuiteRag").addEventListener("click", () => {
  currentSuiteKey = "rag_support";
  renderAll(true);
});
selBaseline.addEventListener("change", () => renderAll(false));
selCandidate.addEventListener("change", () => renderAll(false));

document.getElementById("btnCopyMd").addEventListener("click", async () => {
  const summaries = getActiveRuns().map(summarizeRun);
  const paretoIds = computeParetoFrontier(summaries, 90);
  const base = summaries.find((s) => s.id === selBaseline.value) || summaries[0];
  const cand = summaries.find((s) => s.id === selCandidate.value) || summaries[1] || summaries[0];
  const md = exportBenchmarkMarkdown(BENCHMARK_SUITES[currentSuiteKey].title, summaries, paretoIds, compareRuns(base, cand));
  try {
    await navigator.clipboard.writeText(md);
    statusMsg.textContent = "PR Markdown report copied to clipboard!";
  } catch {
    statusMsg.textContent = `Generated ${md.length}-char Markdown report.`;
  }
});

document.getElementById("btnRunProbe").addEventListener("click", async () => {
  const key = document.getElementById("probeKey").value.trim();
  const url = document.getElementById("probeUrl").value.trim();
  const model = document.getElementById("probeModel").value.trim() || "deepseek-chat";
  if (!key) {
    statusMsg.textContent = "Enter an API key to run a live 3-shot browser probe (or explore the built-in suites above).";
    return;
  }
  statusMsg.textContent = `Running 3 live probes against ${model}...`;
  const samples = [];
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    try {
      const resp = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          max_tokens: 80,
          messages: [{ role: "user", content: 'Return strict JSON: {"status":"ok","item":"probe"}' }],
        }),
      });
      const data = await resp.json();
      const totalMs = Math.round(performance.now() - t0);
      const txt = data.choices?.[0]?.message?.content || "";
      let valid = false;
      try {
        JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1));
        valid = true;
      } catch {}
      samples.push({
        ttftMs: Math.round(totalMs * 0.35),
        totalMs,
        outputTokens: data.usage?.completion_tokens || 24,
        costUsd: 0.00035,
        schemaValid: valid,
      });
    } catch (e) {
      statusMsg.textContent = `Probe #${i + 1} failed: ${e.message}`;
      return;
    }
  }
  customRuns.push({ id: `live_${Date.now()}`, name: `Live Probe (${model})`, model, samples });
  statusMsg.textContent = `Added live 3-shot run for ${model}!`;
  renderAll(true);
});

renderAll(true);
