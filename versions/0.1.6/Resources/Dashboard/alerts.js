"use strict";

const alertsView = (() => {
  const POLL_MS = 20000;
  const banner = $("#alerts-banner");
  const settingsForm = $("#alert-settings-form");
  let last = { active: [], recent: [] };

  function isShown() {
    return !$("#app").classList.contains("hidden") && !document.hidden;
  }

  function renderBanner(active) {
    banner.classList.toggle("hidden", active.length === 0);
    banner.replaceChildren(...active.map(alert => el("div", { class: "alert-line" },
      el("b", { text: alert.title }), el("span", { text: alert.message }), el("span", { class: "faint", text: `since ${alert.started}` }))));
  }

  function renderRecent() {
    const rows = [...last.active.map(a => ({ ...a, state: "active" })), ...last.recent.map(a => ({ ...a, state: "resolved" }))];
    $("#alerts-recent").replaceChildren(...(rows.length
      ? rows.map(alert => el("tr", {},
        el("td", {}, el("span", { class: alert.state === "active" ? "tag red" : "tag", text: alert.state })),
        el("td", { "data-label": "Alert", text: alert.title }),
        el("td", { "data-label": "Details", class: "journal-text", text: alert.message }),
        el("td", { "data-label": "Time", class: "faint", text: alert.ended ? `${alert.started} – ${alert.ended}` : `since ${alert.started}` })))
      : [el("tr", {}, el("td", { class: "empty", text: "No alerts so far" }))]));
  }

  async function poll() {
    if (!isShown()) return;
    let data;
    try { data = await api("/alerts"); } catch { return; }
    last = { active: data.active || [], recent: data.recent || [] };
    renderBanner(last.active);
    if (state.view === "server") {
      renderRecent();
      fillSettings(data.settings);
    }
  }

  function fillSettings(settings) {
    if (!settings || settingsForm.dataset.dirty) return;
    for (const input of settingsForm.elements) {
      if (!input.name || !(input.name in settings)) continue;
      if (input.type === "checkbox") input.checked = !!settings[input.name];
      else input.value = settings[input.name];
    }
  }

  settingsForm.addEventListener("input", () => { settingsForm.dataset.dirty = "1"; });

  settingsForm.addEventListener("submit", async event => {
    event.preventDefault();
    const result = await run(() => api("/alerts/settings", formToObject(settingsForm)), "Alert limits saved");
    if (result?.corrected) toast("Some values were out of range and were reset to defaults", true);
    if (result) { delete settingsForm.dataset.dirty; poll(); }
  });

  banner.addEventListener("click", () => switchView("server"));
  document.addEventListener("visibilitychange", poll);
  setInterval(poll, POLL_MS);
  setTimeout(poll, 1500);

  return { poll, renderRecent };
})();
