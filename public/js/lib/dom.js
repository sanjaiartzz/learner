// Small DOM helpers shared by the views.

export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Escape text, then turn {{inline}} markers and `backticks` into <code> elements. */
export function rich(value) {
  let out = esc(value);
  out = out.replace(/\{\{([^{}]+)\}\}/g, "<code>$1</code>");
  out = out.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  return out;
}

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to legacy path */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function downloadText(filename, text, type = "text/plain;charset=utf-8") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Event delegation for Copy and Download buttons.
 * Button attributes: data-copy="elementId" or data-download="elementId" data-filename="name".
 * The source element's textContent is copied or downloaded.
 */
export function bindCodeActions(root) {
  if (!root || root.dataset.codeActionsBound === "1") return;
  root.dataset.codeActionsBound = "1";
  root.addEventListener("click", async (event) => {
    const btn = event.target.closest("[data-copy], [data-download]");
    if (!btn || !root.contains(btn)) return;
    const copyId = btn.getAttribute("data-copy");
    const downloadId = btn.getAttribute("data-download");
    const source = document.getElementById(copyId || downloadId);
    if (!source) return;
    const text = source.textContent || "";
    if (copyId) {
      const ok = await copyText(text);
      const original = btn.dataset.label || btn.textContent;
      btn.dataset.label = original;
      btn.textContent = ok ? "Copied" : "Press Ctrl+C";
      btn.classList.toggle("is-done", ok);
      clearTimeout(btn._copyTimer);
      btn._copyTimer = setTimeout(() => {
        btn.textContent = original;
        btn.classList.remove("is-done");
      }, 1400);
    } else if (downloadId) {
      downloadText(btn.getAttribute("data-filename") || "download.txt", text);
    }
  });
}

export function codeBlock(id, label, code, output = "", opts = {}) {
  const slug = String(label || "command").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "command";
  const filename = opts.filename || `${slug}.sh`;
  return `<div class="codeblock">
    <div class="code-head">
      <span class="code-label">${esc(label || "bash")}</span>
      <span class="code-actions">
        <button class="btn small ghost" type="button" data-copy="${esc(id)}">Copy</button>
        <button class="btn small ghost" type="button" data-download="${esc(id)}" data-filename="${esc(filename)}">Download</button>
      </span>
    </div>
    <pre class="code-pre" id="${esc(id)}">${esc(code)}</pre>
    ${output ? `<pre class="code-out">${esc(output)}</pre>` : ""}
  </div>`;
}

export function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function escapeHtml(value) {
  return esc(value);
}
