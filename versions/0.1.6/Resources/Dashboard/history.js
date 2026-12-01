"use strict";

const historyView = (() => {
  const LABELS = {
    join: "Joined", leave: "Left", death: "Died", kick: "Kicked", ban: "Banned", unban: "Unbanned", mute: "Muted", unmute: "Unmuted",
    gamemode: "Game mode", teleport: "Teleported", delete: "Deleted", restore: "Restored", protect: "Protected", unprotect: "Unprotected",
    items: "Items", stats: "Stats", revive: "Revived", rollback: "Rolled back"
  };
  const TONES = { death: "red", kick: "red", ban: "red", mute: "red", delete: "red" };
  const form = $("#history-filter");
  let typesLoaded = false;

  const journal = createJournal({
    form,
    table: $("#history-table"),
    pager: $("#history-pager"),
    path: "/history",
    field: "events",
    header: ["Time", "Event", "Player", "By", "Details"],
    empty: "No events",
    row,
    loaded: fillTypes
  });

  function label(type) {
    return LABELS[type] || type;
  }

  function row(event) {
    return el("tr", {},
      el("td", { class: "faint", text: formatTime(event.time) }),
      el("td", { "data-label": "Event" }, el("span", { class: `tag ${TONES[event.type] || ""}`, text: label(event.type) })),
      el("td", { "data-label": "Player" }, event.player ? playerLink(event.player) : "—"),
      el("td", { "data-label": "By", class: "faint", text: event.actor || "" }),
      el("td", { "data-label": "Details", class: "journal-text", text: event.detail || "" }));
  }

  function fillTypes(data) {
    if (typesLoaded || !data.types) return;
    typesLoaded = true;
    form.elements.type.append(...data.types.map(type => el("option", { value: type, text: label(type) })));
  }

  function show() {
    journal.reset();
  }

  function forPlayer(name) {
    clearForm(form);
    form.elements.player.value = name;
    switchView("history");
  }

  return { show, forPlayer, row };
})();
