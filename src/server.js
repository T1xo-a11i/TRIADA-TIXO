import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { runTriada } from "./orchestrator.js";
import { providerStatus } from "./providers.js";

const app = express();
const here = path.dirname(fileURLToPath(import.meta.url));
const jobs = new Map();
const port = Number(process.env.PORT || 3000);
const maxChars = Number(process.env.MAX_TASK_CHARS || 6000);
app.use(express.json({ limit: "30kb" }));
app.use(express.static(path.join(here, "..", "public")));
app.get("/api/health", (_req, res) => res.json({ ok: true, name: "TRIADA TIXO" }));
app.get("/api/providers", (_req, res) => res.json({ providers: providerStatus() }));
app.post("/api/run", (req, res) => {
  const task = typeof req.body?.task === "string" ? req.body.task.trim() : "";
  const wanted = Number(req.body?.rounds || process.env.DEFAULT_ROUNDS || 2);
  const rounds = Math.min(3, Math.max(1, Number.isFinite(wanted) ? Math.round(wanted) : 2));
  if (!task) return res.status(400).json({ error: "Напиши задачу для Триады." });
  if (task.length > maxChars) return res.status(400).json({ error: "Максимум " + maxChars + " символов." });
  const id = randomUUID();
  const job = { id, status: "running", events: [], createdAt: new Date().toISOString() };
  jobs.set(id, job);
  runTriada({ task, rounds, onEvent: event => job.events.push({ ...event, at: new Date().toISOString() }) }).then(result => { job.status = "completed"; job.result = result; }).catch(error => { job.status = "failed"; job.error = error.message; });
  res.status(202).json({ jobId: id });
});
app.get("/api/jobs/:id", (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: "Задача не найдена: возможно, сервер перезапускался." });
  res.json(job);
});
setInterval(() => { const cutoff = Date.now() - 3600000; for (const [id, job] of jobs) if (Date.parse(job.createdAt) < cutoff) jobs.delete(id); }, 600000).unref();
app.listen(port, () => console.log("TRIADA TIXO listening on port " + port));
