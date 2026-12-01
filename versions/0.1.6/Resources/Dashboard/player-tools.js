"use strict";

const playerTools = (() => {
  const MAX_RESULTS = 60;
  const AREAS = { "player-panel": "panel", "player-inventory": "inventory", "player-armor": "equipment", "player-devices": "equipment" };
  const STATS = [["health", "Health"], ["power", "Power"], ["oxygen", "Oxygen"]];
  const root = $("#player-tools");
  let current = null;
  let catalog = null;
  let selected = null;
  let info = null;

  const search = el("input", { type: "search", placeholder: "Search items by name or id", autocomplete: "off", "aria-label": "Search items" });
  const results = el("div", { class: "item-results" });
  const picked = el("div", { class: "item-picked faint", text: "No item chosen" });
  const count = el("input", { type: "number", min: "1", max: "9999", value: "1", required: true, "aria-label": "Count" });
  const giveForm = el("form", { class: "tool-form" },
    el("h4", { text: "Give items" }), search, results, picked,
    el("div", { class: "row" }, count, el("button", { class: "btn gold", type: "submit", text: "Give" })));

  const statInputs = {};
  const statsForm = el("form", { class: "tool-form" }, el("h4", { text: "Health, power and oxygen" }),
    ...STATS.map(([key, label]) => {
      const range = el("input", { type: "range", min: "0", max: "100", value: "100", "aria-label": label });
      const number = el("input", { type: "number", min: "0", max: "100", value: "100", class: "stat-number", "aria-label": label });
      const use = el("input", { type: "checkbox", checked: true });
      range.addEventListener("input", () => { number.value = range.value; });
      number.addEventListener("input", () => { range.value = number.value; });
      statInputs[key] = { range, number, use };
      return el("div", { class: "stat-row" }, el("label", { class: "switch" }, use, el("span", { text: label })), range, number);
    }),
    el("div", { class: "actions" },
      el("button", { class: "btn", type: "submit", text: "Apply" }),
      el("button", { class: "btn", type: "button", text: "Revive", onclick: revive }),
      el("button", { class: "btn danger", type: "button", text: "Clear inventory", onclick: clearInventory })));

  const backups = el("select", { "aria-label": "Backup" });
  const withPosition = el("input", { type: "checkbox" });
  const preview = el("div", { class: "rollback-preview hidden" });
  const rollbackForm = el("form", { class: "tool-form" },
    el("h4", { text: "Restore inventory from a backup" }),
    el("p", { class: "hint", text: "Restores the hotbar, inventory and equipment saved in a world backup. Nothing else changes." }),
    el("div", { class: "row rollback-row" }, backups,
      el("label", { class: "switch" }, withPosition, el("span", { text: "Also the position" })),
      el("button", { class: "btn", type: "submit", text: "Preview" })),
    preview);

  const slotMenu = el("div", { class: "map-menu slot-menu hidden", role: "menu" });
  document.body.append(slotMenu);
  document.addEventListener("mousedown", event => { if (!slotMenu.contains(event.target)) closeSlotMenu(); });
  document.addEventListener("touchstart", event => { if (!slotMenu.contains(event.target)) closeSlotMenu(); }, { passive: true });
  document.addEventListener("keydown", event => { if (event.key === "Escape") closeSlotMenu(); });
  window.addEventListener("scroll", closeSlotMenu, { passive: true });

  const state = el("span", { class: "badge" });
  root.replaceChildren(el("h3", { text: "Player tools" }, state),
    el("p", { class: "hint", text: "Online players change at once. Offline players are changed in their save file. Click a slot above to take items, right click it to delete them." }),
    el("div", { class: "grid two" }, giveForm, statsForm),
    rollbackForm);

  async function load(name) {
    current = name;
    selected = null;
    showPicked();
    preview.classList.add("hidden");
    if (!name) return;
    loadCatalog();
    loadBackups();
    refresh(name);
  }

  async function refresh(name) {
    const data = await run(() => api(`/players/tools?name=${encodeURIComponent(name)}`));
    if (!data || current !== name) return;
    info = data;
    state.textContent = data.online ? (data.alive ? "online" : "online · dead") : (data.alive ? "offline" : "offline · dead");
    for (const [key] of STATS) {
      const max = data.limits[key];
      const min = key === "health" ? data.limits.minHealth : 0;
      const { range, number } = statInputs[key];
      for (const input of [range, number]) { input.max = max; input.min = min; }
      if (Number(number.value) > max) { number.value = max; range.value = max; }
    }
  }

  async function loadCatalog() {
    if (catalog) return;
    const data = await run(() => api("/items/catalog"));
    if (!data) return;
    catalog = data.items;
    count.max = data.maxCount;
    renderResults();
  }

  async function loadBackups() {
    const data = await run(() => api("/backups"));
    if (!data) return;
    backups.replaceChildren(...(data.backups.length
      ? data.backups.map(b => el("option", { value: b.name, text: `${b.created} · ${b.name}` }))
      : [el("option", { value: "", text: "No backups yet" })]));
  }

  function renderResults() {
    if (!catalog) return;
    const query = search.value.trim().toLowerCase();
    const matches = [];
    for (const item of catalog) {
      if (query && !item.name.toLowerCase().includes(query) && !item.id.toLowerCase().includes(query)) continue;
      matches.push(item);
      if (matches.length >= MAX_RESULTS) break;
    }
    results.replaceChildren(...(matches.length
      ? matches.map(item => el("button", { type: "button", class: `item-option${selected?.id === item.id ? " active" : ""}`, title: item.id, onclick: () => pick(item) },
        el("img", { alt: "", src: `${API}/items/icon?id=${encodeURIComponent(item.id)}` }),
        el("span", { text: item.name }),
        el("span", { class: "faint", text: item.id })))
      : [el("div", { class: "empty", text: "No items found" })]));
  }

  function pick(item) {
    selected = item;
    showPicked();
    renderResults();
  }

  function showPicked() {
    picked.textContent = selected ? `${selected.name} (${selected.id}), stack ${selected.stack}` : "No item chosen";
  }

  async function act(path, body, after) {
    const name = current;
    const result = await run(() => api(path, { name, ...body }));
    if (!result) return null;
    toast(result.message || "Done");
    setTimeout(() => {
      if (current !== name) return;
      loadPlayer(name);
      refresh(name);
      if (after) after();
    }, info?.online ? 700 : 0);
    return result;
  }

  async function revive() {
    if (current) await act("/players/revive", {});
  }

  async function clearInventory() {
    const name = current;
    if (!name || !(await confirmAction(`Clear the hotbar and inventory of ${name}? The equipment is kept.`))) return;
    await act("/players/items/clear", {});
  }

  function takeDialog(area, slot) {
    const name = current;
    const total = Number(slot.dataset.count || 1);
    const amount = el("input", { type: "number", min: "1", max: String(total), value: String(total), "aria-label": "Count" });
    const close = () => modal.remove();
    const take = async all => {
      const value = all ? 0 : Math.round(Number(amount.value));
      if (!all && (!(value >= 1) || value > total)) return toast(`Enter 1 to ${total}`, true);
      close();
      await act("/players/items/take", { area, x: Number(slot.dataset.x), y: Number(slot.dataset.y), count: value });
    };
    const modal = el("div", { class: "modal" },
      el("form", { class: "panel modal-panel", onsubmit: event => { event.preventDefault(); take(false); } },
        el("h3", { text: `Take ${slot.title} from ${name}` }),
        el("label", {}, `How many (${total} in this slot)`, amount),
        el("div", { class: "actions" },
          el("button", { class: "btn ghost", type: "button", text: "Cancel", onclick: close }),
          el("button", { class: "btn danger", type: "button", text: "Take all", onclick: () => take(true) }),
          el("button", { class: "btn", type: "submit", text: "Take" }))));
    modal.addEventListener("click", event => { if (event.target === modal) close(); });
    document.body.append(modal);
    amount.focus();
  }

  function closeSlotMenu() {
    slotMenu.classList.add("hidden");
    slotMenu.replaceChildren();
  }

  function openSlotMenu(area, slot, x, y) {
    const total = Number(slot.dataset.count || 1);
    const item = (text, stack) => el("button", { type: "button", class: "map-menu-item danger", text, onclick: () => { closeSlotMenu(); deleteItems(area, slot, stack); } });
    slotMenu.replaceChildren(
      el("div", { class: "map-menu-title", text: slot.title }),
      item("Delete item", false),
      total > 1 ? item(`Delete stack (${total})`, true) : null);
    slotMenu.classList.remove("hidden");
    slotMenu.style.left = Math.max(4, Math.min(x, window.innerWidth - slotMenu.offsetWidth - 4)) + "px";
    slotMenu.style.top = Math.max(4, Math.min(y, window.innerHeight - slotMenu.offsetHeight - 4)) + "px";
  }

  async function deleteItems(area, slot, stack) {
    const name = current;
    const total = Number(slot.dataset.count || 1);
    const what = stack ? `all ${total} x ${slot.title}` : `1 x ${slot.title}`;
    if (!name || !(await confirmAction(`Delete ${what} from ${name}? This cannot be undone.`))) return;
    await act("/players/items/delete", { area, x: Number(slot.dataset.x), y: Number(slot.dataset.y), stack });
  }

  function previewSlots(title, slots, minimum) {
    const container = el("div", { class: "slots" });
    renderSlots(container, slots, minimum);
    return [el("h4", { text: title }), container];
  }

  async function showPreview() {
    const name = current;
    const backup = backups.value;
    if (!name || !backup) return toast("Choose a backup", true);
    const data = await run(() => api(`/players/rollback/preview?name=${encodeURIComponent(name)}&backup=${encodeURIComponent(backup)}`));
    if (!data || current !== name) return;
    const position = data.position.map(v => v.toFixed(1)).join(", ");
    preview.replaceChildren(
      el("div", { class: "faint", text: `Saved ${formatTime(data.savedAt)} · position ${position}${data.health <= 0 ? " · dead" : ""}` }),
      data.unknown ? el("div", { class: "hint", text: `${data.unknown} stack(s) use items this GameSet does not have; they are skipped.` }) : null,
      ...previewSlots("Equipment", data.equipment, 0),
      data.hasEquipment ? null : el("div", { class: "hint", text: "This backup has no equipment; the current equipment is kept." }),
      ...previewSlots("Hotbar", data.panel, 10),
      ...previewSlots("Inventory", data.inventory, 24),
      el("div", { class: "actions" },
        el("button", { class: "btn ghost", type: "button", text: "Close", onclick: () => preview.classList.add("hidden") }),
        el("button", { class: "btn danger", type: "button", text: "Restore", onclick: () => restore(backup) })));
    preview.classList.remove("hidden");
  }

  async function restore(backup) {
    const name = current;
    const position = withPosition.checked;
    if (!name || !(await confirmAction(`Replace the hotbar, inventory and equipment of ${name}${position ? " and the position" : ""} with ${backup}?`))) return;
    await act("/players/rollback", { backup, position }, () => preview.classList.add("hidden"));
  }

  search.addEventListener("input", renderResults);

  giveForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!current) return;
    if (!selected) return toast("Choose an item", true);
    const value = Math.round(Number(count.value));
    if (!(value >= 1) || value > Number(count.max)) return toast(`Enter 1 to ${count.max}`, true);
    await act("/players/items/give", { item: selected.id, count: value });
  });

  statsForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!current) return;
    const body = {};
    for (const [key] of STATS) {
      const { number, use } = statInputs[key];
      if (use.checked) body[key] = Math.round(Number(number.value));
    }
    if (!Object.keys(body).length) return toast("Choose health, power or oxygen", true);
    await act("/players/stats", body);
  });

  rollbackForm.addEventListener("submit", event => {
    event.preventDefault();
    showPreview();
  });

  for (const [id, area] of Object.entries(AREAS)) {
    $(`#${id}`).addEventListener("click", event => {
      const slot = event.target.closest(".slot[data-x]");
      if (slot && current) takeDialog(area, slot);
    });
    $(`#${id}`).addEventListener("contextmenu", event => {
      const slot = event.target.closest(".slot[data-x]");
      if (!slot || !current || !dashboardAccess.can("playerData")) return;
      event.preventDefault();
      openSlotMenu(area, slot, event.clientX, event.clientY);
    });
  }

  return { load };
})();
