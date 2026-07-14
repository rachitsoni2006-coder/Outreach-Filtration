from app.utils.domain import normalize_domain


def test_normalize_domain_removes_protocol_www_path_and_port() -> None:
    assert normalize_domain("https://www.example.com:443/jobs") == "example.com"


def test_normalize_domain_handles_empty_values() -> None:
    assert normalize_domain(None) is None
    assert normalize_domain("   ") is None
