"use strict";

const mapLayers = (() => {
  const STORAGE_KEY = "spacebox.dashboard.mapLayers";
  const COLORS = { mob: "#ff5a5a", drop: "#ffd75a" };
  const enabled = { mobs: false, drops: false };

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    enabled.mobs = saved.mobs === true;
    enabled.drops = saved.drops === true;
  } catch { }

  const filters = document.querySelector(".map-filters");
  if (filters) {
    filters.append(toggle("mobs", "Mobs", "Show mobs with their health inside the shown radius"), toggle("drops", "Drops", "Show dropped items inside the shown radius"));
  }

  document.querySelector(".map-legend")?.append(
    el("span", {}, el("i", { class: "mob-icon" }), "mob with health"),
    el("span", {}, el("i", { class: "drop-icon" }), "dropped item"));

  function toggle(key, label, title) {
    const input = el("input", { type: "checkbox" });
    input.checked = enabled[key];
    input.addEventListener("change", () => {
      enabled[key] = input.checked;
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(enabled)); } catch { }
      spaceMap.refresh();
    });
    return el("label", { title }, input, " " + label);
  }

  const extension = { query, apply, stats, isVisible, drawItem, describe };

  function query() {
    const layers = Object.keys(enabled).filter(key => enabled[key]);
    return layers.length ? `&layers=${layers.join(",")}` : "";
  }

  function local(position, offset) {
    return [position[0] + offset[0], position[1] + offset[1], position[2] + offset[2]];
  }

  function apply(snapshot, offset, items) {
    if (enabled.mobs) (snapshot.mobs || []).forEach((mob, index) => items.push({ ext: extension, type: "mob", id: `mob${index}`, p: local(mob.position, offset), r: 0, name: mob.type, health: mob.health, maxHealth: mob.maxHealth }));
    if (enabled.drops) (snapshot.drops || []).forEach((drop, index) => items.push({ ext: extension, type: "drop", id: `drop${index}`, p: local(drop.position, offset), r: 0, name: drop.item, count: drop.count }));
  }

  function stats(snapshot) {
    const parts = [];
    if (enabled.mobs && snapshot.mobs) parts.push(`${snapshot.mobs.length} mobs` + (snapshot.hiddenMobs ? ` (+${snapshot.hiddenMobs} not shown)` : ""));
    if (enabled.drops && snapshot.drops) parts.push(`${snapshot.drops.length} drops` + (snapshot.hiddenDrops ? ` (+${snapshot.hiddenDrops} not shown)` : ""));
    return parts;
  }

  function isVisible(item) {
    return item.type === "mob" ? enabled.mobs : enabled.drops;
  }

  function drawItem(ctx, item) {
    const s = item.screen;
    ctx.strokeStyle = "#07090e";
    ctx.lineWidth = 1.5;
    ctx.fillStyle = COLORS[item.type];
    if (item.type === "mob") {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - 5);
      ctx.lineTo(s.x + 5, s.y + 4);
      ctx.lineTo(s.x - 5, s.y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      const share = item.maxHealth > 0 ? Math.max(0, Math.min(1, item.health / item.maxHealth)) : 0;
      ctx.fillStyle = "rgba(7,9,14,0.8)";
      ctx.fillRect(s.x - 6, s.y + 6, 12, 3);
      ctx.fillStyle = share > 0.5 ? "#6edc6e" : share > 0.25 ? "#ffc428" : "#ff6b5a";
      ctx.fillRect(s.x - 6, s.y + 6, 12 * share, 3);
    } else {
      ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
      ctx.strokeRect(s.x - 3, s.y - 3, 6, 6);
    }
  }

  function position(item) {
    const origin = spaceMap.current().origin;
    return origin ? "at " + item.p.map((v, i) => Math.round(v + origin[i])).join(", ") : "";
  }

  function describe(item) {
    if (item.type === "mob") return [`Mob ${item.name}`, `health ${item.health} / ${item.maxHealth}`, position(item)];
    return [`Drop: ${item.name}`, `count ${item.count}`, position(item)];
  }

  spaceMap.extend(extension);

  return { enabled };
})();
