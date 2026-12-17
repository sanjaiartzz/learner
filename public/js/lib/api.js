// Minimal client for the studio JSON API (saved packs and custom tasks).

async function request(path, options = {}) {
  const init = { method: options.method || "GET", headers: { Accept: "application/json" } };
  if (options.body !== undefined) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(options.body);
  }
  let res;
  try {
    res = await fetch(path, init);
  } catch {
    throw new Error("Cannot reach the studio server. Check that it is running, then try again.");
  }
  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const message = data && typeof data.error === "string" ? data.error : `Request failed (${res.status}).`;
    throw new Error(message);
  }
  return data || {};
}

export const api = {
  health: () => request("/api/health"),
  listPacks: () => request("/api/packs"),
  createPack: (pack) => request("/api/packs", { method: "POST", body: pack }),
  updatePack: (id, patch) => request(`/api/packs/${encodeURIComponent(id)}`, { method: "PUT", body: patch }),
  deletePack: (id) => request(`/api/packs/${encodeURIComponent(id)}`, { method: "DELETE" }),
  listCustomTasks: () => request("/api/custom-tasks"),
  createCustomTask: (task) => request("/api/custom-tasks", { method: "POST", body: task }),
  updateCustomTask: (id, task) => request(`/api/custom-tasks/${encodeURIComponent(id)}`, { method: "PUT", body: task }),
  deleteCustomTask: (id) => request(`/api/custom-tasks/${encodeURIComponent(id)}`, { method: "DELETE" }),
};
