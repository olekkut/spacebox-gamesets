"use strict";

const mapLive = (() => {
  const STORAGE_KEY = "spacebox.dashboard.mapLive";
  const toggle = $("#map-live");
  let initial = true;

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) toggle.checked = saved === "1";
  } catch { }

  function isShown() {
    return state.view === "map" && !document.hidden;
  }

  function tick() {
    if (!isShown() || !(toggle.checked || initial)) return;
    initial = false;
    spaceMap.refresh();
  }

  toggle.addEventListener("change", () => {
    try { localStorage.setItem(STORAGE_KEY, toggle.checked ? "1" : "0"); } catch { }
    if (toggle.checked && isShown()) spaceMap.refresh();
  });

  document.addEventListener("visibilitychange", () => {
    if (toggle.checked && isShown()) spaceMap.refresh();
  });

  return { tick, start: () => { initial = true; } };
})();
