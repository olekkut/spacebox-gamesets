"use strict";

const mapActions = (() => {
  const FLAG_PROTECTED = 64;
  const REFRESH_DELAY_MS = 1600;
  const canvas = $("#map-canvas");
  let chosen = "";
  const menu = el("div", { class: "map-menu hidden", role: "menu" });
  canvas.parentElement.append(menu);

  document.addEventListener("mousedown", event => { if (!menu.contains(event.target)) close(); });
  document.addEventListener("touchstart", event => { if (!menu.contains(event.target)) close(); }, { passive: true });
  document.addEventListener("keydown", event => { if (event.key === "Escape") close(); });
  canvas.addEventListener("wheel", close, { passive: true });

  function isEntity(item) {
    return item && (item.type === "ship" || item.type === "asteroid");
  }

  function players() {
    const snapshot = spaceMap.current().snapshot;
    return snapshot ? snapshot.players.map(p => p.name).sort((a, b) => a.localeCompare(b)) : [];
  }

  function label(item) {
    return spaceMap.describe(item)[0];
  }

  function formatPoint(point) {
    return point.map(v => Math.round(v)).join(", ");
  }

  function close() {
    menu.classList.add("hidden");
    menu.replaceChildren();
  }

  function open(x, y, nodes) {
    menu.replaceChildren(...nodes);
    menu.classList.remove("hidden");
    const stage = canvas.parentElement.getBoundingClientRect();
    const left = Math.max(4, Math.min(x, stage.width - menu.offsetWidth - 4));
    const top = Math.max(4, Math.min(y, stage.height - menu.offsetHeight - 4));
    menu.style.left = left + "px";
    menu.style.top = top + "px";
  }

  function button(text, action, extra = {}) {
    return el("button", { type: "button", class: "map-menu-item" + (extra.danger ? " danger" : ""), "data-perm": extra.perm, text, onclick: () => { close(); action(); } });
  }

  function heading(text) {
    return el("div", { class: "map-menu-title", text });
  }

  function teleportButtons(target) {
    const names = players();
    if (!names.length) return [el("div", { class: "map-menu-note", "data-perm": "teleport", text: "No players online to teleport" })];
    return [el("div", { class: "map-menu-note", "data-perm": "teleport", text: "Teleport here:" }), ...names.map(name => button(name, () => teleport(name, target), { perm: "teleport" }))];
  }

  function context({ item, point, x, y }) {
    const nodes = [];
    if (isEntity(item)) {
      nodes.push(heading(label(item)));
      nodes.push(...teleportButtons({ entity: item.id }));
      nodes.push(protectButton(item), button(`Delete ${item.type}…`, () => remove(item), { danger: true, perm: "editWorld" }));
    } else {
      nodes.push(heading(`Point ${formatPoint(point)}`));
      nodes.push(...teleportButtons({ at: point }));
    }
    nodes.push(button("Undo last delete", undo, { perm: "editWorld" }));
    open(x, y, nodes);
  }

  function protectButton(item) {
    const isProtected = (item.flags & FLAG_PROTECTED) !== 0;
    return button(isProtected ? "Unprotect" : "Protect", () => protect(item, !isProtected), { perm: "editWorld" });
  }

  function actions(item) {
    if (!isEntity(item)) return [];
    const names = players();
    const select = el("select", { "aria-label": "Player to teleport", "data-perm": "teleport", onchange: event => { chosen = event.target.value; } }, ...names.map(name => el("option", { value: name, text: name })));
    if (names.includes(chosen)) select.value = chosen;
    const nodes = [];
    if (names.length) nodes.push(select, el("button", { type: "button", class: "btn small", "data-perm": "teleport", text: "Teleport here", onclick: () => teleport(select.value, { entity: item.id }) }));
    const isProtected = (item.flags & FLAG_PROTECTED) !== 0;
    nodes.push(
      el("button", { type: "button", class: "btn small ghost", "data-perm": "editWorld", text: isProtected ? "Unprotect" : "Protect", onclick: () => protect(item, !isProtected) }),
      el("button", { type: "button", class: "btn small danger", "data-perm": "editWorld", text: "Delete", onclick: () => remove(item) }));
    return nodes;
  }

  async function send(path, body) {
    const result = await run(() => api(path, body));
    if (!result) return;
    toast(result.message || "Done");
    setTimeout(() => spaceMap.refresh(), REFRESH_DELAY_MS);
  }

  function teleport(player, target) {
    if (!player) return;
    send("/map/teleport", { player, entity: target.entity, at: target.at });
  }

  function protect(item, value) {
    send("/map/protect", { entity: item.id, protect: value });
  }

  async function remove(item) {
    if (!(await confirmAction(`Delete ${label(item)}? It can be brought back with "Undo last delete" (also /structure undo) until the server restarts.`))) return;
    send("/map/delete", { entity: item.id });
  }

  function undo() {
    send("/map/undo-delete", {});
  }

  spaceMap.extend({ context, actions });

  return { close };
})();
