"""Pre-submission check: python3 scripts/check_submission.py --url https://kaoly-ss.vercel.app"""
import argparse, json, re, sys, urllib.request
from pathlib import Path

ap = argparse.ArgumentParser(); ap.add_argument("--url", required=True); a = ap.parse_args()
base = a.url.rstrip("/")
ok = True


def check(name, cond, info=""):
    global ok
    ok &= bool(cond)
    print(("PASS " if cond else "FAIL ") + name + (f"  ({info})" if info else ""))


def get(path):
    with urllib.request.urlopen(base + path, timeout=30) as r:
        return r.status, r.read().decode("utf-8", "replace")


check("URL is not localhost", not re.search(r"localhost|127\.0\.0\.1", base), base)
for p in ["/", "/client", "/tech", "/admin", "/direction", "/console", "/contrat", "/dossier"]:
    try:
        s, body = get(p)
        check(f"page {p} loads without login", s == 200 and "login" not in body.lower()[:5000], str(s))
    except Exception as e:
        check(f"page {p} loads", False, str(e))
s, meta = get("/api/meta"); m = json.loads(meta)
check("AI key configured on the server", m.get("aiConfigured"), m.get("model"))
check("shared store is Redis (phones and screen in sync)", m.get("store") == "upstash-redis", m.get("store"))
c = json.loads(get("/api/confidence")[1])
tests = c["rules"]["tests"] + c["data"]["tests"]
check("trap bench all green", all(t["ok"] for t in tests), f"{sum(t['ok'] for t in tests)}/{len(tests)}")
check("shadow mode agreement >= 95 %", c["shadow"]["agreement_rate"] >= 0.95, str(c["shadow"]["agreement_rate"]))
readme = (Path(__file__).resolve().parent.parent / "README.md").read_text()
check("README has a Mermaid AI workflow chart", "```mermaid" in readme)
check("README links the live app", base in readme)
check("README has a demo link (not placeholder)", "_(video link added" not in readme)
sys.exit(0 if ok else 1)
