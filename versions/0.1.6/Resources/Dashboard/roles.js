"use strict";

const dashboardAccess = (() => {
  let permissions = new Set();
  let role = "";
  let maxBanMinutes = 10080;

  function apply(info) {
    for (const name of [...document.body.classList]) {
      if (name.startsWith("can-")) document.body.classList.remove(name);
    }
    permissions = new Set(info?.permissions || []);
    role = info?.role || "";
    maxBanMinutes = info?.maxModeratorBanMinutes || maxBanMinutes;
    for (const permission of permissions) document.body.classList.add(`can-${permission}`);
    if (info?.user) $("#who").textContent = `Signed in as ${info.user}${role ? ` (${role})` : ""}`;
    document.dispatchEvent(new CustomEvent("dashboard-access", { detail: { role, permissions: [...permissions] } }));
  }

  async function load() {
    try {
      apply(await api("/state"));
    } catch {
      apply(null);
    }
  }

  function can(permission) {
    return permissions.has(permission);
  }

  return { load, can, role: () => role, maxBanMinutes: () => maxBanMinutes };
})();
