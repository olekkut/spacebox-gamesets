"use strict";

const contentView = (() => {
  const form = $("#content-form");
  let data = null;
  let order = [];

  function packRow(pack) {
    const selected = order.includes(pack.id);
    const position = order.indexOf(pack.id);
    const move = (delta) => {
      const target = position + delta;
      if (target < 0 || target >= order.length) return;
      [order[position], order[target]] = [order[target], order[position]];
      renderPacks();
    };
    const toggle = el("input", { type: "checkbox", "aria-label": pack.name, onchange: event => {
      if (event.target.checked) order.push(pack.id);
      else order = order.filter(id => id !== pack.id);
      renderPacks();
    } });
    toggle.checked = selected;
    const details = [pack.version && `v${pack.version}`, pack.author && `by ${pack.author}`, `${pack.textures} textures`].filter(Boolean).join(", ");
    return el("div", { class: "rule-row" },
      el("div", { class: "rule-text" }, el("b", { text: pack.name }), el("span", { class: "hint", text: [details, pack.description].filter(Boolean).join(" · ") })),
      el("div", { class: "rule-control" },
        selected ? el("button", { class: "btn small", type: "button", title: "Higher", text: "↑", disabled: position === 0, onclick: () => move(-1) }) : null,
        selected ? el("button", { class: "btn small", type: "button", title: "Lower", text: "↓", disabled: position === order.length - 1, onclick: () => move(1) }) : null,
        el("label", { class: "switch" }, toggle, el("span"))));
  }

  function renderPacks() {
    const packs = data.packs;
    const sorted = [...order.map(id => packs.find(p => p.id === id)).filter(Boolean), ...packs.filter(p => !order.includes(p.id))];
    $("#content-packs").replaceChildren(...(sorted.length
      ? sorted.map(packRow)
      : [el("p", { class: "hint", text: "No texture packs installed (Mods/TexturePacks)." })]));
  }

  function renderGameSetInfo() {
    const gameSet = data.gameSets.find(g => g.id === form.modId.value);
    $("#content-gameset-info").textContent = gameSet
      ? [gameSet.version && `v${gameSet.version}`, gameSet.author && `by ${gameSet.author}`, `folder ${gameSet.folder}`, gameSet.description].filter(Boolean).join(" · ")
      : "";
  }

  async function load() {
    const result = await run(() => api("/content"));
    if (!result) return;
    data = result;
    order = (data.texturePacks || []).filter(id => data.packs.some(p => p.id === id));
    const options = data.gameSets.map(g => el("option", { value: g.id, text: g.name === g.id ? g.id : `${g.name} (${g.id})` }));
    if (!data.gameSets.some(g => g.id === data.modId)) options.unshift(el("option", { value: data.modId, text: `${data.modId} (not installed)` }));
    form.modId.replaceChildren(...options);
    form.modId.value = data.modId;
    $("#content-world").textContent = data.worldModId ? `The current world uses ${data.worldModId}.` : "";
    $("#content-extensions").textContent = data.extensions.length
      ? data.extensions.map(e => `${e.name}${e.version ? ` v${e.version}` : ""} (for ${e.extends})`).join(", ")
      : "None";
    renderGameSetInfo();
    renderPacks();
  }

  form.modId.addEventListener("change", renderGameSetInfo);

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const result = await run(() => api("/content", { modId: form.modId.value, texturePacks: order }), "Saved");
    if (result?.restartRequired) toast("Restart the server to apply the GameSet and texture packs");
    if (result) load();
  });

  return { load };
})();
