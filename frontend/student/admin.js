import { api, element, matchCard } from "./shared.js";

const login = document.querySelector("#admin-login");
const message = document.querySelector("#admin-message");
const queue = document.querySelector("#admin-queue");
const list = document.querySelector("#request-list");
const refresh = document.querySelector("#refresh-queue");
const template = document.querySelector("#editor-template");
let token;
const hosted = location.protocol === "https:";
if (hosted) document.querySelector('label[for="admin-key"]').textContent = "Signal workspace password";

function buildDraft(company, request) {
  const interests = request.skills ? ` My relevant skills or interests include ${request.skills}.` : "";
  return [
    `Hello ${company} recruiting team,`,
    `I’m looking for an internship in ${request.location}. My target role is ${request.role}, and I’m available to start in ${request.availability}.${interests}`,
    "Could you let me know whether that start date is possible and which application route you recommend?",
    "Thank you,\n[Your name]",
  ].join("\n\n");
}

function requestCard(request) {
  const card = element("article");
  card.className = "pilot-request";
  const heading = element("h2", request.role);
  heading.tabIndex = -1;
  const status = element("p", `Request #${request.id} · ${request.status}`);
  status.className = "pilot-status";
  status.dataset.state = request.status;
  card.append(
    heading,
    status,
    element("p", `${request.location} · Start ${request.availability}`),
  );
  if (request.skills) card.append(element("p", request.skills));
  card.append(...request.matches.map(matchCard));
  if (request.status === "Ready") return card;

  card.append(template.content.cloneNode(true));
  const form = card.querySelector(".match-form");
  const add = form.querySelector('button[type="submit"]');
  const generate = form.querySelector(".generate-draft");
  const company = form.elements.namedItem("company");
  const draft = form.elements.namedItem("draft");
  const publish = card.querySelector(".publish-button");
  const feedback = card.querySelector(".request-feedback");
  const base = `admin/requests/${request.id}`;
  const find = card.querySelector(".find-opportunities");
  const discoveryStatus = card.querySelector(".discovery-status");
  const results = card.querySelector(".discovery-results");
  find.addEventListener("click", async () => {
    find.disabled = true;
    discoveryStatus.textContent = "Checking official sources…";
    results.replaceChildren();
    try {
      const { matches, checked, unavailable } = await api(`${base}/opportunities`, { token });
      const count = matches.length;
      discoveryStatus.textContent = checked
        ? `${count} suggestion${count === 1 ? "" : "s"} from ${checked - unavailable} of ${checked} sources checked. Review the timing before adding a match.`
        : "The pilot currently checks cybersecurity sources in Delhi NCR.";
      for (const match of matches) {
        const suggestion = matchCard(match);
        const use = element("button", "Use in match form");
        use.type = "button";
        use.className = "button button-secondary button-small";
        use.addEventListener("click", () => {
          const keys = ["company", "reason", "apply_url", "source_url", "checked_on", "recruiting_email"];
          if (keys.some((key) => form.elements.namedItem(key).value) || draft.value) {
            if (!window.confirm("Replace the unsaved details in the match form?")) return;
          }
          form.reset();
          for (const key of keys) form.elements.namedItem(key).value = match[key];
          company.focus();
        });
        suggestion.append(use);
        results.append(suggestion);
      }
    } catch (error) {
      discoveryStatus.textContent = error.message;
    } finally {
      find.disabled = false;
    }
  });
  generate.addEventListener("click", () => {
    if (!company.value.trim()) {
      feedback.textContent = "Enter the company name first.";
      company.focus();
      return;
    }
    if (draft.value.trim()) {
      feedback.textContent = "Clear the current draft to generate a new one.";
      draft.focus();
      return;
    }
    draft.value = buildDraft(company.value.trim(), request);
    feedback.textContent = "Draft generated. Review and edit before adding the match.";
    draft.focus();
  });
  async function update(action, body) {
    add.disabled = true;
    publish.disabled = true;
    refresh.disabled = true;
    feedback.textContent = "";
    try {
      const updated = await api(`${base}/${action}`, { token, body });
      if (action === "matches") {
        card.insertBefore(matchCard(updated.matches.at(-1)), find);
        form.reset();
        message.textContent = "Match added.";
        return;
      }
      const replacement = requestCard(updated);
      card.replaceWith(replacement);
      replacement.querySelector("h2").focus();
      message.textContent = "Shortlist published.";
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      add.disabled = false;
      publish.disabled = false;
      refresh.disabled = false;
    }
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    update("matches", Object.fromEntries(new FormData(form)));
  });
  publish.addEventListener("click", () => update("publish", {}));
  return card;
}

async function loadQueue() {
  refresh.disabled = true;
  try {
    const requests = await api("admin/requests", { token });
    list.replaceChildren(...requests.map(requestCard));
    if (!requests.length) list.append(element("p", "No student requests yet."));
    login.hidden = true;
    queue.hidden = false;
    message.textContent = "";
    login.reset();
  } catch (error) {
    message.textContent = error.message;
  } finally {
    refresh.disabled = false;
  }
}

login.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = login.querySelector("button");
  button.disabled = true;
  token = new FormData(login).get("key").trim();
  try {
    if (hosted) {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: token }),
      });
      token = undefined;
      if (!response.ok) throw new Error("Couldn’t sign in. Check the workspace password.");
    }
    await loadQueue();
  } catch (error) {
    token = undefined;
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

refresh.addEventListener("click", loadQueue);
