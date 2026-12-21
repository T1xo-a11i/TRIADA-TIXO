# TRIADA TIXO

Autonomous multi-agent AI workspace: ChatGPT coordinates, Grok challenges assumptions, and DeepSeek focuses on technical reasoning. Provider adapters are modular so Claude can be added later.

## MVP
- Submit a task from the web UI.
- Three agents analyze independently.
- Agents critique peer responses for 1–3 rounds.
- Coordinator synthesizes a final answer and returns the transcript.
- Provider keys remain server-side.

## Run locally
1. Use Node.js 20+.
2. Copy `.env.example` to `.env` and add API keys.
3. Run `npm install`, then `npm start`.
4. Open http://localhost:3000.

Never commit `.env` or expose API keys in browser code. This MVP generates analysis only; it does not execute external actions.
