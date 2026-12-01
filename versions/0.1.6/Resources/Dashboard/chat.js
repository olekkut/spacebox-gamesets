"use strict";

const chatView = (() => {
  const form = $("#chat-filter");
  const live = $("#chat-live");

  const journal = createJournal({
    form,
    table: $("#chat-table"),
    pager: $("#chat-pager"),
    path: "/chat",
    field: "lines",
    header: ["Time", "Player", "Message", ""],
    empty: "No messages",
    row
  });

  function row(line) {
    return el("tr", { class: line.muted ? "muted-line" : "" },
      el("td", { class: "faint", text: formatTime(line.time) }),
      el("td", { "data-label": "Player" }, line.player ? playerLink(line.player) : el("span", { class: "tag", text: "server" })),
      el("td", { "data-label": "Message", class: "journal-text", text: line.text }, line.muted ? el("span", { class: "tag red", text: "blocked: muted" }) : null),
      el("td", {}, line.player ? el("div", { class: "actions" },
        el("button", { class: "btn small", type: "button", "data-perm": "mute", text: "Mute", onclick: () => mute(line.player, true) }),
        el("button", { class: "btn small", type: "button", "data-perm": "kick", text: "Kick", onclick: () => moderate("kick", line.player) })) : null));
  }

  function show() {
    journal.reset();
  }

  function poll() {
    if (live.checked && !document.hidden && journal.onFirstPage()) journal.refresh();
  }

  return { show, poll };
})();
