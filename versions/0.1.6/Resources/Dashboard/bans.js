"use strict";

const BAN_PRESETS = [["", "Permanent", "ban"], ["60", "1 hour"], ["1440", "1 day"], ["10080", "7 days"], ["43200", "30 days", "ban"], ["custom", "Custom"]];
const DURATION_UNITS = { m: 1, h: 60, d: 1440, w: 10080 };

function parseBanDuration(text) {
  const match = /^\s*(\d+(?:\.\d+)?)\s*([mhdw])\s*$/i.exec(text || "");
  if (!match) return null;
  const minutes = Number(match[1]) * DURATION_UNITS[match[2].toLowerCase()];
  return minutes >= 1 ? Math.round(minutes) : null;
}

function banOptions(container) {
  const select = el("select", { name: "duration", "aria-label": "Duration" }, ...BAN_PRESETS.map(([value, text, perm]) => el("option", { value, text, "data-perm": perm })));
  const custom = el("input", { name: "custom", class: "hidden", maxlength: "16", placeholder: "90m, 12h, 3d, 2w", "aria-label": "Custom duration" });
  const reason = el("input", { name: "reason", maxlength: "200", placeholder: "Reason (optional)", "aria-label": "Reason" });
  select.addEventListener("change", () => {
    custom.classList.toggle("hidden", select.value !== "custom");
    if (select.value === "custom") custom.focus();
  });
  container.replaceChildren(select, custom, reason);

  function reset() {
    select.value = dashboardAccess.can("ban") ? "" : "1440";
    custom.value = "";
    custom.classList.add("hidden");
    reason.value = "";
  }

  document.addEventListener("dashboard-access", reset);

  return {
    read() {
      if (select.value === "custom") {
        const minutes = parseBanDuration(custom.value);
        if (!minutes) throw new Error("Type a duration like 90m, 12h, 3d or 2w");
        return { minutes, reason: reason.value.trim() };
      }
      return { minutes: select.value ? Number(select.value) : 0, reason: reason.value.trim() };
    },
    describe(minutes) {
      return minutes ? `for ${formatDuration(minutes * 60)}` : "permanently";
    },
    reset
  };
}

function readBan(options) {
  try {
    return options.read();
  } catch (error) {
    toast(error.message, true);
    return null;
  }
}

const banDialog = (() => {
  const modal = $("#ban-dialog");
  const form = $("#ban-dialog-form");
  const options = banOptions($("[data-ban-options]", form));
  let target = null;
  let done = null;

  function open(name, after) {
    target = name;
    done = after;
    options.reset();
    $("#ban-dialog-title").textContent = `Ban ${name}`;
    modal.classList.remove("hidden");
  }

  function close() {
    modal.classList.add("hidden");
    target = null;
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const ban = readBan(options);
    if (!ban || !target) return;
    const name = target;
    close();
    const result = await run(() => api("/players/ban", { name, ...ban }));
    if (result) toast(result.ok === false ? `${name} cannot be banned` : `${name} was banned ${options.describe(ban.minutes)}`, result.ok === false);
    done?.();
  });
  $("#ban-dialog-cancel").addEventListener("click", close);

  return { open };
})();

const nameBanOptions = banOptions($("#ban-form [data-ban-options]"));
const addressBanOptions = banOptions($("#ban-address-form [data-ban-options]"));

$("#ban-form").addEventListener("submit", async event => {
  event.preventDefault();
  const name = event.target.elements.name.value.trim();
  const ban = readBan(nameBanOptions);
  if (!ban || !(await confirmAction(`Ban ${name} ${nameBanOptions.describe(ban.minutes)}?`))) return;
  const result = await run(() => api("/players/ban", { name, ...ban }));
  if (result) toast(result.ok === false ? `${name} cannot be banned` : `${name} was banned`, result.ok === false);
  event.target.elements.name.value = "";
  nameBanOptions.reset();
  refreshModeration();
});

$("#ban-address-form").addEventListener("submit", async event => {
  event.preventDefault();
  const address = event.target.elements.address.value.trim();
  const ban = readBan(addressBanOptions);
  if (!ban || !(await confirmAction(`Ban the address ${address} ${addressBanOptions.describe(ban.minutes)}? Players online from it are kicked.`))) return;
  const result = await run(() => api("/moderation/ban", { address, ...ban }), `${address} was banned`);
  if (!result) return;
  event.target.elements.address.value = "";
  addressBanOptions.reset();
  refreshModeration();
});

function renderBans(data) {
  const terms = new Map((data.bans || []).map(ban => [`${ban.kind}:${ban.value.toLowerCase()}`, ban]));

  const chip = (kind, value, remove) => {
    const ban = terms.get(`${kind}:${value.toLowerCase()}`);
    const left = ban && ban.remainingSeconds != null ? `${formatDuration(ban.remainingSeconds)} left` : "permanent";
    const details = [left, ban?.reason ? `reason: ${ban.reason}` : null, ban?.by ? `by ${ban.by}` : null, ban?.created ? `since ${formatTime(ban.created)}` : null].filter(Boolean).join(", ");
    return el("li", { title: details },
      el("span", { text: value }),
      el("span", { class: ban && ban.remainingSeconds != null ? "tag" : "tag red", text: left }),
      ban?.reason ? el("span", { class: "faint ban-reason", text: ban.reason }) : null,
      el("button", { title: "Unban", "data-perm": kind === "address" ? "ban" : "tempBan", text: "×", onclick: remove }));
  };

  const list = (node, kind, values, remove) => node.replaceChildren(...(values.length
    ? values.map(value => chip(kind, value, () => remove(value)))
    : [el("li", { class: "empty", text: "Nobody" })]));

  list($("#banned-names"), "name", data.bannedNames, name => run(() => api("/moderation/unban", { name }), `${name} was unbanned`).then(refreshModeration));
  list($("#banned-addresses"), "address", data.bannedAddresses, address => run(() => api("/moderation/unban-address", { address }), `${address} was unbanned`).then(refreshModeration));
}
