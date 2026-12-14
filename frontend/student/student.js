import { api, element, matchCard } from "./shared.js";

const tokenKey = "signal.student-pilot.access";
const form = document.querySelector("#request-form");
const message = document.querySelector("#form-message");
const savedRequest = document.querySelector("#saved-request");
const summary = document.querySelector("#request-summary");
const status = document.querySelector("#request-status");
const shortlist = document.querySelector("#shortlist");
const refresh = document.querySelector("#refresh-request");
let token = localStorage.getItem(tokenKey);

function showRequest(request) {
  status.dataset.state = request.status;
  status.textContent = request.status === "Ready"
    ? "Ready — your shortlist is below."
    : "Submitted — your shortlist is being prepared.";
  summary.replaceChildren();
  const fields = [
    ["Target role", request.role], ["Location", request.location],
    ["Start date", request.availability], ["Skills or interests", request.skills],
  ];
  for (const [label, value] of fields) {
    if (value) summary.append(element("dt", label), element("dd", value));
  }
  shortlist.replaceChildren(...request.matches.map(matchCard));
  form.hidden = true;
  savedRequest.hidden = false;
}

async function checkRequest() {
  refresh.disabled = true;
  message.textContent = "";
  try {
    showRequest(await api("request", { token }));
  } catch (error) {
    message.textContent = error.message;
  } finally {
    refresh.disabled = false;
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = form.querySelector("button");
  button.disabled = true;
  message.textContent = "";
  try {
    const result = await api("requests", { body: Object.fromEntries(new FormData(form)) });
    token = result.token;
    showRequest(result.request);
    try {
      localStorage.setItem(tokenKey, token);
    } catch {
      message.textContent = "Keep this tab open. This browser couldn’t save your access key.";
    }
  } catch (error) {
    message.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

refresh.addEventListener("click", checkRequest);
if (token) {
  form.hidden = true;
  savedRequest.hidden = false;
  checkRequest();
} else {
  try {
    const previous = JSON.parse(localStorage.getItem("signal.student-preview.request.v1"));
    for (const name of ["role", "location", "availability", "skills"]) {
      if (typeof previous?.[name] === "string") form.elements.namedItem(name).value = previous[name];
    }
  } catch {
    // A malformed preview entry can be ignored.
  }
}
