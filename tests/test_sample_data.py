import csv
from pathlib import Path


SAMPLE_CSV = Path("data/sample_companies.csv")


def test_sample_companies_has_100_rows() -> None:
    with SAMPLE_CSV.open(newline="", encoding="utf-8") as csv_file:
        rows = list(csv.DictReader(csv_file))

    assert len(rows) == 100


def test_sample_companies_includes_required_names() -> None:
    required_names = {
        "Google",
        "Microsoft",
        "Amazon",
        "Apple",
        "Meta",
        "Adobe",
        "Cisco",
        "NVIDIA",
        "Oracle",
        "Salesforce",
        "IBM",
        "SAP",
        "ServiceNow",
        "Atlassian",
        "Zoho",
        "Freshworks",
        "BrowserStack",
        "Postman",
        "Razorpay",
        "PhonePe",
        "Groww",
        "Zerodha",
        "CRED",
        "Meesho",
        "Swiggy",
        "Zomato",
        "Palo Alto Networks",
        "CrowdStrike",
        "Fortinet",
        "Check Point",
        "Sophos",
        "Trend Micro",
        "Cloudflare",
        "Okta",
        "CyberArk",
        "Rapid7",
        "Tenable",
        "Cyble",
        "Safe Security",
        "Sequretek",
        "Quick Heal",
        "Deloitte",
        "EY",
        "PwC",
        "KPMG",
        "Accenture",
        "TCS",
        "Infosys",
        "Wipro",
        "Cognizant",
        "Capgemini",
        "HCLTech",
        "Tech Mahindra",
    }

    with SAMPLE_CSV.open(newline="", encoding="utf-8") as csv_file:
        names = {row["company_name"] for row in csv.DictReader(csv_file)}

    assert required_names <= names
