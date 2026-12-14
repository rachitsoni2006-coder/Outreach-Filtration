import { load } from "cheerio";

const sources = [
  {
    company: "MaxiMize Infinium", title: "Cybersecurity Intern", city: "New Delhi",
    source: "https://www.maximize.ac/careers/internships/cybersecurity-intern/",
    apply: "https://www.maximize.ac/careers/apply/internships/",
    heading: /cybersecurity intern\b/i, topics: /vapt|appsec|network security/i,
  },
  {
    company: "SecureRoot Risk Advisory", title: "VAPT Intern", city: "Greater Noida",
    source: "https://secureroot.co/en/careers/",
    apply: "https://secureroot.co/en/careers/?role=intern-vapt#careers-apply",
    heading: /intern\s*[-–—]\s*vapt\b/i, topics: /vapt|appsec|penetration|application security/i,
    list: true,
  },
  {
    company: "eSec Forte Technologies", title: "Security Engineering Intern", city: "Gurugram",
    source: "https://www.esecforte.com/careers/intern-security-engineering-se-2026-020",
    apply: "https://www.esecforte.com/careers/intern-security-engineering-se-2026-020",
    heading: /intern\s*[-–—]\s*security engineering\b/i, topics: /cloud security|security engineering|devsecops/i,
  },
  {
    company: "NICSI", title: "Cybersecurity and SOC internship programme", city: "New Delhi",
    source: "https://nicsi.nic.in/nicsi/internship/", apply: "https://nicsi.nic.in/nicsi/internship/apply/",
    heading: /cyber security\s*&\s*risk management/i, topics: /soc|security operations|devsecops|risk management/i,
    watchlist: true, emailDomain: "nic.in",
  },
];

type Student = { role: string; location: string; availability: string; skills: string };
const regions = new Set(["delhi", "new delhi", "ncr", "delhi ncr"]);
const security = /cyber[ -]?security|information security|cloud security|application security|security engineering|\b(?:soc|vapt|grc|appsec|devsecops)\b|penetration test/i;
const deadline = /(?:applications close|apply by|deadline)\s*:?\s*(\d{1,2} [A-Za-z]+ \d{4})/i;
const officialInbox = /(?:primary email:|email (?:your )?applications? to)\s*([a-z0-9][a-z0-9._+%-]*@[a-z0-9.-]+\.[a-z]{2,})/i;
const normalize = (text: string) => text.replace(/\s+/g, " ").trim();
const indiaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
});

export function pilotDate() {
  return indiaDate.format();
}

async function readPage(address: string) {
  const expected = new URL(address);
  const signal = AbortSignal.timeout(4800);
  let url = expected;
  for (let hop = 0; hop < 3; hop++) {
    const response = await fetch(url, { redirect: "manual", signal, headers: { Accept: "text/html" } });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      const next = response.headers.get("location");
      if (!next) throw Error("Missing redirect target");
      url = new URL(next, url);
      if (url.origin !== expected.origin || url.username || url.password) throw Error("Source changed host");
      continue;
    }
    if (!response.ok || !response.headers.get("content-type")?.includes("text/html") || !response.body) {
      await response.body?.cancel();
      throw Error("Source unavailable");
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let html = "";
    let bytes = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > 2_000_000) {
        await reader.cancel();
        throw Error("Source response too large");
      }
      html += decoder.decode(value, { stream: true });
    }
    const $ = load(html + decoder.decode());
    $("script,style").remove();
    const text = normalize($("body").find("*").contents().filter((_, node) => node.type === "text").map((_, node) => $(node).text()).get().join(" "));
    return { text, headings: $("h1,h2,h3,h4").map((_, node) => normalize($(node).text())).get() };
  }
  throw Error("Too many redirects");
}

export async function discoverOpportunities(request: Student) {
  const location = request.location.toLowerCase().replace(/[^a-z ]/g, " ").trim().replace(/\s+/g, " ").replace(/^gurgaon$/, "gurugram");
  const relevant = security.test(request.role) ? sources.filter(source => regions.has(location) || source.city.toLowerCase() === location) : [];
  const today = pilotDate();
  const found = await Promise.allSettled(relevant.map(async source => {
    const page = await readPage(source.source);
    if (!page.headings.some(heading => source.heading.test(heading)) ||
        !page.text.toLowerCase().includes(source.city.toLowerCase())) return null;
    const offset = page.text.search(source.heading);
    const deadlineText = source.watchlist ? null : deadline.exec(source.list ? page.text.slice(offset, offset + 250) : page.text)?.[1];
    const parsed = deadlineText ? Date.parse(deadlineText + " UTC") : NaN;
    const lastDay = Number.isFinite(parsed) ? new Date(parsed).toISOString().slice(0, 10) : "";
    if (lastDay && lastDay < today) return null;
    let inbox = "";
    if (source.emailDomain) {
      const instructions = await readPage(source.apply).catch(() => null);
      const address = instructions?.text.match(officialInbox)?.[1].toLowerCase();
      if (address?.endsWith("@" + source.emailDomain)) inbox = address;
    }
    const timing = `Requested start: ${request.availability}. Confirm availability with the employer.`;
    const application = lastDay ? ` Application deadline: ${lastDay}.` : "";
    const status = source.watchlist ? "Watchlist" : "Listing found";
    const emailNote = inbox && source.watchlist ? " This inbox is listed for the published intake." : "";
    return {
      score: (source.watchlist ? 0 : 10) + (source.city.toLowerCase().includes(location) ? 2 : 0) +
        Number(source.topics.test(`${request.role} ${request.skills}`)),
      match: {
        company: source.company, reason: `${status} · ${source.title} in ${source.city}.${application} ${timing}${emailNote}`,
        source_url: source.source, apply_url: source.apply, recruiting_email: inbox, checked_on: today,
      },
    };
  }));
  const matches = found.flatMap(result => result.status === "fulfilled" && result.value ? [result.value] : []);
  matches.sort((a, b) => b.score - a.score);
  return { matches: matches.map(item => item.match), checked: relevant.length,
    unavailable: found.filter(result => result.status === "rejected").length };
}
