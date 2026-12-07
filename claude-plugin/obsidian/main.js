"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => ReviewedEntriesPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian3 = require("obsidian");

// src/entry-modal.ts
var import_obsidian = require("obsidian");

// src/model.ts
var STATUSES = ["draft", "confirmed", "rejected"];
var FILTERS = ["all", "missing", "drafts"];
function parseConfig(frontmatter) {
  const fm = frontmatter ?? {};
  const dbName = fm["reviewed-db"];
  if (dbName === void 0 || dbName === null) {
    throw new Error("Note has no reviewed-db property.");
  }
  const folder = (key) => {
    const value = fm[key];
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`Property ${key} is missing or empty.`);
    }
    return value.trim().replace(/^\/+|\/+$/g, "");
  };
  const coverage = fm["coverage"] ?? "all";
  if (coverage !== "all" && coverage !== "any") {
    throw new Error(`Property coverage must be all or any, not ${String(coverage)}.`);
  }
  const order = fm["order"] ?? [];
  if (!Array.isArray(order)) {
    throw new Error("Property order must be a list.");
  }
  return {
    name: String(dbName),
    itemsFolder: folder("items-folder"),
    entriesFolder: folder("entries-folder"),
    coverage,
    order: order.map(String)
  };
}
function parseBlockParams(source) {
  const params = {};
  for (const line of source.split("\n")) {
    const match = /^\s*([\w-]+)\s*:\s*(.*?)\s*$/.exec(line);
    if (match) {
      params[match[1].toLowerCase()] = match[2];
    }
  }
  return params;
}
function contentLines(text, frontmatter = true) {
  const lines = text.split(/\r?\n/);
  const result = [];
  let start = 0;
  if (frontmatter && lines[0] === "---") {
    const end = lines.indexOf("---", 1);
    start = end === -1 ? 0 : end + 1;
  }
  let fence = null;
  for (let i = start; i < lines.length; i++) {
    const marker = /^\s*(`{3,}|~{3,})/.exec(lines[i])?.[1];
    const isMarker = marker !== void 0 && (fence === null || marker.startsWith(fence));
    result.push({ line: i, text: lines[i], code: isMarker || fence !== null });
    if (isMarker) {
      fence = fence === null ? marker : null;
    }
  }
  return result;
}
function frontmatterTitle(text) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const title = match && /^title:[ \t]*(.+?)[ \t]*$/m.exec(match[1])?.[1];
  return title ? title.replace(/^(['"])(.*)\1$/, "$2") : null;
}
var LIST_ITEM = /^([ \t]*)(?:[-*+]|\d+[.)])[ \t]+(.*)$/;
var BLOCK_ID = /[ \t]\^([A-Za-z0-9-]+)[ \t]*$/;
function hasTag(text, tag) {
  return new RegExp(`(^|\\s)#${tag}(\\s|$)`).test(text);
}
function indentWidth(indent) {
  return indent.replace(/\t/g, "    ").length;
}
function parseItems(text) {
  const roots = [];
  const stack = [];
  for (const { line, text: content } of contentLines(text).filter((l) => !l.code)) {
    const match = LIST_ITEM.exec(content);
    if (!match) {
      if (content.trim() && !/^[ \t]/.test(content)) {
        stack.length = 0;
      }
      continue;
    }
    const indent = indentWidth(match[1]);
    while (stack.length && stack[stack.length - 1].indent >= indent) {
      stack.pop();
    }
    const id = BLOCK_ID.exec(match[2])?.[1];
    let item = null;
    if (id) {
      const body = match[2].replace(BLOCK_ID, "");
      item = {
        id,
        text: body.replace(/(^|\s)#(text-changed|retired)(?=\s|$)/g, "$1").replace(/\s+/g, " ").trim(),
        textChanged: hasTag(body, "text-changed"),
        retired: hasTag(body, "retired"),
        line,
        children: []
      };
      const parent = [...stack].reverse().find((s) => s.item)?.item;
      (parent ? parent.children : roots).push(item);
    }
    stack.push({ indent, item });
  }
  return roots;
}
var ENTRY_HEADING = /^##[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
var OTHER_HEADING = /^#[ \t]/;
var FIELD = /^[ \t]*(?:[-*+][ \t]+)?([A-Za-z][\w-]*)::[ \t]*(.*?)[ \t]*$/;
var WIKILINK = /\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g;
function parseEntries(path, text) {
  const entries = [];
  let current = null;
  const lines = contentLines(text);
  for (const { line, text: content, code } of lines) {
    if (code) {
      if (current) current.body += `${content}
`;
      continue;
    }
    const heading = ENTRY_HEADING.exec(content);
    if (current && (heading || OTHER_HEADING.test(content))) {
      current.end = line;
    }
    if (heading) {
      const dated = /^(\d{4}-\d{2}-\d{2})\s+(.*)$/.exec(heading[1]);
      current = {
        id: "",
        date: dated?.[1] ?? "",
        title: dated?.[2] ?? heading[1],
        status: "",
        links: [],
        fields: {},
        body: "",
        path,
        line,
        end: line + 1
      };
      entries.push(current);
      continue;
    }
    if (OTHER_HEADING.test(content)) {
      current = null;
      continue;
    }
    const field = current && FIELD.exec(content);
    if (current && !field) {
      current.body += `${content}
`;
    }
    if (!current || !field) {
      continue;
    }
    const key = field[1].toLowerCase();
    const value = field[2];
    current.fields[key] = current.fields[key] ? `${current.fields[key]}, ${value}` : value;
    if (key === "items") {
      for (const link2 of value.matchAll(WIKILINK)) {
        const [target, blockId] = link2[1].split("#^");
        current.links.push({ target, id: blockId ?? null, text: link2[2] ?? target });
      }
    }
  }
  if (current) {
    current.end = (lines.at(-1)?.line ?? 0) + 1;
  }
  for (const entry of entries) {
    entry.id = entry.fields["id"] ?? "";
    entry.status = (entry.fields["status"] ?? "").toLowerCase();
    entry.body = entry.body.trim();
  }
  return entries;
}
var BASE_FIELDS = ["id", "status", "items"];
function entryInput(entry) {
  const fields = Object.fromEntries(Object.entries(entry.fields).filter(([key]) => !BASE_FIELDS.includes(key)));
  const status = STATUSES.includes(entry.status) ? entry.status : "draft";
  return { id: entry.id, date: entry.date, title: entry.title, status, links: entry.links, fields, body: entry.body };
}
function inline(text, unsafe = /[\r\n]+/g) {
  return text.replace(unsafe, " ").replace(/\s+/g, " ").trim();
}
function formatLink(link2) {
  const target = link2.id === null ? link2.target : `${link2.target}#^${link2.id}`;
  return `[[${target}|${inline(link2.text, /[\r\n|[\]]+/g)}]]`;
}
function escapeBody(body) {
  return contentLines(body, false).map(({ text, code }) => {
    if (code) return text;
    if (/^#{1,2}[ \t]/.test(text)) return `\\${text}`;
    return FIELD.test(text) ? text.replace("::", "\\::") : text;
  }).join("\n");
}
function formatEntry(entry) {
  const lines = [
    `## ${inline(`${entry.date} ${entry.title}`)}`,
    `id:: ${inline(entry.id)}`,
    `status:: ${entry.status}`,
    `items:: ${entry.links.map(formatLink).join(", ")}`,
    ...Object.entries(entry.fields).map(([key, value]) => `${key}:: ${inline(value)}`)
  ];
  const body = entry.body.trim();
  return body ? `${lines.join("\n")}

${escapeBody(body)}` : lines.join("\n");
}
function findEntry(text, id) {
  const matches2 = parseEntries("", text).filter((entry) => entry.id === id);
  if (matches2.length !== 1) {
    throw new Error(matches2.length ? `Entry ID ${id} is used more than once in this file.` : `No entry with ID ${id} in this file.`);
  }
  return matches2[0];
}
function setEntryStatus(text, id, status) {
  const entry = findEntry(text, id);
  const lines = text.split("\n");
  const statusLine = /^([ \t]*(?:[-*+][ \t]+)?status::[ \t]*).*?(\r?)$/i;
  for (let i = entry.line + 1; i < entry.end; i++) {
    if (statusLine.test(lines[i])) {
      lines[i] = lines[i].replace(statusLine, `$1${status}$2`);
      return lines.join("\n");
    }
  }
  lines.splice(entry.line + 1, 0, `status:: ${status}`);
  return lines.join("\n");
}
function replaceEntry(text, id, input) {
  const entry = findEntry(text, id);
  const lines = text.split("\n");
  let end = entry.end;
  while (end > entry.line + 1 && !lines[end - 1].trim()) {
    end--;
  }
  lines.splice(entry.line, end - entry.line, formatEntry(input));
  return lines.join("\n");
}
function appendEntry(text, input) {
  const trimmed = text.replace(/\s+$/, "");
  return `${trimmed}${trimmed ? "\n\n" : ""}${formatEntry(input)}
`;
}
function clearTextChanged(text, id) {
  const item = contentLines(text).find(({ text: content, code }) => !code && LIST_ITEM.test(content) && BLOCK_ID.exec(content)?.[1] === id);
  if (!item) {
    throw new Error(`No item with ID ${id} in this file.`);
  }
  const lines = text.split("\n");
  lines[item.line] = lines[item.line].replace(/[ \t]#text-changed(?=[ \t\r]|$)/g, "");
  return lines.join("\n");
}
function relabelLinks(text, id, label) {
  const lines = text.split("\n");
  for (const { line, text: content, code } of contentLines(text)) {
    if (code || FIELD.exec(content)?.[1].toLowerCase() !== "items") {
      continue;
    }
    lines[line] = lines[line].replace(WIKILINK, (link2, target) => {
      const [file, blockId] = target.split("#^");
      return blockId === id ? formatLink({ target: file, id, text: label }) : link2;
    });
  }
  return lines.join("\n");
}
function newEntryId(date, taken, random = Math.random) {
  const prefix = date.replace(/-/g, "");
  for (; ; ) {
    const id = `${prefix}-${Math.floor(random() * 65536).toString(16).padStart(4, "0")}`;
    if (!taken.has(id)) {
      return id;
    }
  }
}
var collator = new Intl.Collator(void 0, { numeric: true, sensitivity: "base" });
function inFolder(path, folder) {
  return path.startsWith(`${folder}/`);
}
function isDbFile(config, path) {
  return inFolder(path, config.itemsFolder) || inFolder(path, config.entriesFolder);
}
function newNode(key, kind, label, path, line = 0) {
  return { key, kind, label, trail: [], path, line, textChanged: false, retired: false, children: [], entries: [], covered: false, confirmed: 0, drafts: 0 };
}
function buildDb(config, files) {
  const warnings = [];
  const root = newNode("", "group", config.name, "");
  const groups = /* @__PURE__ */ new Map([["", root]]);
  const itemsById = /* @__PURE__ */ new Map();
  const group = (folder) => {
    const existing = groups.get(folder);
    if (existing) {
      return existing;
    }
    const slash = folder.lastIndexOf("/");
    const node = newNode(folder, "group", folder.slice(slash + 1), folder);
    group(slash === -1 ? "" : folder.slice(0, slash)).children.push(node);
    groups.set(folder, node);
    return node;
  };
  const addItems = (parent, items, path) => {
    for (const item of items) {
      const node = newNode(item.id, "item", item.text, path, item.line);
      node.textChanged = item.textChanged;
      node.retired = parent.retired || item.retired;
      parent.children.push(node);
      const first = itemsById.get(item.id);
      if (first) {
        const message = `"${item.text}" (${parent.label}) has the same ID as "${first.label}"`;
        warnings.push({ kind: "Duplicate ID", message, path, line: item.line });
      } else {
        itemsById.set(item.id, node);
      }
      if (item.textChanged && !node.retired) {
        warnings.push({ kind: "Text changed", message: `"${item.text}" (${parent.label})`, path, line: item.line });
      }
      addItems(node, item.children, path);
    }
  };
  const entryFiles = [];
  for (const file of files) {
    if (!file.path.endsWith(".md")) {
      continue;
    }
    if (inFolder(file.path, config.entriesFolder)) {
      entryFiles.push(file);
      continue;
    }
    if (!inFolder(file.path, config.itemsFolder)) {
      continue;
    }
    const relative = file.path.slice(config.itemsFolder.length + 1);
    const slash = relative.lastIndexOf("/");
    const parent = group(slash === -1 ? "" : relative.slice(0, slash));
    const basename = relative.slice(slash + 1, -".md".length);
    const fileNode = newNode(file.path, "group", frontmatterTitle(file.text) ?? basename, file.path);
    parent.children.push(fileNode);
    addItems(fileNode, parseItems(file.text), file.path);
  }
  for (const [folder, node] of groups) {
    node.path = node.key = folder ? `${config.itemsFolder}/${folder}` : config.itemsFolder;
  }
  const entries = attachEntries(entryFiles, itemsById, warnings);
  const rank = (node) => {
    const index = config.order.findIndex((name) => name === node.label || node.path.endsWith(`/${name}.md`));
    return index === -1 ? config.order.length : index;
  };
  const sortGroups = (node) => {
    if (node.kind === "item" || node.path.endsWith(".md")) {
      return;
    }
    node.children.sort((a, b) => rank(a) - rank(b) || collator.compare(a.label, b.label));
    node.children.forEach(sortGroups);
  };
  setTrails(root, null);
  sortGroups(root);
  const retired = extractRetired(root);
  prune(root);
  finish(root, config.coverage);
  retired.forEach((node) => finish(node, config.coverage));
  return { root, retired, itemsById, entries, warnings, leaves: countLeaves(root) };
}
function entryName(entry) {
  return `${entry.date} ${entry.title}`.trim() || "Untitled entry";
}
function attachEntries(files, itemsById, warnings) {
  const entries = [];
  const byId = /* @__PURE__ */ new Map();
  for (const file of files) {
    for (const entry of parseEntries(file.path, file.text)) {
      const where = { path: entry.path, line: entry.line };
      const name = entryName(entry);
      const first = byId.get(entry.id);
      entries.push(entry);
      if (!entry.id) {
        warnings.push({ kind: "Missing ID", message: `${name} has no id`, ...where });
      } else if (first) {
        warnings.push({ kind: "Duplicate ID", message: `${name} has the same id as ${entryName(first)}`, ...where });
      } else {
        byId.set(entry.id, entry);
      }
      if (!STATUSES.includes(entry.status)) {
        const status = entry.status ? `status "${entry.status}"` : "no status";
        warnings.push({ kind: "Invalid status", message: `${name} has ${status}`, ...where });
      }
      if (!entry.links.length) {
        warnings.push({ kind: "No items", message: `${name} links to no items`, ...where });
      }
      for (const link2 of entry.links) {
        const node = link2.id === null ? void 0 : itemsById.get(link2.id);
        if (link2.id === null) {
          warnings.push({ kind: "Unresolved link", message: `${name} links to "${link2.text}", which is not an item`, ...where });
        } else if (!node) {
          warnings.push({ kind: "Broken link", message: `${name} links to "${link2.text}", which no longer exists`, ...where });
        } else if (!node.entries.includes(entry)) {
          node.entries.push(entry);
          if (node.retired && entry.status !== "rejected") {
            warnings.push({ kind: "Retired link", message: `${name} links to "${node.label}", which is retired`, ...where });
          }
        }
      }
    }
  }
  return entries;
}
function prune(node) {
  node.children = node.children.filter((child) => child.kind === "item" || prune(child));
  return node.children.length > 0;
}
function setTrails(node, trail) {
  node.trail = trail ?? [];
  const childTrail = trail === null ? [] : [...trail, node.label];
  node.children.forEach((child) => setTrails(child, childTrail));
}
function extractRetired(node) {
  const retired = node.children.filter((child) => child.retired);
  node.children = node.children.filter((child) => !child.retired);
  return [...retired, ...node.children.flatMap(extractRetired)];
}
function finish(node, rule) {
  const subtree = new Set(node.entries);
  for (const child of node.children) {
    finish(child, rule).forEach((entry) => subtree.add(entry));
  }
  for (const entry of subtree) {
    if (entry.status === "confirmed") node.confirmed++;
    if (entry.status === "draft") node.drafts++;
  }
  if (node.children.length === 0) {
    node.covered = node.entries.some((entry) => entry.status === "confirmed");
  } else if (rule === "all") {
    node.covered = node.children.every((child) => child.covered);
  } else {
    node.covered = node.children.some((child) => child.covered);
  }
  return subtree;
}
function countLeaves(node) {
  if (node.children.length === 0) {
    return { covered: node.covered ? 1 : 0, total: node.kind === "item" ? 1 : 0 };
  }
  return node.children.map(countLeaves).reduce((a, b) => ({ covered: a.covered + b.covered, total: a.total + b.total }));
}
function matches(node, filter) {
  if (filter === "missing") return !node.covered;
  if (filter === "drafts") return node.drafts > 0;
  return true;
}

// src/entry-modal.ts
var STATUS_LABELS = { draft: "Draft", confirmed: "Confirmed", rejected: "Rejected" };
var EntryModal = class extends import_obsidian.Modal {
  options;
  input;
  constructor(app, options) {
    super(app);
    this.options = options;
    this.input = { ...options.initial, links: [...options.initial.links], fields: { ...options.initial.fields } };
  }
  onOpen() {
    const { contentEl } = this;
    const input = this.input;
    this.modalEl.addClass("rdb-modal");
    this.setTitle(this.options.heading);
    new import_obsidian.Setting(contentEl).setName("Title").addText((text) => {
      text.setValue(input.title).onChange((value) => input.title = value);
      text.inputEl.required = true;
    });
    new import_obsidian.Setting(contentEl).setName("Date").addText((text) => {
      text.inputEl.type = "date";
      text.setValue(input.date).onChange((value) => input.date = value);
      text.inputEl.required = true;
    });
    new import_obsidian.Setting(contentEl).setName("Status").addDropdown((dropdown) => {
      STATUSES.forEach((status) => dropdown.addOption(status, STATUS_LABELS[status]));
      dropdown.setValue(input.status).onChange((value) => input.status = value);
    });
    const body = new import_obsidian.Setting(contentEl).setName("Description").setDesc("Markdown.");
    body.settingEl.addClass("rdb-setting-stacked");
    body.addTextArea((area) => {
      area.setValue(input.body).onChange((value) => input.body = value);
      area.inputEl.rows = 6;
    });
    const links = new import_obsidian.Setting(contentEl).setName("Linked to");
    links.settingEl.addClass("rdb-setting-stacked");
    const chips = links.controlEl.createEl("ul", { cls: "rdb-chips" });
    const renderChips = () => {
      chips.empty();
      for (const link2 of input.links) {
        const node = link2.id === null ? void 0 : this.options.itemsById.get(link2.id);
        const chip = chips.createEl("li", { cls: "rdb-chip" });
        const line = chip.createDiv({ cls: "rdb-chip-line" });
        line.createSpan({ text: node?.label ?? link2.text });
        if (!node) line.createSpan({ cls: "rdb-pill is-error", text: link2.id === null ? "Not an item" : "No longer exists" });
        if (node?.retired) line.createSpan({ cls: "rdb-pill is-retired", text: "Retired" });
        const remove = line.createEl("button", { cls: "rdb-chip-remove", text: "\xD7" });
        remove.setAttribute("aria-label", `Remove ${node?.label ?? link2.text}`);
        remove.addEventListener("click", () => {
          input.links = input.links.filter((other) => other !== link2);
          renderChips();
        });
        if (node) chip.createDiv({ cls: "rdb-trail", text: node.trail.join(" \u203A ") });
      }
    };
    renderChips();
    links.addButton(
      (button2) => button2.setButtonText("Add item").onClick(() => {
        const linked = new Set(input.links.map((link2) => link2.id));
        const candidates = this.options.items.filter((node) => !linked.has(node.key));
        new ItemPicker(this.app, candidates, (node) => {
          input.links.push({ target: this.options.linkTarget(node), id: node.key, text: node.label });
          renderChips();
        }).open();
      })
    );
    const error = contentEl.createEl("p", { cls: "rdb-form-error" });
    error.setAttribute("role", "alert");
    new import_obsidian.Setting(contentEl).addButton((button2) => button2.setButtonText("Cancel").onClick(() => this.close())).addButton(
      (button2) => button2.setButtonText(this.options.submitLabel).setCta().onClick(async () => {
        const problem = validate(input);
        error.setText(problem ?? "");
        if (problem) {
          return;
        }
        button2.setDisabled(true);
        try {
          await this.options.onSubmit(input);
          this.close();
        } catch (cause) {
          error.setText(`Could not save: ${cause.message}`);
          button2.setDisabled(false);
        }
      })
    );
  }
  onClose() {
    this.contentEl.empty();
  }
};
function validate(input) {
  if (!input.title.trim()) return "Add a title.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return "Add a date.";
  if (!input.links.length) return "Link at least one item.";
  return null;
}
var ItemPicker = class extends import_obsidian.FuzzySuggestModal {
  items;
  onPick;
  constructor(app, items, onPick) {
    super(app);
    this.items = items;
    this.onPick = onPick;
    this.setPlaceholder("Search items");
  }
  getItems() {
    return this.items;
  }
  getItemText(node) {
    return [...node.trail, node.label].join(" \u203A ");
  }
  renderSuggestion(match, el2) {
    el2.createDiv({ text: match.item.label });
    el2.createDiv({ cls: "rdb-trail", text: match.item.trail.join(" \u203A ") });
  }
  onChooseItem(node) {
    this.onPick(node);
  }
};

// src/resolve-modal.ts
var import_obsidian2 = require("obsidian");
var ResolveModal = class extends import_obsidian2.Modal {
  options;
  relabel = false;
  constructor(app, options) {
    super(app);
    this.options = options;
  }
  onOpen() {
    const { contentEl } = this;
    const { node } = this.options;
    this.modalEl.addClass("rdb-modal");
    this.setTitle("Text changed");
    contentEl.createEl("p", { text: "This item\u2019s text changed after entries were linked to it. Check that each entry still fits, then mark the change as resolved." });
    const item = contentEl.createDiv({ cls: "rdb-chip rdb-resolve-item" });
    item.createDiv({ cls: "rdb-label-small", text: "Current text" });
    item.createDiv({ text: node.label });
    item.createDiv({ cls: "rdb-trail", text: node.trail.join(" \u203A ") });
    const entries = node.entries;
    contentEl.createDiv({ cls: "rdb-label-small", text: `Linked entries (${entries.length})` });
    if (!entries.length) {
      contentEl.createEl("p", { cls: "rdb-note", text: "No entries link to this item." });
    }
    const list = contentEl.createEl("ul", { cls: "rdb-resolve-list" });
    entries.forEach((entry) => this.renderEntry(list, entry));
    if (entries.length) {
      new import_obsidian2.Setting(contentEl).setName("Update link text").setDesc("Replace the text stored in each link with the current text. When off, entries keep the text they were linked with.").addToggle((toggle) => toggle.setValue(false).onChange((value) => this.relabel = value));
    }
    const error = contentEl.createEl("p", { cls: "rdb-form-error" });
    error.setAttribute("role", "alert");
    new import_obsidian2.Setting(contentEl).addButton((button2) => button2.setButtonText("Cancel").onClick(() => this.close())).addButton(
      (button2) => button2.setButtonText("Mark as resolved").setCta().onClick(async () => {
        button2.setDisabled(true);
        try {
          await this.options.onResolve(this.relabel);
          this.close();
        } catch (cause) {
          error.setText(`Could not save: ${cause.message}`);
          button2.setDisabled(false);
        }
      })
    );
  }
  onClose() {
    this.contentEl.empty();
  }
  renderEntry(list, entry) {
    const { node, canReview, renderMarkdown, setStatus, edit } = this.options;
    const li = list.createEl("li", { cls: "rdb-chip rdb-resolve-entry" });
    const name = entry.title || "Untitled entry";
    const header = li.createDiv({ cls: "rdb-entry-header" });
    header.createSpan({ cls: "rdb-entry-title", text: name });
    header.createSpan({ cls: "rdb-date", text: entry.date });
    const linkedAs = entry.links.find((link2) => link2.id === node.key)?.text ?? "";
    li.createDiv({ cls: "rdb-linked-as", text: linkedAs === node.label ? "Linked with the current text." : `Linked as: \u201C${linkedAs}\u201D` });
    if (entry.body) {
      renderMarkdown(li.createDiv({ cls: "rdb-body" }), entry.body);
    }
    const actions = li.createDiv({ cls: "rdb-chip-line" });
    const status = STATUS_LABELS[entry.status];
    actions.createSpan({ cls: `rdb-pill is-${status ? entry.status : "error"}`, text: status ?? "Unknown status" });
    if (!canReview(entry)) {
      actions.createSpan({ cls: "rdb-note", text: "Give this entry a unique id to review it here." });
      return;
    }
    const done = (text, modifier) => {
      actions.empty();
      actions.createSpan({ cls: `rdb-pill is-${modifier}`, text });
    };
    const editButton = actions.createEl("button", { text: "Edit" });
    editButton.setAttribute("aria-label", `Edit ${name}`);
    editButton.addEventListener("click", () => edit(entry, () => done("Edited", "neutral")));
    if (entry.status === "rejected") {
      return;
    }
    const reject = actions.createEl("button", { cls: "rdb-button-reject", text: "Reject" });
    reject.setAttribute("aria-label", `Reject ${name}`);
    reject.addEventListener("click", async () => {
      reject.disabled = true;
      try {
        await setStatus(entry, "rejected");
        done("Rejected", "rejected");
      } catch {
        reject.disabled = false;
      }
    });
  }
};

// src/view.ts
var VIEWS = ["overview", "inbox"];
var FILTER_LABELS = {
  all: "All",
  missing: "Missing only",
  drafts: "Drafts only"
};
var STATUS_LABELS2 = {
  draft: "Draft",
  confirmed: "Confirmed",
  rejected: "Rejected"
};
var BASE_FIELDS2 = ["id", "status", "items"];
var OPEN_DEPTH = 2;
var WARNINGS_KEY = "\0warnings";
var RETIRED_KEY = "\0retired";
var instance = 0;
function el(tag, cls, text, parent) {
  const element = document.createElement(tag);
  if (cls) element.className = cls;
  if (text !== void 0) element.textContent = text;
  parent?.appendChild(element);
  return element;
}
function link(parent, text, path, line, handlers) {
  const a = el("a", "rdb-link", text, parent);
  a.href = "#";
  a.addEventListener("click", (event) => {
    event.preventDefault();
    handlers.openLine(path, line, event);
  });
  return a;
}
function button(parent, text, cls, onClick) {
  const element = el("button", cls, text, parent);
  element.type = "button";
  element.addEventListener("click", onClick);
  return element;
}
function reviewable(db) {
  const counts2 = /* @__PURE__ */ new Map();
  db.entries.forEach((entry) => counts2.set(entry.id, (counts2.get(entry.id) ?? 0) + 1));
  return (entry) => entry.id !== "" && counts2.get(entry.id) === 1;
}
function pill(parent, text, modifier) {
  el("span", `rdb-pill is-${modifier}`, text, parent);
}
function plural(count, one, many) {
  return `${count} ${count === 1 ? one : many}`;
}
function counts(node) {
  const parts = [];
  if (node.confirmed) parts.push(plural(node.confirmed, "entry", "entries"));
  if (node.drafts) parts.push(plural(node.drafts, "draft", "drafts"));
  return parts.join(" \xB7 ");
}
function section(parent, cls, key, title, state, openByDefault) {
  const details = el("details", cls, void 0, parent);
  details.open = state.open.get(key) ?? openByDefault;
  details.addEventListener("toggle", () => state.open.set(key, details.open));
  el("summary", "rdb-section-title", title, details);
  return details;
}
function renderError(container, message) {
  container.replaceChildren();
  el("p", "rdb-error", `Reviewed Entries: ${message}`, container);
}
function renderDb(container, db, state, handlers) {
  container.replaceChildren();
  const root = el("div", "rdb", void 0, container);
  const id = `rdb-${instance++}`;
  const drafts = db.entries.filter((entry) => entry.status === "draft").length;
  el("div", "rdb-title", db.root.label, root);
  const bar = el("div", "rdb-tabbar", void 0, root);
  const tablist = el("div", "rdb-tabs", void 0, bar);
  tablist.setAttribute("role", "tablist");
  const tabs = [];
  const panels = [];
  const select = (view) => {
    state.view = view;
    VIEWS.forEach((name, i) => {
      const selected = name === view;
      tabs[i].setAttribute("aria-selected", String(selected));
      tabs[i].tabIndex = selected ? 0 : -1;
      panels[i].hidden = !selected;
    });
  };
  VIEWS.forEach((view, i) => {
    const tab = el("button", "rdb-tab", view === "inbox" ? "Inbox" : "Overview", tablist);
    tab.setAttribute("role", "tab");
    tab.id = `${id}-tab-${view}`;
    tab.setAttribute("aria-controls", `${id}-panel-${view}`);
    if (view === "inbox") {
      el("span", "rdb-tab-count", String(drafts), tab);
      tab.setAttribute("aria-label", `Inbox, ${plural(drafts, "draft", "drafts")}`);
    }
    tab.addEventListener("click", () => select(view));
    tab.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (step) {
        const next = (i + step + VIEWS.length) % VIEWS.length;
        select(VIEWS[next]);
        tabs[next].focus();
      }
    });
    tabs.push(tab);
    const panel = el("div", "rdb-panel", void 0, root);
    panel.setAttribute("role", "tabpanel");
    panel.id = `${id}-panel-${view}`;
    panel.setAttribute("aria-labelledby", tab.id);
    panels.push(panel);
  });
  const review = handlers.review;
  if (review) {
    button(bar, "New entry", "rdb-new-entry", () => review.create());
  }
  renderOverview(panels[VIEWS.indexOf("overview")], db, state, handlers);
  renderInbox(panels[VIEWS.indexOf("inbox")], db, handlers);
  select(state.view);
}
function renderStats(parent, stats) {
  const list = el("dl", "rdb-stats", void 0, parent);
  for (const [label, value, note] of stats) {
    const tile = el("div", "rdb-stat", void 0, list);
    el("dt", void 0, label, tile);
    const dd = el("dd", void 0, void 0, tile);
    el("span", "rdb-stat-value", String(value), dd);
    el("span", "rdb-stat-note", ` ${note}`, dd);
  }
}
function renderOverview(panel, db, state, handlers) {
  const ctx = { state, handlers, canReview: reviewable(db) };
  renderStats(panel, [
    ["Missing", db.leaves.total - db.leaves.covered, `of ${db.leaves.total} lowest-level items`],
    ["Entries", db.root.confirmed, "confirmed"],
    ["Drafts", db.root.drafts, "to review"]
  ]);
  const content = el("div", "rdb-content");
  const renderContent = () => {
    content.replaceChildren();
    const visible = db.root.children.filter((child) => matches(child, state.filter));
    if (!visible.length) {
      el("p", "rdb-card rdb-empty-state", db.root.children.length ? "Nothing matches this filter." : "No items found.", content);
    }
    for (const group of visible) {
      renderNode(el("ul", "rdb-card rdb-tree", void 0, content), group, 1, ctx);
    }
    const retired = state.filter === "missing" ? [] : db.retired.filter((node) => matches(node, state.filter));
    if (retired.length) {
      const details = section(content, "rdb-card rdb-retired", RETIRED_KEY, `Retired (${retired.length})`, state, false);
      el("p", "rdb-note", "No longer part of the database. Kept with their entries, not counted. Edit an entry to link it to a current item.", details);
      const list = el("ul", "rdb-tree", void 0, details);
      retired.forEach((node) => renderNode(list, node, OPEN_DEPTH, ctx, true));
    }
  };
  const toolbar = el("div", "rdb-toolbar", void 0, panel);
  renderFilter(toolbar, state, renderContent);
  if (db.warnings.length) {
    const details = section(panel, "rdb-warnings", WARNINGS_KEY, plural(db.warnings.length, "warning", "warnings"), state, false);
    const list = el("ul", "rdb-warning-list", void 0, details);
    for (const warning of db.warnings) {
      const li = el("li", void 0, void 0, list);
      el("span", "rdb-warning-kind", warning.kind, li);
      link(li, warning.message, warning.path, warning.line, handlers);
    }
  }
  panel.appendChild(content);
  renderContent();
}
function renderFilter(parent, state, rerender) {
  const fieldset = el("fieldset", "rdb-segmented", void 0, parent);
  el("legend", "rdb-visually-hidden", "Show", fieldset);
  const name = `rdb-filter-${instance++}`;
  for (const filter of FILTERS) {
    const label = el("label", void 0, void 0, fieldset);
    const input = el("input", "rdb-visually-hidden", void 0, label);
    input.type = "radio";
    input.name = name;
    input.value = filter;
    input.checked = state.filter === filter;
    input.addEventListener("change", () => {
      state.filter = filter;
      rerender();
    });
    el("span", void 0, FILTER_LABELS[filter], label);
  }
}
function renderNode(parent, node, depth, ctx, showTrail = false) {
  const { state } = ctx;
  const li = el("li", `rdb-node rdb-${node.kind} rdb-depth-${Math.min(depth, 3)}`, void 0, parent);
  const children = node.children.filter((child) => matches(child, state.filter));
  const entries = state.filter === "drafts" ? node.entries.filter((entry) => entry.status === "draft") : node.entries;
  const hasBody = children.length > 0 || entries.length > 0;
  const row = el(hasBody ? "summary" : "div", "rdb-row");
  const main = el("span", "rdb-row-main", void 0, row);
  el("span", "rdb-marker", void 0, main).setAttribute("aria-hidden", "true");
  const text = el("span", "rdb-row-text", void 0, main);
  el("span", "rdb-label", node.label, text);
  if (showTrail && node.trail.length) {
    el("span", "rdb-trail", node.trail.join(" \u203A "), text);
  }
  const meta = el("span", "rdb-row-meta", void 0, row);
  if (!node.covered && !node.retired) pill(meta, "Missing", "missing");
  if (node.textChanged) pill(meta, "Text changed", "warning");
  const review = ctx.handlers.review;
  if (review && node.textChanged) {
    const resolve = button(meta, "Resolve", "rdb-button-quiet", () => review.resolve(node));
    resolve.setAttribute("aria-label", `Resolve text change of ${node.label}`);
    resolve.addEventListener("click", (event) => event.preventDefault());
  }
  el("span", "rdb-counts", counts(node), meta);
  if (!hasBody) {
    li.appendChild(row);
    return;
  }
  const details = el("details", void 0, void 0, li);
  details.open = state.open.get(node.key) ?? depth < OPEN_DEPTH;
  details.addEventListener("toggle", () => state.open.set(node.key, details.open));
  details.appendChild(row);
  if (entries.length) {
    const list = el("ul", "rdb-entries", void 0, details);
    entries.forEach((entry) => renderEntry(list, entry, ctx));
  }
  if (children.length) {
    const list = el("ul", "rdb-tree", void 0, details);
    children.forEach((child) => renderNode(list, child, depth + 1, ctx));
  }
}
function statusPill(parent, entry) {
  const known = STATUS_LABELS2[entry.status];
  pill(parent, known ?? `Unknown status${entry.status ? `: ${entry.status}` : ""}`, known ? entry.status : "error");
}
function renderEntry(parent, entry, { handlers, canReview }) {
  const li = el("li", `rdb-entry is-${entry.status || "unknown"}`, void 0, parent);
  el("span", "rdb-date", entry.date, li);
  link(li, entry.title || "Untitled entry", entry.path, entry.line, handlers);
  statusPill(li, entry);
  const review = handlers.review;
  if (review && canReview(entry)) {
    button(li, "Edit", "rdb-button-quiet", () => review.edit(entry)).setAttribute("aria-label", `Edit ${entry.title}`);
  }
}
function renderInbox(panel, db, handlers) {
  const drafts = db.entries.filter((entry) => entry.status === "draft").sort((a, b) => a.date.localeCompare(b.date));
  if (!drafts.length) {
    el("p", "rdb-card rdb-empty-state", "No drafts to review.", panel);
    return;
  }
  el("p", "rdb-summary", `${plural(drafts.length, "draft", "drafts")} to review, oldest first.`, panel);
  const list = el("ol", "rdb-inbox", void 0, panel);
  const canReview = reviewable(db);
  for (const entry of drafts) {
    const card = el("li", "rdb-card rdb-entry-card", void 0, list);
    const header = el("div", "rdb-entry-header", void 0, card);
    link(el("div", "rdb-entry-title", void 0, header), entry.title || "Untitled entry", entry.path, entry.line, handlers);
    el("span", "rdb-date", entry.date, header);
    if (entry.body) {
      const text = el("div", "rdb-body", void 0, card);
      if (handlers.renderMarkdown) {
        handlers.renderMarkdown(text, entry.body);
      } else {
        text.textContent = entry.body;
      }
    }
    const fields = Object.entries(entry.fields).filter(([key]) => !BASE_FIELDS2.includes(key));
    if (fields.length) {
      const dl = el("dl", "rdb-fields", void 0, card);
      for (const [key, value] of fields) {
        el("dt", void 0, key, dl);
        el("dd", void 0, value, dl);
      }
    }
    el("div", "rdb-label-small", "Linked to", card);
    const chips = el("ul", "rdb-chips", void 0, card);
    for (const target of entry.links) {
      const chip = el("li", "rdb-chip", void 0, chips);
      const node = target.id === null ? void 0 : db.itemsById.get(target.id);
      const line = el("div", "rdb-chip-line", void 0, chip);
      if (!node) {
        el("span", void 0, target.text, line);
        pill(line, target.id === null ? "Not an item" : "No longer exists", "error");
        continue;
      }
      link(line, node.label, node.path, node.line, handlers);
      if (node.retired) pill(line, "Retired", "retired");
      if (node.textChanged) pill(line, "Text changed", "warning");
      const review = handlers.review;
      if (review && node.textChanged) {
        button(line, "Resolve", "rdb-button-quiet", () => review.resolve(node)).setAttribute("aria-label", `Resolve text change of ${node.label}`);
      }
      el("div", "rdb-trail", node.trail.join(" \u203A "), chip);
    }
    if (handlers.review) {
      renderActions(card, entry, handlers.review, canReview(entry));
    }
  }
}
function renderActions(card, entry, review, enabled) {
  const actions = el("div", "rdb-actions", void 0, card);
  if (!enabled) {
    el("p", "rdb-note", "Give this entry a unique id to review it here.", actions);
    return;
  }
  const name = entry.title || "Untitled entry";
  const decide = (status, done) => async () => {
    buttons.forEach((b) => b.disabled = true);
    try {
      await review.setStatus(entry, status);
      actions.replaceChildren();
      pill(actions, done, status);
    } catch {
      buttons.forEach((b) => b.disabled = false);
    }
  };
  const buttons = [
    button(actions, "Confirm", "mod-cta", decide("confirmed", "Confirmed")),
    button(actions, "Reject", "rdb-button-reject", decide("rejected", "Rejected")),
    button(actions, "Edit", "rdb-button-quiet", () => review.edit(entry))
  ];
  buttons[0].setAttribute("aria-label", `Confirm ${name}`);
  buttons[1].setAttribute("aria-label", `Reject ${name}`);
  buttons[2].setAttribute("aria-label", `Edit ${name}`);
}

// src/main.ts
var ReviewedEntriesPlugin = class extends import_obsidian3.Plugin {
  async onload() {
    this.registerMarkdownCodeBlockProcessor("reviewed-db", (source, el2, ctx) => {
      ctx.addChild(new Block(this.app, el2, source, ctx));
    });
    this.addCommand({
      id: "open-database",
      name: "Open database",
      callback: () => this.openDatabase()
    });
  }
  openDatabase() {
    const notes = this.app.vault.getMarkdownFiles().filter((file) => this.app.metadataCache.getFileCache(file)?.frontmatter?.["reviewed-db"] != null);
    if (notes.length === 0) {
      new import_obsidian3.Notice("No note with a reviewed-db property found.");
      return;
    }
    const open = (file) => void this.app.workspace.getLeaf(false).openFile(file);
    if (notes.length === 1) {
      open(notes[0]);
      return;
    }
    new DatabasePicker(this.app, notes, open).open();
  }
};
var DatabasePicker = class extends import_obsidian3.FuzzySuggestModal {
  notes;
  onPick;
  constructor(app, notes, onPick) {
    super(app);
    this.notes = notes;
    this.onPick = onPick;
    this.setPlaceholder("Open database");
  }
  getItems() {
    return this.notes;
  }
  getItemText(file) {
    return `${this.app.metadataCache.getFileCache(file)?.frontmatter?.["reviewed-db"]} (${file.path})`;
  }
  onChooseItem(file) {
    this.onPick(file);
  }
};
var Block = class extends import_obsidian3.MarkdownRenderChild {
  app;
  source;
  ctx;
  state;
  dbPath = "";
  config = null;
  rerender = (0, import_obsidian3.debounce)(() => void this.render(), 300, true);
  constructor(app, containerEl, source, ctx) {
    super(containerEl);
    this.app = app;
    this.source = source;
    this.ctx = ctx;
    const params = parseBlockParams(source);
    const view = params["view"];
    const filter = params["filter"];
    this.state = { view: VIEWS.includes(view) ? view : "overview", filter: FILTERS.includes(filter) ? filter : "all", open: /* @__PURE__ */ new Map() };
  }
  onload() {
    const relevant = (path) => path === this.dbPath || this.config !== null && isDbFile(this.config, path);
    const onChange = (file, oldPath) => {
      if (relevant(file.path) || oldPath !== void 0 && relevant(oldPath)) {
        this.rerender();
      }
    };
    this.registerEvent(this.app.metadataCache.on("changed", onChange));
    this.registerEvent(this.app.vault.on("delete", (file) => onChange(file)));
    this.registerEvent(this.app.vault.on("rename", onChange));
    void this.render();
  }
  async render() {
    const { metadataCache, vault } = this.app;
    const dbLink = parseBlockParams(this.source)["db"];
    const dbFile = dbLink ? metadataCache.getFirstLinkpathDest(dbLink, this.ctx.sourcePath) : vault.getFileByPath(this.ctx.sourcePath);
    if (!dbFile) {
      renderError(this.containerEl, `Database note not found: ${dbLink}`);
      return;
    }
    this.dbPath = dbFile.path;
    try {
      this.config = parseConfig(metadataCache.getFileCache(dbFile)?.frontmatter);
    } catch (error) {
      renderError(this.containerEl, `${dbFile.path}: ${error.message}`);
      return;
    }
    const config = this.config;
    const files = vault.getMarkdownFiles().filter((file) => file.path !== dbFile.path && isDbFile(config, file.path));
    const sources = await Promise.all(files.map(async (file) => ({ path: file.path, text: await vault.cachedRead(file) })));
    const db = buildDb(config, sources);
    const handlers = {
      openLine: (path, line, event) => {
        const file = vault.getFileByPath(path);
        if (file) {
          void this.app.workspace.getLeaf(import_obsidian3.Keymap.isModEvent(event)).openFile(file, { eState: { line } });
        }
      },
      renderMarkdown: (el2, markdown) => this.renderMarkdown(el2, markdown),
      review: this.review(config, db)
    };
    renderDb(this.containerEl, db, this.state, handlers);
  }
  renderMarkdown(el2, markdown) {
    void import_obsidian3.MarkdownRenderer.render(this.app, markdown, el2, this.ctx.sourcePath, this);
  }
  /** Writes go through vault.process, which re-reads the file, so they act on its current text. */
  review(config, db) {
    const { metadataCache, vault } = this.app;
    const items = linkable(db.root);
    const write = async (path, change) => {
      const file = vault.getFileByPath(path);
      if (!file) {
        throw new Error(`${path} not found.`);
      }
      await vault.process(file, change);
    };
    const openForm = (heading, submitLabel, initial, path, save) => {
      new EntryModal(this.app, {
        heading,
        submitLabel,
        initial,
        items,
        itemsById: db.itemsById,
        linkTarget: (node) => {
          const file = vault.getFileByPath(node.path);
          return file ? metadataCache.fileToLinktext(file, path, true) : node.path;
        },
        onSubmit: save
      }).open();
    };
    const setStatus = async (entry, status) => {
      try {
        await write(entry.path, (text) => setEntryStatus(text, entry.id, status));
      } catch (error) {
        new import_obsidian3.Notice(`Could not update "${entry.title}": ${error.message}`);
        throw error;
      }
    };
    const edit = (entry, onSaved) => {
      openForm("Edit entry", "Save", entryInput(entry), entry.path, async (input) => {
        await write(entry.path, (text) => replaceEntry(text, entry.id, input));
        onSaved?.();
      });
    };
    return {
      setStatus,
      edit,
      resolve: (node) => {
        new ResolveModal(this.app, {
          node,
          canReview: reviewable(db),
          renderMarkdown: (el2, markdown) => this.renderMarkdown(el2, markdown),
          setStatus,
          edit,
          onResolve: async (relabel) => {
            if (relabel) {
              for (const path of new Set(node.entries.map((entry) => entry.path))) {
                await write(path, (text) => relabelLinks(text, node.key, node.label));
              }
            }
            await write(node.path, (text) => clearTextChanged(text, node.key));
          }
        }).open();
      },
      create: () => {
        const date = new Date(Date.now() - (/* @__PURE__ */ new Date()).getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
        const taken = new Set(db.entries.map((entry) => entry.id));
        const initial = { id: "", date, title: "", status: "confirmed", links: [], fields: {}, body: "" };
        const logPath = (input) => (0, import_obsidian3.normalizePath)(`${config.entriesFolder}/${input.date.slice(0, 7)}.md`);
        openForm("New entry", "Add entry", initial, logPath(initial), async (input) => {
          const entry = { ...input, id: newEntryId(input.date, taken) };
          const path = logPath(entry);
          if (vault.getFileByPath(path)) {
            await write(path, (text) => appendEntry(text, entry));
            return;
          }
          if (!vault.getFolderByPath(config.entriesFolder)) {
            await vault.createFolder(config.entriesFolder);
          }
          await vault.create(path, `# ${entry.date.slice(0, 7)}

${formatEntry(entry)}
`);
        });
      }
    };
  }
};
function linkable(node) {
  return node.children.flatMap((child) => child.kind === "item" ? [child, ...linkable(child)] : linkable(child));
}
