from urllib.parse import urlparse


def normalize_domain(value: str | None) -> str | None:
    if not value:
        return None

    raw_value = value.strip().lower()
    if not raw_value:
        return None

    parse_value = raw_value if "://" in raw_value else f"https://{raw_value}"
    parsed = urlparse(parse_value)

    domain = parsed.netloc or parsed.path
    domain = domain.split("/")[0].split(":")[0]

    if domain.startswith("www."):
        domain = domain[4:]

    return domain or None
