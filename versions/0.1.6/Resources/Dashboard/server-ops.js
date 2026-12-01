"use strict";

const slowestView = (() => {
  function ms(value) {
    return value >= 1 ? `${value.toFixed(2)} ms` : `${Math.round(value * 1000)} µs`;
  }

  function mapButton(target) {
    return target ? el("button", { class: "btn small", type: "button", text: "Show on map", onclick: () => showOnMap(target) }) : null;
  }

  function table(node, header, rows, empty) {
    node.replaceChildren(el("tr", {}, ...header.map(text => el("th", { text }))),
      ...(rows.length ? rows : [el("tr", {}, el("td", { class: "empty", colspan: String(header.length), text: empty }))]));
  }

  async function refresh() {
    const data = await run(() => api("/server/slowest"));
    if (!data) return;
    $("#slowest-info").textContent = `Measured while this page is open, one update in ${data.everyFrames}. Smoothed average and decaying peak per update.`;
    table($("#slowest-sectors"), ["Sector", "Average", "Peak", "Entities", ""], data.sectors.map(s => el("tr", {},
      el("td", { text: s.name }),
      el("td", { "data-label": "Average", text: ms(s.averageMs) }),
      el("td", { "data-label": "Peak", class: "faint", text: ms(s.peakMs) }),
      el("td", { "data-label": "Entities", class: "faint", text: String(s.entities) }),
      el("td", {}, mapButton(s.target)))), "Collecting, refreshes every 5 seconds");
    table($("#slowest-entities"), ["Entity", "Average", "Peak", ""], data.entities.map(e => el("tr", {},
      el("td", {}, e.name, el("span", { class: "tag", text: e.ship ? "ship" : "asteroid" })),
      el("td", { "data-label": "Average", text: ms(e.averageMs) }),
      el("td", { "data-label": "Peak", class: "faint", text: ms(e.peakMs) }),
      el("td", {}, e.loaded ? mapButton(e.id) : null))), "Collecting, refreshes every 5 seconds");
  }

  return { refresh };
})();

const worldStatsView = (() => {
  const number = value => Number(value).toLocaleString("en-US");

  async function refresh() {
    const data = await run(() => api("/world/stats"));
    if (!data) return;
    const rows = [
      ["Blocks placed (all players)", number(data.blocksPlaced)],
      ["Blocks broken (all players)", number(data.blocksDestroyed)],
      ["Players ever", number(data.playersEver)],
      ["Ships built", number(data.ships)],
      ["Saved asteroids", number(data.savedAsteroids)],
      ["Claims", `${number(data.claims)} (${number(data.activeClaims)} active)`],
      ["Loaded now", `${number(data.loadedSectors)} sectors, ${number(data.loadedEntities)} entities`],
      ["Updated", `${data.updated} (every ${data.cacheSeconds} s)`]
    ];
    $("#world-stats").replaceChildren(...rows.map(([key, value]) => el("tr", {}, el("td", { text: key }), el("td", { text: value }))));
    const ships = data.largestShips.map((ship, i) => el("tr", {},
      el("td", { text: `${i + 1}. ${ship.name}` }),
      el("td", { "data-label": "Author", class: "faint", text: ship.author || "—" }),
      el("td", { "data-label": "Blocks", text: number(ship.blocks) }),
      el("td", {}, ship.loaded
        ? el("button", { class: "btn small", type: "button", text: "Show on map", onclick: () => showOnMap(ship.id) })
        : el("span", { class: "faint", text: "not loaded" }))));
    $("#largest-ships").replaceChildren(...(ships.length ? ships : [el("tr", {}, el("td", { class: "empty", text: "No ship was loaded since the server started" }))]));
  }

  return { refresh };
})();

const scheduleView = (() => {
  const form = $("#schedule-form");
  const list = $("#announcement-rows");

  function row(item = { text: "", intervalMinutes: 30, enabled: true }) {
    const text = el("input", { maxlength: "256", placeholder: "Message to all players", "aria-label": "Message", required: true });
    text.value = item.text;
    const minutes = el("input", { type: "number", min: "1", max: "1440", step: "1", "aria-label": "Every minutes", title: "Every … minutes" });
    minutes.value = item.intervalMinutes;
    const enabled = el("input", { type: "checkbox", "aria-label": "Enabled" });
    enabled.checked = item.enabled;
    const node = el("div", { class: "announcement-row" }, text, minutes, el("span", { class: "hint", text: "min" }),
      el("label", { class: "switch" }, enabled, el("span", { text: "on" })),
      el("button", { class: "btn small danger", type: "button", text: "Remove", onclick: () => node.remove() }));
    node.read = () => ({ text: text.value.trim(), intervalMinutes: Number(minutes.value), enabled: enabled.checked });
    return node;
  }

  const splitList = text => text.split(/[\s,;]+/).map(t => t.trim()).filter(Boolean);

  async function load() {
    const data = await run(() => api("/schedule"));
    if (!data) return;
    list.replaceChildren(...data.announcements.map(row));
    const r = data.restarts;
    form.restartsEnabled.checked = r.enabled;
    form.dailyTimes.value = r.dailyTimes.join(", ");
    form.intervalHours.value = r.intervalHours;
    form.warningSeconds.value = r.warningSeconds.join(", ");
    $("#schedule-next").textContent = data.nextRestart ? `Next restart ${data.nextRestart} (server time ${data.serverTime})` : `No restart planned (server time ${data.serverTime})`;
  }

  $("#announcement-add").addEventListener("click", () => list.append(row()));

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const body = {
      announcements: $$(".announcement-row", list).map(node => node.read()),
      restarts: {
        enabled: form.restartsEnabled.checked,
        dailyTimes: splitList(form.dailyTimes.value),
        intervalHours: Number(form.intervalHours.value) || 0,
        warningSeconds: splitList(form.warningSeconds.value).map(Number)
      }
    };
    const result = await run(() => api("/schedule", body), "Schedule saved");
    if (result) load();
  });

  return { load };
})();

const backupRestore = (() => {
  async function ask(backup) {
    const size = backup.sizeMb >= 0.1 ? `${backup.sizeMb} MB` : "< 0.1 MB";
    const text = `Restore the world from the backup of ${backup.created} (${size})? Players are warned in the chat, the current world is backed up first, then the server restarts with the restored world.`;
    if (!(await confirmAction(text))) return;
    const result = await run(() => api("/backups/restore", { name: backup.name }), "Restore started");
    if (result) {
      toast(`The server restarts in ${result.seconds} seconds with the restored world`);
      serverStatus.poll();
    }
  }

  return { ask };
})();

const serverView = (() => {
  function show() {
    scheduleView.load();
    alertsView.renderRecent();
    alertsView.poll();
    every(30000, healthView.refresh);
    every(5000, slowestView.refresh);
    every(60000, worldStatsView.refresh);
  }

  return { show };
})();
