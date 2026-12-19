"""Growth screens from the audit of 19 Dec: renewals of express contracts, win-back list,
prospects (repeat breakdowns without a contract) and the van kit pilot under the 10 k€ cap.
Everything is measured from the data room; estimates are labelled as such."""
import json, sys, datetime as D
from pathlib import Path
import pandas as pd

R = Path(sys.argv[1]); OUT = Path(__file__).resolve().parent.parent / "data"
TODAY = D.date(2026, 12, 19)
ct = pd.read_csv(R / "contrats/contrats_maintenance.csv", dtype=str)
clients = json.load(open(OUT / "clients.json"))
src2 = {s: c for c in clients for s in c["source_ids"]}
parc = pd.read_csv(R / "parc/parc_equipements.csv", dtype=str)
mach_n = parc.groupby("client_ref").size().to_dict()

def who(ref):
    c = src2.get(ref)
    return {"client_id": c["id"] if c else None, "name": c["name"] if c else ref, "group": c.get("group") if c else None}

def nxt(s):
    if not isinstance(s, str) or not s: return None
    d = D.date.fromisoformat(s)
    while d <= TODAY: d = d.replace(year=d.year + 1)
    return d

# ---------------- renewals (express contracts need a signed renewal every year)
ren = []
for _, x in ct[(ct.reconduction == "expresse") & (ct.statut == "actif")].iterrows():
    d = nxt(x.dernier_renouvellement)
    ren.append({"id": x.contrat_id, **who(x.client_ref), "tier": x.formule, "fee": float(x.prix_annuel_ht), "machines": int(x.nb_equipements),
                "next": d.isoformat() if d else None, "days": (d - TODAY).days if d else None,
                "bucket": "no_date" if not d else "before_19_jan" if d <= D.date(2027, 1, 19) else "before_19_mar" if d <= D.date(2027, 3, 19) else "later"})
ren.sort(key=lambda r: (r["days"] is None, r["days"] or 0))
lost = []
for _, x in ct[ct.statut == "échu non renouvelé"].iterrows():
    lost.append({"id": x.contrat_id, **who(x.client_ref), "tier": x.formule, "fee": float(x.prix_annuel_ht), "machines": int(x.nb_equipements), "ended": x.date_fin})
lost.sort(key=lambda r: -r["fee"])
tac = ct[ct.reconduction == "tacite"]; exp = ct[ct.reconduction == "expresse"]
def b(k): r = [x for x in ren if x["bucket"] == k]; return {"n": len(r), "eur": round(sum(x["fee"] for x in r))}

# ---------------- prospects (IDF: 3+ breakdowns in 12 months, no active contract)
iv = pd.read_csv(R / "interventions/interventions_idf.csv", dtype=str, usecols=["client_ref", "date_demande", "type", "equipement_id"])
iv = iv[(iv.type == "depannage") & (iv.date_demande >= "2025-12-01")]
active = set(ct[ct.statut == "actif"].client_ref)
g = iv.groupby("client_ref").agg(visits=("type", "size"), last=("date_demande", "max"), machines_hit=("equipement_id", "nunique"))
g = g[(g.visits >= 3) & (~g.index.isin(active))].sort_values("visits", ascending=False)
pros = []
for ref, x in g.iterrows():
    m = int(mach_n.get(ref, x.machines_hit) or 1)
    had = ct[ct.client_ref == ref]
    pros.append({"ref": ref, **who(ref), "visits": int(x.visits), "machines": m, "last": x["last"][:10],
                 "offer_confort": 890 + 110 * m, "ex_client": bool(len(had))})

# ---------------- van kit pilot (A3): 9 vans x top 10 missing parts, must stay under 10 k€
L = json.load(open(OUT / "losses.json"))["van_kit"]
vans = 9; top, skipped = [], []
for p in L["add"]:  # ranked by return visits caused; skip a part that would push the pilot over the cap
    if len(top) < 10 and vans * (sum(q["unit_cost"] for q in top) + p["unit_cost"]) <= 9800: top.append(p)
    elif len(top) < 10: skipped.append({"ref": p["ref"], "label": p["label"], "unit_cost": p["unit_cost"], "returns_caused": p["returns_caused"]})
per_van = sum(p["unit_cost"] for p in top)
months = L["months_of_data"]; techs = L["techs"]
returns_y = sum(p["returns_caused"] for p in top) / months * 12
pilot_share = vans / techs
kit = {"vans": vans, "parts": [{k: p[k] for k in ("ref", "label", "family", "returns_caused", "unit_cost")} for p in top],
       "per_van": round(per_van, 2), "total": round(per_van * vans, 2), "cap": 10000,
       "skipped": skipped, "returns_year_company": round(returns_y), "returns_year_pilot": round(returns_y * pilot_share),
       "eur_per_return_hyp": 130, "techs": techs, "measure_weeks": 8,
       "method": "The 10 parts missing from the 2019 kit that caused the most return visits, skipping any that would push the pilot over the cap. Pilot cost = 9 vans x one of each part at purchase cost. Saving per avoided return (130 €) is an assumption the CFO signs."}

# ---------------- invoicing leak, app vs paper (Paris uses the field app since June 2025, Lyon is still on paper)
A = json.load(open(OUT / "actions.json"))["invoices"]["by_branch"]
done_p = int((pd.read_csv(R / "interventions/interventions_idf.csv", dtype=str, usecols=["statut"]).statut == "terminee").sum())
ly = pd.read_csv(R / "interventions/interventions_lyon.csv", dtype=str, sep=";", usecols=["Etat"])
done_l = int((ly.Etat == "TERMINEE").sum())
billing = {"Paris": {"done": done_p, "unbilled": A["Paris"]["count"], "eur": A["Paris"]["eur"], "rate": round(A["Paris"]["count"] / done_p, 4), "reports": "field app"},
           "Lyon": {"done": done_l, "unbilled": A["Lyon"]["count"], "eur": A["Lyon"]["eur"], "rate": round(A["Lyon"]["count"] / done_l, 4), "reports": "paper slips"}, "months": 24}

out = {"billing": billing, "as_of": TODAY.isoformat(),
       "renewals": {"rows": ren, "before_19_jan": b("before_19_jan"), "before_19_mar": b("before_19_mar"), "no_date": b("no_date"), "active_express": len(ren),
                    "lost_pct_express": round(100 * (exp.statut == "échu non renouvelé").mean(), 1), "lost_pct_tacit": round(100 * (tac.statut == "résilié").mean(), 1)},
       "lost": {"rows": lost, "n": len(lost), "eur": round(sum(x["fee"] for x in lost))},
       "prospects": {"rows": pros, "n": len(pros), "n4": int((g.visits >= 4).sum()), "visits": int(g.visits.sum()), "since": "2025-12-01", "region": "Île-de-France"},
       "kit": kit}
json.dump(out, open(OUT / "growth.json", "w"), ensure_ascii=False)
print({k: (v if k == "kit" else {kk: vv for kk, vv in v.items() if kk != "rows"}) if isinstance(v, dict) else v for k, v in out.items() if k != "kit"}, kit["total"], kit["returns_year_pilot"])
