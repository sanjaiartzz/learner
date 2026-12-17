// Shared block helpers for the chapter study notes.
export const p = (text) => ({ type: "p", text });
export const cmd = (command, output = "", label = "bash") => ({ type: "cmd", cmd: command, output, label });
export const table = (headers, rows) => ({ type: "table", headers, rows });
export const list = (items, ordered = false) => ({ type: "list", items, ordered });
export const tip = (title, text) => ({ type: "tip", title, text });
export const warn = (title, text) => ({ type: "warn", title, text });
export const note = (title, text) => ({ type: "note", title, text });
