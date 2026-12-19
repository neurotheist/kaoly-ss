"""
Brévane 2.0 — Step 5: email intake.
Usage: python3 pipeline/emails.py <data-room>/data
Output: data/inbox.json : the most recent real client emails asking for a repair (first message of each thread,
        SAV Paris + SAV Lyon), with the client found by CODE from the sender's domain (the domain is the business name),
        plus counts of what clients write about across the whole mailbox.
"""
import json, re, sys, unicodedata
from collections import Counter
from pathlib import Path

D = Path(sys.argv[1])
ROOT = Path(__file__).resolve().parent.parent / "data"
rows = [json.loads(l) for l in open(D / "messagerie/courriels.jsonl", encoding="utf-8")]
clients = json.load(open(ROOT / "clients.json"))

def key(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]", "", s)

by_key = {}
for c in clients:
    by_key.setdefault(key(c["name"]), c)

CATS = [
    ("chaser", r"relance|personne n|toujours|technicien \?|attend|\?\?"),
    ("dispute", r"erreur|contest|pas d.accord|sous contrat|garantie"),
    ("quote", r"devis"),
    ("contract", r"contrat|résili|renouvel"),
    ("breakdown", r"panne|dépannage|depannage|intervention|ne (refroidit|marche|chauffe|s.allume)"),
]
def cat(r):
    t = (r["objet"] + " " + r["corps"]).lower()
    return next((n for n, p in CATS if re.search(p, t)), "other")

ext = [r for r in rows if not r["de"].endswith("brevane-fc.fr")]
counts = Counter(cat(r) for r in ext)
firsts = [r for r in ext if r["id"] == r["thread"] and r["boite"] in ("sav@brevane-fc.fr", "sav-lyon@brevane-fc.fr") and cat(r) == "breakdown"]
firsts.sort(key=lambda r: r["date"], reverse=True)
inbox, matched = [], 0
for r in firsts:
    dom = r["de"].split("@")[-1].rsplit(".", 1)[0]
    c = by_key.get(key(dom))
    matched += bool(c)
    if len(inbox) < 60 and c and len(r["corps"].strip()) > 25:
        inbox.append({"id": r["id"], "date": r["date"], "mailbox": r["boite"], "from_domain": r["de"].split("@")[-1],
                      "subject": r["objet"], "body": r["corps"].strip(), "client_id": c["id"], "client": c["name"],
                      "branch": "Lyon" if r["boite"] == "sav-lyon@brevane-fc.fr" else "Paris"})
out = {"inbox": inbox, "stats": {"emails": len(rows), "from_clients": len(ext), "by_topic": dict(counts),
       "repair_threads": len(firsts), "client_found_by_domain": matched}}
json.dump(out, open(ROOT / "inbox.json", "w"), ensure_ascii=False, allow_nan=False)
print(out["stats"], inbox[0])
