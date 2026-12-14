export async function api(path, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const prefix = location.protocol === "https:" ? "/api/student-pilot/" : "/pilot-api/";
  const response = await fetch(`${prefix}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

export function element(tag, content) {
  const node = document.createElement(tag);
  if (content) node.textContent = content;
  return node;
}

function outboundLink(label, url) {
  const link = element("a", label);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

export function matchCard(match) {
  const card = element("article");
  card.className = "pilot-match";
  const links = element("div");
  links.className = "pilot-match-links";
  links.append(outboundLink("Application link ↗", match.apply_url));
  if (match.source_url) links.append(outboundLink("Source ↗", match.source_url));
  if (match.checked_on) {
    const date = element("time", `Checked ${match.checked_on}`);
    date.dateTime = match.checked_on;
    links.append(date);
  }
  if (match.recruiting_email) {
    const email = element("span", `Published application email · ${match.recruiting_email}`);
    links.append(email);
  }
  card.append(element("h4", match.company), element("p", match.reason), links);
  if (match.draft) {
    const details = element("details");
    details.append(element("summary", "Review outreach draft"), element("p", match.draft));
    card.append(details);
  }
  return card;
}
