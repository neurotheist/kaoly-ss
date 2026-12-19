"""
Brévane 2.0 — Step 2: fleet risk forecast + revenue opportunities (deterministic scoring on the merged record).
Usage: python3 pipeline/forecast.py <data-room>/data      (run after merge.py)
Output: data/forecast.json  — the live app adds the weather signal (Open-Meteo) on top.

Opportunity types (prices from conditions_contrats_2026 and historic quote medians in commerce/devis.csv):
  - new_contract       : out-of-contract client with repeated breakdowns  -> Confort (€890 + €110 / machine)
  - contract_upgrade   : Essentiel client with repeated breakdowns        -> Confort (price difference)
  - replacement_quote  : old R404A cold machine with repeated breakdowns  -> replacement (median accepted quote by type)
  - win_back           : express-renewal contract that lapsed unrenewed   -> renewal at last annual fee
"""
import json, sys
from pathlib import Path
import pandas as pd

D = Path(sys.argv[1])
ROOT = Path(__file__).resolve().parent.parent / "data"
machines = pd.DataFrame(json.load(open(ROOT / "machines.json")))
contracts = pd.DataFrame(json.load(open(ROOT / "contracts.json")))
clients = {c["id"]: c for c in json.load(open(ROOT / "clients.json"))}

devis = pd.read_csv(D / "commerce/devis.csv")
repl_price = devis[devis.objet.str.startswith("Remplacement")].groupby("objet").montant_ht.median().to_dict()
default_repl = float(devis[devis.objet == "Remplacement équipement"].montant_ht.median())
accept_rate = float((devis.statut == "accepte").mean())


def repl_value(t):
    for k, v in repl_price.items():
        if t.lower().split(" /")[0] in k.lower():
            return float(v)
    return default_repl


COLD = machines.type.str.contains("froid|réfrig|Vitrine|glaçons|Saladette|condensation|Cellule|Armoire", case=False, regex=True)
age = (pd.Timestamp("2026-12-01") - pd.to_datetime(machines.installed, errors="coerce")).dt.days / 365.25
machines["age"] = age.round(1)
score = (
    (age > 10) * 0.25 + ((age > 6) & (age <= 10)) * 0.12
    + (machines.refrigerant == "R404A") * 0.2
    + (machines.breakdowns >= 4) * 0.25 + ((machines.breakdowns >= 2) & (machines.breakdowns < 4)) * 0.12
    + (machines.returns >= 2) * 0.1 + machines.contract_id.isna() * 0.05
)
machines["risk"] = score.clip(0, 1).round(2)
machines["cold"] = COLD

active = contracts[contracts.status == "actif"]
tier_of = active.drop_duplicates("client_id").set_index("client_id").tier.to_dict()

opps = []
# per-client contract opportunities
by_client = machines.groupby("client_id").agg(n=("id", "size"), breakdowns=("breakdowns", "sum"), risk=("risk", "max"), branch=("branch", "first"))
for cid, r in by_client.iterrows():
    tier = tier_of.get(cid)
    if tier is None and r.breakdowns >= 4:
        opps.append({"type": "new_contract", "client_id": cid, "branch": r.branch, "value": 890 + 110 * int(r.n), "recurring": True,
                     "why": f"{int(r.breakdowns)} breakdowns in 2 years on {int(r.n)} machines, no contract"})
    elif tier == "Essentiel" and r.breakdowns >= 4:
        opps.append({"type": "contract_upgrade", "client_id": cid, "branch": r.branch, "value": (890 + 110 * int(r.n)) - (480 + 60 * int(r.n)), "recurring": True,
                     "why": f"Essentiel contract, {int(r.breakdowns)} breakdowns: labour is billed every time"})
# machine replacements
rep = machines[machines.cold & (machines.refrigerant == "R404A") & (machines.age > 10) & (machines.breakdowns >= 2)]
for m in rep.itertuples():
    opps.append({"type": "replacement_quote", "client_id": m.client_id, "machine_id": m.id, "branch": m.branch, "value": repl_value(m.type), "recurring": False,
                 "why": f"{m.type}, {m.age:.0f} years, R404A (F-gas phase-out), {m.breakdowns} breakdowns"})
# lapsed contracts
lapsed = contracts[contracts.status.str.contains("non renouvel", na=False)]
for c in lapsed.itertuples():
    opps.append({"type": "win_back", "client_id": c.client_id, "branch": clients.get(c.client_id, {}).get("branches", ["?"])[0], "value": float(c.annual_fee), "recurring": True,
                 "why": f"{c.tier} contract ended {c.end} because no renewal proposal was signed"})

for o in opps:
    c = clients.get(o["client_id"], {})
    o["client"] = c.get("name")
    o["expected"] = round(o["value"] * accept_rate, 0)

df = pd.DataFrame(opps)
summary = {
    "accept_rate": round(accept_rate, 2),
    "by_type": df.groupby("type").agg(count=("value", "size"), value=("value", "sum"), expected=("expected", "sum")).round(0).reset_index().to_dict("records"),
    "total_value": round(df.value.sum()), "total_expected": round(df.expected.sum()),
    "recurring_value": round(df[df.recurring].value.sum()),
    "risk_buckets": {
        "high": int((machines.risk >= 0.6).sum()), "medium": int(((machines.risk >= 0.35) & (machines.risk < 0.6)).sum()), "low": int((machines.risk < 0.35).sum()),
    },
    "r404a_machines": int((machines.refrigerant == "R404A").sum()),
    "cold_machines": int(machines.cold.sum()),
    "high_risk_cold_by_branch": machines[machines.cold & (machines.risk >= 0.6)].groupby("branch").size().to_dict(),
}
top = df.sort_values("expected", ascending=False).head(40).to_dict("records")
hot_machines = machines[machines.cold].sort_values(["risk", "breakdowns", "returns", "age"], ascending=False)  # ties broken by breakdowns, return visits, then age
hot_machines = hot_machines.head(30)[["id", "client_id", "branch", "type", "brand", "age", "refrigerant", "breakdowns", "returns", "risk"]]
hot_machines["client"] = hot_machines.client_id.map(lambda x: clients.get(x, {}).get("name"))
json.dump({"summary": summary, "top": top, "hot_machines": hot_machines.to_dict("records")}, open(ROOT / "forecast.json", "w"), ensure_ascii=False, default=str)
print(json.dumps(summary, indent=2, ensure_ascii=False))
