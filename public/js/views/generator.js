// View 3: task bank, random generator, custom task input, lab queue and synchronized scripts.
import { taskBank, taskById } from "../data/taskBank.js";
import { chapters } from "../data/chapters.js";
import {
  createCustomQueueItem,
  createQueueItem,
  defaultParams,
  generatePack,
  generateRandomQueue,
  queueMeta,
  starterQueue,
  validateParam,
  validateParams,
} from "../lib/taskEngine.js";
import { api } from "../lib/api.js";
import { icon } from "../lib/icons.js";
import { esc, bindCodeActions } from "../lib/dom.js";

const TABS = [
  { key: "student", label: "student_tasks.txt", filename: "student_tasks.txt" },
  { key: "setup", label: "setup_lab.sh", filename: "setup_lab.sh" },
  { key: "verify", label: "verify_lab.sh", filename: "verify_lab.sh" },
];

function paramsFor(ctx, task) {
  return ctx.ensureParams(task);
}

function fieldHtml(task, def, value) {
  const errId = `err-${task.id}-${def.key}`;
  const wide = def.wide ? " span-all" : "";
  const attrs = `data-param data-task="${esc(task.id)}" data-key="${esc(def.key)}"`;
  const err = `<div class="error-text" id="${esc(errId)}"></div>`;
  if (def.type === "checkbox") {
    return `<label class="check-inline${wide}"><input type="checkbox" ${attrs} ${value ? "checked" : ""}> ${esc(def.label)}</label>`;
  }
  if (def.type === "select") {
    const options = (def.options || [])
      .map((opt) => {
        const val = typeof opt === "string" ? opt : opt.value;
        const label = typeof opt === "string" ? opt : opt.label || opt.value;
        return `<option value="${esc(val)}" ${String(value) === String(val) ? "selected" : ""}>${esc(label)}</option>`;
      })
      .join("");
    return `<div class="field${wide}">
      <label for="${esc(errId)}-input">${esc(def.label)}</label>
      <select id="${esc(errId)}-input" ${attrs}>${options}</select>
      ${err}
    </div>`;
  }
  const type = def.type === "number" ? "number" : "text";
  const minMax = def.type === "number" ? `${def.min !== undefined ? ` min="${esc(def.min)}"` : ""}${def.max !== undefined ? ` max="${esc(def.max)}"` : ""}${def.step !== undefined ? ` step="${esc(def.step)}"` : ""}` : "";
  return `<div class="field${wide}">
    <label for="${esc(errId)}-input">${esc(def.label)}</label>
    <input id="${esc(errId)}-input" type="${type}" ${attrs} value="${esc(value)}"${minMax} autocomplete="off" spellcheck="false">
    ${def.help ? `<div class="help">${esc(def.help)}</div>` : ""}
    ${err}
  </div>`;
}

function bankCard(task, state, ctx) {
  const params = paramsFor(ctx, task);
  const fields = (task.params || []).map((def) => fieldHtml(task, def, params[def.key])).join("");
  const queued = state.gen.queue.filter((item) => item.taskId === task.id).length;
  return `<article class="task-card ${queued ? "in-queue" : ""}" data-task-card="${esc(task.id)}">
    <div class="task-top">
      <input type="checkbox" data-bank-select="${esc(task.id)}" aria-label="Select ${esc(task.title)}" ${state.gen.selected[task.id] ? "checked" : ""}>
      <div class="grow">
        <div class="chips" style="margin-bottom:0.3rem">
          <span class="badge day">Day ${task.day}</span>
          ${task.chapters.map((c) => `<span class="badge ch">Ch ${c}</span>`).join("")}
          ${queued ? `<span class="badge ok">In queue ×${queued}</span>` : ""}
        </div>
        <h4>${esc(task.title)}</h4>
      </div>
    </div>
    <p class="task-summary">${esc(task.summary)}</p>
    <div class="chips">${(task.tags || []).slice(0, 7).map((t) => `<span class="chip">${esc(t)}</span>`).join("")}</div>
    ${fields ? `<div class="task-params">${fields}</div>` : ""}
    <div class="task-foot">
      <span class="task-msg" data-task-msg="${esc(task.id)}"></span>
      <button type="button" class="btn small primary" data-action="add-task" data-task="${esc(task.id)}">${icon("plus", 14)} Add to Lab Queue</button>
    </div>
  </article>`;
}

export function renderGenerator(root, ctx) {
  const state = ctx.state;
  const gen = state.gen;

  // The view keeps its DOM while open, so bind handlers once per render call.
  root.innerHTML = `
    <section class="hero">
      <span class="eyebrow">${icon("wand", 14)} Cloud lab generator</span>
      <h1>Build a lab pack and generate three ready scripts</h1>
      <p>Pick from ${taskBank.length} pre-made tasks, edit their parameters, randomize a set by day and chapter, or write your own task. Every pack produces a student task sheet, a <code>setup_lab.sh</code> that prepares the VM, and an executable <code>verify_lab.sh</code> that auto-grades with PASS / FAIL.</p>
      <div class="chips">
        <span class="chip green">${icon("list", 14)} ${taskBank.length} pre-made tasks</span>
        <span class="chip">${icon("shield", 14)} Auto-grading verify script</span>
        <span class="chip blue">${icon("server", 14)} Loopback disks for storage labs</span>
      </div>
    </section>
    <div id="gen-message" class="notice info" role="status" hidden style="margin-bottom:1rem"></div>

    <div class="gen-layout">
      <section class="card" id="bank-panel" aria-labelledby="bank-title">
        <div class="panel-title-row">
          <h2 id="bank-title"><span class="step-badge">1</span> Pre-made lab task bank</h2>
          <span class="badge ok">${taskBank.length} tasks</span>
        </div>
        <p class="small subtle">Filter by day, edit any parameter on a card, tick the tasks you want, then add them to the lab queue. Each card can also be added on its own.</p>
        <div class="chips" id="bank-filters" role="group" aria-label="Filter tasks by day" style="margin:0.7rem 0 0.9rem">
          ${[0, 1, 2, 3, 4, 5]
            .map((d) => `<button type="button" class="chip chip-btn ${gen.filterDay === d ? "active" : ""}" data-action="bank-filter" data-day="${d}" aria-pressed="${gen.filterDay === d}">${d === 0 ? "All days" : `Day ${d}`}</button>`)
            .join("")}
        </div>
        <div class="row wrap spread" style="margin-bottom:0.8rem">
          <span class="small subtle" id="selected-count"></span>
          <button type="button" class="btn green" data-action="add-selected">${icon("plus", 15)} Add selected to Lab Queue</button>
        </div>
        <div class="bank-grid" id="bank-grid"></div>
      </section>

      <section class="card" id="random-panel" aria-labelledby="random-title">
        <div class="panel-title-row">
          <h2 id="random-title"><span class="step-badge">2</span> Random task generator</h2>
          <span class="badge ch">Day + chapter filters</span>
        </div>
        <div class="form-grid">
          <div class="field span-all">
            <span class="label">Days (leave empty for all days)</span>
            <div class="chips" id="rand-days" role="group" aria-label="Random generator days">
              ${[1, 2, 3, 4, 5]
                .map((d) => `<button type="button" class="chip chip-btn ${gen.random.days.includes(d) ? "active" : ""}" data-action="rand-day" data-day="${d}" aria-pressed="${gen.random.days.includes(d)}">Day ${d}</button>`)
                .join("")}
            </div>
          </div>
          <div class="field span-all">
            <span class="label">Chapters (optional, leave empty for all chapters)</span>
            <div class="chips" id="rand-chapters" role="group" aria-label="Random generator chapters">
              ${chapters
                .map((c) => `<button type="button" class="chip chip-btn ${gen.random.chapters.includes(c.number) ? "active" : ""}" data-action="rand-chapter" data-chapter="${c.number}" aria-pressed="${gen.random.chapters.includes(c.number)}" title="${esc(c.title)}">${c.number}</button>`)
                .join("")}
            </div>
          </div>
          <div class="field">
            <label for="rand-count">Number of tasks (N)</label>
            <input type="number" id="rand-count" min="1" max="50" step="1" value="${esc(gen.random.count)}">
          </div>
          <div class="field" style="justify-content:end">
            <span class="label">Parameters</span>
            <label class="switch">
              <input type="checkbox" id="rand-params" ${gen.random.randomize ? "checked" : ""}>
              <span class="track"></span>
              <span>Randomize Parameters</span>
            </label>
          </div>
          <div class="field" style="justify-content:end; align-items:flex-end">
            <span class="label">&nbsp;</span>
            <button type="button" class="btn primary" data-action="random-add">${icon("wand", 15)} Generate Random Tasks</button>
          </div>
        </div>
        <p class="small faint" style="margin-top:0.6rem">Filters combine: a task must be on a selected day AND cover a selected chapter. Generated tasks are added to the end of the queue. If N is larger than the matching pool, tasks repeat with new parameters.</p>
      </section>

      <section class="card" id="custom-panel" aria-labelledby="custom-title">
        <div class="panel-title-row">
          <h2 id="custom-title"><span class="step-badge">3</span> Custom task input</h2>
          <span class="badge">Free text</span>
        </div>
        <p class="small subtle">Write your own task. Optional setup commands run in <code>setup_lab.sh</code>. The optional check command is a shell command that exits 0 on success and is graded by <code>verify_lab.sh</code>.</p>
        <div class="form-grid" style="margin-top:0.6rem">
          <div class="field span-2">
            <label for="custom-title">Task title</label>
            <input id="custom-title" type="text" maxlength="120" placeholder="For example: Create /opt/backup with group backup" value="${esc(gen.custom.title)}" autocomplete="off">
          </div>
          <div class="field">
            <label for="custom-chapter">Chapter (optional)</label>
            <select id="custom-chapter">
              <option value="">No chapter</option>
              ${chapters.map((c) => `<option value="${c.number}" ${String(gen.custom.chapter) === String(c.number) ? "selected" : ""}>Ch ${c.number} · ${esc(c.title)}</option>`).join("")}
            </select>
          </div>
          <div class="field span-all">
            <label for="custom-instructions">Student instructions</label>
            <textarea id="custom-instructions" rows="4" placeholder="Write the steps and exact requirements the student must complete…">${esc(gen.custom.instructions)}</textarea>
          </div>
          <div class="field span-all">
            <label for="custom-setup">Setup commands (optional, run as root in setup_lab.sh)</label>
            <textarea id="custom-setup" rows="3" class="mono" placeholder="mkdir -p /opt/backup&#10;groupadd -f backup" spellcheck="false">${esc(gen.custom.setupCommands)}</textarea>
          </div>
          <div class="field span-all">
            <label for="custom-check">Check command (optional, exit 0 = pass)</label>
            <textarea id="custom-check" rows="2" class="mono" placeholder="test -d /opt/backup &amp;&amp; [ &quot;$(stat -c '%G' /opt/backup)&quot; = backup ]" spellcheck="false">${esc(gen.custom.checkCommand)}</textarea>
          </div>
        </div>
        <div class="row wrap" style="margin-top:0.8rem">
          <button type="button" class="btn primary" data-action="custom-add">${icon("plus", 15)} Add Custom Task to Lab Queue</button>
          <button type="button" class="btn" data-action="custom-save">${icon("save", 15)} Save to Custom Library</button>
        </div>
      </section>

      <section class="card" id="queue-panel" aria-labelledby="queue-title">
        <div class="panel-title-row">
          <h2 id="queue-title"><span class="step-badge">4</span> Lab queue</h2>
          <span class="badge ok" id="queue-meta"></span>
        </div>
        <div class="row wrap spread" style="margin-bottom:0.7rem">
          <p class="small subtle" style="margin:0">Tasks run in this order. Reorder with the arrows; the scripts update immediately.</p>
          <div class="row wrap">
            <button type="button" class="btn small" data-action="queue-starter">Load starter queue</button>
            <button type="button" class="btn small danger" data-action="queue-clear">Clear queue</button>
          </div>
        </div>
        <div id="queue-body"></div>
      </section>

      <section class="card" id="output-panel" aria-labelledby="output-title">
        <div class="panel-title-row">
          <h2 id="output-title"><span class="step-badge">5</span> Generated lab scripts</h2>
          <span class="badge ch" id="output-meta"></span>
        </div>
        <div class="tabs" role="tablist" aria-label="Generated scripts">
          ${TABS.map(
            (t) => `<button type="button" class="tab-btn" role="tab" id="tab-${t.key}" data-action="tab" data-tab="${t.key}" aria-selected="${gen.activeTab === t.key}" aria-controls="panel-${t.key}">${icon(t.key === "student" ? "list" : t.key === "setup" ? "server" : "shield", 15)} ${t.label}</button>`
          ).join("")}
        </div>
        ${TABS.map(
          (t) => `<div class="output-panel" id="panel-${t.key}" role="tabpanel" aria-labelledby="tab-${t.key}" data-panel="${t.key}" ${gen.activeTab === t.key ? "" : "hidden"}>
            <div class="output-head">
              <span>${t.key === "student" ? "Student task sheet (share this with students)" : t.key === "setup" ? "Run on the RHEL 10 lab VM as root: bash setup_lab.sh" : "Run on the RHEL 10 lab VM as root: bash verify_lab.sh  (prints PASS/FAIL, exits non-zero on failure)"}</span>
              <span class="code-actions">
                <button type="button" class="btn small ghost" data-copy="script-${t.key}">Copy</button>
                <button type="button" class="btn small ghost" data-download="script-${t.key}" data-filename="${t.filename}">Download ${t.filename}</button>
              </span>
            </div>
            <pre class="output-pre" id="script-${t.key}"></pre>
          </div>`
        ).join("")}

        <div class="edit-box" style="margin-top:1rem">
          <h3>${icon("save", 17)} Save this pack to the library</h3>
          <p class="small subtle" style="margin:0">Saved packs and their three scripts are stored in the studio database, so you can reload them later from the Saved Library view.</p>
          <div class="form-grid">
            <div class="field">
              <label for="pack-name">Pack name</label>
              <input id="pack-name" type="text" maxlength="120" placeholder="For example: Day 3 storage capstone" value="${esc(gen.saveForm.name)}" autocomplete="off">
            </div>
            <div class="field span-2">
              <label for="pack-description">Description (optional)</label>
              <input id="pack-description" type="text" maxlength="600" placeholder="Short note for instructors" value="${esc(gen.saveForm.description)}" autocomplete="off">
            </div>
          </div>
          <div class="row wrap">
            <button type="button" class="btn green" data-action="save-pack">${icon("save", 15)} Save Pack to Library</button>
            <span class="small faint" id="pack-save-note"></span>
          </div>
        </div>
      </section>
    </div>
  `;

  bindCodeActions(root);

  const $ = (sel) => root.querySelector(sel);

  function refreshMessage() {
    const el = $("#gen-message");
    if (!el) return;
    const m = gen.message;
    el.hidden = !m.text;
    el.className = `notice ${m.kind || "info"}`;
    el.textContent = m.text || "";
  }
  function setMessage(kind, text) {
    gen.message = { kind, text };
    refreshMessage();
  }

  function updateSelectedCount() {
    const count = taskBank.filter((t) => gen.selected[t.id]).length;
    const el = $("#selected-count");
    if (el) el.textContent = count ? `${count} task${count === 1 ? "" : "s"} selected` : "No tasks selected yet";
  }

  function filteredTasks() {
    return taskBank.filter((task) => gen.filterDay === 0 || task.day === gen.filterDay);
  }

  function renderBank() {
    const grid = $("#bank-grid");
    if (!grid) return;
    const tasks = filteredTasks();
    grid.innerHTML = tasks.length
      ? tasks.map((task) => bankCard(task, state, ctx)).join("")
      : `<div class="empty" style="grid-column:1/-1"><strong>No tasks on this day</strong>Pick another day filter.</div>`;
    root.querySelectorAll("#bank-filters [data-action='bank-filter']").forEach((btn) => {
      const active = Number(btn.getAttribute("data-day")) === gen.filterDay;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    updateSelectedCount();
  }

  function refreshTabState() {
    root.querySelectorAll(".tab-btn[data-action='tab']").forEach((btn) => {
      btn.setAttribute("aria-selected", String(btn.getAttribute("data-tab") === gen.activeTab));
    });
    root.querySelectorAll("[data-panel]").forEach((panel) => {
      panel.hidden = panel.getAttribute("data-panel") !== gen.activeTab;
    });
  }

  function queueHtml() {
    if (!gen.queue.length) {
      return `<div class="empty"><strong>The lab queue is empty</strong>Add tasks from the bank above, generate random tasks, add a custom task, or load the starter queue (all 23 chapters).</div>`;
    }
    return `<div class="queue-list">${gen.queue
      .map((item, i) => {
        const chaptersText = (item.chapters || []).length ? item.chapters.map((c) => `Ch ${c}`).join(" · ") : "";
        return `<div class="queue-item">
          <span class="q-num">${String(i + 1).padStart(2, "0")}</span>
          <div class="q-info">
            <div class="q-title">${esc(item.title || taskById.get(item.taskId)?.title || "Task")}</div>
            <div class="q-meta">
              ${item.day ? `<span class="badge day">Day ${item.day}</span>` : ""}
              ${chaptersText ? `<span class="badge ch">${esc(chaptersText)}</span>` : ""}
              ${item.taskId === "custom" ? '<span class="badge">Custom task</span>' : ""}
            </div>
          </div>
          <span class="q-actions">
            <button type="button" class="icon-btn" data-action="queue-up" data-uid="${esc(item.uid)}" title="Move up" aria-label="Move task ${i + 1} up" ${i === 0 ? "disabled" : ""}>${icon("arrowUp", 15)}</button>
            <button type="button" class="icon-btn" data-action="queue-down" data-uid="${esc(item.uid)}" title="Move down" aria-label="Move task ${i + 1} down" ${i === gen.queue.length - 1 ? "disabled" : ""}>${icon("arrowDown", 15)}</button>
            <button type="button" class="icon-btn danger" data-action="queue-remove" data-uid="${esc(item.uid)}" title="Remove from queue" aria-label="Remove task ${i + 1}">${icon("x", 15)}</button>
          </span>
        </div>`;
      })
      .join("")}</div>`;
  }

  function refreshQueue() {
    const body = $("#queue-body");
    if (body) body.innerHTML = queueHtml();
    const meta = queueMeta(gen.queue);
    const metaEl = $("#queue-meta");
    if (metaEl) {
      metaEl.textContent = meta.taskCount
        ? `${meta.taskCount} task${meta.taskCount === 1 ? "" : "s"} · Days ${meta.days.join(", ") || "—"} · ${meta.chapters.length} chapter${meta.chapters.length === 1 ? "" : "s"}`
        : "Empty queue";
    }
    const outMeta = $("#output-meta");
    if (outMeta) {
      outMeta.textContent = `${meta.taskCount} task${meta.taskCount === 1 ? "" : "s"} · ${(gen.scripts.student || "").split("\n").length} lines in sheet`;
    }
    // Update "in queue" hints without rebuilding the bank inputs (keeps focus).
    root.querySelectorAll("[data-task-card]").forEach((card) => {
      const id = card.getAttribute("data-task-card");
      const queued = gen.queue.filter((item) => item.taskId === id).length;
      card.classList.toggle("in-queue", queued > 0);
      const chips = card.querySelector(".task-top .chips");
      const existing = chips ? chips.querySelector(".badge.ok") : null;
      if (queued && chips && !existing) {
        const span = document.createElement("span");
        span.className = "badge ok";
        span.textContent = `In queue ×${queued}`;
        chips.appendChild(span);
      } else if (queued && existing) {
        existing.textContent = `In queue ×${queued}`;
      } else if (!queued && existing) {
        existing.remove();
      }
      const box = card.querySelector(`[data-bank-select="${id}"]`);
      if (box) box.checked = Boolean(gen.selected[id]);
    });
    updateSelectedCount();
  }

  function refreshOutput() {
    if (!gen.scripts || typeof gen.scripts.student !== "string") ctx.refreshScripts();
    TABS.forEach((t) => {
      const pre = document.getElementById(`script-${t.key}`);
      if (pre) pre.textContent = gen.scripts[t.key] || "";
    });
    const outMeta = $("#output-meta");
    if (outMeta) {
      const meta = queueMeta(gen.queue);
      outMeta.textContent = `${meta.taskCount} task${meta.taskCount === 1 ? "" : "s"} · ${(gen.scripts.student || "").split("\n").length} lines in sheet`;
    }
    refreshTabState();
  }

  function markFieldError(task, def, value) {
    const error = validateParam(def, def.type === "checkbox" ? Boolean(value) : value);
    const input = root.querySelector(`[data-param][data-task="${task.id}"][data-key="${def.key}"]`);
    const errEl = document.getElementById(`err-${task.id}-${def.key}`);
    if (errEl) {
      if (def.type === "checkbox") {
        // Checkboxes are always valid; clear any message.
        errEl.textContent = "";
      } else {
        errEl.textContent = error;
      }
    }
    if (input && def.type !== "checkbox") input.classList.toggle("invalid", Boolean(error));
    return error;
  }

  function markTaskErrors(task, errors) {
    for (const def of task.params || []) {
      const input = root.querySelector(`[data-param][data-task="${task.id}"][data-key="${def.key}"]`);
      const errEl = document.getElementById(`err-${task.id}-${def.key}`);
      const msg = errors[def.key] || "";
      if (errEl) errEl.textContent = msg;
      if (input && def.type !== "checkbox") input.classList.toggle("invalid", Boolean(msg));
    }
  }

  function showCardMessage(taskId, text) {
    const el = root.querySelector(`[data-task-msg="${taskId}"]`);
    if (el) el.textContent = text;
  }

  function addTaskToQueue(taskId) {
    const task = taskById.get(taskId);
    if (!task) return;
    const params = paramsFor(ctx, task);
    const { errors, valid } = validateParams(task, params);
    if (!valid) {
      markTaskErrors(task, errors);
      const firstKey = Object.keys(errors)[0];
      const text = `${firstKey}: ${errors[firstKey]}`;
      showCardMessage(taskId, text);
      setMessage("error", `Fix the parameters for “${task.title}” before adding it: ${text}`);
      return;
    }
    try {
      const item = createQueueItem(task, params);
      ctx.addQueueItems([item]);
      showCardMessage(taskId, "");
      refreshQueue();
      refreshOutput();
      setMessage("ok", `Added “${task.title}” to the lab queue.`);
    } catch (error) {
      setMessage("error", error.message || "Could not add this task.");
    }
  }

  function addSelected() {
    const selected = taskBank.filter((t) => gen.selected[t.id]);
    if (!selected.length) {
      setMessage("error", "Select at least one task with its checkbox, or use the “Add to Lab Queue” button on a task card.");
      return;
    }
    let added = 0;
    let problem = "";
    for (const task of selected) {
      const params = paramsFor(ctx, task);
      const { errors, valid } = validateParams(task, params);
      if (!valid) {
        markTaskErrors(task, errors);
        const key = Object.keys(errors)[0];
        const text = `${key}: ${errors[key]}`;
        showCardMessage(task.id, text);
        if (!problem) problem = `“${task.title}” — ${text}`;
        continue;
      }
      try {
        gen.queue.push(createQueueItem(task, params));
        gen.selected[task.id] = false;
        markTaskErrors(task, {});
        showCardMessage(task.id, "");
        added += 1;
      } catch (error) {
        if (!problem) problem = error.message;
      }
    }
    if (added) {
      ctx.refreshScripts();
      refreshQueue();
      refreshOutput();
    }
    if (added && !problem) setMessage("ok", `Added ${added} task${added === 1 ? "" : "s"} to the lab queue.`);
    else if (added) setMessage("warn", `Added ${added} task${added === 1 ? "" : "s"}. Not added: ${problem}`);
    else setMessage("error", `Nothing was added. ${problem}`);
  }

  function refreshRandomChips() {
    root.querySelectorAll("[data-action='rand-day']").forEach((btn) => {
      const day = Number(btn.getAttribute("data-day"));
      const active = gen.random.days.includes(day);
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    root.querySelectorAll("[data-action='rand-chapter']").forEach((btn) => {
      const ch = Number(btn.getAttribute("data-chapter"));
      const active = gen.random.chapters.includes(ch);
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
  }

  function clearCustomForm() {
    gen.custom = { title: "", chapter: "", instructions: "", setupCommands: "", checkCommand: "" };
    ["#custom-title", "#custom-chapter", "#custom-instructions", "#custom-setup", "#custom-check"].forEach((sel) => {
      const el = $(sel);
      if (el) el.value = "";
    });
  }

  root.oninput = (event) => {
    const t = event.target;
    if (!t || !t.matches) return;
    if (t.matches("[data-param]")) {
      const task = taskById.get(t.getAttribute("data-task"));
      const key = t.getAttribute("data-key");
      if (!task) return;
      const def = (task.params || []).find((d) => d.key === key);
      if (!def) return;
      const params = paramsFor(ctx, task);
      const value = def.type === "checkbox" ? t.checked : t.value;
      params[key] = value;
      markFieldError(task, def, value);
      showCardMessage(task.id, "");
    } else if (t.matches("[data-bank-select]")) {
      gen.selected[t.getAttribute("data-bank-select")] = t.checked;
      updateSelectedCount();
    } else if (t.id === "rand-count") {
      gen.random.count = t.value;
    } else if (t.id === "rand-params") {
      gen.random.randomize = t.checked;
    } else if (t.id === "custom-title") {
      gen.custom.title = t.value;
    } else if (t.id === "custom-chapter") {
      gen.custom.chapter = t.value;
    } else if (t.id === "custom-instructions") {
      gen.custom.instructions = t.value;
    } else if (t.id === "custom-setup") {
      gen.custom.setupCommands = t.value;
    } else if (t.id === "custom-check") {
      gen.custom.checkCommand = t.value;
    } else if (t.id === "pack-name") {
      gen.saveForm.name = t.value;
    } else if (t.id === "pack-description") {
      gen.saveForm.description = t.value;
    }
  };
  root.onchange = root.oninput;

  root.onclick = async (event) => {
    const target = event.target.closest("[data-action]");
    if (!target || !root.contains(target)) return;
    const action = target.getAttribute("data-action");

    if (action === "bank-filter") {
      gen.filterDay = Number(target.getAttribute("data-day")) || 0;
      renderBank();
    } else if (action === "add-task") {
      addTaskToQueue(target.getAttribute("data-task"));
    } else if (action === "add-selected") {
      addSelected();
    } else if (action === "rand-day") {
      const day = Number(target.getAttribute("data-day"));
      const i = gen.random.days.indexOf(day);
      if (i >= 0) gen.random.days.splice(i, 1);
      else gen.random.days.push(day);
      gen.random.days.sort((a, b) => a - b);
      refreshRandomChips();
    } else if (action === "rand-chapter") {
      const ch = Number(target.getAttribute("data-chapter"));
      const i = gen.random.chapters.indexOf(ch);
      if (i >= 0) gen.random.chapters.splice(i, 1);
      else gen.random.chapters.push(ch);
      gen.random.chapters.sort((a, b) => a - b);
      refreshRandomChips();
    } else if (action === "random-add") {
      const countRaw = String(gen.random.count).trim();
      const count = Number(countRaw);
      if (!/^\d+$/.test(countRaw) || count < 1 || count > 50) {
        setMessage("error", "Enter a whole number N between 1 and 50 for the random generator.");
        return;
      }
      const items = generateRandomQueue({ days: gen.random.days, chapters: gen.random.chapters, count, randomize: gen.random.randomize });
      if (!items.length) {
        setMessage("error", "No tasks match these day and chapter filters. Clear a filter or choose a different day or chapter.");
        return;
      }
      ctx.addQueueItems(items);
      refreshQueue();
      refreshOutput();
      setMessage("ok", `Generated ${items.length} random task${items.length === 1 ? "" : "s"}${gen.random.randomize ? " with randomized parameters" : " with default parameters"} and added ${items.length === 1 ? "it" : "them"} to the lab queue.`);
    } else if (action === "custom-add") {
      try {
        const item = createCustomQueueItem({
          title: gen.custom.title,
          instructions: gen.custom.instructions,
          setupCommands: gen.custom.setupCommands,
          checkCommand: gen.custom.checkCommand,
          chapter: gen.custom.chapter === "" ? null : Number(gen.custom.chapter),
        });
        ctx.addQueueItems([item]);
        refreshQueue();
        refreshOutput();
        clearCustomForm();
        setMessage("ok", `Added custom task “${item.title}” to the lab queue.`);
      } catch (error) {
        setMessage("error", error.message || "Could not add the custom task.");
      }
    } else if (action === "custom-save") {
      if (!gen.custom.title.trim() || !gen.custom.instructions.trim()) {
        setMessage("error", "A custom task needs a title and instructions before you save it to the library.");
        return;
      }
      const original = target.textContent;
      target.disabled = true;
      target.textContent = "Saving…";
      try {
        const res = await api.createCustomTask({
          title: gen.custom.title.trim(),
          instructions: gen.custom.instructions.trim(),
          setupCommands: gen.custom.setupCommands || "",
          checkCommand: gen.custom.checkCommand || "",
          chapter: gen.custom.chapter === "" ? null : Number(gen.custom.chapter),
        });
        state.library.customTasks = [res.customTask, ...state.library.customTasks.filter((t) => t.id !== res.customTask.id)];
        state.library.loaded = true;
        setMessage("ok", `Saved “${res.customTask.title}” to the custom task library. It is available in the Saved Library view.`);
      } catch (error) {
        setMessage("error", error.message || "Could not save the custom task to the library.");
      } finally {
        target.disabled = false;
        target.textContent = original;
      }
    } else if (action === "queue-up" || action === "queue-down" || action === "queue-remove") {
      const uid = target.getAttribute("data-uid");
      const i = gen.queue.findIndex((item) => item.uid === uid);
      if (i < 0) return;
      if (action === "queue-up" && i > 0) {
        [gen.queue[i - 1], gen.queue[i]] = [gen.queue[i], gen.queue[i - 1]];
      } else if (action === "queue-down" && i < gen.queue.length - 1) {
        [gen.queue[i + 1], gen.queue[i]] = [gen.queue[i], gen.queue[i + 1]];
      } else if (action === "queue-remove") {
        gen.queue.splice(i, 1);
      }
      ctx.refreshScripts();
      refreshQueue();
      refreshOutput();
    } else if (action === "queue-clear") {
      if (!gen.queue.length) return;
      if (!window.confirm("Clear all tasks from the lab queue? The generated scripts will become empty.")) return;
      gen.queue = [];
      ctx.refreshScripts();
      refreshQueue();
      refreshOutput();
      setMessage("info", "Queue cleared. Use “Load starter queue” to restore all 23 chapters.");
    } else if (action === "queue-starter") {
      gen.queue = starterQueue();
      gen.selected = {};
      ctx.refreshScripts();
      renderBank();
      refreshQueue();
      refreshOutput();
      setMessage("ok", `Loaded the starter queue: ${gen.queue.length} tasks covering all 23 chapters.`);
    } else if (action === "tab") {
      gen.activeTab = target.getAttribute("data-tab");
      refreshTabState();
    } else if (action === "save-pack") {
      const name = gen.saveForm.name.trim();
      if (!gen.queue.length) {
        setMessage("error", "The lab queue is empty. Add at least one task before saving a pack.");
        return;
      }
      if (!name) {
        setMessage("error", "Enter a pack name before saving.");
        const input = $("#pack-name");
        if (input) input.focus();
        return;
      }
      const note = $("#pack-save-note");
      if (note) note.textContent = "Saving…";
      target.disabled = true;
      try {
        const scripts = generatePack(gen.queue);
        const meta = queueMeta(gen.queue);
        const res = await api.createPack({
          name,
          description: gen.saveForm.description.trim(),
          tasks: gen.queue,
          scripts,
          dayTags: meta.days,
          chapterTags: meta.chapters,
        });
        state.library.packs = [res.pack, ...state.library.packs.filter((p) => p.id !== res.pack.id)];
        state.library.loaded = true;
        gen.saveForm = { name: "", description: "" };
        const nameInput = $("#pack-name");
        const descInput = $("#pack-description");
        if (nameInput) nameInput.value = "";
        if (descInput) descInput.value = "";
        setMessage("ok", `Saved pack “${res.pack.name}” (${meta.taskCount} task${meta.taskCount === 1 ? "" : "s"}) to the library. Open Saved Library to view, reload or delete it.`);
      } catch (error) {
        setMessage("error", error.message || "Could not save the pack.");
      } finally {
        target.disabled = false;
        if (note) note.textContent = "";
      }
    }
  };

  // Initial paint
  refreshMessage();
  renderBank();
  refreshRandomChips();
  if (!gen.scripts || typeof gen.scripts.student !== "string") ctx.refreshScripts();
  refreshQueue();
  refreshOutput();
}
