// View 4: database-backed saved lab packs and custom task library.
import { chapters, chapterByNumber } from "../data/chapters.js";
import { restoreQueue, createCustomQueueItem, queueMeta } from "../lib/taskEngine.js";
import { api } from "../lib/api.js";
import { icon } from "../lib/icons.js";
import { esc, bindCodeActions, codeBlock, formatDate } from "../lib/dom.js";

function badgeList(numbers, cls, prefix) {
  if (!numbers || !numbers.length) return "";
  const sorted = [...new Set(numbers.map(Number))].filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  return sorted.slice(0, 24).map((n) => `<span class="badge ${cls}">${prefix} ${n}</span>`).join("") + (sorted.length > 24 ? `<span class="badge">+${sorted.length - 24}</span>` : "");
}

function chapterSelect(selected, attr) {
  return `<option value="">No chapter</option>${chapters
    .map((c) => `<option value="${c.number}" ${String(selected ?? "") === String(c.number) ? "selected" : ""}>Ch ${c.number} · ${esc(c.title)}</option>`)
    .join("")}`;
}

function packCard(pack, lib) {
  const editing = lib.editingPack && lib.editingPack.id === pack.id;
  const editingHtml = editing
    ? `<div class="edit-box">
        <div class="field">
          <label>Pack name</label>
          <input type="text" maxlength="120" data-edit-pack="name" value="${esc(lib.editingPack.name)}" autocomplete="off">
        </div>
        <div class="field">
          <label>Description</label>
          <input type="text" maxlength="600" data-edit-pack="description" value="${esc(lib.editingPack.description)}" autocomplete="off">
        </div>
        <div class="row wrap">
          <button type="button" class="btn small green" data-action="save-pack-edit">${icon("check", 14)} Save changes</button>
          <button type="button" class="btn small" data-action="cancel-pack-edit">Cancel</button>
        </div>
      </div>`
    : "";
  return `<article class="pack-card" data-pack-card="${esc(pack.id)}">
    <div class="row spread wrap" style="gap:0.4rem">
      <h4>${esc(pack.name)}</h4>
      <span class="badge ok">${pack.taskCount} task${pack.taskCount === 1 ? "" : "s"}</span>
    </div>
    ${pack.description ? `<p>${esc(pack.description)}</p>` : `<p class="faint">No description.</p>`}
    <div class="chips">
      ${badgeList(pack.dayTags, "day", "Day")}
      ${badgeList(pack.chapterTags, "ch", "Ch")}
    </div>
    <div class="card-meta">
      <span>${icon("clock", 13)} Saved ${esc(formatDate(pack.createdAt))}</span>
      ${pack.updatedAt && pack.updatedAt !== pack.createdAt ? `<span>· Updated ${esc(formatDate(pack.updatedAt))}</span>` : ""}
    </div>
    <div class="card-actions">
      <button type="button" class="btn small primary" data-action="view-pack" data-id="${esc(pack.id)}">${icon("terminal", 14)} View scripts</button>
      <button type="button" class="btn small green" data-action="load-pack" data-id="${esc(pack.id)}">${icon("wand", 14)} Load to Generator</button>
      <button type="button" class="btn small" data-action="edit-pack" data-id="${esc(pack.id)}">${icon("edit", 14)} Edit</button>
      <button type="button" class="btn small danger" data-action="delete-pack" data-id="${esc(pack.id)}">${icon("trash", 14)} Delete</button>
    </div>
    ${editingHtml}
  </article>`;
}

function customCard(task, lib) {
  const editing = lib.editingCustom && lib.editingCustom.id === task.id;
  const chapter = task.chapter ? chapterByNumber.get(Number(task.chapter)) : null;
  const preview = String(task.instructions || "").replace(/\s+/g, " ").slice(0, 220);
  const editingHtml = editing
    ? `<div class="edit-box">
        <div class="field">
          <label>Title</label>
          <input type="text" maxlength="120" data-edit-custom="title" value="${esc(lib.editingCustom.title)}" autocomplete="off">
        </div>
        <div class="field">
          <label>Chapter</label>
          <select data-edit-custom="chapter">${chapterSelect(lib.editingCustom.chapter, "")}</select>
        </div>
        <div class="field">
          <label>Student instructions</label>
          <textarea rows="4" data-edit-custom="instructions">${esc(lib.editingCustom.instructions)}</textarea>
        </div>
        <div class="field">
          <label>Setup commands (optional)</label>
          <textarea rows="3" class="mono" data-edit-custom="setupCommands" spellcheck="false">${esc(lib.editingCustom.setupCommands)}</textarea>
        </div>
        <div class="field">
          <label>Check command (optional, exit 0 = pass)</label>
          <textarea rows="2" class="mono" data-edit-custom="checkCommand" spellcheck="false">${esc(lib.editingCustom.checkCommand)}</textarea>
        </div>
        <div class="row wrap">
          <button type="button" class="btn small green" data-action="save-custom-edit">${icon("check", 14)} Save changes</button>
          <button type="button" class="btn small" data-action="cancel-custom-edit">Cancel</button>
        </div>
      </div>`
    : "";
  return `<article class="custom-card" data-custom-card="${esc(task.id)}">
    <div class="row spread wrap" style="gap:0.4rem">
      <h4>${esc(task.title)}</h4>
      <span class="badge">Custom</span>
    </div>
    <div class="chips">
      ${chapter ? `<span class="badge day">Day ${chapter.day}</span><span class="badge ch">Ch ${chapter.number} · ${esc(chapter.shortTitle || chapter.title)}</span>` : `<span class="badge">No chapter</span>`}
      ${task.setupCommands ? `<span class="badge ok">Setup commands</span>` : ""}
      ${task.checkCommand ? `<span class="badge ok">Auto-check</span>` : `<span class="badge amber">Manual review</span>`}
    </div>
    <p>${esc(preview)}${String(task.instructions || "").length > 220 ? "…" : ""}</p>
    <div class="card-meta"><span>${icon("clock", 13)} Updated ${esc(formatDate(task.updatedAt || task.createdAt))}</span></div>
    <div class="card-actions">
      <button type="button" class="btn small primary" data-action="add-custom-queue" data-id="${esc(task.id)}">${icon("plus", 14)} Add to Lab Queue</button>
      <button type="button" class="btn small" data-action="view-custom" data-id="${esc(task.id)}">${icon("terminal", 14)} View</button>
      <button type="button" class="btn small" data-action="edit-custom" data-id="${esc(task.id)}">${icon("edit", 14)} Edit</button>
      <button type="button" class="btn small danger" data-action="delete-custom" data-id="${esc(task.id)}">${icon("trash", 14)} Delete</button>
    </div>
    ${editingHtml}
  </article>`;
}

function newCustomForm(lib) {
  const c = lib.creatingCustom;
  return `<div class="card" id="new-custom-form" style="margin-bottom:1rem">
    <div class="section-head">
      <div><h3>New custom task</h3><p>Saved to the database and ready to add to any lab queue.</p></div>
      <button type="button" class="btn small" data-action="cancel-new-custom">${icon("x", 14)} Close</button>
    </div>
    <div class="form-grid">
      <div class="field span-2">
        <label>Title</label>
        <input type="text" maxlength="120" data-new-custom="title" value="${esc(c.title)}" autocomplete="off" placeholder="For example: Configure a backup directory">
      </div>
      <div class="field">
        <label>Chapter (optional)</label>
        <select data-new-custom="chapter">${chapterSelect(c.chapter, "")}</select>
      </div>
      <div class="field span-all">
        <label>Student instructions</label>
        <textarea rows="4" data-new-custom="instructions" placeholder="Write the exact steps and requirements…">${esc(c.instructions)}</textarea>
      </div>
      <div class="field span-all">
        <label>Setup commands (optional, run as root)</label>
        <textarea rows="3" class="mono" data-new-custom="setupCommands" spellcheck="false" placeholder="mkdir -p /opt/backup&#10;groupadd -f backup">${esc(c.setupCommands)}</textarea>
      </div>
      <div class="field span-all">
        <label>Check command (optional, exit 0 = pass)</label>
        <textarea rows="2" class="mono" data-new-custom="checkCommand" spellcheck="false" placeholder="test -d /opt/backup">${esc(c.checkCommand)}</textarea>
      </div>
    </div>
    <div class="row wrap" style="margin-top:0.8rem">
      <button type="button" class="btn green" data-action="save-new-custom">${icon("save", 15)} Save custom task</button>
    </div>
  </div>`;
}

function modalHtml(lib) {
  const modal = lib.modal;
  if (!modal) return "";
  if (modal.type === "pack") {
    const pack = lib.packs.find((p) => p.id === modal.id);
    if (!pack) return "";
    const tab = modal.tab || "student";
    const tabs = [
      { key: "student", label: "student_tasks.txt" },
      { key: "setup", label: "setup_lab.sh" },
      { key: "verify", label: "verify_lab.sh" },
    ];
    return `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal" role="dialog" aria-modal="true" aria-label="Saved pack scripts: ${esc(pack.name)}">
        <div class="modal-head">
          <div>
            <h3>${esc(pack.name)}</h3>
            <div class="chips" style="margin-top:0.3rem">
              <span class="badge ok">${pack.taskCount} task${pack.taskCount === 1 ? "" : "s"}</span>
              ${badgeList(pack.dayTags, "day", "Day")}
              ${badgeList(pack.chapterTags, "ch", "Ch")}
            </div>
          </div>
          <button type="button" class="btn small" data-action="close-modal">${icon("x", 15)} Close</button>
        </div>
        <div class="modal-body">
          <div class="tabs" role="tablist" aria-label="Pack scripts">
            ${tabs
              .map((t) => `<button type="button" class="tab-btn" role="tab" data-action="modal-tab" data-tab="${t.key}" aria-selected="${tab === t.key}">${t.label}</button>`)
              .join("")}
          </div>
          ${tabs
            .map((t) => {
              const content = (pack.scripts && pack.scripts[t.key]) || "";
              return `<div data-modal-panel="${t.key}" ${tab === t.key ? "" : "hidden"}>
                ${codeBlock(`modal-script-${t.key}`, t.label, content, "", { filename: t.label })}
              </div>`;
            })
            .join("")}
          <p class="small faint">Saved ${esc(formatDate(pack.createdAt))}. Copy or download each script, or use “Load to Generator” to restore this queue with its saved parameters.</p>
        </div>
      </div>
    </div>`;
  }
  if (modal.type === "custom") {
    const task = lib.customTasks.find((t) => t.id === modal.id);
    if (!task) return "";
    const chapter = task.chapter ? chapterByNumber.get(Number(task.chapter)) : null;
    return `<div class="modal-backdrop" data-modal-backdrop>
      <div class="modal" role="dialog" aria-modal="true" aria-label="Custom task: ${esc(task.title)}">
        <div class="modal-head">
          <div>
            <h3>${esc(task.title)}</h3>
            <div class="chips" style="margin-top:0.3rem">
              ${chapter ? `<span class="badge day">Day ${chapter.day}</span><span class="badge ch">Ch ${chapter.number} · ${esc(chapter.shortTitle || chapter.title)}</span>` : `<span class="badge">No chapter</span>`}
            </div>
          </div>
          <button type="button" class="btn small" data-action="close-modal">${icon("x", 15)} Close</button>
        </div>
        <div class="modal-body stack">
          <div>
            <h4>Student instructions</h4>
            <pre class="code-pre" style="border:1px solid var(--line);border-radius:10px;white-space:pre-wrap" id="modal-custom-instructions">${esc(task.instructions)}</pre>
            <div class="row" style="margin-top:0.4rem"><button type="button" class="btn small ghost" data-copy="modal-custom-instructions">Copy instructions</button></div>
          </div>
          ${task.setupCommands ? `<div><h4>Setup commands (optional)</h4>${codeBlock("modal-custom-setup", "setup commands", task.setupCommands, "", { filename: "custom-setup.sh" })}</div>` : ""}
          ${task.checkCommand ? `<div><h4>Check command (optional)</h4>${codeBlock("modal-custom-check", "check command", task.checkCommand, "", { filename: "custom-check.sh" })}</div>` : `<p class="small faint">This custom task has no check command, so verify_lab.sh reports it for manual review.</p>`}
          <div class="row wrap">
            <button type="button" class="btn primary" data-action="add-custom-queue" data-id="${esc(task.id)}">${icon("plus", 15)} Add to Lab Queue</button>
          </div>
        </div>
      </div>
    </div>`;
  }
  return "";
}

export function renderLibrary(root, ctx) {
  const state = ctx.state;
  const lib = state.library;

  root.innerHTML = `
    <section class="hero">
      <span class="eyebrow">${icon("archive", 14)} Saved library · database backed</span>
      <h1>Saved lab packs &amp; custom task library</h1>
      <p>Every pack you save from the generator is stored in the studio database together with its three scripts. Custom tasks live in their own table. Reload a pack into the generator, view and copy its scripts, edit names or details, or delete what you no longer need.</p>
    </section>
    <div id="library-msg" class="notice info" role="status" hidden style="margin-bottom:1rem"></div>
    <div id="library-body"></div>
    <div id="modal-root"></div>
  `;

  const bodyEl = root.querySelector("#library-body");
  const modalEl = root.querySelector("#modal-root");
  const msgEl = root.querySelector("#library-msg");

  function setMessage(kind, text) {
    lib.message = { kind, text };
    paint();
  }

  function showMessage() {
    const m = lib.message;
    msgEl.hidden = !m.text;
    msgEl.className = `notice ${m.kind || "info"}`;
    msgEl.textContent = m.text || "";
  }

  function paint() {
    showMessage();
    const meta = queueMeta(state.gen.queue);
    if (lib.loading && !lib.loaded) {
      bodyEl.innerHTML = `<div class="empty"><strong>Loading the library…</strong>Reading saved packs and custom tasks from the studio database.</div>`;
      modalEl.innerHTML = "";
      return;
    }
    if (lib.error && !lib.loaded) {
      bodyEl.innerHTML = `<div class="notice error" style="margin-bottom:1rem">${esc(lib.error)}</div>
        <button type="button" class="btn primary" data-action="reload-library">${icon("search", 15)} Try again</button>`;
      modalEl.innerHTML = "";
      return;
    }
    const newForm = lib.creatingCustom ? newCustomForm(lib) : "";
    bodyEl.innerHTML = `
      <section class="section" aria-labelledby="packs-title">
        <div class="section-head">
          <div>
            <h2 id="packs-title">${icon("archive", 19)} Saved lab packs</h2>
            <p>${lib.packs.length ? `${lib.packs.length} pack${lib.packs.length === 1 ? "" : "s"} stored in the database. Newest updated first.` : "No saved packs yet."}</p>
          </div>
          <button type="button" class="btn small" data-action="reload-library">${icon("search", 14)} Refresh</button>
        </div>
        ${
          lib.packs.length
            ? `<div class="pack-grid">${lib.packs.map((p) => packCard(p, lib)).join("")}</div>`
            : `<div class="empty"><strong>No saved packs yet</strong>Build a queue in the Lab Generator and use “Save Pack to Library”. It will appear here with its student, setup and verify scripts.<br><br><button type="button" class="btn primary" data-action="go-generator">${icon("wand", 15)} Open Lab Generator</button></div>`
        }
      </section>

      <section class="section" aria-labelledby="customs-title">
        <div class="section-head">
          <div>
            <h2 id="customs-title">${icon("terminal", 19)} Custom task library</h2>
            <p>${lib.customTasks.length ? `${lib.customTasks.length} custom task${lib.customTasks.length === 1 ? "" : "s"} stored in the database.` : "No custom tasks saved yet."}</p>
          </div>
          <button type="button" class="btn small green" data-action="new-custom">${icon("plus", 14)} New custom task</button>
        </div>
        ${newForm}
        ${
          lib.customTasks.length
            ? `<div class="custom-grid">${lib.customTasks.map((t) => customCard(t, lib)).join("")}</div>`
            : `<div class="empty"><strong>No custom tasks yet</strong>Write a task in the Lab Generator custom form and choose “Save to Custom Library”, or use “New custom task” above.</div>`
        }
      </section>

      <section class="section">
        <div class="card">
          <div class="row spread wrap">
            <div>
              <h3 style="margin-bottom:0.15rem">Current generator queue</h3>
              <p class="small subtle" style="margin:0">${meta.taskCount ? `${meta.taskCount} task${meta.taskCount === 1 ? "" : "s"} · Days ${meta.days.join(", ") || "—"} · ${meta.chapters.length} chapter${meta.chapters.length === 1 ? "" : "s"}` : "The generator queue is empty."}</p>
            </div>
            <button type="button" class="btn" data-action="go-generator">${icon("wand", 15)} Open Lab Generator</button>
          </div>
        </div>
      </section>
    `;
    modalEl.innerHTML = modalHtml(lib);
    bindCodeActions(root);
  }

  async function load() {
    lib.loading = true;
    lib.error = "";
    paint();
    try {
      const [packsRes, customsRes] = await Promise.all([api.listPacks(), api.listCustomTasks()]);
      lib.packs = Array.isArray(packsRes.packs) ? packsRes.packs : [];
      lib.customTasks = Array.isArray(customsRes.customTasks) ? customsRes.customTasks : [];
      lib.loaded = true;
    } catch (error) {
      lib.error = error.message || "Could not load the library.";
    } finally {
      lib.loading = false;
      paint();
    }
  }

  function findPack(id) {
    return lib.packs.find((p) => p.id === id);
  }
  function findCustom(id) {
    return lib.customTasks.find((t) => t.id === id);
  }

  root.oninput = (event) => {
    const t = event.target;
    if (!t || !t.matches || !t.matches("[data-edit-pack], [data-edit-custom], [data-new-custom]")) return;
    if (t.matches("[data-edit-pack]") && lib.editingPack) {
      lib.editingPack[t.getAttribute("data-edit-pack")] = t.value;
    } else if (t.matches("[data-edit-custom]") && lib.editingCustom) {
      lib.editingCustom[t.getAttribute("data-edit-custom")] = t.value;
    } else if (t.matches("[data-new-custom]") && lib.creatingCustom) {
      lib.creatingCustom[t.getAttribute("data-new-custom")] = t.value;
    }
  };

  root.onkeydown = (event) => {
    if (event.key === "Escape" && lib.modal) {
      lib.modal = null;
      paint();
    }
  };

  root.onclick = async (event) => {
    const t = event.target;
    if (t && t.matches && t.matches("[data-modal-backdrop]") && event.target === t) {
      lib.modal = null;
      paint();
      return;
    }
    const target = event.target.closest("[data-action]");
    if (!target || !root.contains(target)) return;
    const action = target.getAttribute("data-action");
    const id = target.getAttribute("data-id");

    if (action === "reload-library") {
      load();
    } else if (action === "go-generator") {
      ctx.navigate("generator");
    } else if (action === "view-pack") {
      lib.modal = { type: "pack", id, tab: "student" };
      paint();
    } else if (action === "modal-tab") {
      if (lib.modal) {
        lib.modal.tab = target.getAttribute("data-tab") || "student";
        paint();
      }
    } else if (action === "close-modal") {
      lib.modal = null;
      paint();
    } else if (action === "load-pack") {
      const pack = findPack(id);
      if (!pack) return;
      const items = restoreQueue(pack.tasks);
      if (!items.length) {
        setMessage("error", `Pack “${pack.name}” has no tasks that this version can load.`);
        return;
      }
      state.gen.queue = items;
      state.gen.selected = {};
      ctx.refreshScripts();
      lib.message = { kind: "ok", text: `Loaded ${items.length} task${items.length === 1 ? "" : "s"} from “${pack.name}” into the generator queue.` };
      ctx.navigate("generator");
    } else if (action === "edit-pack") {
      const pack = findPack(id);
      if (!pack) return;
      lib.editingPack = { id: pack.id, name: pack.name, description: pack.description || "" };
      lib.editingCustom = null;
      paint();
    } else if (action === "cancel-pack-edit") {
      lib.editingPack = null;
      paint();
    } else if (action === "save-pack-edit") {
      const ep = lib.editingPack;
      if (!ep) return;
      if (!ep.name.trim()) {
        setMessage("error", "The pack name cannot be empty.");
        return;
      }
      target.disabled = true;
      try {
        const res = await api.updatePack(ep.id, { name: ep.name.trim(), description: (ep.description || "").trim() });
        lib.packs = lib.packs.map((p) => (p.id === ep.id ? res.pack : p));
        lib.editingPack = null;
        lib.message = { kind: "ok", text: `Updated pack “${res.pack.name}”.` };
      } catch (error) {
        lib.message = { kind: "error", text: error.message || "Could not update the pack." };
      }
      paint();
    } else if (action === "delete-pack") {
      const pack = findPack(id);
      if (!pack) return;
      if (!window.confirm(`Delete the saved pack “${pack.name}”? This cannot be undone.`)) return;
      try {
        await api.deletePack(id);
        lib.packs = lib.packs.filter((p) => p.id !== id);
        if (lib.modal && lib.modal.id === id) lib.modal = null;
        if (lib.editingPack && lib.editingPack.id === id) lib.editingPack = null;
        lib.message = { kind: "ok", text: `Deleted pack “${pack.name}”.` };
      } catch (error) {
        lib.message = { kind: "error", text: error.message || "Could not delete the pack." };
      }
      paint();
    } else if (action === "add-custom-queue") {
      const task = findCustom(id);
      if (!task) return;
      try {
        const item = createCustomQueueItem({
          title: task.title,
          instructions: task.instructions,
          setupCommands: task.setupCommands || "",
          checkCommand: task.checkCommand || "",
          chapter: task.chapter,
        });
        ctx.addQueueItems([item]);
        lib.modal = null;
        lib.message = { kind: "ok", text: `Added custom task “${item.title}” to the lab queue. Open Lab Generator to see the updated scripts.` };
        paint();
      } catch (error) {
        setMessage("error", error.message || "Could not add the custom task to the queue.");
      }
    } else if (action === "view-custom") {
      lib.modal = { type: "custom", id };
      paint();
    } else if (action === "new-custom") {
      lib.creatingCustom = { title: "", chapter: "", instructions: "", setupCommands: "", checkCommand: "" };
      lib.editingCustom = null;
      lib.editingPack = null;
      paint();
      const first = root.querySelector('#new-custom-form [data-new-custom="title"]');
      if (first) first.focus();
    } else if (action === "cancel-new-custom") {
      lib.creatingCustom = false;
      paint();
    } else if (action === "save-new-custom") {
      const c = lib.creatingCustom;
      if (!c) return;
      if (!c.title.trim() || !c.instructions.trim()) {
        setMessage("error", "A custom task needs a title and student instructions.");
        return;
      }
      target.disabled = true;
      try {
        const res = await api.createCustomTask({
          title: c.title.trim(),
          instructions: c.instructions.trim(),
          setupCommands: c.setupCommands || "",
          checkCommand: c.checkCommand || "",
          chapter: c.chapter === "" ? null : Number(c.chapter),
        });
        lib.customTasks = [res.customTask, ...lib.customTasks.filter((x) => x.id !== res.customTask.id)];
        lib.creatingCustom = false;
        lib.message = { kind: "ok", text: `Saved custom task “${res.customTask.title}” to the library.` };
      } catch (error) {
        lib.message = { kind: "error", text: error.message || "Could not save the custom task." };
      }
      paint();
    } else if (action === "edit-custom") {
      const task = findCustom(id);
      if (!task) return;
      lib.editingCustom = {
        id: task.id,
        title: task.title,
        chapter: task.chapter ?? "",
        instructions: task.instructions || "",
        setupCommands: task.setupCommands || "",
        checkCommand: task.checkCommand || "",
      };
      lib.editingPack = null;
      lib.creatingCustom = false;
      paint();
    } else if (action === "cancel-custom-edit") {
      lib.editingCustom = null;
      paint();
    } else if (action === "save-custom-edit") {
      const ec = lib.editingCustom;
      if (!ec) return;
      if (!ec.title.trim() || !ec.instructions.trim()) {
        setMessage("error", "A custom task needs a title and student instructions.");
        return;
      }
      target.disabled = true;
      try {
        const res = await api.updateCustomTask(ec.id, {
          title: ec.title.trim(),
          instructions: ec.instructions.trim(),
          setupCommands: ec.setupCommands || "",
          checkCommand: ec.checkCommand || "",
          chapter: ec.chapter === "" ? null : Number(ec.chapter),
        });
        lib.customTasks = lib.customTasks.map((x) => (x.id === ec.id ? res.customTask : x));
        lib.editingCustom = null;
        lib.message = { kind: "ok", text: `Updated custom task “${res.customTask.title}”.` };
      } catch (error) {
        lib.message = { kind: "error", text: error.message || "Could not update the custom task." };
      }
      paint();
    } else if (action === "delete-custom") {
      const task = findCustom(id);
      if (!task) return;
      if (!window.confirm(`Delete the custom task “${task.title}”? This cannot be undone.`)) return;
      try {
        await api.deleteCustomTask(id);
        lib.customTasks = lib.customTasks.filter((x) => x.id !== id);
        if (lib.modal && lib.modal.id === id) lib.modal = null;
        if (lib.editingCustom && lib.editingCustom.id === id) lib.editingCustom = null;
        lib.message = { kind: "ok", text: `Deleted custom task “${task.title}”.` };
      } catch (error) {
        lib.message = { kind: "error", text: error.message || "Could not delete the custom task." };
      }
      paint();
    }
  };

  if (!lib.loaded && !lib.loading) {
    load();
  } else {
    paint();
  }
}
