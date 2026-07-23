const API_BASE = (window.OUTREACH_CONFIG?.apiBaseUrl || "").replace(/\/$/, "");
const PAGE_SIZE = 20;
const SENDER_EMAIL_KEY = "signal_sender_email";

const state = {
  summary: null,
  leads: [],
  localLeads: [],
  leadDetails: {},
  leadTotal: 0,
  leadPages: 1,
  leadRequestId: 0,
  drafts: [],
  draftVisible: 10,
  draftSummary: { ready: 0, opened: 0, sent: 0, skipped: 0, sent_today: 0 },
  followUps: [],
  followUpVisible: 10,
  followUpSummary: { due: 0, upcoming: 0, sent: 0, skipped: 0 },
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
  draftBatchSelect: document.querySelector("#draftBatchSelect"),
  generateDraftsButton: document.querySelector("#generateDraftsButton"),
  senderEmailInput: document.querySelector("#senderEmailInput"),
  saveSenderEmailButton: document.querySelector("#saveSenderEmailButton"),
  senderAccountStatus: document.querySelector("#senderAccountStatus"),
  draftReadyCount: document.querySelector("#draftReadyCount"),
  draftSentToday: document.querySelector("#draftSentToday"),
  draftTotalSent: document.querySelector("#draftTotalSent"),
  draftQueueCount: document.querySelector("#draftQueueCount"),
  draftList: document.querySelector("#draftList"),
  followUpDueCount: document.querySelector("#followUpDueCount"),
  followUpUpcomingCount: document.querySelector("#followUpUpcomingCount"),
  followUpSentCount: document.querySelector("#followUpSentCount"),
  followUpList: document.querySelector("#followUpList"),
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
  const contacted = Math.max(total - Number(summary.not_contacted || 0), 0);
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

function renderDrafts() {
  const summary = state.draftSummary || {};
  const actionableCount = Number(summary.ready || 0) + Number(summary.opened || 0);
  elements.draftReadyCount.textContent = formatNumber(actionableCount);
  elements.draftSentToday.textContent = formatNumber(summary.sent_today);
  elements.draftTotalSent.textContent = formatNumber(summary.sent);
  elements.draftQueueCount.textContent = `${formatNumber(actionableCount)} ${actionableCount === 1 ? "draft" : "drafts"}`;

  if (!state.drafts.length) {
    elements.draftList.innerHTML = `
      <div class="draft-empty">
        <span>✦</span>
        <strong>Your review queue is empty</strong>
        <p>Prepare today’s drafts to start with the strongest available leads.</p>
      </div>`;
    return;
  }

  const visibleDrafts = state.drafts.slice(0, state.draftVisible);
  elements.draftList.innerHTML = visibleDrafts
    .map((draft) => {
      const locked = draft.status === "Sent" || draft.status === "Skipped";
      return `
        <article class="draft-item is-${slug(draft.status)}" data-draft-id="${draft.id}">
          <header class="draft-item-head">
            <div class="draft-person">
              <span class="avatar">${escapeHtml(initials(draft.full_name))}</span>
              <span class="draft-person-copy">
                <strong>${escapeHtml(draft.full_name)}</strong>
                <span>${escapeHtml(draft.job_title)} · ${escapeHtml(draft.company_name)} · Batch ${escapeHtml(draft.batch_number)}</span>
              </span>
            </div>
            <span class="draft-status status-${slug(draft.status)}">${escapeHtml(draft.status)}</span>
          </header>
          <label class="draft-field">
            <span>Subject</span>
            <input class="draft-subject" value="${escapeHtml(draft.subject)}" ${locked ? "disabled" : ""} />
          </label>
          <label class="draft-field">
            <span>Message to ${escapeHtml(draft.work_email)}</span>
            <textarea class="draft-body" ${locked ? "disabled" : ""}>${escapeHtml(draft.body)}</textarea>
          </label>
          ${locked ? `
            <div class="draft-actions">
              <span class="stat-note">${draft.status === "Sent" ? "Marked contacted in Signal." : "Skipped from this review queue."}</span>
            </div>` : `
            <div class="draft-actions">
              <div class="draft-secondary-actions">
                <button class="button button-ghost button-small" data-draft-action="save" type="button">Save</button>
                <button class="button button-ghost button-small" data-draft-action="skip" type="button">Skip</button>
              </div>
              <div class="draft-secondary-actions">
                <button class="button button-secondary button-small" data-draft-action="sent" type="button">Mark sent</button>
                <button class="button button-small gmail-button" data-draft-action="gmail" type="button">Open in Gmail ↗</button>
              </div>
            </div>`}
        </article>`;
    })
    .join("") + (state.draftVisible < state.drafts.length ? `
      <div class="draft-more-row">
        <button class="button button-ghost button-small" data-draft-action="more" type="button">
          Show ${formatNumber(Math.min(10, state.drafts.length - state.draftVisible))} more drafts
        </button>
      </div>` : "");
}

function formatSentDate(value) {
  if (!value) return "Sent date unavailable";
  return `Original sent ${new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value))}`;
}

function renderFollowUps() {
  const summary = state.followUpSummary || {};
  elements.followUpDueCount.textContent = formatNumber(summary.due);
  elements.followUpUpcomingCount.textContent = formatNumber(summary.upcoming);
  elements.followUpSentCount.textContent = formatNumber(summary.sent);

  if (!state.followUps.length) {
    elements.followUpList.innerHTML = `
      <div class="draft-empty follow-up-empty">
        <span>↻</span>
        <strong>No follow-ups are due</strong>
        <p>${Number(summary.upcoming || 0)
          ? `${formatNumber(summary.upcoming)} sent ${Number(summary.upcoming) === 1 ? "message is" : "messages are"} still inside the five-day waiting period.`
          : "Messages you mark as sent will appear here five days later."}</p>
      </div>`;
    return;
  }

  const visibleFollowUps = state.followUps.slice(0, state.followUpVisible);
  elements.followUpList.innerHTML = visibleFollowUps
    .map((followUp) => `
      <article class="draft-item follow-up-item" data-follow-up-id="${followUp.id}">
        <header class="draft-item-head">
          <div class="draft-person">
            <span class="avatar">${escapeHtml(initials(followUp.full_name))}</span>
            <span class="draft-person-copy">
              <strong>${escapeHtml(followUp.full_name)}</strong>
              <span>${escapeHtml(followUp.job_title)} · ${escapeHtml(followUp.company_name)} · ${escapeHtml(formatSentDate(followUp.sent_at))}</span>
            </span>
          </div>
          <span class="draft-status status-${slug(followUp.follow_up_status)}">${escapeHtml(followUp.follow_up_status)}</span>
        </header>
        <div class="follow-up-context">
          <span>${escapeHtml(followUp.days_since_sent)} days since your first email</span>
          <span>Batch ${escapeHtml(followUp.batch_number)}</span>
        </div>
        <label class="draft-field">
          <span>Follow-up subject</span>
          <input class="follow-up-subject" value="${escapeHtml(followUp.follow_up_subject)}" />
        </label>
        <label class="draft-field">
          <span>Reminder to ${escapeHtml(followUp.work_email)}</span>
          <textarea class="follow-up-body">${escapeHtml(followUp.follow_up_body)}</textarea>
        </label>
        <div class="draft-actions">
          <div class="draft-secondary-actions">
            <button class="button button-ghost button-small" data-follow-up-action="save" type="button">Save</button>
            <button class="button button-ghost button-small" data-follow-up-action="skip" type="button">Skip</button>
          </div>
          <div class="draft-secondary-actions">
            <button class="button button-secondary button-small" data-follow-up-action="sent" type="button">Mark follow-up sent</button>
            <button class="button button-small gmail-button" data-follow-up-action="gmail" type="button">Open in Gmail ↗</button>
          </div>
        </div>
      </article>`)
    .join("") + (state.followUpVisible < state.followUps.length ? `
      <div class="draft-more-row">
        <button class="button button-ghost button-small" data-follow-up-action="more" type="button">
          Show ${formatNumber(Math.min(10, state.followUps.length - state.followUpVisible))} more follow-ups
        </button>
      </div>` : "");
}

function draftValues(draftId) {
  const card = elements.draftList.querySelector(`[data-draft-id="${draftId}"]`);
  if (!card) return null;
  return {
    subject: card.querySelector(".draft-subject")?.value.trim() || "",
    body: card.querySelector(".draft-body")?.value.trim() || "",
  };
}

function followUpValues(draftId) {
  const card = elements.followUpList.querySelector(`[data-follow-up-id="${draftId}"]`);
  if (!card) return null;
  return {
    subject: card.querySelector(".follow-up-subject")?.value.trim() || "",
    body: card.querySelector(".follow-up-body")?.value.trim() || "",
  };
}

function getSenderEmail() {
  try {
    return window.localStorage.getItem(SENDER_EMAIL_KEY) || "";
  } catch {
    return "";
  }
}

function renderSenderAccount() {
  const email = getSenderEmail();
  elements.senderEmailInput.value = email;
  elements.senderAccountStatus.textContent = email
    ? `Gmail will open with ${email}`
    : "Choose the work account Gmail should open.";
  elements.senderAccountStatus.classList.toggle("configured", Boolean(email));
}

function saveSenderAccount() {
  const email = elements.senderEmailInput.value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showToast("Enter a valid work email address.", true);
    elements.senderEmailInput.focus();
    return;
  }
  try {
    window.localStorage.setItem(SENDER_EMAIL_KEY, email);
  } catch {
    showToast("Your browser blocked saving this account setting.", true);
    return;
  }
  renderSenderAccount();
  showToast(`Gmail sender changed to ${email}.`);
}

function gmailComposeUrl(draft, values, senderEmail) {
  const params = new URLSearchParams({
    authuser: senderEmail,
    view: "cm",
    fs: "1",
    to: draft.work_email,
    su: values.subject,
    body: values.body,
  });
  return `https://mail.google.com/mail/?${params.toString()}`;
}

async function saveDraft(draftId, quiet = false) {
  const values = draftValues(draftId);
  if (!values?.subject || !values?.body) {
    showToast("The draft needs both a subject and message.", true);
    return false;
  }
  const updated = await request(`/email/drafts/${draftId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(values),
  });
  const index = state.drafts.findIndex((draft) => draft.id === draftId);
  if (index >= 0) state.drafts[index] = { ...state.drafts[index], ...updated };
  if (!quiet) showToast("Draft saved.");
  return true;
}

async function loadDrafts() {
  if (API_BASE !== "/api") {
    state.drafts = [];
    state.draftSummary = { ready: 0, opened: 0, sent: 0, skipped: 0, sent_today: 0 };
    renderDrafts();
    return;
  }
  const result = await request("/email/drafts");
  state.drafts = result.drafts || [];
  state.draftSummary = result.summary || {};
  renderDrafts();
}

async function loadFollowUps() {
  if (API_BASE !== "/api") {
    state.followUps = [];
    state.followUpSummary = { due: 0, upcoming: 0, sent: 0, skipped: 0 };
    renderFollowUps();
    return;
  }
  const result = await request("/email/follow-ups");
  state.followUps = result.follow_ups || [];
  state.followUpSummary = result.summary || {};
  renderFollowUps();
}

async function saveFollowUp(draftId, quiet = false) {
  const values = followUpValues(draftId);
  if (!values?.subject || !values?.body) {
    showToast("The follow-up needs both a subject and message.", true);
    return false;
  }
  const updated = await request(`/email/follow-ups/${draftId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(values),
  });
  const index = state.followUps.findIndex((followUp) => followUp.id === draftId);
  if (index >= 0) {
    state.followUps[index] = {
      ...state.followUps[index],
      follow_up_subject: updated.follow_up_subject,
      follow_up_body: updated.follow_up_body,
    };
  }
  if (!quiet) showToast("Follow-up saved.");
  return true;
}

async function generateDrafts() {
  if (API_BASE !== "/api") {
    showToast("Draft review is available on the deployed Signal site.", true);
    return;
  }
  elements.generateDraftsButton.disabled = true;
  elements.generateDraftsButton.textContent = "Preparing…";
  const selectedBatch = elements.draftBatchSelect.value;
  try {
    const result = await request("/email/drafts/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ limit: 20, batch_number: selectedBatch || null }),
    });
    state.draftVisible = 10;
    await loadDrafts();
    document.querySelector("#drafts").scrollIntoView({ behavior: "smooth" });
    showToast(result.created
      ? `${formatNumber(result.created)} personalized drafts are ready for review.`
      : "No new email-ready leads are available in that batch.");
  } catch (error) {
    showToast(error.message, true);
  } finally {
    elements.generateDraftsButton.disabled = false;
    elements.generateDraftsButton.textContent = "Prepare today’s 20";
  }
}

async function handleDraftAction(event) {
  const button = event.target.closest("[data-draft-action]");
  if (!button) return;
  const action = button.dataset.draftAction;
  if (action === "more") {
    state.draftVisible += 10;
    renderDrafts();
    return;
  }
  const card = button.closest("[data-draft-id]");
  const draftId = Number(card?.dataset.draftId);
  const draft = state.drafts.find((item) => item.id === draftId);
  if (!draft) return;

  button.disabled = true;
  try {
    if (action === "save") {
      await saveDraft(draftId);
      return;
    }
    if (action === "gmail") {
      const values = draftValues(draftId);
      if (!values?.subject || !values?.body) {
        showToast("The draft needs both a subject and message.", true);
        return;
      }
      const senderEmail = getSenderEmail();
      if (!senderEmail) {
        showToast("Set your work Gmail account before opening a draft.", true);
        elements.senderEmailInput.focus();
        elements.senderEmailInput.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      window.open(gmailComposeUrl(draft, values, senderEmail), "_blank", "noopener,noreferrer");
      if (!(await saveDraft(draftId, true))) return;
      await request(`/email/drafts/${draftId}/opened`, { method: "POST" });
      await loadDrafts();
      showToast("Opened in Gmail. Review it once more before sending.");
      return;
    }
    if (action === "sent") {
      if (!(await saveDraft(draftId, true))) return;
      await request(`/email/drafts/${draftId}/sent`, { method: "POST" });
      const leadIndex = state.leads.findIndex((lead) => lead.id === draft.lead_id);
      if (leadIndex >= 0) state.leads[leadIndex] = { ...state.leads[leadIndex], outreach_status: "Contacted" };
      if (state.leadDetails[draft.lead_id]) {
        state.leadDetails[draft.lead_id] = { ...state.leadDetails[draft.lead_id], outreach_status: "Contacted" };
      }
      const [summary] = await Promise.all([
        request("/leads/strategy/summary"),
        loadDrafts(),
        loadFollowUps(),
        loadLeadPage(),
      ]);
      state.summary = summary;
      renderSummary();
      showToast(`${draft.full_name} marked as contacted.`);
      return;
    }
    if (action === "skip") {
      await request(`/email/drafts/${draftId}/skip`, { method: "POST" });
      await loadDrafts();
      showToast("Draft skipped. Nothing was sent.");
    }
  } catch (error) {
    showToast(error.message, true);
  } finally {
    button.disabled = false;
  }
}

async function handleFollowUpAction(event) {
  const button = event.target.closest("[data-follow-up-action]");
  if (!button) return;
  const action = button.dataset.followUpAction;
  if (action === "more") {
    state.followUpVisible += 10;
    renderFollowUps();
    return;
  }
  const card = button.closest("[data-follow-up-id]");
  const draftId = Number(card?.dataset.followUpId);
  const followUp = state.followUps.find((item) => item.id === draftId);
  if (!followUp) return;

  button.disabled = true;
  try {
    if (action === "save") {
      await saveFollowUp(draftId);
      return;
    }
    if (action === "gmail") {
      const values = followUpValues(draftId);
      if (!values?.subject || !values?.body) {
        showToast("The follow-up needs both a subject and message.", true);
        return;
      }
      const senderEmail = getSenderEmail();
      if (!senderEmail) {
        showToast("Set your work Gmail account before opening a follow-up.", true);
        elements.senderEmailInput.focus();
        elements.senderEmailInput.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      window.open(gmailComposeUrl(followUp, values, senderEmail), "_blank", "noopener,noreferrer");
      if (!(await saveFollowUp(draftId, true))) return;
      await request(`/email/follow-ups/${draftId}/opened`, { method: "POST" });
      await loadFollowUps();
      showToast("Follow-up opened in Gmail. Review it once more before sending.");
      return;
    }
    if (action === "sent") {
      if (!(await saveFollowUp(draftId, true))) return;
      await request(`/email/follow-ups/${draftId}/sent`, { method: "POST" });
      await Promise.all([loadFollowUps(), loadLeadPage()]);
      showToast(`Follow-up to ${followUp.full_name} marked as sent.`);
      return;
    }
    if (action === "skip") {
      await request(`/email/follow-ups/${draftId}/skip`, { method: "POST" });
      await loadFollowUps();
      showToast("Follow-up skipped. Nothing was sent.");
    }
  } catch (error) {
    showToast(error.message, true);
  } finally {
    button.disabled = false;
  }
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

function leadPagePath() {
  const params = new URLSearchParams({
    page: String(state.page),
    page_size: String(PAGE_SIZE),
  });
  const search = elements.searchInput.value.trim();
  if (search) params.set("search", search);
  if (elements.batchFilter.value !== "all") params.set("batch", elements.batchFilter.value);
  if (elements.statusFilter.value !== "all") params.set("status", elements.statusFilter.value);
  if (state.priority !== "all") params.set("priority", state.priority);
  return `/leads/page?${params.toString()}`;
}

function applyLeadPage(result) {
  state.leads = result.items || [];
  state.leadTotal = Number(result.total || 0);
  state.leadPages = Math.max(Number(result.pages || 0), 1);
  state.page = Math.min(Math.max(Number(result.page || 1), 1), state.leadPages);
  renderLeads();
}

async function loadLeadPage() {
  if (API_BASE !== "/api") {
    const query = elements.searchInput.value.trim().toLowerCase();
    const batch = elements.batchFilter.value;
    const status = elements.statusFilter.value;
    const filtered = state.localLeads.filter((lead) => {
      const haystack = `${lead.full_name} ${lead.job_title} ${lead.company_name}`.toLowerCase();
      return (!query || haystack.includes(query)) &&
        (batch === "all" || String(lead.batch_number) === batch) &&
        (status === "all" || lead.outreach_status === status) &&
        (state.priority === "all" || lead.lead_priority === state.priority);
    });
    state.leadTotal = filtered.length;
    state.leadPages = Math.max(1, Math.ceil(state.leadTotal / PAGE_SIZE));
    state.page = Math.min(state.page, state.leadPages);
    state.leads = filtered.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
    renderLeads();
    return;
  }
  const requestId = ++state.leadRequestId;
  const result = await request(leadPagePath());
  if (requestId !== state.leadRequestId) return;
  applyLeadPage(result);
}

function applyFilters() {
  loadLeadPage().catch((error) => showToast(`Could not update the lead list: ${error.message}`, true));
}

function renderLeads() {
  const totalPages = Math.max(1, state.leadPages);
  const pageLeads = state.leads;

  elements.resultCount.textContent = `${formatNumber(state.leadTotal)} leads match this view`;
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

function populateLeadDrawer(lead) {
  const detailsLoaded = Object.prototype.hasOwnProperty.call(lead, "work_email");
  state.selectedLead = lead;
  elements.drawerBatch.textContent = `Batch ${lead.batch_number}`;
  elements.drawerAvatar.textContent = initials(lead.full_name);
  elements.drawerPriority.textContent = lead.lead_priority;
  elements.drawerName.textContent = lead.full_name;
  elements.drawerRole.textContent = `${lead.job_title} at ${lead.company_name}`;
  elements.drawerScore.textContent = lead.lead_score;
  elements.drawerSegment.textContent = lead.lead_segment;
  elements.drawerAngle.textContent = lead.recommended_outreach_angle || (detailsLoaded ? "Use a concise, personal note asking for the best internship or referral path." : "Loading recommended angle…");
  elements.drawerEmail.textContent = lead.work_email || (detailsLoaded ? "No email available" : "Loading…");
  elements.drawerEmail.href = lead.work_email ? `mailto:${lead.work_email}` : "#";
  elements.drawerLinkedIn.href = lead.linkedin_url || "#";
  elements.drawerLinkedIn.textContent = lead.linkedin_url ? "Open profile ↗" : (detailsLoaded ? "No profile available" : "Loading…");
  elements.drawerLocation.textContent = [lead.city, lead.country].filter(Boolean).join(", ") || "—";
  elements.drawerStatus.value = lead.outreach_status;

  const subject = encodeURIComponent(`Internship inquiry — ${lead.company_name}`);
  const body = encodeURIComponent(buildMessageStarter(lead));
  elements.emailLeadButton.href = lead.work_email ? `mailto:${lead.work_email}?subject=${subject}&body=${body}` : "#";
  elements.emailLeadButton.setAttribute("aria-disabled", lead.work_email ? "false" : "true");
}

async function openLead(leadId) {
  const id = Number(leadId);
  const summary = state.leads.find((item) => item.id === id);
  if (!summary) return;

  populateLeadDrawer(state.leadDetails[id] || summary);
  if (!elements.leadDrawer.open) elements.leadDrawer.showModal();
  if (API_BASE !== "/api" || state.leadDetails[id]) return;

  try {
    const lead = await request(`/leads/${id}`);
    state.leadDetails[id] = lead;
    if (state.selectedLead?.id === id) populateLeadDrawer(lead);
  } catch (error) {
    showToast(`Could not load lead details: ${error.message}`, true);
  }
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
    if (index >= 0) state.leads[index] = { ...state.leads[index], ...updated };
    if (API_BASE !== "/api") {
      const localIndex = state.localLeads.findIndex((lead) => lead.id === updated.id);
      if (localIndex >= 0) state.localLeads[localIndex] = updated;
    }
    state.leadDetails[updated.id] = updated;
    state.selectedLead = updated;
    const [summary] = await Promise.all([
      request("/leads/strategy/summary"),
      loadLeadPage(),
    ]);
    state.summary = summary;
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
    const [summary, leadResult] = await Promise.all([
      request("/leads/strategy/summary"),
      API_BASE === "/api" ? request(leadPagePath()) : request("/leads/"),
    ]);
    state.summary = summary;
    if (API_BASE === "/api") {
      applyLeadPage(leadResult);
    } else {
      state.localLeads = leadResult;
      await loadLeadPage();
    }
    setConnection(true);
    renderSummary();
    await Promise.all([
      loadDrafts(),
      loadFollowUps(),
    ]).catch((error) => {
      state.drafts = [];
      state.followUps = [];
      renderDrafts();
      renderFollowUps();
      showToast(`Email studio unavailable: ${error.message}`, true);
    });
  } catch (error) {
    setConnection(false);
    elements.leadRows.innerHTML = `<tr><td colspan="6"><div class="empty-state">Could not reach the outreach API. ${escapeHtml(error.message)}</div></td></tr>`;
    showToast("The dashboard could not connect to the API.", true);
  }
}

elements.searchInput.addEventListener("input", () => {
  window.clearTimeout(applyFilters.searchTimeout);
  applyFilters.searchTimeout = window.setTimeout(() => {
    state.page = 1;
    applyFilters();
  }, 220);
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
  state.page = Math.max(1, state.page - 1);
  applyFilters();
});

elements.nextPage.addEventListener("click", () => {
  state.page = Math.min(state.leadPages, state.page + 1);
  applyFilters();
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
elements.generateDraftsButton.addEventListener("click", generateDrafts);
elements.draftList.addEventListener("click", handleDraftAction);
elements.followUpList.addEventListener("click", handleFollowUpAction);
elements.saveSenderEmailButton.addEventListener("click", saveSenderAccount);
elements.senderEmailInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") saveSenderAccount();
});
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

renderSenderAccount();
bootstrap();
