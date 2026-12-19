"""
Brévane 2.0 — Tranche 2: receivables (créances) for the CEO / CFO screen. Deterministic, no AI.

Usage:  python3 -I pipeline/receivables.py <path-to-kaoly-data-room>/data
Output: data/receivables.json

Same invoices and same "today" as pipeline/backoffice.py (rules/rates_2026.json), so the totals match the reminder queue
exactly (1 790 never-reminded overdue invoices = 1 589 107,65 € TTC). Customers are the merged "golden" clients
(data/clients.json), so a customer present in Paris and Lyon is one line, not two.

Every figure carries its definition on the screen (src/lib/cockpit/defs.ts); this file is where it is computed.
"""
import json, sys
from pathlib import Path
import pandas as pd

D = Path(sys.argv[1])
ROOT = Path(__file__).resolve().parent.parent
R = json.loads((ROOT / "rules/rates_2026.json").read_text())
TODAY = pd.Timestamp(R["today"])
CLAIMED_DSO = 50  # note du DAF, octobre 2026: "DSO d'environ 50 jours"


def num(s):
    return pd.to_numeric(s.astype(str).str.replace(r"\s", "", regex=True).str.replace(",", "."), errors="coerce")


def date(s):
    return pd.to_datetime(s, dayfirst=True, format="mixed", errors="coerce")


fi = pd.read_csv(D / "finance/factures_idf_sage.csv")
fl = pd.read_csv(D / "finance/factures_lyon_ebp.csv", sep=";", encoding="utf-8-sig")

p = pd.DataFrame({
    "branch": "Paris", "id": fi.numero, "client": fi.client_ref, "issued": pd.to_datetime(fi.date_facture, errors="coerce"),
    "due": pd.to_datetime(fi.date_echeance, errors="coerce"), "paid": pd.to_datetime(fi.date_reglement, errors="coerce"),
    "ttc": fi.montant_ttc, "reminders": fi.nb_relances.fillna(0),
})
l = pd.DataFrame({
    "branch": "Lyon", "id": fl["N° pièce"], "client": fl["Code client"], "issued": date(fl["Date"]),
    "due": date(fl["Echéance"] if "Echéance" in fl else fl["Echeance"]), "paid": date(fl["Réglée le"]),
    "ttc": num(fl["Total TTC"]), "reminders": pd.to_numeric(fl["Relances"], errors="coerce").fillna(0),
})
inv = pd.concat([p, l], ignore_index=True)

# merged customers: source code -> (golden id, name)
clients = json.loads((ROOT / "data/clients.json").read_text())
gold = {sid: (c["id"], c["name"]) for c in clients for sid in c["source_ids"]}
inv["gid"] = inv.client.map(lambda c: gold.get(c, (c, c))[0])
inv["name"] = inv.client.map(lambda c: gold.get(c, (None, c))[1])

unpaid = inv[inv.paid.isna()].copy()
overdue = unpaid[unpaid.due < TODAY].copy()
overdue["days_late"] = (TODAY - overdue.due).dt.days
never = overdue[overdue.reminders == 0]

E = lambda x: round(float(x), 2)

# ---- aging of overdue invoices (days since due date)
BUCKETS = [("0-30", "0 à 30 jours", 0, 30), ("31-60", "31 à 60 jours", 31, 60), ("61-90", "61 à 90 jours", 61, 90),
           ("91-180", "91 à 180 jours", 91, 180), (">180", "Plus de 180 jours", 181, 10**6)]
aging = []
for key, label, lo, hi in BUCKETS:
    b = overdue[(overdue.days_late >= lo) & (overdue.days_late <= hi)]
    aging.append({"key": key, "label": label, "count": int(len(b)), "eur": E(b.ttc.sum()), "never_reminded": int((b.reminders == 0).sum()), "never_eur": E(b[b.reminders == 0].ttc.sum())})

# ---- DSO: what the DAF's "about 50 days" leaves out is the invoices still open
END = inv.issued.max()  # the invoices stop here: the 12 months are counted up to this date, not up to "today"
rev12 = inv[(inv.issued > END - pd.Timedelta(days=365)) & (inv.issued <= END)].ttc.sum()
open_ttc = unpaid.ttc.sum()
dso = open_ttc / rev12 * 365

# ---- how invoices really get paid (paid invoices only)
paid = inv[inv.paid.notna() & inv.due.notna() & inv.issued.notna()].copy()
paid["terms"] = (paid.due - paid.issued).dt.days
paid["delay"] = (paid.paid - paid.issued).dt.days
paid["late_by"] = (paid.paid - paid.due).dt.days
lates = paid[paid.late_by > 0]
payment = {
    "paid_count": int(len(paid)),
    "median_terms_days": float(paid.terms.median()),
    "median_days_to_pay": float(paid.delay.median()),
    "paid_late_share": round(float((paid.late_by > 0).mean()), 3),
    "median_days_late_when_late": float(lates.late_by.median()),
    "reminders_per_invoice": round(float(inv.reminders.mean()), 2),
}

# ---- customers (golden, Paris + Lyon merged)
g = overdue.groupby("gid")
cl = g.agg(name=("name", "first"), overdue_eur=("ttc", "sum"), overdue_n=("ttc", "size"), oldest=("days_late", "max"),
           reminders=("reminders", "sum"), never_n=("reminders", lambda s: int((s == 0).sum())),
           branches=("branch", lambda s: sorted(set(s)))).reset_index()
nr = never.groupby("gid").ttc.sum()
cl["never_eur"] = cl.gid.map(nr).fillna(0)
cl = cl.sort_values("overdue_eur", ascending=False)
top10_share = float(cl.head(10).overdue_eur.sum() / cl.overdue_eur.sum())

# payer grade already computed by backoffice.py (A-D)
grades = {}
acts = json.loads((ROOT / "data/actions.json").read_text())
for it in acts["payers"]["items"]:
    grades[it.get("client_id")] = it["grade"]

# the invoices behind a customer: kept for the proof panel (top 400 customers, oldest first)
top = cl.head(400)
inv_lines = {}
for gid in top.gid:
    rows = overdue[overdue.gid == gid].sort_values("days_late", ascending=False).head(12)
    inv_lines[gid] = [{"id": r.id, "branch": r.branch, "amount": E(r.ttc), "due": str(r.due.date()), "days_late": int(r.days_late), "reminders": int(r.reminders)}
                      for r in rows.itertuples()]

by_branch = {}
for b in ("Paris", "Lyon"):
    o = overdue[overdue.branch == b]
    pd_ = paid[paid.branch == b]
    by_branch[b] = {"overdue_count": int(len(o)), "overdue_eur": E(o.ttc.sum()), "never_reminded": int((o.reminders == 0).sum()),
                    "never_reminded_eur": E(o[o.reminders == 0].ttc.sum()), "median_days_to_pay": float(pd_.delay.median()),
                    "paid_late_share": round(float((pd_.late_by > 0).mean()), 3)}

out = {
    "as_of": str(TODAY.date()),
    "data_through": str(inv.issued.max().date()),
    "open": {"count": int(len(unpaid)), "eur": E(unpaid.ttc.sum()), "not_due_eur": E(unpaid[unpaid.due >= TODAY].ttc.sum())},
    "overdue": {"count": int(len(overdue)), "eur": E(overdue.ttc.sum())},
    "never_reminded": {"count": int(len(never)), "eur": E(never.ttc.sum())},
    "over_180": next(a for a in aging if a["key"] == ">180"),
    "aging": aging,
    "dso": {"computed_days": round(float(dso), 1), "claimed_days": CLAIMED_DSO, "open_ttc": E(open_ttc), "revenue_12m_ttc": E(rev12)},
    "payment": payment,
    "by_branch": by_branch,
    "customers_total": int(len(cl)),
    "top10_share": round(top10_share, 3),
    "customers": [{"client_id": r.gid, "name": r.name, "overdue_eur": E(r.overdue_eur), "overdue_n": int(r.overdue_n), "oldest_days_late": int(r.oldest),
                   "reminders": int(r.reminders), "never_n": int(r.never_n), "never_eur": E(r.never_eur), "branches": r.branches,
                   "grade": grades.get(r.gid)} for r in top.itertuples()],
    "lines": inv_lines,
}
(ROOT / "data/receivables.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
print(f"overdue {out['overdue']}  never {out['never_reminded']}  DSO {out['dso']}  top10 {out['top10_share']}  customers {out['customers_total']}")
