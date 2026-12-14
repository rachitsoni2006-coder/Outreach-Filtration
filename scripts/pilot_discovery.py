"""Check a small registry of official sources for the local pilot."""

import re
import ssl
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date, datetime
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, HTTPSHandler, Request, build_opener


@dataclass(frozen=True)
class Source:
    company: str
    title: str
    city: str
    topics: tuple[str, ...]
    source_url: str
    apply_url: str
    marker: str
    watchlist: bool = False
    email_domain: str = ""


SOURCES = (
    Source(
        "MaxiMize Infinium", "Cybersecurity Intern", "New Delhi",
        ("vapt", "appsec", "security operations", "network security"),
        "https://www.maximize.ac/careers/internships/cybersecurity-intern/",
        "https://www.maximize.ac/careers/apply/internships/",
        r"cybersecurity intern\b",
    ),
    Source(
        "SecureRoot Risk Advisory", "VAPT Intern", "Greater Noida",
        ("vapt", "appsec", "penetration", "application security"),
        "https://secureroot.co/en/careers/",
        "https://secureroot.co/en/careers/?role=intern-vapt#careers-apply",
        r"intern\s*[-–—]\s*vapt(?=\s|$)",
    ),
    Source(
        "eSec Forte Technologies", "Security Engineering Intern", "Gurugram",
        ("security engineering", "cloud security", "devsecops"),
        "https://www.esecforte.com/careers/intern-security-engineering-se-2026-020",
        "https://www.esecforte.com/careers/intern-security-engineering-se-2026-020",
        r"intern\s*[-–—]\s*security engineering\b",
    ),
    Source(
        "NICSI", "Cybersecurity and SOC internship programme", "New Delhi",
        ("soc", "security operations", "devsecops", "risk management"),
        "https://nicsi.nic.in/nicsi/internship/",
        "https://nicsi.nic.in/nicsi/internship/apply/",
        r"cyber security\s*&\s*risk management",
        watchlist=True, email_domain="nic.in",
    ),
)
NCR = {"delhi", "ncr", "new delhi", "delhi ncr"}
CITY_ALIASES = {"gurgaon": "gurugram"}
SECURITY = re.compile(
    r"cyber[ -]?security|security|\bsoc\b|\bvapt\b|\bgrc\b|appsec|penetration test|devsecops",
    re.I,
)
EMAIL = r"[a-z0-9][a-z0-9._+%-]*@[a-z0-9.-]+\.[a-z]{2,}"
DEADLINE = re.compile(
    r"(?:applications close|apply by|deadline)\s*:?\s*(\d{1,2} [A-Za-z]+ \d{4})",
    re.I,
)


class PageText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []
        self.ignored = False
        self.headings = []
        self.heading = None

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style"}:
            self.ignored = True
        if tag in {"h1", "h2", "h3", "h4"}:
            self.heading = []

    def handle_endtag(self, tag):
        if tag in {"script", "style"}:
            self.ignored = False
        if tag in {"h1", "h2", "h3", "h4"} and self.heading is not None:
            self.headings.append(" ".join(self.heading))
            self.heading = None

    def handle_data(self, data):
        if not self.ignored and data.strip():
            self.parts.append(data.strip())
            if self.heading is not None:
                self.heading.append(data.strip())

    @property
    def text(self):
        return " ".join(" ".join(self.parts).split())


class SameSiteRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        origin, target = urlsplit(req.full_url), urlsplit(newurl)
        if target.scheme != "https" or target.netloc != origin.netloc:
            raise ValueError("The source redirected away from its official host.")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def read_page(url):
    context = ssl.create_default_context()
    system_bundle = Path("/etc/ssl/cert.pem")
    if system_bundle.is_file():
        context.load_verify_locations(cafile=str(system_bundle))
    opener = build_opener(SameSiteRedirects(), HTTPSHandler(context=context))
    request = Request(url, headers={"User-Agent": "SignalLocalPilot/1.0", "Accept": "text/html"})
    with opener.open(request, timeout=6) as response:
        raw = response.read(2_000_001)
        if response.headers.get_content_type() != "text/html" or len(raw) > 2_000_000:
            raise ValueError("Unsupported source response.")
        page = PageText()
        page.feed(raw.decode(response.headers.get_content_charset() or "utf-8", errors="replace"))
        return page


def official_email(text, domain):
    # Only designated application instructions on a configured official apply page qualify.
    found = re.search(rf"(?:primary email:|email (?:your )?applications? to)\s*({EMAIL})", text, re.I)
    if found and found[1].lower().endswith("@" + domain):
        return found[1].lower()
    return ""


def read_deadline(text):
    match = DEADLINE.search(text)
    if match:
        for fmt in ("%d %B %Y", "%d %b %Y"):
            try:
                return datetime.strptime(match[1], fmt).date()
            except ValueError:
                continue
    return None


def check_source(source, today, availability, exact_location, topics):
    page = read_page(source.source_url)
    if not any(re.search(source.marker, heading, re.I) for heading in page.headings):
        return None
    marker = re.search(source.marker, page.text, re.I)
    if not marker or not re.search(rf"\b{re.escape(source.city)}\b", page.text, re.I):
        return None
    # On a multi-role page, start at the relevant listing rather than an unrelated deadline.
    section = page.text[marker.end():marker.end() + 250] if source.company.startswith("SecureRoot") else page.text
    deadline = None if source.watchlist else read_deadline(section)
    if deadline and deadline < today:
        return None
    status = "Watchlist" if source.watchlist else "Listing found"
    timing = f"Requested start: {availability}. Confirm availability with the employer."
    deadline_note = f" Application deadline: {deadline.isoformat()}." if deadline else ""
    email = ""
    if source.email_domain:
        for _ in range(2):
            try:
                email = official_email(read_page(source.apply_url).text, source.email_domain)
                break
            except OSError:
                continue
            except ValueError:
                break
    email_note = " The email is listed for the published intake. Check the programme for future rounds." if email and source.watchlist else ""
    priority = (not source.watchlist, exact_location, sum(topic in topics for topic in source.topics))
    return priority, {
        "company": source.company,
        "title": source.title,
        "location": source.city,
        "reason": f"{status} · {source.title} in {source.city}.{deadline_note} {timing}{email_note}",
        "source_url": source.source_url,
        "apply_url": source.apply_url,
        "recruiting_email": email,
        "checked_on": today.isoformat(),
    }


def discover(request):
    role = request["role"].lower()
    location = re.sub(r"[^a-z ]", " ", request["location"].lower())
    location = " ".join(location.split())
    location = CITY_ALIASES.get(location, location)
    if not SECURITY.search(role):
        return {"matches": [], "checked": 0, "unavailable": 0}
    sources = [source for source in SOURCES if location in NCR or location == source.city.lower()]
    if not sources:
        return {"matches": [], "checked": 0, "unavailable": 0}
    today = date.today()
    topics = f"{role} {request['skills'].lower()}"
    results, unavailable = [], 0
    with ThreadPoolExecutor(max_workers=4) as pool:
        futures = [
            pool.submit(check_source, source, today, request["availability"],
                        source.city.lower() in {location, "new " + location}, topics)
            for source in sources
        ]
        for future in futures:
            try:
                result = future.result()
                if result:
                    results.append(result)
            except (OSError, ValueError):
                unavailable += 1
    results.sort(key=lambda result: result[0], reverse=True)
    return {"matches": [match for _, match in results], "checked": len(sources), "unavailable": unavailable}
