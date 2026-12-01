"use strict";

const accountsView = (() => {
  const addForm = $("#account-add-form");
  const passwordForm = $("#account-password-form");
  let roles = ["Viewer", "Moderator", "Admin"];

  function roleOptions(selected) {
    return roles.map(role => el("option", { value: role, text: role, selected: role === selected }));
  }

  function roleSelect(account) {
    const select = el("select", { class: "mode-select", "aria-label": `Role of ${account.name}` }, ...roleOptions(account.role));
    select.addEventListener("change", async () => {
      const role = select.value;
      if (!(await confirmAction(`Make ${account.name} ${role}?`))) { select.value = account.role; return; }
      const result = await run(() => api("/accounts/role", { name: account.name, role }), `${account.name} is now ${role}`);
      if (!result) select.value = account.role;
      if (result && account.self) dashboardAccess.load();
      load();
    });
    return select;
  }

  function row(account) {
    return el("tr", {},
      el("td", {}, account.name, account.self ? el("span", { class: "tag", text: "you" }) : null),
      el("td", { "data-label": "Role" }, roleSelect(account)),
      el("td", { "data-label": "Created", class: "faint", text: account.created ? formatTime(Date.parse(account.created)) : "—" }),
      el("td", {}, account.self ? null : el("button", { class: "btn small danger", type: "button", text: "Delete", onclick: () => remove(account.name) })));
  }

  async function load() {
    const data = await run(() => api("/accounts"));
    if (!data) return;
    roles = data.roles || roles;
    $("#accounts-table").replaceChildren(
      el("tr", {}, ...["Name", "Role", "Created", ""].map(text => el("th", { text }))),
      ...data.accounts.map(row));
    addForm.elements.role.replaceChildren(...roleOptions("Viewer"));
    const names = data.accounts.map(account => el("option", { value: account.name, text: account.name }));
    passwordForm.elements.name.replaceChildren(...names);
  }

  async function remove(name) {
    if (!(await confirmAction(`Delete the dashboard account ${name}? It is logged out at once.`))) return;
    await run(() => api("/accounts/remove", { name }), `${name} was deleted`);
    load();
  }

  addForm.addEventListener("submit", async event => {
    event.preventDefault();
    const data = formToObject(addForm);
    if (data.password !== data.password2) { toast("The passwords do not match", true); return; }
    const result = await run(() => api("/accounts/add", { name: data.name, password: data.password, role: data.role }), `${data.name} was created`);
    if (!result) return;
    addForm.reset();
    load();
  });

  passwordForm.addEventListener("submit", async event => {
    event.preventDefault();
    const data = formToObject(passwordForm);
    if (data.password !== data.password2) { toast("The passwords do not match", true); return; }
    const result = await run(() => api("/accounts/password", { name: data.name, password: data.password }), `New password for ${data.name} saved`);
    if (!result) return;
    passwordForm.reset();
    if (result.self) showAuth(false);
  });

  return { show: load };
})();
