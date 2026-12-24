const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

function setup(includeQuestion = false) {
  const terms = [];
  class Element {
    constructor() {
      this.handlers = {};
      this.children = [];
      this.dataset = {count: "2"};
      this.textContent = "";
      this.classList = {add() {}, remove() {}, toggle() { return true; }};
    }
    addEventListener(name, fn) { this.handlers[name] = fn; }
    append(child) { this.children.push(child); }
    replaceChildren() { this.children = []; }
    querySelectorAll(selector) { return selector === ".term" ? terms : []; }
    fire(name, event = {}) { this.handlers[name](event); }
  }
  const elements = Object.fromEntries(
    [".menu-toggle","#sidebar","#pdf-input","#dropzone","#file-list","#file-message","#connection",
      "#extract-pdf","#extraction-results","#extraction-content","#term-search","#no-terms",
      ...(includeQuestion ? ["#question"] : [])]
      .map(key => [key, new Element()])
  );
  const doc = new Element();
  doc.querySelector = key => elements[key] || null;
  doc.createElement = () => new Element();
  doc.documentElement = new Element();
  const storage = {getItem() { return null; }, setItem() {}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../frontend_assets/workspace.js"), "utf8"), {
    document: doc, localStorage: storage, sessionStorage: storage,
    fetch: () => Promise.resolve({ok: true, json: () => Promise.resolve({success: true})})
  });
  return {elements, doc, terms};
}

test("select, remove and reject oversized or invalid files", () => {
  const {elements: e} = setup();
  const input = e["#pdf-input"], list = e["#file-list"], message = e["#file-message"];
  input.files = [{name:"a.pdf",size:10}];
  input.fire("change");
  assert.equal(list.children.length, 1);
  list.children[0].children[0].fire("click");
  assert.equal(list.children.length, 0);
  assert.equal(message.textContent, "No files selected.");
  input.files = [{name:"big.pdf",size:10485761},{name:"bad.txt",size:10},{name:"empty.pdf",size:0}];
  input.fire("change");
  assert.equal(list.children.length, 0);
  assert.match(message.textContent, /non-empty PDF/);
});

test("drop accepts two files and prevents browser navigation", () => {
  const {elements: e, doc} = setup();
  let prevented = 0;
  const event = {preventDefault() { prevented++; }, dataTransfer: {
    types:["Files"], files:[{name:"a.pdf",size:10},{name:"b.pdf",size:20}]
  }};
  e["#dropzone"].fire("dragover", event);
  e["#dropzone"].fire("drop", event);
  doc.fire("drop", event);
  assert.equal(prevented, 3);
  assert.equal(e["#file-list"].children.length, 2);
  assert.match(e["#file-message"].textContent, /2 file/);
});

test("terminology search matches term names and definitions and reports no matches", () => {
  const {elements: e, terms} = setup();
  terms.push(
    {textContent: "Premium The payment made for insurance cover.", hidden: false},
    {textContent: "Waiting Period A set time when some benefits are not covered yet.", hidden: false},
    {textContent: "Cashless Claim Approved bills may be paid directly to a network hospital.", hidden: false}
  );
  const search = e["#term-search"];
  search.value = "network hospital";
  search.fire("input");
  assert.equal(terms[0].hidden, true);
  assert.equal(terms[1].hidden, true);
  assert.equal(terms[2].hidden, false);
  assert.equal(e["#no-terms"].hidden, true);
  search.value = "no matching wording";
  search.fire("input");
  assert.ok(terms.every(term => term.hidden));
  assert.equal(e["#no-terms"].hidden, false);
});

test("Ask AI page initializes without the removed question-draft control", () => {
  assert.doesNotThrow(() => setup(true));
});

async function runActivityPage(page) {
  class ActivityElement {
    constructor(dataset = {}) {
      this.dataset = dataset;
      this.handlers = {};
      this.children = [];
      this.textContent = "";
      this.classList = {add() {}, remove() {}, toggle() { return true; }};
    }
    addEventListener(name, fn) { this.handlers[name] = fn; }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
  }
  const activity = new ActivityElement();
  const counts = ["analysis", "comparison", "reports"].map(
    name => new ActivityElement({count: name})
  );
  const elements = {
    ".menu-toggle": new ActivityElement(),
    "#sidebar": new ActivityElement(),
    "#connection": new ActivityElement(),
    "#history-activity": page === "history" ? activity : null,
    "#dashboard-activity": page === "dashboard" ? activity : null
  };
  const doc = new ActivityElement();
  doc.querySelector = selector => elements[selector] || null;
  doc.querySelectorAll = selector => selector === "[data-count]" ? counts : [];
  doc.createElement = () => new ActivityElement();
  doc.documentElement = new ActivityElement();
  const data = [{id: "analysis-id", type: "analysis", filename: "health-policy.pdf",
    age_seconds: 20, reports_generated: 1}];
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../frontend_assets/workspace.js"), "utf8"), {
    document: doc,
    window: {location: {search: ""}, confirm: () => false},
    localStorage: {getItem() { return null; }, setItem() {}},
    sessionStorage: {getItem() { return null; }, setItem() {}},
    fetch: url => Promise.resolve({ok: true, json: () => Promise.resolve(
      url === "/api/health" ? {success: true} : {success: true, data})})
  });
  await new Promise(resolve => setImmediate(resolve));
  return {activity, counts};
}

function elementText(element) {
  return element.textContent + element.children.map(elementText).join("");
}

test("completed analysis appears in History and updates Dashboard counters", async () => {
  const history = await runActivityPage("history");
  assert.equal(history.activity.children.length, 1);
  assert.match(elementText(history.activity.children[0]), /health-policy\.pdf/);
  assert.match(elementText(history.activity.children[0]), /Policy analysis/);

  const dashboard = await runActivityPage("dashboard");
  assert.equal(dashboard.activity.children.length, 1);
  assert.equal(dashboard.counts[0].textContent, 1);
  assert.equal(dashboard.counts[1].textContent, 0);
  assert.equal(dashboard.counts[2].textContent, 1);
});
