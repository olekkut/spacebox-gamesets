"use strict";

const serverStatus = (() => {
  const POLL_MS = 2500;
  const RESTART_GRACE_MS = 180000;
  const TONES = {
    starting: "busy", "loading-world": "busy", running: "good", idle: "calm", saving: "busy",
    "going-to-sleep": "sleep", sleeping: "sleep", "waking-up": "busy", "restart-pending": "warn", restarting: "warn", restoring: "busy", stopping: "bad", offline: "bad"
  };
  const COMING_BACK = new Set(["restarting", "waking-up", "restoring"]);
  const badge = $("#status-badge");
  const panel = $("#status-panel");
  let last = null;
  let restartAt = 0;
  let offlineSince = 0;
  let polling = false;
  let shown = null;

  function isShown() {
    return !document.hidden && !$("#app").classList.contains("hidden");
  }

  function sinceText(since) {
    const seconds = Math.max(0, (Date.now() - since) / 1000);
    return `since ${formatTime(since)} (${formatDuration(seconds)})`;
  }

  function online(status) {
    offlineSince = 0;
    last = status;
    if (status.state === "restarting") restartAt = Date.now();
    else if (status.state === "running" || status.state === "idle") restartAt = 0;
    return { state: status.state, label: status.label, detail: status.detail, since: Date.parse(status.sinceUtc), players: status.players, restartAt: status.restartAtUtc ? Date.parse(status.restartAtUtc) : 0 };
  }

  function unreachable() {
    if (!offlineSince) offlineSince = Date.now();
    const lastState = last?.state;
    if (COMING_BACK.has(lastState)) return { state: lastState, label: `${last.label}…`, detail: "waiting for the server to come back", since: offlineSince };
    if (Date.now() - restartAt < RESTART_GRACE_MS) return { state: "restarting", label: "Restarting…", detail: "waiting for the server to come back", since: offlineSince };
    return { state: "offline", label: "Offline", detail: lastState === "stopping" ? "the server was stopped" : "the dashboard cannot reach the server", since: offlineSince };
  }

  function countdown(restartAt) {
    const seconds = Math.max(0, Math.ceil((restartAt - Date.now()) / 1000));
    return `Restart in ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function render(status) {
    shown = status;
    const tone = TONES[status.state] || "calm";
    const label = status.restartAt ? countdown(status.restartAt) : status.label;
    const since = sinceText(status.since);
    badge.className = `status-badge ${tone}`;
    badge.title = [status.detail, since].filter(Boolean).join("\n");
    badge.replaceChildren(el("span", { class: "status-dot" }), el("span", { text: label }));

    panel.className = `panel status-panel ${tone}`;
    panel.replaceChildren(
      el("span", { class: "status-dot" }),
      el("div", { class: "status-body" },
        el("div", { class: "status-label", text: label }),
        status.detail ? el("div", { class: "dim", text: status.detail }) : null,
        el("div", { class: "faint", text: since })));
  }

  async function poll() {
    if (polling || !isShown()) return;
    polling = true;
    try {
      render(online(await api("/status")));
    } catch (error) {
      if (error.status !== 401) render(unreachable());
    } finally {
      polling = false;
    }
  }

  function restartRequested() {
    restartAt = Date.now();
    poll();
  }

  setInterval(poll, POLL_MS);
  setInterval(() => { if (shown?.restartAt && isShown()) render(shown); }, 1000);
  document.addEventListener("visibilitychange", poll);
  poll();

  return { poll, restartRequested };
})();
