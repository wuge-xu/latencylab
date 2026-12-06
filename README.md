> **Try Live Browser LLM Latency (P95/P99) & Token Cost Calculator (Zero Install, 100% Client-Side):** https://wuge-xu.github.io/latency-calc.html
> **Commercial LLM LatencyLab + OpenAgentic Desk Kit ($15):** https://chatterbox457.gumroad.com/l/zcmez

# LatencyLab — Interactive LLM & API Benchmark Diff Studio


> **Pro Commercial Kits & Support**: Looking for ready-to-deploy ZIP bundles, pre-verified test suites, and commercial-use templates? Check out our [Gumroad Engineering Store](https://chatterbox457.gumroad.com) ([\PLE-VerifyPro Suite\](https://chatterbox457.gumroad.com/l/nszjie) · [\Python Automation & Data QA Kit\](https://chatterbox457.gumroad.com/l/yuapxa)) or support on [Ko-fi](https://ko-fi.com/wugexu).

> **Silicon Valley Buildathon Submission** — Zero-backend latency waterfall, cost/p95 Pareto frontier visualizer, and CI regression gate for AI engineering teams.

## Live Demo
- **Public Web App (GitHub Pages)**: https://wuge-xu.github.io/latencylab/

## What It Solves
Teams swapping prompts or models routinely discover latency regressions or hidden token-cost spikes *after* shipping to production. **LatencyLab** runs 100% client-side with zero backend dependencies:
- **Exact Percentile & Cost Engine (`docs/stats.mjs`)**: Computes `p50 / p95 / p99`, TTFT vs. generation breakdown, throughput (`tok/s`), cost per 1,000 requests, and JSON schema pass rate.
- **Automated Pareto Frontier**: Filters out low-accuracy configurations (`<90%` schema pass) and highlights strictly Pareto-optimal cost/latency winners directly on an inline SVG scatter plot.
- **CI Regression Gate & PR Markdown Export**: Compares any Baseline vs. Candidate run against explicit latency/cost/pass-rate budgets (`PASS / WARN / REGRESSION`) and copies a ready-to-paste GitHub PR table.
- **Optional Live 3-Shot Browser Probe**: Bring your own OpenAI-compatible key (e.g., DeepSeek) to measure live endpoint latency right in the chart.

## Run Tests
```bash
npm test
```
