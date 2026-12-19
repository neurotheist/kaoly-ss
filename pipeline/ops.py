"""
Brévane 2.0 — Step 4: data for dispatch and the heatwave campaign.
Usage: python3 pipeline/ops.py <data-room>/data      (run after merge.py)
Outputs:
  data/dispatch.json : technicians (branch, skill) + their real attendance (planning_techniciens.csv) for the planning week
  data/heat.json     : what summer does to Brévane, from its own history:
                       breakdown requests per day per branch (for joining with real temperatures),
                       monthly breakdowns, missed calls, and request->visit delay.
Nothing is invented: every number comes from the data room.
"""
import json, sys
from pathlib import Path
import pandas as pd

D = Path(sys.argv[1])
ROOT = Path(__file__).resolve().parent.parent / "data"

# ---------------------------------------------------------------- dispatch
sched = json.load(open(ROOT / "schedule.json"))
days = sorted({j["date"] for j in sched})
plan = pd.read_csv(D / "rh/planning_techniciens.csv")
plan = plan[plan.date.isin(days)]
st = json.load(open(ROOT / "staff.json"))
techs = []
for s in st:
    if not s["active"]:
        continue
    r = s["role"].lower()
    if "technicien frigoriste" in r:
        skill = "froid"
    elif "technicien cuisine" in r:
        skill = "cuisine"
    else:
        continue
    att = plan[plan.matricule == s["id"]].set_index("date")
    status = {d: (att.statut.get(d) if d in att.index else "travail") for d in days}
    oncall = {d: bool(att.astreinte.get(d) == "oui") if d in att.index else False for d in days}
    techs.append({"id": s["id"], "name": f'{s["first"]} {s["last"]}', "branch": s["branch"], "skill": skill,
                  "status": status, "oncall": oncall})
json.dump({"days": days, "slots": ["08:00-10:00", "10:00-12:00", "13:30-15:30", "15:30-17:30"], "techs": techs,
           "source": "rh/salaries.csv + rh/planning_techniciens.csv + interventions_planifiees.csv"},
          open(ROOT / "dispatch.json", "w"), ensure_ascii=False, allow_nan=False)
print("dispatch:", len(techs), "technicians,", days[0], "→", days[-1])

# ---------------------------------------------------------------- heat
idf = pd.read_csv(D / "interventions/interventions_idf.csv")
idf = idf[idf.type == "depannage"].copy()
idf["day"] = pd.to_datetime(idf.date_demande).dt.strftime("%Y-%m-%d")
idf["delay_h"] = (pd.to_datetime(idf.debut_intervention, errors="coerce") - pd.to_datetime(idf.date_demande)).dt.total_seconds() / 3600
ly = pd.read_csv(D / "interventions/interventions_lyon.csv", sep=";", encoding="utf-8-sig")
ly = ly[ly.Type == "DEP"].copy()
ly["day"] = pd.to_datetime(ly["Date demande"], format="%d/%m/%Y %H:%M", errors="coerce").dt.strftime("%Y-%m-%d")

daily = {"Paris": idf.groupby("day").size().to_dict(), "Lyon": ly.dropna(subset=["day"]).groupby("day").size().to_dict()}

calls = pd.read_csv(D / "telephonie/appels_aircall.csv")
calls["m"] = calls.date_heure.str[:7]
calls["missed"] = calls.decroche == "non"
cm = calls.groupby("m").agg(calls=("missed", "size"), missed=("missed", "mean"))

idf["m"] = idf.day.str[:7]
ly["m"] = ly.day.str[:7]
months = sorted(set(cm.index))
monthly = []
for m in months:
    p = idf[idf.m == m]
    monthly.append({"month": m, "breakdowns_paris": int(len(p)), "breakdowns_lyon": int((ly.m == m).sum()),
                    "calls": int(cm.loc[m, "calls"]), "missed_pct": round(float(cm.loc[m, "missed"]) * 100, 1),
                    "delay_h_paris": round(float(p.delay_h.median()), 1) if len(p) else None})

summer = [x for x in monthly if x["month"][5:] in ("07", "08")]
rest = [x for x in monthly if x["month"][5:] not in ("06", "07", "08", "09")]
avg = lambda rows, k: sum(r[k] for r in rows) / len(rows)
evidence = {
    "breakdowns_uplift": round((avg(summer, "breakdowns_paris") + avg(summer, "breakdowns_lyon")) / (avg(rest, "breakdowns_paris") + avg(rest, "breakdowns_lyon")), 2),
    "calls_uplift": round(avg(summer, "calls") / avg(rest, "calls"), 2),
    "missed_summer": round(avg(summer, "missed_pct"), 1), "missed_rest": round(avg(rest, "missed_pct"), 1),
    "delay_summer": round(avg(summer, "delay_h_paris"), 1), "delay_rest": round(avg(rest, "delay_h_paris"), 1),
    "basis": "juillet-août 2025 et 2026 contre oct.–mai, interventions_idf.csv + interventions_lyon.csv + appels_aircall.csv",
}
json.dump({"daily": daily, "monthly": monthly, "evidence": evidence}, open(ROOT / "heat.json", "w"), ensure_ascii=False, allow_nan=False)
print("heat:", evidence)

# ---------------------------------------------------------------- "avant la canicule" campaign targets
# same risk score as forecast.py; targets = clients with at least one high-risk COLD machine
machines = pd.DataFrame(json.load(open(ROOT / "machines.json")))
contracts = pd.DataFrame(json.load(open(ROOT / "contracts.json")))
clients = {c["id"]: c for c in json.load(open(ROOT / "clients.json"))}
COLD = machines.type.str.contains("froid|réfrig|Vitrine|glaçons|Saladette|condensation|Cellule|Armoire", case=False, regex=True)
age = (pd.Timestamp("2026-12-01") - pd.to_datetime(machines.installed, errors="coerce")).dt.days / 365.25
machines["risk"] = ((age > 10) * 0.25 + ((age > 6) & (age <= 10)) * 0.12 + (machines.refrigerant == "R404A") * 0.2
                    + (machines.breakdowns >= 4) * 0.25 + ((machines.breakdowns >= 2) & (machines.breakdowns < 4)) * 0.12
                    + (machines.returns >= 2) * 0.1 + machines.contract_id.isna() * 0.05).clip(0, 1).round(2)
hot = machines[COLD & (machines.risk >= 0.6)]
tier_of = contracts[contracts.status == "actif"].drop_duplicates("client_id").set_index("client_id").tier.to_dict()
targets = []
for cid, g in hot.groupby("client_id"):
    n_all = int((machines.client_id == cid).sum())
    tier = tier_of.get(cid)
    if tier is None:
        offer, value = "Contrat Confort", 890 + 110 * n_all
    elif tier == "Essentiel":
        offer, value = "Passage Essentiel → Confort", (890 + 110 * n_all) - (480 + 60 * n_all)
    else:
        offer, value = f"Visite préventive incluse ({tier})", 0
    c = clients.get(cid, {})
    targets.append({"client_id": cid, "client": c.get("name"), "branch": g.branch.iloc[0], "tier": tier, "hot_machines": int(len(g)),
                    "machines": n_all, "r404a": int((g.refrigerant == "R404A").sum()), "max_risk": float(g.risk.max()),
                    "worst": f'{g.sort_values("risk").iloc[-1].type}, {g.sort_values("risk").iloc[-1].brand}', "offer": offer, "value": float(value)})
targets.sort(key=lambda t: (-t["max_risk"], -t["hot_machines"], -t["value"]))
# free technician slots in the real planning week = capacity for preventive visits without hiring
d = json.load(open(ROOT / "dispatch.json"))
busy = {(j["tech_id"], j["date"], j["slot"]) for j in sched}
free = {"Paris": 0, "Lyon": 0}
for t in d["techs"]:
    if t["skill"] != "froid":
        continue
    for day in d["days"]:
        if t["status"].get(day, "travail") == "travail":
            free[t["branch"]] += sum((t["id"], day, s) not in busy for s in d["slots"])
camp = {"targets": targets, "free_slots_week": free, "hot_cold_machines": int(len(hot)),
        "by_branch": {b: {"clients": sum(1 for t in targets if t["branch"] == b), "machines": int((hot.branch == b).sum()),
                          "value": round(sum(t["value"] for t in targets if t["branch"] == b))} for b in ("Paris", "Lyon")}}
h = json.load(open(ROOT / "heat.json"))
h["campaign"] = camp
json.dump(h, open(ROOT / "heat.json", "w"), ensure_ascii=False, allow_nan=False)
print("campaign:", camp["by_branch"], camp["free_slots_week"], targets[0])
