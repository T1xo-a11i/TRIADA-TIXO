const $ = id => document.getElementById(id);
let pollTimer;
let accessToken = sessionStorage.getItem("triada_access") || "";
async function authenticate() {
  let password = window.prompt("Пароль доступа к твоей ТРИАДЕ:");
  if (!password) throw new Error("Без пароля доступ закрыт.");
  const response = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Не удалось войти.");
  accessToken = data.token;
  sessionStorage.setItem("triada_access", accessToken);
}
async function request(url, options = {}) {
  const send = () => fetch(url, { ...options, headers: { ...(options.headers || {}), ...(accessToken ? { Authorization: "Bearer " + accessToken } : {}) } });
  let response = await send();
  if (response.status === 401 && url !== "/api/auth") {
    await authenticate();
    response = await send();
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Ошибка сервера");
  return data;
}
async function loadProviders() {
  try {
    const data = await request("/api/providers");
    data.providers.forEach(p => {
      const el = document.querySelector('[data-provider="' + p.id + '"]');
      if (!el) return;
      el.textContent = p.configured ? "готов · " + p.model : "нужен API-ключ";
      el.classList.toggle("ready", p.configured);
    });
  } catch (error) {
    document.querySelectorAll(".status").forEach(el => el.textContent = error.message);
  }
}
function addEvent(message) { const p = document.createElement("p"); p.textContent = "› " + message; $("events").append(p); }
function showResult(job) {
  $("progress").classList.add("hidden");
  $("result").classList.remove("hidden");
  $("final").textContent = job.result.final;
  $("transcript").replaceChildren();
  job.result.transcript.forEach(item => {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = item.name + " · " + item.round + "-й раунд" + (item.failed ? " · ошибка" : "");
    const body = document.createElement("p");
    body.textContent = item.content;
    details.append(summary, body);
    $("transcript").append(details);
  });
}
async function poll(jobId, seen = 0) {
  try {
    const job = await request("/api/jobs/" + jobId);
    job.events.slice(seen).forEach(event => {
      if (event.type === "round" || event.type === "synthesis") addEvent(event.message);
      if (event.type === "agent") addEvent(event.item.name + ": ответ получен");
    });
    seen = job.events.length;
    if (job.status === "completed") {
      showResult(job);
      $("run").disabled = false;
      $("run").querySelector("span").textContent = "Запустить Триаду";
      return;
    }
    if (job.status === "failed") throw new Error(job.error);
    pollTimer = setTimeout(() => poll(jobId, seen), 1400);
  } catch (error) {
    $("progress-title").textContent = "Не удалось завершить задачу";
    addEvent(error.message);
    $("run").disabled = false;
    $("run").querySelector("span").textContent = "Повторить";
  }
}
$("run").addEventListener("click", async () => {
  const task = $("task").value.trim();
  if (!task) return $("task").focus();
  clearTimeout(pollTimer);
  $("run").disabled = true;
  $("run").querySelector("span").textContent = "Запускаю...";
  $("result").classList.add("hidden");
  $("progress").classList.remove("hidden");
  $("progress-title").textContent = "Триада работает";
  $("events").replaceChildren();
  addEvent("Отправляю задачу трём агентам...");
  try {
    const data = await request("/api/run", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ task, rounds: Number($("rounds").value) }) });
    poll(data.jobId);
  } catch (error) {
    addEvent(error.message);
    $("run").disabled = false;
    $("run").querySelector("span").textContent = "Запустить Триаду";
  }
});
$("again").addEventListener("click", () => {
  $("result").classList.add("hidden");
  $("task").focus();
  window.scrollTo({ top: 0, behavior: "smooth" });
});

async function loadHistory() {
  const list = $("history-list");
  try {
    const data = await request("/api/history");
    list.replaceChildren();
    if (!data.jobs.length) {
      const empty = document.createElement("p");
      empty.className = "hint";
      empty.textContent = "Пока нет сохранённых обсуждений. Запусти первую задачу.";
      list.append(empty);
    }
    data.jobs.forEach(item => {
      const button = document.createElement("button");
      button.className = "history-item";
      button.type = "button";
      const title = document.createElement("span");
      title.textContent = item.task;
      const meta = document.createElement("small");
      meta.textContent = new Date(item.createdAt).toLocaleString("ru-RU") + " · " + (item.status === "completed" ? "завершено" : item.status === "failed" ? "ошибка" : "в процессе");
      button.append(title, meta);
      button.addEventListener("click", async () => {
        try {
          const job = await request("/api/history/" + item.id);
          if (!job.result) throw new Error(job.error || "Результат ещё не готов.");
          showResult(job);
          $("result").scrollIntoView({ behavior: "smooth", block: "start" });
        } catch (error) { addEvent(error.message); $("progress").classList.remove("hidden"); }
      });
      list.append(button);
    });
    $("history-note").textContent = data.persistent ? "Постоянная память подключена." : "Внимание: база памяти пока не подключена; история временная.";
  } catch (error) {
    list.textContent = error.message;
  }
}
$("refresh-history").addEventListener("click", loadHistory);
loadProviders();
loadHistory();

