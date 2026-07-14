const API_BASE = (window.OUTREACH_CONFIG?.apiBaseUrl || "").replace(/\/$/, "");
const PAGE_SIZE = 20;

const state = {
  summary: null,
  leads: [],
  filteredLeads: [],
  selectedLead: null,
  page: 1,
  priority: "all",
};

const elements = {
  connectionPill: document.querySelector("#connectionPill"),
  docsLink: document.querySelector("#docsLink"),
  authScreen: document.querySelector("#authScreen"),
  loginForm: document.querySelector("#loginForm"),
  passwordInput: document.querySelector("#passwordInput"),
  loginError: document.querySelector("#loginError"),
  loginButton: document.querySelector("#loginButton"),
  logoutButton: document.querySelector("#logoutButton"),
  batchOneCount: document.querySelector("#batchOneCount"),
  campusCount: document.querySelector("#campusCount"),
  managerCount: document.querySelector("#managerCount"),
  totalLeads: document.querySelector("#totalLeads"),
  emailReady: document.querySelector("#emailReady"),
  emailRate: document.querySelector("#emailRate"),
  companyMatched: document.querySelector("#companyMatched"),
  contactedCount: document.querySelector("#contactedCount"),
  contactedRate: document.querySelector("#contactedRate"),
  startBatchButton: document.querySelector("#startBatchButton"),
  downloadBatchButton: document.querySelector("#downloadBatchButton"),
  searchInput: document.querySelector("#searchInput"),
  batchFilter: document.querySelector("#batchFilter"),
  statusFilter: document.querySelector("#statusFilter"),
  resultCount: document.querySelector("#resultCount"),
  leadRows: document.querySelector("#leadRows"),
  pageLabel: document.querySelector("#pageLabel"),
  previousPage: document.querySelector("#previousPage"),
  nextPage: document.querySelector("#nextPage"),
  batchBars: document.querySelector("#batchBars"),
  segmentList: document.querySelector("#segmentList"),
  todayTarget: document.querySelector("#todayTarget"),
  todayProgress: document.querySelector("#todayProgress"),
  recalculateButton: document.querySelector("#recalculateButton"),
  leadDrawer: document.querySelector("#leadDrawer"),
  drawerBatch: document.querySelector("#drawerBatch"),
  drawerAvatar: document.querySelector("#drawerAvatar"),
  drawerPriority: document.querySelector("#drawerPriority"),
  drawerName: document.querySelector("#drawerName"),
  drawerRole: document.querySelector("#drawerRole"),
  drawerScore: document.querySelector("#drawerScore"),
  drawerSegment: document.querySelector("#drawerSegment"),
  drawerAngle: document.querySelector("#drawerAngle"),
  drawerEmail: document.querySelector("#drawerEmail"),
  drawerLinkedIn: document.querySelector("#drawerLinkedIn"),
  drawerLocation: document.querySelector("#drawerLocation"),
  drawerStatus: document.querySelector("#drawerStatus"),
  emailLeadButton: document.querySelector("#emailLeadButton"),
  saveStatusButton: document.querySelector("#saveStatusButton"),
  copyAngleButton: document.querySelector("#copyAngleButton"),
  importButton: document.querySelector("#importButton"),
  importDialog: document.querySelector("#importDialog"),
  importForm: document.querySelector("#importForm"),
  leadFile: document.querySelector("#leadFile"),
  dropZone: document.querySelector("#dropZone"),
  uploadButton: document.querySelector("#uploadButton"),
  toast: document.querySelector("#toast"),
};

elements.docsLink.href = apiUrl("/docs");
if (API_BASE === "/api") elements.docsLink.hidden = true;

function apiUrl(path) {
  return `${API_BASE}${path}`;
}

async function request(path, options = {}) {
  const response = await fetch(apiUrl(path), options);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || `Request failed with status ${response.status}`);
  }
  return response.status === 204 ? null : response.json();
}

function setAuthenticated(authenticated) {
  elements.authScreen.hidden = authenticated;
  elements.logoutButton.hidden = !authenticated || API_BASE !== "/api";
  if (!authenticated) elements.passwordInput.focus();
}

async function login(event) {
  event.preventDefault();
  elements.loginButton.disabled = true;
  elements.loginButton.textContent = "Unlocking…";
  elements.loginError.textContent = "";
  try {
    await request("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: elements.passwordInput.value }),
    });
    elements.passwordInput.value = "";
    setAuthenticated(true);
    await loadDashboard();
  } catch (error) {
    elements.loginError.textContent = error.message;
  } finally {
    elements.loginButton.disabled = false;
    elements.loginButton.textContent = "Unlock dashboard";
  }
}

async function logout() {
  try {
    await request("/auth/logout", { method: "POST" });
  } finally {
    setAuthenticated(false);
  }
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-IN").format(Number(value || 0));
}

function initials(name) {
  return String(name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function slug(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function priorityClass(priority) {
  if (priority?.startsWith("A")) return "priority-a";
  if (priority?.startsWith("B")) return "priority-b";
  if (priority?.startsWith("C")) return "priority-c";
  return "priority-d";
}

function shortPriority(priority) {
  return priority?.replace("A - ", "").replace("B - ", "").replace("C - ", "").replace("D - ", "") || "—";
}

function escapeHtml(value) {
  const node = document.createElement("span");
  node.textContent = value ?? "";
  return node.innerHTML;
}

function setConnection(online) {
  elements.connectionPill.classList.toggle("online", online);
  elements.connectionPill.classList.toggle("offline", !online);
  elements.connectionPill.lastChild.textContent = online ? " Live data" : " API offline";
}

function renderSummary() {
  const summary = state.summary;
  if (!summary) return;

  const total = summary.total_leads || 0;
  const contacted = state.leads.filter((lead) => lead.outreach_status !== "Not Contacted").length;
  const contactedToday = Math.min(contacted, 20);

  elements.batchOneCount.textContent = formatNumber(summary.by_batch?.["1"]);
  elements.campusCount.textContent = formatNumber(summary.by_segment?.["Campus/Early Careers"]);
  elements.managerCount.textContent = formatNumber(summary.by_segment?.["Technical Manager"]);
  elements.totalLeads.textContent = formatNumber(total);
  elements.emailReady.textContent = formatNumber(summary.with_email);
  elements.emailRate.textContent = `${total ? Math.round((summary.with_email / total) * 100) : 0}% coverage`;
  elements.companyMatched.textContent = formatNumber(summary.matched_to_companies);
  elements.contactedCount.textContent = formatNumber(contacted);
  elements.contactedRate.textContent = `${total ? Math.round((contacted / total) * 100) : 0}% of all leads`;
  elements.todayTarget.textContent = `${contactedToday} / 20`;
  elements.todayProgress.style.width = `${Math.min((contactedToday / 20) * 100, 100)}%`;
  elements.downloadBatchButton.href = apiUrl("/leads/export/batch/1/csv");

  renderBatchBars(summary.by_batch || {});
  renderSegments(summary.by_segment || {});
}

function renderBatchBars(batches) {
  const values = [1, 2, 3, 4, 5].map((batch) => Number(batches[String(batch)] || 0));
  const max = Math.max(...values, 1);
  elements.batchBars.innerHTML = values
    .map(
      (count, index) => `
        <div class="batch-bar-row">
          <span class="batch-bar-label">Batch ${index + 1}</span>
          <span class="batch-track"><span style="width:${Math.max((count / max) * 100, count ? 2 : 0)}%"></span></span>
          <strong class="batch-count">${formatNumber(count)}</strong>
        </div>`,
    )
    .join("");
}

function renderSegments(segments) {
  const ordered = Object.entries(segments).sort(([, countA], [, countB]) => countB - countA);
  elements.segmentList.innerHTML = ordered
    .map(
      ([name, count]) => `
        <div class="segment-row">
          <span class="segment-dot"></span>
          <span>${escapeHtml(name)}</span>
          <strong>${formatNumber(count)}</strong>
        </div>`,
    )
    .join("");
}

function applyFilters() {
  const query = elements.searchInput.value.trim().toLowerCase();
  const batch = elements.batchFilter.value;
  const status = elements.statusFilter.value;

  state.filteredLeads = state.leads.filter((lead) => {
    const haystack = `${lead.full_name} ${lead.job_title} ${lead.company_name}`.toLowerCase();
    return (
      (!query || haystack.includes(query)) &&
      (batch === "all" || String(lead.batch_number) === batch) &&
      (status === "all" || lead.outreach_status === status) &&
      (state.priority === "all" || lead.lead_priority === state.priority)
    );
  });

  const totalPages = Math.max(1, Math.ceil(state.filteredLeads.length / PAGE_SIZE));
  state.page = Math.min(state.page, totalPages);
  renderLeads();
}

function renderLeads() {
  const totalPages = Math.max(1, Math.ceil(state.filteredLeads.length / PAGE_SIZE));
  const start = (state.page - 1) * PAGE_SIZE;
  const pageLeads = state.filteredLeads.slice(start, start + PAGE_SIZE);

  elements.resultCount.textContent = `${formatNumber(state.filteredLeads.length)} leads match this view`;
  elements.pageLabel.textContent = `Page ${state.page} of ${totalPages}`;
  elements.previousPage.disabled = state.page <= 1;
  elements.nextPage.disabled = state.page >= totalPages;

  if (!pageLeads.length) {
    elements.leadRows.innerHTML = `<tr><td colspan="6"><div class="empty-state">No leads match these filters.</div></td></tr>`;
    return;
  }

  elements.leadRows.innerHTML = pageLeads
    .map(
      (lead) => `
        <tr data-lead-id="${lead.id}" tabindex="0">
          <td><span class="score-pill ${lead.lead_score >= 85 ? "score-high" : ""}">${lead.lead_score}</span></td>
          <td>
            <div class="person-cell">
              <span class="avatar">${escapeHtml(initials(lead.full_name))}</span>
              <span class="person-copy">
                <strong>${escapeHtml(lead.full_name)}</strong>
                <span>${escapeHtml(lead.job_title)}</span>
              </span>
            </div>
          </td>
          <td>
            <span class="company-copy">
              <strong>${escapeHtml(lead.company_name)}</strong>
              <span>${escapeHtml(lead.city || lead.country || "Location unavailable")}</span>
            </span>
          </td>
          <td><span class="priority-pill ${priorityClass(lead.lead_priority)}">${escapeHtml(shortPriority(lead.lead_priority))}</span></td>
          <td><span class="status-pill status-${slug(lead.outreach_status)}">${escapeHtml(lead.outreach_status)}</span></td>
          <td><button class="row-action" type="button" aria-label="View ${escapeHtml(lead.full_name)}">›</button></td>
        </tr>`,
    )
    .join("");
}

function openLead(leadId) {
  const lead = state.leads.find((item) => item.id === Number(leadId));
  if (!lead) return;

  state.selectedLead = lead;
  elements.drawerBatch.textContent = `Batch ${lead.batch_number}`;
  elements.drawerAvatar.textContent = initials(lead.full_name);
  elements.drawerPriority.textContent = lead.lead_priority;
  elements.drawerName.textContent = lead.full_name;
  elements.drawerRole.textContent = `${lead.job_title} at ${lead.company_name}`;
  elements.drawerScore.textContent = lead.lead_score;
  elements.drawerSegment.textContent = lead.lead_segment;
  elements.drawerAngle.textContent = lead.recommended_outreach_angle || "Use a concise, personal note asking for the best internship or referral path.";
  elements.drawerEmail.textContent = lead.work_email || "No email available";
  elements.drawerEmail.href = lead.work_email ? `mailto:${lead.work_email}` : "#";
  elements.drawerLinkedIn.href = lead.linkedin_url || "#";
  elements.drawerLinkedIn.textContent = lead.linkedin_url ? "Open profile ↗" : "No profile available";
  elements.drawerLocation.textContent = [lead.city, lead.country].filter(Boolean).join(", ") || "—";
  elements.drawerStatus.value = lead.outreach_status;

  const subject = encodeURIComponent(`Internship inquiry — ${lead.company_name}`);
  const body = encodeURIComponent(buildMessageStarter(lead));
  elements.emailLeadButton.href = lead.work_email ? `mailto:${lead.work_email}?subject=${subject}&body=${body}` : "#";
  elements.emailLeadButton.setAttribute("aria-disabled", lead.work_email ? "false" : "true");
  elements.leadDrawer.showModal();
}

function buildMessageStarter(lead) {
  const firstName = lead.first_name || lead.full_name.split(" ")[0];
  return `Hi ${firstName},\n\nI came across your work at ${lead.company_name} and wanted to reach out. ${lead.recommended_outreach_angle || "I’m exploring internship opportunities and would value your guidance on the best route to the right team."}\n\nI’d be happy to share a concise overview of my projects and experience if useful.\n\nBest,\nRachit`;
}

async function saveStatus() {
  if (!state.selectedLead) return;
  const nextStatus = elements.drawerStatus.value;
  elements.saveStatusButton.disabled = true;
  elements.saveStatusButton.textContent = "Saving…";

  try {
    const updated = await request(`/leads/${state.selectedLead.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ outreach_status: nextStatus }),
    });
    const index = state.leads.findIndex((lead) => lead.id === updated.id);
    state.leads[index] = updated;
    state.selectedLead = updated;
    applyFilters();
    renderSummary();
    showToast(`${updated.full_name} marked as ${updated.outreach_status}.`);
  } catch (error) {
    showToast(error.message, true);
  } finally {
    elements.saveStatusButton.disabled = false;
    elements.saveStatusButton.textContent = "Save status";
  }
}

async function recalculateScores() {
  elements.recalculateButton.disabled = true;
  elements.recalculateButton.textContent = "Refreshing…";
  try {
    const result = await request("/leads/strategy/recalculate", { method: "POST" });
    await loadDashboard();
    showToast(`${formatNumber(result.updated)} lead scores refreshed.`);
  } catch (error) {
    showToast(error.message, true);
  } finally {
    elements.recalculateButton.disabled = false;
    elements.recalculateButton.textContent = "Refresh scores";
  }
}

async function importLeads(event) {
  event.preventDefault();
  const file = elements.leadFile.files[0];
  if (!file) return;

  if (!/\.(xlsx|csv)$/i.test(file.name)) {
    showToast("Choose an Excel (.xlsx) or CSV file.", true);
    return;
  }

  const formData = new FormData();
  formData.append("file", file);
  elements.uploadButton.disabled = true;
  elements.uploadButton.textContent = "Importing…";

  try {
    const result = await request("/leads/import/csv", { method: "POST", body: formData });
    elements.importDialog.close();
    elements.importForm.reset();
    await loadDashboard();
    showToast(`${formatNumber(result.created)} leads imported; ${formatNumber(result.duplicates)} duplicates skipped.`);
  } catch (error) {
    showToast(error.message, true);
  } finally {
    elements.uploadButton.disabled = false;
    elements.uploadButton.textContent = "Import leads";
  }
}

function showToast(message, isError = false) {
  elements.toast.textContent = message;
  elements.toast.style.background = isError ? "#9f392f" : "";
  elements.toast.classList.add("show");
  window.clearTimeout(showToast.timeout);
  showToast.timeout = window.setTimeout(() => elements.toast.classList.remove("show"), 3200);
}

async function loadDashboard() {
  try {
    const [summary, leads] = await Promise.all([
      request("/leads/strategy/summary"),
      request("/leads/"),
    ]);
    state.summary = summary;
    state.leads = leads;
    setConnection(true);
    renderSummary();
    applyFilters();
  } catch (error) {
    setConnection(false);
    elements.leadRows.innerHTML = `<tr><td colspan="6"><div class="empty-state">Could not reach the outreach API. ${escapeHtml(error.message)}</div></td></tr>`;
    showToast("The dashboard could not connect to the API.", true);
  }
}

elements.searchInput.addEventListener("input", () => {
  state.page = 1;
  applyFilters();
});

elements.batchFilter.addEventListener("change", () => {
  state.page = 1;
  applyFilters();
});

elements.statusFilter.addEventListener("change", () => {
  state.page = 1;
  applyFilters();
});

document.querySelectorAll("[data-priority]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-priority]").forEach((chip) => chip.classList.remove("active"));
    button.classList.add("active");
    state.priority = button.dataset.priority;
    state.page = 1;
    applyFilters();
  });
});

elements.previousPage.addEventListener("click", () => {
  state.page -= 1;
  renderLeads();
});

elements.nextPage.addEventListener("click", () => {
  state.page += 1;
  renderLeads();
});

elements.leadRows.addEventListener("click", (event) => {
  const row = event.target.closest("[data-lead-id]");
  if (row) openLead(row.dataset.leadId);
});

elements.leadRows.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  const row = event.target.closest("[data-lead-id]");
  if (row) openLead(row.dataset.leadId);
});

elements.startBatchButton.addEventListener("click", () => {
  elements.batchFilter.value = "1";
  elements.statusFilter.value = "Not Contacted";
  state.priority = "all";
  state.page = 1;
  applyFilters();
  document.querySelector("#queue").scrollIntoView({ behavior: "smooth" });
});

elements.recalculateButton.addEventListener("click", recalculateScores);
elements.saveStatusButton.addEventListener("click", saveStatus);
elements.importButton.addEventListener("click", () => elements.importDialog.showModal());
elements.importForm.addEventListener("submit", importLeads);

elements.leadFile.addEventListener("change", () => {
  if (!elements.leadFile.files[0]) return;
  elements.dropZone.querySelector("strong").textContent = elements.leadFile.files[0].name;
  elements.dropZone.querySelector("span:last-child").textContent = "Ready to import";
});

elements.copyAngleButton.addEventListener("click", async () => {
  if (!state.selectedLead) return;
  try {
    await navigator.clipboard.writeText(buildMessageStarter(state.selectedLead));
    showToast("Message starter copied.");
  } catch {
    showToast("Copy failed; select the text manually.", true);
  }
});

elements.loginForm.addEventListener("submit", login);
elements.logoutButton.addEventListener("click", logout);

async function bootstrap() {
  if (API_BASE !== "/api") {
    setAuthenticated(true);
    await loadDashboard();
    return;
  }
  try {
    await request("/auth/session");
    setAuthenticated(true);
    await loadDashboard();
  } catch {
    setAuthenticated(false);
  }
}

bootstrap();
