# Devpost Submission Copy — Silicon Valley Buildathon ($500)

## Project Name
**LatencyLab**

## Tagline
Zero-backend LLM & API benchmark diff studio with SVG Pareto frontiers, TTFT waterfalls, and CI regression gates.

## Links
- **GitHub Repository**: `https://github.com/wuge-xu/latencylab`
- **Live Public Demo**: `https://wuge-xu.github.io/latencylab/`
- **Built With**: `javascript`, `svg`, `html5`, `css3`, `node-test`, `openai-compatible-api`

## What We Built & Tested
Developers evaluating prompt changes or cheaper models need more than raw averages—they need tail latency (`p95`), cost per 1,000 calls, and JSON schema reliability side by side. **LatencyLab** implements a shared ES-module statistical engine (`docs/stats.mjs`) that powers both an automated `node --test` suite and a live zero-backend web studio featuring an interactive SVG Pareto frontier plot, TTFT vs. generation waterfall bars, CI regression verdicts (`PASS / WARN / REGRESSION`), one-click PR Markdown reports, and an optional live BYOK 3-shot browser probe.
