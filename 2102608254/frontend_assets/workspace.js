"use strict";
const toggle = document.querySelector(".menu-toggle");
const sidebar = document.querySelector("#sidebar");
toggle.addEventListener("click", () => {
  const open = sidebar.classList.toggle("open");
  toggle.setAttribute("aria-expanded", String(open));
});
fetch("/api/health").then(r => {
  if (!r.ok) throw new Error("Unavailable");
  return r.json();
}).then(data => {
  document.querySelector("#connection").textContent = data.success ? "Service online" : "Service unavailable";
}).catch(() => {
  document.querySelector("#connection").textContent = "Service unavailable";
});

function renderPolicyAnalysis(container, record) {
  const groups = [
    ["Policy overview", ["insurance_company", "policy_name", "policy_type"]],
    ["Financial details", ["premium", "sum_insured", "deductibles", "co_payments", "sub_limits"]],
    ["Coverage and benefits", ["hospitalisation", "room_rent", "icu", "daycare", "maternity", "ambulance"]],
    ["Exclusions", ["exclusions"]], ["Waiting periods", ["waiting_periods"]],
    ["Important conditions", ["claims", "renewals", "other_conditions"]],
    ["Potential concerns", ["potential_concerns"]]
  ];
  const labels = {
    insurance_company: "Insurance company", policy_name: "Policy name", policy_type: "Policy type",
    premium: "Premium", sum_insured: "Sum insured", deductibles: "Deductibles", co_payments: "Co-payments",
    sub_limits: "Sub-limits", hospitalisation: "Hospitalisation", room_rent: "Room rent", icu: "ICU",
    daycare: "Daycare", maternity: "Maternity", ambulance: "Ambulance", exclusions: "Excluded conditions",
    waiting_periods: "Waiting periods", claims: "Claims", renewals: "Renewals",
    other_conditions: "Other policy conditions", potential_concerns: "Limitations identified in the policy"
  };
  container.replaceChildren();
  const filename = document.createElement("p");
  filename.className = "analysis-filename";
  filename.textContent = "Uploaded document: " + (record.filename || "Policy document");
  container.append(filename);
  for (const [groupTitle, keys] of groups) {
    const section = document.createElement("section");
    section.className = "analysis-section";
    const heading = document.createElement("h3");
    heading.textContent = groupTitle;
    section.append(heading);
    for (const key of keys) {
      const card = document.createElement("details");
      card.className = key === "potential_concerns" ? "analysis-card concern-card" : "analysis-card";
      const summary = document.createElement("summary");
      const values = (record.analysis[key] || []).slice();
      summary.textContent = labels[key] + " (" + values.length + ")";
      card.append(summary);
      if (!values.length) values.push({text: "Not mentioned in the uploaded document.", page: null});
      for (const finding of values) {
        const item = document.createElement("div");
        item.className = "analysis-finding";
        const wordingLabel = document.createElement("h4");
        wordingLabel.textContent = "Original policy wording";
        const quote = document.createElement("blockquote");
        quote.textContent = finding.text;
        item.append(wordingLabel, quote);
        if (finding.page) {
          const page = document.createElement("p");
          page.className = "page-reference";
          page.textContent = "PDF page " + finding.page;
          item.append(page);
        }
        if (finding.explanation) {
          const explanationLabel = document.createElement("h4");
          explanationLabel.textContent = "AI-generated explanation";
          const explanation = document.createElement("p");
          explanation.className = "analysis-explanation";
          explanation.textContent = finding.explanation;
          item.append(explanationLabel, explanation);
        }
        card.append(item);
      }
      section.append(card);
    }
    container.append(section);
  }
}

function renderPolicyComparison(container, data) {
  container.replaceChildren();
  for (const row of data.comparison) {
    const tr = document.createElement("tr");
    const field = document.createElement("th");
    field.scope = "row";
    field.textContent = row.field;
    const status = document.createElement("td");
    status.textContent = row.status;
    status.className = "comparison-status status-" + row.status.toLowerCase().replaceAll(" ", "-");
    const comparisonNote = document.createElement("p");
    comparisonNote.className = "comparison-note";
    comparisonNote.textContent = row.comparison_note;
    status.append(comparisonNote);
    const cellFor = (policy, filename) => {
      const cell = document.createElement("td");
      const name = document.createElement("strong");
      name.textContent = filename;
      cell.append(name);
      if (!policy.length) {
        const missing = document.createElement("p");
        missing.textContent = "Not mentioned in the uploaded document.";
        cell.append(missing);
      }
      for (const item of policy) {
        const wordingLabel = document.createElement("h4");
        wordingLabel.textContent = "Original policy wording";
        const wording = document.createElement("blockquote");
        wording.textContent = item.text;
        cell.append(wordingLabel, wording);
        if (item.page) {
          const page = document.createElement("p");
          page.className = "page-reference";
          page.textContent = "PDF page " + item.page;
          cell.append(page);
        }
        if (item.explanation) {
          const explanationLabel = document.createElement("h4");
          explanationLabel.textContent = "AI-generated explanation";
          const explanation = document.createElement("p");
          explanation.className = "analysis-explanation";
          explanation.textContent = item.explanation;
          cell.append(explanationLabel, explanation);
        }
      }
      return cell;
    };
    tr.append(field, status,
      cellFor(row.policy_a, data.policy_a.filename),
      cellFor(row.policy_b, data.policy_b.filename));
    container.append(tr);
  }
}

const input = document.querySelector("#pdf-input");
if (input) {
  const zone = document.querySelector("#dropzone");
  const list = document.querySelector("#file-list");
  const message = document.querySelector("#file-message");
  const extract = document.querySelector("#extract-pdf");
  const results = document.querySelector("#extraction-results");
  const content = document.querySelector("#extraction-content");
  const analyze = document.querySelector("#analyze-pdf");
  const compare = document.querySelector("#compare-policies");
  const analysisResults = document.querySelector("#analysis-results");
  const analysisContent = document.querySelector("#analysis-content");
  const comparisonResults = document.querySelector("#comparison-results");
  const comparisonContent = document.querySelector("#comparison-content");
  let files = [];
  let busy = false;
  function resetResults() {
    results.hidden = true;
    content.replaceChildren();
    extract.disabled = busy || files.length === 0;
    if (analyze) {
      analyze.disabled = busy || files.length !== 1;
      analysisResults.hidden = true;
      analysisContent.replaceChildren();
    }
    if (compare) {
      compare.disabled = busy || files.length !== 2;
      comparisonResults.hidden = true;
      comparisonContent.replaceChildren();
    }
  }
  function render() {
    resetResults();
    list.replaceChildren();
    files.forEach((file, index) => {
      const item = document.createElement("li");
      item.textContent = file.name + " · " + (file.size / 1024).toFixed(0) + " KB";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.disabled = busy;
      remove.addEventListener("click", () => {
        files.splice(index, 1);
        render();
        message.textContent = files.length ? files.length + " file(s) selected." : "No files selected.";
      });
      item.append(remove);
      list.append(item);
    });
  }
  function select(incoming) {
    if (busy) return;
    const errors = [];
    for (const file of incoming) {
      if (!file.name.toLowerCase().endsWith(".pdf") || file.size === 0 || file.size > 10 * 1024 * 1024) {
        errors.push("Choose a non-empty PDF under 10 MB.");
      } else if (files.length >= Number(input.dataset.count)) {
        errors.push("Remove a file before selecting another.");
      } else if (!files.some(f => f.name === file.name && f.size === file.size)) {
        files.push(file);
      }
    }
    message.textContent = errors.length ? [...new Set(errors)].join(" ") : files.length + " file(s) selected.";
    input.value = "";
    render();
  }
  input.addEventListener("change", () => select(input.files));
  zone.addEventListener("dragover", event => { event.preventDefault(); zone.classList.add("drag"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("drag"));
  zone.addEventListener("drop", event => {
    event.preventDefault(); zone.classList.remove("drag"); select(event.dataTransfer.files);
  });
  document.addEventListener("dragover", event => {
    if (event.dataTransfer.types.includes("Files")) event.preventDefault();
  });
  document.addEventListener("drop", event => {
    if (event.dataTransfer.types.includes("Files")) event.preventDefault();
  });
  extract.addEventListener("click", async () => {
    if (busy || !files.length) return;
    busy = true;
    resetResults();
    input.disabled = true;
    render();
    message.textContent = "Extracting text…";
    results.hidden = false;
    let succeeded = 0;
    for (const file of files) {
      const section = document.createElement("article");
      section.className = "document-result";
      const heading = document.createElement("h3");
      heading.textContent = file.name;
      section.append(heading);
      content.append(section);
      try {
        const form = new FormData();
        form.append("file", file);
        const response = await fetch("/api/pdf/extract", {method: "POST", body: form});
        const payload = await response.json();
        if (!response.ok || !payload.success) throw new Error(payload.message || "Extraction failed.");
        const data = payload.data;
        const info = document.createElement("p");
        info.textContent = data.page_count + " pages · " + data.character_count + " characters · " + (data.size_bytes / 1024).toFixed(1) + " KB";
        section.append(info);
        for (const page of data.pages) {
          const details = document.createElement("details");
          const summary = document.createElement("summary");
          summary.textContent = "Page " + page.page;
          const text = document.createElement("pre");
          text.textContent = page.text || "No text on this page.";
          details.append(summary, text);
          section.append(details);
        }
        succeeded++;
      } catch (error) {
        const failure = document.createElement("p");
        failure.className = "error-text";
        failure.textContent = error.message || "Could not reach the server.";
        section.append(failure);
      }
    }
    busy = false;
    input.disabled = false;
    extract.disabled = false;
    if (analyze) analyze.disabled = files.length !== 1;
    if (compare) compare.disabled = files.length !== 2;
    list.querySelectorAll("button").forEach(button => { button.disabled = false; });
    message.textContent = succeeded + " of " + files.length + " documents extracted.";
  });
  if (analyze) analyze.addEventListener("click", async () => {
    if (busy || files.length !== 1) return;
    busy = true;
    input.disabled = true;
    render();
    message.textContent = "Analyzing policy with Gemini…";
    try {
      const form = new FormData();
      form.append("file", files[0]);
      const response = await fetch("/api/analyze", {method: "POST", body: form});
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.message || "Analysis failed.");
      const labels = {
        policy_name: "Policy name", premium: "Premium", sum_insured: "Sum insured",
        policy_duration: "Policy duration", waiting_periods: "Waiting periods",
        benefits: "Benefits", exclusions: "Exclusions", important_conditions: "Important conditions"
      };
      for (const [key, label] of Object.entries(labels)) {
        const heading = document.createElement("h3");
        heading.textContent = label;
        const list = document.createElement("ul");
        for (const finding of payload.data.analysis[key] || []) {
          const item = document.createElement("li");
          item.textContent = finding.text + (finding.page ? " · Page " + finding.page : "");
          list.append(item);
        }
        analysisContent.append(heading, list);
      }
      renderPolicyAnalysis(analysisContent, payload.data);
      sessionStorage.setItem("policy-analysis-record-id", payload.data.record_id);
      const recordLink = document.querySelector("#analysis-record-link");
      recordLink.href = "/workspace/analysis?record=" + encodeURIComponent(payload.data.record_id);
      recordLink.hidden = false;
      const reportLink = document.querySelector("#analysis-report-download");
      reportLink.href = "/api/reports/policy/" + encodeURIComponent(payload.data.record_id) + ".pdf";
      reportLink.hidden = false;
      analysisResults.hidden = false;
      message.textContent = "Policy analysis completed.";
    } catch (error) {
      message.textContent = error.message || "Could not reach the analysis service.";
    } finally {
      busy = false;
      input.disabled = false;
      extract.disabled = false;
      analyze.disabled = false;
      list.querySelectorAll("button").forEach(button => { button.disabled = false; });
    }
  });
  if (compare) compare.addEventListener("click", async () => {
    if (busy || files.length !== 2) return;
    busy = true;
    input.disabled = true;
    render();
    message.textContent = "Analyzing and comparing both policies…";
    try {
      const form = new FormData();
      files.forEach(file => form.append("file", file));
      const response = await fetch("/api/compare", {method: "POST", body: form});
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.message || "Comparison failed.");
      renderPolicyComparison(comparisonContent, payload.data);
      const recordLink = document.querySelector("#comparison-record-link");
      recordLink.href = "/workspace/compare?record=" + encodeURIComponent(payload.data.record_id);
      recordLink.hidden = false;
      const reportLink = document.querySelector("#comparison-report-download");
      reportLink.href = "/api/reports/comparison/" + encodeURIComponent(payload.data.record_id) + ".pdf";
      reportLink.hidden = false;
      comparisonResults.hidden = false;
      document.querySelector("#comparison-status").textContent =
        "Comparison saved for this browser session. It expires with the temporary policy record.";
      message.textContent = "Policy comparison completed.";
    } catch (error) {
      message.textContent = error.message || "Could not reach the comparison service.";
    } finally {
      busy = false;
      input.disabled = false;
      extract.disabled = files.length === 0;
      compare.disabled = files.length !== 2;
      list.querySelectorAll("button").forEach(button => { button.disabled = false; });
    }
  });
}
const savedComparisonContent = document.querySelector("#comparison-content");
if (savedComparisonContent) {
  const recordId = new URLSearchParams(window.location.search).get("record");
  const savedComparisonStatus = document.querySelector("#comparison-status");
  if (recordId) {
    fetch("/api/policy-records/" + encodeURIComponent(recordId)).then(async response => {
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error("This comparison is unavailable or has expired.");
      renderPolicyComparison(savedComparisonContent, payload.data.record);
      document.querySelector("#comparison-results").hidden = false;
      document.querySelector("#comparison-record-link").hidden = true;
      const reportLink = document.querySelector("#comparison-report-download");
      reportLink.href = "/api/reports/comparison/" + encodeURIComponent(recordId) + ".pdf";
      reportLink.hidden = false;
      savedComparisonStatus.textContent = "Saved comparison for these two policies.";
    }).catch(error => { savedComparisonStatus.textContent = error.message; });
  }
}
const savedAnalysisContent = document.querySelector("#saved-analysis-content");
if (savedAnalysisContent) {
  const savedAnalysisStatus = document.querySelector("#saved-analysis-status");
  const queryRecord = new URLSearchParams(window.location.search).get("record");
  const recordId = queryRecord || sessionStorage.getItem("policy-analysis-record-id");
  if (!recordId) {
    savedAnalysisStatus.textContent = "No completed analysis is available in this browser session. Analyze a policy from the Upload page first.";
  } else {
    fetch("/api/policy-records/" + encodeURIComponent(recordId)).then(async response => {
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error("This analysis is unavailable or has expired.");
      renderPolicyAnalysis(savedAnalysisContent, payload.data.record);
      savedAnalysisStatus.textContent = "Analysis for this uploaded policy.";
      const reportLink = document.querySelector("#saved-analysis-report-download");
      reportLink.href = "/api/reports/policy/" + encodeURIComponent(recordId) + ".pdf";
      reportLink.hidden = false;
    }).catch(error => { savedAnalysisStatus.textContent = error.message || "Could not load the saved analysis."; });
  }
}
const askPolicy = document.querySelector("#ask-policy");
if (askPolicy) {
  const status = document.querySelector("#ask-status");
  const askButton = document.querySelector("#ask-question");
  const questionInput = document.querySelector("#question");
  const results = document.querySelector("#ask-results");
  const selectedRecord = new URLSearchParams(window.location.search).get("record");
  fetch("/api/policy-records").then(async response => {
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.message || "Could not load analysed policies.");
      askPolicy.replaceChildren();
      const available = payload.data || [];
      if (!available.length) {
        askPolicy.append(new Option("No analysed policy available", ""));
        status.textContent = "Analyse a policy from Upload first, then return here to ask a question.";
        return;
      }
      for (const record of available) askPolicy.append(new Option(record.filename || "Analysed policy", record.id));
      const preferred = available.find(record => record.id === selectedRecord) ||
        available.find(record => record.id === sessionStorage.getItem("policy-analysis-record-id"));
      if (preferred) askPolicy.value = preferred.id;
      askButton.disabled = false;
      status.textContent = "Select an analysed policy and enter a question.";
    }).catch(error => { askPolicy.replaceChildren(new Option("Policy list unavailable", "")); status.textContent = error.message; });
  askButton.addEventListener("click", async () => {
    const question = questionInput.value.trim();
    if (!askPolicy.value || question.length < 3 || question.length > 500) {
      status.textContent = "Choose a policy and enter a question between 3 and 500 characters.";
      return;
    }
    askButton.disabled = true;
    status.textContent = "Getting an answer from the selected policy…";
    results.hidden = true;
    try {
      const response = await fetch("/api/ask", {method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({record_id: askPolicy.value, question})});
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error(payload.message || "Could not answer this question.");
      document.querySelector("#ask-answer").textContent = payload.data.answer;
      const evidence = document.querySelector("#ask-evidence");
      evidence.replaceChildren();
      for (const item of payload.data.evidence) {
        const group = document.createElement("article");
        group.className = "analysis-finding";
        const label = document.createElement("h3"); label.textContent = "Original policy wording";
        const quote = document.createElement("blockquote"); quote.textContent = item.text;
        const page = document.createElement("p"); page.className = "page-reference"; page.textContent = "PDF page " + item.page;
        group.append(label, quote, page); evidence.append(group);
      }
      results.hidden = false;
      status.textContent = "Answer ready. Verify important details against the original policy.";
    } catch (error) { status.textContent = error.message || "Could not reach the question service."; }
    finally { askButton.disabled = false; }
  });
}
const search = document.querySelector("#term-search");
if (search) search.addEventListener("input", () => {
  let count = 0;
  document.querySelectorAll(".term").forEach(term => {
    const matches = term.textContent.toLowerCase().includes(search.value.toLowerCase().trim());
    term.hidden = !matches;
    if (matches) count++;
  });
  document.querySelector("#no-terms").hidden = count !== 0;
});
const question = document.querySelector("#question");
if (question) {
  question.value = sessionStorage.getItem("policy-question") || "";
  const saveQuestion = document.querySelector("#save-question");
  if (saveQuestion) saveQuestion.addEventListener("click", () => {
    sessionStorage.setItem("policy-question", question.value);
    document.querySelector("#draft-status").textContent = "Question saved for this browser session.";
  });
}
const motion = document.querySelector("#motion");
document.documentElement.classList.toggle("reduce-motion", localStorage.getItem("reduce-motion") === "true");
if (motion) {
  motion.checked = localStorage.getItem("reduce-motion") === "true";
  motion.addEventListener("change", () => {
    localStorage.setItem("reduce-motion", String(motion.checked));
    document.documentElement.classList.toggle("reduce-motion", motion.checked);
    document.querySelector("#settings-status").textContent = "Preference saved.";
  });
}

const historyActivity = document.querySelector("#history-activity");
const dashboardActivity = document.querySelector("#dashboard-activity");
if (historyActivity || dashboardActivity) {
  async function loadActivity() {
    const target = historyActivity || dashboardActivity;
    try {
      const response = await fetch("/api/activity");
      const payload = await response.json();
      if (!response.ok || !payload.success) throw new Error("Could not load activity.");
      const records = payload.data;
      target.replaceChildren();
      if (dashboardActivity) {
        const counts = {
          analysis: records.filter(r => r.type === "analysis").length,
          comparison: records.filter(r => r.type === "comparison").length,
          reports: records.reduce((sum, r) => sum + r.reports_generated, 0)
        };
        document.querySelectorAll("[data-count]").forEach(el => {
          el.textContent = counts[el.dataset.count];
        });
      }
      if (!records.length) {
        target.textContent = "No recent activity. Analyse a policy in this browser session to get started.";
        return;
      }
      for (const record of records) {
        const row = document.createElement("div");
        row.className = "activity-row";
        const title = document.createElement("strong");
        title.textContent = record.filename;
        const info = document.createElement("p");
        const minutes = Math.floor(record.age_seconds / 60);
        info.textContent = (record.type === "analysis" ? "Policy analysis" : "Comparison") +
          " · " + (minutes ? minutes + " min ago" : "Just now");
        const view = document.createElement("a");
        view.className = "text-link";
        view.textContent = "View results";
        view.href = "/workspace/" + (record.type === "analysis" ? "analysis" : "compare") +
          "?record=" + encodeURIComponent(record.id);
        row.append(title, info, view);
        if (historyActivity) {
          const remove = document.createElement("button");
          remove.type = "button";
          remove.className = "activity-delete";
          remove.textContent = "Delete";
          remove.addEventListener("click", async () => {
            if (!window.confirm("Delete this temporary record?")) return;
            try {
              const result = await fetch("/api/policy-records/" + encodeURIComponent(record.id), {method: "DELETE"});
              if (!result.ok) throw new Error("Could not delete the record.");
              await loadActivity();
            } catch (error) {
              const status = document.createElement("p");
              status.textContent = error.message;
              row.append(status);
            }
          });
          row.append(remove);
        }
        target.append(row);
      }
    } catch (error) {
      target.textContent = error.message || "Could not load activity.";
    }
  }
  loadActivity();
}

const reportsActivity = document.querySelector("#reports-activity");
if (reportsActivity) {
  fetch("/api/activity").then(async response => {
    const payload = await response.json();
    if (!response.ok || !payload.success) throw new Error("Could not load reports.");
    reportsActivity.replaceChildren();
    if (!payload.data.length) {
      reportsActivity.textContent = "No completed analyses or comparisons in this session yet.";
      return;
    }
    for (const record of payload.data) {
      const row = document.createElement("div");
      row.className = "activity-row";
      const title = document.createElement("strong");
      title.textContent = record.filename;
      const link = document.createElement("a");
      link.className = "text-link";
      link.textContent = "Download PDF report";
      link.href = "/api/reports/" + (record.type === "comparison" ? "comparison" : "policy") +
        "/" + encodeURIComponent(record.id) + ".pdf";
      row.append(title, document.createElement("br"), link);
      reportsActivity.append(row);
    }
  }).catch(() => { reportsActivity.textContent = "Could not load reports. Please retry."; });
}
