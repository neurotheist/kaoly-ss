"""
Brévane 2.0 — Step 3: the back-office engine (deterministic, no AI).

Usage:  python3 -I pipeline/backoffice.py <path-to-kaoly-data-room>/data
Output: data/shadow.json   — "mode ombre": the rules engine replayed on every Paris intervention invoice
        data/actions.json  — the administration action queue (each item keeps its source lines)
        data/losses.json   — the loss waterfall for the Direction screen (each bar keeps its source ids)

Every euro here comes from the 2026 rate card + 2026 contract terms + the parts catalogue,
read from rules/rates_2026.json (one config file, so last year's grid can be replayed).
"""
import json, sys
from pathlib import Path
import pandas as pd

D = Path(sys.argv[1])
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data"
R = json.loads((ROOT / "rules/rates_2026.json").read_text())
TODAY = pd.Timestamp(R["today"])


def num(s):
    return pd.to_numeric(s.astype(str).str.replace(r"\s", "", regex=True).str.replace(",", "."), errors="coerce")


def date(s):
    return pd.to_datetime(s, dayfirst=True, format="mixed", errors="coerce")


def hours(minutes):
    m = pd.to_numeric(minutes, errors="coerce").fillna(60)
    return ((m / 30).apply(lambda x: -(-x // 1)) / 2).clip(lower=1)


cat = pd.read_csv(D / "stock/catalogue_pieces.csv")
price = dict(zip(cat.ref, cat.prix_vente_ht))
cost = dict(zip(cat.ref, cat.prix_achat_ht))
family = dict(zip(cat.ref, cat.famille))
brand_of = dict(zip(cat.ref, cat.marque))
used = pd.read_csv(D / "interventions/pieces_utilisees.csv")
used["value"] = used.ref_piece.map(price).fillna(0) * used.quantite
parts_value = used.groupby("intervention_id").value.sum()

ct = pd.read_csv(D / "contrats/contrats_maintenance.csv")
tier_of = dict(zip(ct.contrat_id, ct.formule))


def grid(branch, kind, tier, h, parts, saturday=False):
    """The four questions of the decision tree, as code. Returns (amount, travel, labour, parts)."""
    r = R["branches"][branch]
    tier = tier if isinstance(tier, str) else None
    cover = R["contracts"].get(tier, {"travel": False, "labour": False, "parts": False}) if tier else {"travel": False, "labour": False, "parts": False}
    if kind == "leak_check":
        return (0 if tier else r["leak"]), 0, 0, 0
    if kind in ("preventive", "quote_visit", "installation"):
        return 0, 0, 0, 0
    if kind == "absent":
        return (0 if tier else r["travel"]), (0 if tier else r["travel"]), 0, 0
    travel = 0 if (kind == "return" or cover["travel"]) else r["travel"]
    labour_rate = r["hour"] * (1 + R["saturday_uplift"] if saturday else 1)
    if kind == "return":
        labour = 0 if tier else h * labour_rate
    else:
        labour = 0 if cover["labour"] else h * labour_rate
    p = 0 if cover["parts"] else parts
    return round(travel + labour + p, 2), travel, round(labour, 2), round(p, 2)


# =============================================================== PARIS visits
vi = pd.read_csv(D / "interventions/interventions_idf.csv")
vi["start"] = pd.to_datetime(vi.debut_intervention, errors="coerce")
vi["asked"] = pd.to_datetime(vi.date_demande, errors="coerce")
vi["kind"] = vi.type.map({"depannage": "breakdown", "revisite": "return", "controle_etancheite": "leak_check",
                          "preventive": "preventive", "installation": "installation", "visite_devis": "quote_visit"})
vi.loc[vi.statut == "client_absent", "kind"] = "absent"
vi["tier"] = vi.contrat_id.map(tier_of)
vi["h"] = hours(vi.duree_sur_site_min)
vi["parts"] = vi.intervention_id.map(parts_value).fillna(0)
vi["sat"] = vi.start.dt.dayofweek == 5
g = vi.apply(lambda x: grid("Paris", x.kind, x.tier, x.h, x.parts), axis=1, result_type="expand")
vi[["expected", "e_travel", "e_labour", "e_parts"]] = g
vi["expected_sat"] = vi.apply(lambda x: grid("Paris", x.kind, x.tier, x.h, x.parts, True)[0], axis=1)

fi = pd.read_csv(D / "finance/factures_idf_sage.csv")
inv = fi[fi.nature == "intervention"].groupby("intervention_id").agg(actual=("montant_ht", "sum"), invoice=("numero", "first"), invoiced_on=("date_facture", "first"))
pv = vi.join(inv, on="intervention_id")

# ---------------------------------------------------------- SHADOW MODE (Paris invoices)
sh = pv[pv.actual.notna()].copy()
tol = R["shadow_tolerance"]
sh["gap"] = (sh.actual - sh.expected).round(2)
sh["ok"] = (sh.gap.abs() <= (tol * sh.actual).clip(lower=1))
sh["ok_sat"] = sh.ok | (sh.sat & ((sh.actual - sh.expected_sat).abs() <= (tol * sh.actual).clip(lower=1)))


def why(x):
    if x.ok:
        return "agrees"
    if x.sat and abs(x.actual - x.expected_sat) <= max(1, tol * x.actual):
        return "Saturday +50% surcharge applied"
    if x.tier in ("Confort", "Premium") and x.actual > x.expected:
        return "Contract client billed for covered work"
    if x.kind == "return" and x.actual > x.expected:
        return "Return visit: travel re-billed"
    if x.e_parts > 0 and abs(x.gap + x.e_parts) <= max(1, tol * x.actual):
        return "Missing line (labour or part)"
    if x.actual < x.expected:
        return "Billed below the rate card (discount or forgotten line)"
    return "Billed above the rate card"


sh["why"] = sh.apply(why, axis=1)
cases = sh.groupby("why").agg(n=("gap", "size"), gap_eur=("gap", "sum")).sort_values("n", ascending=False)
examples = {k: grp.head(3)[["intervention_id", "invoice", "kind", "tier", "h", "parts", "expected", "actual", "gap"]]
            .fillna("").to_dict("records") for k, grp in sh[~sh.ok].groupby("why")}
shadow = {
    "invoices_replayed": int(len(sh)),
    "tolerance": tol,
    "agreement_rate": round(float(sh.ok.mean()), 4),
    "agreement_rate_with_saturday": round(float(sh.ok_sat.mean()), 4),
    "agree": int(sh.ok.sum()),
    "disagree": int((~sh.ok).sum()),
    "cases": [{"why": k, "n": int(v.n), "gap_eur": round(float(v.gap_eur), 2), "examples": examples.get(k, [])} for k, v in cases.iterrows()],
    "method": "For each Paris intervention invoice, the rules engine recomputes travel + labour (half-hour started, 1 h min) + catalogue parts "
              "under the visit's contract, and compares with the real invoice (tolerance ±10%).",
}

# =============================================================== LYON visits
vl = pd.read_csv(D / "interventions/interventions_lyon.csv", sep=";", encoding="utf-8-sig")
vl["start"] = date(vl["Date interv"])
vl["asked"] = date(vl["Date demande"])


def lmin(x):
    try:
        h, m = str(x).lower().split("h")
        return int(h) * 60 + int(m or 0)
    except Exception:
        return None


vl["min"] = vl["Durée"].map(lmin)
vl["kind"] = vl.Type.map({"DEP": "breakdown", "RETOUR": "return", "CTRL FLUIDE": "leak_check", "PREV": "preventive",
                          "INSTAL": "installation", "VISITE": "quote_visit"})
vl.loc[vl.Etat == "CLIENT ABSENT", "kind"] = "absent"
# Lyon visits carry no contract id: judged by client code (approximate, declared as such)
active_ly = ct[ct.contrat_id.str.startswith("CT-LY")].copy()
active_ly["d0"] = pd.to_datetime(active_ly.date_debut)
active_ly["d1"] = pd.to_datetime(active_ly.date_fin).fillna(pd.Timestamp("2100-01-01"))


def ly_tier(code, d):
    c = active_ly[(active_ly.client_ref == code) & (active_ly.d0 <= d) & (active_ly.d1 >= d)]
    return c.formule.iloc[0] if len(c) else None


by_client = {k: g for k, g in active_ly.groupby("client_ref")}


def ly_tier_fast(code, d):
    c = by_client.get(code)
    if c is None or pd.isna(d):
        return None
    c = c[(c.d0 <= d) & (c.d1 >= d)]
    return c.formule.iloc[0] if len(c) else None


vl["tier"] = [ly_tier_fast(c, d) for c, d in zip(vl["Code client"], vl.start)]
vl["h"] = hours(vl["min"])
vl["parts"] = vl["N° bon"].map(parts_value).fillna(0)
vl["expected"] = vl.apply(lambda x: grid("Lyon", x.kind, x.tier, x.h, x.parts)[0], axis=1)
fl = pd.read_csv(D / "finance/factures_lyon_ebp.csv", sep=";", encoding="utf-8-sig")
fl["ht"] = num(fl["Total HT"])
lyon_inv = set(fl[fl.Nature == "INTERVENTION"]["Réf. bon"].dropna())

# =============================================================== ACTION QUEUE
actions = {}


def age_days(d):
    return (TODAY - d).dt.days


# 1. invoices to issue: completed billable visits never invoiced
p_un = pv[(pv.statut != "annulee") & pv.actual.isna() & (pv.expected > 0)].copy()
p_un["branch"], p_un["id"], p_un["client"] = "Paris", p_un.intervention_id, p_un.client_ref
l_un = vl[(vl.Etat != "ANNULEE") & ~vl["N° bon"].isin(lyon_inv) & (vl.expected > 0)].copy()
l_un["branch"], l_un["id"], l_un["client"] = "Lyon", l_un["N° bon"], l_un["Code client"]
un = pd.concat([p_un, l_un], ignore_index=True)
un["age"] = age_days(un.start)
un["within_6w"] = un.age <= 7 * R["late_billing_weeks"]
un = un.sort_values(["within_6w", "expected"], ascending=[False, False])
def inv_item(x):
    return {"id": x.id, "branch": x.branch, "client": x.client, "date": str(x.start.date()) if pd.notna(x.start) else None,
            "kind": x.kind, "tier": x.tier if isinstance(x.tier, str) else "Hors contrat", "hours": float(x.h), "parts_eur": round(float(x.parts), 2),
            "amount": float(x.expected), "within_6w": bool(x.within_6w), "age_days": int(x.age) if pd.notna(x.age) else None}


actions["invoices"] = {
    "label": "Invoices to issue",
    "count": int(len(un)),
    "total_eur": round(float(un.expected.sum()), 2),
    "still_billable_count": int(un.within_6w.sum()),
    "still_billable_eur": round(float(un[un.within_6w].expected.sum()), 2),
    "by_branch": {b: {"count": int(len(g)), "eur": round(float(g.expected.sum()), 2)} for b, g in un.groupby("branch")},
    "note": "In Lyon the contract is matched by client code (approximate). Over 6 weeks = blocked by Brévane's closing rule: management can lift it.",
    "items": [inv_item(x) for x in un.head(120).itertuples()],
    "lost_items": [inv_item(x) for x in un[~un.within_6w].sort_values("expected", ascending=False).head(25).itertuples()],
}

# 2. reminders: overdue unpaid invoices, biggest recoverable first
fi["due"] = pd.to_datetime(fi.date_echeance, errors="coerce")
fl["due"] = date(fl["Echeance"]) if "Echeance" in fl else date(fl["Echéance"])
fl["paid"] = fl["Réglée le"]
pa = fi[fi.date_reglement.isna() & (fi.due < TODAY)].assign(branch="Paris", id=fi.numero, client=fi.client_ref, amount=fi.montant_ttc, reminders=fi.nb_relances.fillna(0))
la = fl[fl.paid.isna() & (fl.due < TODAY)].assign(branch="Lyon", id=fl["N° pièce"], client=fl["Code client"], amount=num(fl["Total TTC"]), reminders=pd.to_numeric(fl["Relances"], errors="coerce").fillna(0))
od = pd.concat([pa, la], ignore_index=True)
od["days_late"] = age_days(od.due)
od = od.sort_values("amount", ascending=False)
actions["reminders"] = {
    "label": "Reminders",
    "count": int(len(od)),
    "total_eur": round(float(od.amount.sum()), 2),
    "never_reminded": int((od.reminders == 0).sum()),
    "never_reminded_eur": round(float(od[od.reminders == 0].amount.sum()), 2),
    "over_60d_eur": round(float(od[od.days_late > 60].amount.sum()), 2),
    "items": [{"id": x.id, "branch": x.branch, "client": x.client, "amount": round(float(x.amount), 2), "days_late": int(x.days_late),
               "reminders": int(x.reminders)} for x in od.head(120).itertuples()],
}

# 3. warranty claims: non-consumable parts fitted on machines still under manufacturer warranty, never claimed
eq = pd.read_csv(D / "parc/parc_equipements.csv")
eq["installed"] = pd.to_datetime(eq.date_mise_en_service, errors="coerce")
visit_dates = pd.concat([vi[["intervention_id", "equipement_id", "start"]],
                         vl.rename(columns={"N° bon": "intervention_id"})[["intervention_id", "start"]]], ignore_index=True)
w = used.merge(visit_dates, on="intervention_id", how="left")
# Lyon visits have free-text machines: use the merge pipeline's links
links = OUT / "lyon_links.json"
if links.exists():
    lk = json.loads(links.read_text())
    w["equipement_id"] = w.equipement_id.fillna(w.intervention_id.map(lk))
w = w.merge(eq[["equipement_id", "marque", "installed"]], on="equipement_id", how="left")
w["months"] = w.marque.map(R["warranty_months"])
w["family"] = w.ref_piece.map(family)
w["under_warranty"] = (w.start <= w.installed + pd.to_timedelta(w.months * 30.44, unit="D")) & ~w.family.isin(R["consumable_families"])
claimed = pd.read_csv(D / "stock/garanties_constructeur.csv")
done_claims = set(zip(claimed.intervention_id, claimed.ref_piece))
w["claimed"] = [(a, b) in done_claims for a, b in zip(w.intervention_id, w.ref_piece)]
w["claim"] = (w.ref_piece.map(cost).fillna(0) * w.quantite + R["warranty_flat"]).round(2)
w["age"] = age_days(w.start)
miss = w[w.under_warranty & ~w.claimed].sort_values("start", ascending=False)
miss["in_time"] = miss.age <= R["warranty_claim_days"]
actions["warranties"] = {
    "label": "Warranties",
    "count": int(len(miss)),
    "total_eur": round(float(miss.claim.sum()), 2),
    "claimable_now": int(miss.in_time.sum()),
    "claimable_now_eur": round(float(miss[miss.in_time].claim.sum()), 2),
    "lost_eur": round(float(miss[~miss.in_time].claim.sum()), 2),
    "existing_claims": {k: int(v) for k, v in claimed.statut.value_counts().items()},
    "items": [{"id": f"{x.intervention_id}/{x.ref_piece}", "visit": x.intervention_id, "machine": x.equipement_id, "brand": x.marque,
               "part": x.ref_piece, "date": str(x.start.date()) if pd.notna(x.start) else None, "amount": float(x.claim),
               "in_time": bool(x.in_time)} for x in miss.head(120).itertuples()],
    "lost_items": [{"id": f"{x.intervention_id}/{x.ref_piece}", "visit": x.intervention_id, "machine": x.equipement_id, "brand": x.marque,
                    "part": x.ref_piece, "date": str(x.start.date()) if pd.notna(x.start) else None, "amount": float(x.claim),
                    "in_time": False} for x in miss[~miss.in_time].sort_values("claim", ascending=False).head(25).itertuples()],
}

# 4. contracts: express renewals due + lapsed contracts to win back
ct["end"] = pd.to_datetime(ct.date_fin, errors="coerce")
due = ct[(ct.reconduction == "expresse") & (ct.statut == "actif") & ct.end.between(TODAY, TODAY + pd.Timedelta(days=90))]
lapsed = ct[ct.statut.str.contains("non renouvel", na=False)]
cc = pd.concat([due.assign(action="Renewal proposal"), lapsed.assign(action="Win back (lapsed contract)")])
actions["contracts"] = {
    "label": "Contracts",
    "count": int(len(cc)),
    "total_eur": round(float(cc.prix_annuel_ht.sum()), 2),
    "renewals_due": int(len(due)), "lapsed": int(len(lapsed)), "lapsed_eur": round(float(lapsed.prix_annuel_ht.sum()), 2),
    "items": [{"id": x.contrat_id, "client": x.client_ref, "tier": x.formule, "amount": float(x.prix_annuel_ht),
               "end": str(x.end.date()) if pd.notna(x.end) else None, "action": x.action} for x in cc.sort_values("prix_annuel_ht", ascending=False).head(120).itertuples()],
}

# 5. leak checks overdue (QHSE memo: >5 t CO2e every 12 months, >50 t every 6 months)
eq["t"] = num(eq.charge_kg) * eq.fluide.map(R["gwp"]).fillna(0) / 1000
eq["every"] = pd.cut(eq.t, [-1, 5, 50, 1e9], labels=[0, 12, 6]).astype(float)
eq["last"] = pd.to_datetime(eq.dernier_controle_etancheite, errors="coerce")
eq["due"] = eq.last + pd.to_timedelta(eq.every * 30.44, unit="D")
lc = eq[(eq.every > 0) & (eq.last.isna() | (eq.due < TODAY))].copy()
lc["branch"] = lc.agence.map({"Gennevilliers": "Paris", "Vénissieux": "Lyon"}).fillna("Paris")
lc["sale"] = lc.contrat_id.isna()
lc["amount"] = [R["branches"][b]["leak"] if s else 0 for b, s in zip(lc.branch, lc.sale)]
actions["leak_checks"] = {
    "label": "Leak checks",
    "count": int(len(lc)),
    "total_eur": round(float(lc.amount.sum()), 2),
    "sales": int(lc.sale.sum()), "obligations": int((~lc.sale).sum()),
    "lyon_without_charge": int(((eq.agence == "Vénissieux") & num(eq.charge_kg).isna()).sum()),
    "items": [{"id": x.equipement_id, "client": x.client_ref, "branch": x.branch, "fluid": x.fluide, "t_co2e": round(float(x.t), 1),
               "last": str(x.last.date()) if pd.notna(x.last) else None, "amount": float(x.amount),
               "action": "Sale (no contract)" if x.sale else "Contract obligation"} for x in lc.sort_values("amount", ascending=False).head(120).itertuples()],
}

# 6. client duplicates found by the merge (to confirm by a human)
cl = json.loads((OUT / "clients.json").read_text())
dups = [{"id": c["id"], "name": c["name"], "branches": c["branches"], "source_ids": c["source_ids"], "match": c["match"], "amount": 0}
        for c in cl if len(c["source_ids"]) > 1]
dups.sort(key=lambda d: -len(d["branches"]))
actions["duplicates"] = {"label": "Duplicate clients", "count": len(dups), "total_eur": 0,
                         "cross_branch": sum(len(d["branches"]) > 1 for d in dups), "items": dups[:120]}

# 7. quotes nobody followed up (commerce/devis.csv): sent and never answered, or written and never sent
dv = pd.read_csv(D / "commerce/devis.csv")
dv["sent"] = pd.to_datetime(dv.date_envoi, errors="coerce")
dv["asked"] = pd.to_datetime(dv.date_demande, errors="coerce")
dv["send_days"] = (dv.sent - dv.asked).dt.days
dv["branch"] = dv.agence.map({"Gennevilliers": "Paris", "Vénissieux": "Lyon"}).fillna("Paris")
decided = dv[dv.statut.isin(["accepte", "refuse"])]
acc_rate = float((decided.statut == "accepte").mean())
fast = decided[decided.send_days <= 2]; slow = decided[decided.send_days > 2]
open_q = dv[dv.statut.isin(["sans_reponse", "a_envoyer", "en_attente"])].copy()
open_q["age"] = (TODAY - open_q.sent.fillna(open_q.asked)).dt.days
open_q["action"] = open_q.statut.map({"a_envoyer": "Send (never sent)", "sans_reponse": "Follow up (no answer)", "en_attente": "Follow up (pending)"})
# recoverable first: never sent, then the most recent unanswered (older than 1 year is treated as lost)
recent = open_q[open_q.age <= 365]
order = pd.concat([recent[recent.statut == "a_envoyer"].sort_values("montant_ht", ascending=False),
                   recent[recent.statut != "a_envoyer"].sort_values(["age", "montant_ht"], ascending=[True, False])])
actions["quotes"] = {
    "label": "Quotes with no follow-up",
    "count": int(len(open_q)), "total_eur": round(float(open_q.montant_ht.sum()), 2),
    "recent_count": int(len(recent)), "recent_eur": round(float(recent.montant_ht.sum()), 2),
    "expected_eur": round(float(recent.montant_ht.sum()) * acc_rate, 2), "accept_rate": round(acc_rate, 3),
    "accept_fast": round(float((fast.statut == "accepte").mean()), 3), "accept_slow": round(float((slow.statut == "accepte").mean()), 3),
    "median_send_days": float(dv.send_days.median()),
    "never_sent": int((open_q.statut == "a_envoyer").sum()), "never_sent_eur": round(float(open_q[open_q.statut == "a_envoyer"].montant_ht.sum()), 2),
    "items": [{"id": x.devis_id, "client": x.client_ref, "branch": x.branch, "object": x.objet, "amount": round(float(x.montant_ht), 2),
               "sent": str(x.sent.date()) if pd.notna(x.sent) else None, "asked": str(x.asked.date()), "age_days": int(x.age), "status": x.statut,
               "action": x.action, "origin": x.origine} for x in order.head(150).itertuples()],
}

# 8. missed calls never called back (telephonie/appels_aircall.csv)
ca = pd.read_csv(D / "telephonie/appels_aircall.csv")
ca["t"] = pd.to_datetime(ca.date_heure)
ca = ca[ca.file.isin(["SAV IDF", "SAV Lyon", "Standard"])]
phone_client = {}
for c in json.loads((OUT / "clients.json").read_text()):
    if c.get("phone"):
        phone_client[c["phone"]] = c["source_ids"][0]
ca["digits"] = ca.numero_appelant.str.replace(r"\D", "", regex=True)
ca["who"] = ca.client_ref.fillna(ca.digits.map(phone_client)).fillna("tel:" + ca.digits)
answered = ca[ca.decroche == "oui"].groupby("who").t.apply(list).to_dict()
req_idf = pd.read_csv(D / "interventions/interventions_idf.csv", usecols=["client_ref", "date_demande"])
req_ly = pd.read_csv(D / "interventions/interventions_lyon.csv", sep=";", encoding="utf-8-sig", usecols=["Code client", "Date demande"])
reqs = {}
for cid, d in zip(req_idf.client_ref, pd.to_datetime(req_idf.date_demande)):
    reqs.setdefault(cid, []).append(d)
for cid, d in zip(req_ly["Code client"], pd.to_datetime(req_ly["Date demande"], format="%d/%m/%Y %H:%M", errors="coerce")):
    reqs.setdefault(cid, []).append(d)
missed = ca[ca.decroche == "non"].copy()
def followed(row):
    lim = row.t + pd.Timedelta(hours=48)
    return any(row.t < x <= lim for x in answered.get(row.who, [])) or any(pd.notna(x) and row.t < x <= lim for x in reqs.get(row.who, []))
missed["followed"] = [followed(r) for r in missed.itertuples()]
lost = missed[~missed.followed]
last_month = lost[lost.t >= lost.t.max() - pd.Timedelta(days=30)]
g = last_month.sort_values("t").groupby("who").agg(n=("t", "size"), last=("t", "max"), wait=("attente_s", "max"), queue=("file", "last"),
                                                       motif=("motif", lambda m: next((x for x in m[::-1] if isinstance(x, str)), None)), number=("numero_appelant", "last"))
g["prio"] = (g.motif == "nouvelle_panne").astype(int)
g = g.sort_values(["prio", "n", "last"], ascending=False).reset_index()
MOTIF = {"nouvelle_panne": "new breakdown", "suivi_intervention": "job follow-up", "facture": "invoice", "devis": "quote", "question": "question", "autre": "other"}
actions["callbacks"] = {
    "label": "Calls to return",
    "count": int(len(g)), "total_eur": 0,
    "missed_total": int(len(missed)), "never_followed": int(len(lost)), "never_followed_pct": round(len(lost) / len(missed) * 100, 1),
    "window": f"{last_month.t.min().date()} → {last_month.t.max().date()}",
    "items": [{"id": f"CB-{i + 1:04d}", "client": (x.who if not str(x.who).startswith("tel:") else None), "caller": "known client" if not str(x.who).startswith("tel:") else "unknown number",
               "calls": int(x.n), "last": str(x.last)[:16], "wait_s": int(x.wait), "queue": x.queue, "reason": MOTIF.get(x.motif, "not given"),
               "phone_masked": str(x.number)[:5] + " •• •• " + str(x.number)[-2:], "amount": 0} for i, x in enumerate(g.head(150).itertuples())],
}

# 9. contract profitability (Paris: visits carry the contract id, durations and parts)
# fully loaded hour: 2026 personnel + external charges (comptes_simplifies_2024-2026.md: 7,410 k€ + 1,420 k€)
# spread over the technicians' worked hours (62 field technicians x 1,607 h). Direct salary alone is shown for reference.
sal = pd.read_csv(D / "rh/salaries.csv")
band = sal[sal.poste.str.contains("Technicien")].cout_annuel_charge_tranche.str.extract(r"(\d+)-(\d+)").astype(float).mean(axis=1) * 1000
N_TECH = int(sal.poste.str.contains("Technicien frigoriste|Technicien cuisine").sum())
HOUR_DIRECT = round(float(band.mean()) / 1607, 2)
HOUR_COST = round((7_410_000 + 1_420_000) / (N_TECH * 1607), 2)
used["cost"] = used.ref_piece.map(cost).fillna(0) * used.quantite
parts_cost = used.groupby("intervention_id").cost.sum()
vi["trip_h"] = pd.to_numeric(vi.trajet_min, errors="coerce").fillna(0) / 60
vi["site_h"] = pd.to_numeric(vi.duree_sur_site_min, errors="coerce").fillna(0) / 60
vi["cost_eur"] = (vi.trip_h * 2 + vi.site_h) * HOUR_COST + vi.intervention_id.map(parts_cost).fillna(0)  # trajet aller-retour
YEARS = 2.0
cost_by_ct = vi[vi.contrat_id.notna()].groupby("contrat_id").agg(visits=("intervention_id", "size"), cost=("cost_eur", "sum"),
                                                                   breakdowns=("type", lambda t: int((t == "depannage").sum())))
extra_by_ct = fi[(fi.nature == "intervention") & fi.contrat_id.notna()].groupby("contrat_id").montant_ht.sum()
act = ct[(ct.statut == "actif") & ct.contrat_id.str.startswith("CT-IDF")].copy()
act["start"] = pd.to_datetime(act.date_debut, errors="coerce")
act["years_in"] = ((TODAY - act.start.clip(lower=pd.Timestamp("2024-12-01"))).dt.days / 365.25).clip(lower=0.25, upper=YEARS)
act = act.join(cost_by_ct, on="contrat_id").join(extra_by_ct.rename("extra"), on="contrat_id").fillna({"visits": 0, "cost": 0, "breakdowns": 0, "extra": 0})
act["fee"] = pd.to_numeric(act.prix_annuel_ht, errors="coerce")
act["cost_y"] = act.cost / act.years_in
act["extra_y"] = act.extra / act.years_in
act["margin_y"] = act.fee + act.extra_y - act.cost_y
cat_p = {k: (v["base"], v["per_machine"]) for k, v in R["contracts"].items()}
act["catalog"] = [cat_p[f][0] + cat_p[f][1] * int(n) if f in cat_p else None for f, n in zip(act.formule, act.nb_equipements)]
act["discount"] = (1 - act.fee / act.catalog).round(3)
# repricing at renewal: at least the catalogue price, and enough to cover the measured cost (+15 %)
act["proposed"] = [max(c or 0, round((k - e) * 1.15 / 10) * 10) for c, k, e in zip(act.catalog, act.cost_y, act.extra_y)]
loss = act[act.margin_y < 0].sort_values("margin_y")
act["end"] = pd.to_datetime(act.date_fin, errors="coerce")
actions["profitability"] = {
    "label": "Loss-making contracts",
    "count": int(len(loss)), "total_eur": round(float(-loss.margin_y.sum()), 2),
    "contracts_checked": int(len(act)), "hour_cost": HOUR_COST, "hour_direct": HOUR_DIRECT,
    "by_tier": {t: {"count": int(len(g)), "loss_eur": round(float(-g.margin_y.sum()))} for t, g in loss.groupby("formule")},
    "uplift_eur": round(float((loss.proposed - loss.fee).sum()), 2),
    "avg_margin_rate": round(float(act.margin_y.sum() / (act.fee + act.extra_y).sum()), 3),
    "discounted_below_catalog": int((act.discount > 0.005).sum()),
    "method": f"Paris, active contracts. Cost = (round trip + time on site) × €{HOUR_COST}/h (full cost: staff costs + vehicles and overheads from the 2026 simplified accounts, divided by the hours of the {N_TECH} technicians; salary alone: €{HOUR_DIRECT}/h) + parts at purchase price. Revenue = contract price + extra jobs billed. Annualised.",
    "items": [{"id": x.contrat_id, "client": x.client_ref, "tier": x.formule, "machines": int(x.nb_equipements), "fee": float(x.fee),
               "catalog": float(x.catalog) if x.catalog else None, "visits_y": round(float(x.visits / x.years_in), 1), "cost_y": round(float(x.cost_y)),
               "extra_y": round(float(x.extra_y)), "margin_y": round(float(x.margin_y)), "proposed": float(x.proposed),
               "end": str(x.end.date()) if pd.notna(x.end) else None, "amount": round(float(x.proposed - x.fee), 2)} for x in loss.head(150).itertuples()],
}

# 10. client payment score (Paris Sage + Lyon EBP invoices): how each client really pays
pay_p = fi.assign(client=fi.client_ref, due=pd.to_datetime(fi.date_echeance, errors="coerce"), paid_on=pd.to_datetime(fi.date_reglement, errors="coerce"), amt=fi.montant_ttc)
pay_l = fl.assign(client=fl["Code client"], due=date(fl["Echéance"]), paid_on=date(fl["Réglée le"]), amt=num(fl["Total TTC"]))
pay = pd.concat([pay_p[["client", "due", "paid_on", "amt"]], pay_l[["client", "due", "paid_on", "amt"]]], ignore_index=True)
pay = pay[pay.due.notna()]
pay["late_d"] = (pay.paid_on.fillna(TODAY) - pay.due).dt.days.clip(lower=0)
pay["late"] = pay.late_d > 15
pay["open_late"] = pay.paid_on.isna() & (pay.due < TODAY)
sc = pay.groupby("client").agg(invoices=("amt", "size"), late_rate=("late", "mean"), avg_late=("late_d", "mean"), open_late=("open_late", "sum"), open_eur=("amt", lambda a: float(a[pay.loc[a.index, "open_late"]].sum())))
def grade(r):
    if r.invoices < 3:
        return "?"
    if r.late_rate >= 0.6 or r.avg_late > 45:
        return "D"
    if r.late_rate >= 0.35 or r.avg_late > 25:
        return "C"
    if r.late_rate >= 0.15:
        return "B"
    return "A"
sc["grade"] = sc.apply(grade, axis=1)
CHASE = {"A": 15, "B": 7, "C": 0, "D": -10, "?": 7}  # days after due date for the first reminder (D: before the due date)
score_of = sc.grade.to_dict()
# does the grade predict? grade computed on invoices due before 2026-06-01, checked on later ones
cut = pd.Timestamp("2026-06-01")
before = pay[pay.due < cut].groupby("client").agg(invoices=("amt", "size"), late_rate=("late", "mean"), avg_late=("late_d", "mean"))
before["grade"] = before.apply(grade, axis=1)
after_ = pay[pay.due >= cut].join(before.grade, on="client")
backtest = {g: round(float(x.late.mean()) * 100, 1) for g, x in after_.groupby("grade") if g in "ABCD"}
actions["payers"] = {
    "label": "Payer score",
    "count": int((sc.grade == "D").sum() + (sc.grade == "C").sum()), "total_eur": round(float(sc[sc.grade.isin(["C", "D"])].open_eur.sum()), 2),
    "grades": {g: int((sc.grade == g).sum()) for g in ["A", "B", "C", "D", "?"]},
    "backtest_late_pct": backtest, "chase_days": CHASE,
    "method": "Delay = days between due date and payment (> 15 days = late). A: under 15% of invoices late; B: 15-35%; C: 35-60% or 25 days average delay; D: over 60% or 45 days. Computed on all Paris + Lyon invoices.",
    "items": [{"id": cid, "client": cid, "grade": r.grade, "invoices": int(r.invoices), "late_pct": round(float(r.late_rate) * 100), "avg_late_d": round(float(r.avg_late)),
               "open_late": int(r.open_late), "amount": round(float(r.open_eur), 2), "chase": CHASE[r.grade]} for cid, r in sc[sc.grade.isin(["C", "D"])].sort_values("open_eur", ascending=False).head(150).iterrows()],
}

# business names for the queue (no contact person): source code -> golden client
src_name = {}
for c in cl:
    for sid in c["source_ids"]:
        src_name[sid] = (c["id"], c["name"])
for t in actions.values():
    for it in t["items"]:
        code = it.get("client")
        if isinstance(code, str) and code in src_name:
            it["client_id"], it["client_name"] = src_name[code]

# reminders: never-reminded first (small ones included), then by days late; plus the biggest amounts
never = od[od.reminders == 0].sort_values("days_late", ascending=False)
big = od[od.reminders > 0].head(60)
mix = pd.concat([never.head(140), big]).drop_duplicates("id")
actions["reminders"]["items"] = [{"id": x.id, "branch": x.branch, "client": x.client, "amount": round(float(x.amount), 2), "days_late": int(x.days_late),
                                  "reminders": int(x.reminders), "due": str(x.due.date()) if pd.notna(x.due) else None,
                                  "client_id": src_name.get(x.client, (None, None))[0], "client_name": src_name.get(x.client, (None, None))[1],
                                  "grade": score_of.get(x.client, "?"), "chase": CHASE[score_of.get(x.client, "?")]}
                                 for x in mix.itertuples()]
actions["reminders"]["small_never_reminded"] = int(((od.reminders == 0) & (od.amount < 500)).sum())

# =============================================================== LOSS WATERFALL
under = sh[(~sh.ok) & (sh.gap < 0)]
losses = {
    "as_of": str(TODAY.date()),
    "bars": [
        {"key": "uninvoiced", "label": "Visits never invoiced", "eur": actions["invoices"]["total_eur"], "source": "invoices",
         "detail": actions["invoices"]["by_branch"]},
        {"key": "underbilled", "label": "Billed below the rate card (Paris)", "eur": round(float(-under.gap.sum()), 2), "source": "shadow",
         "detail": {"invoices": int(len(under))}},
        {"key": "warranty", "label": "Warranties never claimed", "eur": actions["warranties"]["total_eur"], "source": "warranties"},
        {"key": "lapsed", "label": "Lapsed contracts not renewed (/yr)", "eur": actions["contracts"]["lapsed_eur"], "source": "contracts"},
        {"key": "leak", "label": "Leak checks to sell", "eur": actions["leak_checks"]["total_eur"], "source": "leak_checks"},
    ],
    "cash_stuck": {"label": "Overdue unpaid, never reminded (cash)", "eur": actions["reminders"]["never_reminded_eur"]},
}
# =============================================================== BOTTLENECKS + TIME BANK
pinv = pv[pv.actual.notna()].copy()
pinv["lag"] = (pd.to_datetime(pinv.invoiced_on) - pinv.start).dt.days
fl_i = fl[fl.Nature == "INTERVENTION"].copy()
fl_i["d"] = date(fl_i["Date"])
lj = vl.merge(fl_i[["Réf. bon", "d"]], left_on="N° bon", right_on="Réf. bon", how="inner")
lj["lag"] = (lj.d - lj.start).dt.days
vl["keyed"] = date(vl["Saisi le"])
p1p = pv[(pv.priorite == "P1") & pv.start.notna()]
p1p_h = ((p1p.start - p1p.asked).dt.total_seconds() / 3600).median()
p1l = vl[(vl.Prio == "P1") & vl.start.notna()]
ret_p = pv[pv.kind == "return"]
losses["bottlenecks"] = [
    {"label": "Visit → invoice delay (median)", "Paris": f"{pinv.lag.median():.0f} d", "Lyon": f"{lj.lag.median():.0f} d", "source": f"{len(pinv)} Paris invoices, {len(lj)} Lyon invoices"},
    {"label": "Visit → slip keyed in (median)", "Paris": "0 d (app)", "Lyon": f"{(vl.keyed - vl.start).dt.days.median():.0f} d", "source": "“Saisi le” column of paper slips"},
    {"label": "P1 request → technician on site (median)", "Paris": f"{p1p_h:.0f} h", "Lyon": "≈ 1 d (date only)", "source": "date_demande → debut_intervention", "promise": "Premium promises 4 h"},
    {"label": "Share of return visits", "Paris": f"{(pv.kind == 'return').mean():.0%}", "Lyon": f"{(vl.kind == 'return').mean():.0%}", "source": "type return visit / RETOUR"},
]
losses["time_bank"] = {
    "lyon_slips": int(vl["N° bon"].nunique()),
    "minutes_per_slip": 5,
    "return_visits_paris": int(len(ret_p)),
    "return_hours_paris": round(float((ret_p.trajet_min.fillna(0) + ret_p.duree_sur_site_min.fillna(0)).sum() / 60), 0),
    "return_visits_lyon": int((vl.kind == "return").sum()),
    "parts_cause_share": round(float((pv[pv.kind != "return"].resultat == "piece_a_commander").sum() / max(1, len(ret_p))), 2),
    "hour_value": R["branches"]["Paris"]["hour"],
}
# =============================================================== VAN KIT REVIEW (kit_vehicule_2019.md, never revised)
sv = pd.read_csv(D / "stock/stock_vehicules.csv")
kit = set(sv.ref)
kinds = pd.concat([vi[["intervention_id", "kind"]], vl.rename(columns={"N° bon": "intervention_id"})[["intervention_id", "kind"]]])
uk = used.merge(kinds, on="intervention_id", how="left")
months = max(1, (TODAY - min(vi.start.min(), vl.start.min())).days / 30.44)
# a part fitted on a RETURN visit is a part that was missing on the first visit
ret = uk[uk.kind == "return"].groupby("ref_piece").agg(returns=("intervention_id", "nunique"), qty=("quantite", "sum"))
use = uk.groupby("ref_piece").agg(uses=("intervention_id", "nunique"))
techs_n = sv.technicien.nunique()
cand = ret.join(use, how="left").sort_values("returns", ascending=False)
cand["in_kit"] = cand.index.isin(kit)
cand["family"] = cand.index.map(family)
cand["label"] = cand.index.map(dict(zip(cat.ref, cat.libelle)))
cand["unit_cost"] = cand.index.map(cost)
add = cand[~cand.in_kit].head(15)
kit_use = use.reindex(sorted(kit)).fillna(0).uses
remove_all = kit_use[kit_use / months < 1]
remove = remove_all.sort_values().head(10)
held = sv.assign(v=sv.ref.map(cost).fillna(0) * sv.quantite)
freed_value = float(held[held.ref.isin(remove_all.index)].v.sum())  # used less than once a month in the whole company
ret_hours_each = float((ret_p.trajet_min.fillna(0) + ret_p.duree_sur_site_min.fillna(0)).mean() / 60) if len(ret_p) else 1.5
losses["van_kit"] = {
    "kit_refs": len(kit), "techs": int(techs_n), "since": "2019", "months_of_data": round(months, 1),
    "return_visits_total": int(uk[uk.kind == "return"].intervention_id.nunique()),
    "add": [{"ref": r, "label": x.label, "family": x.family, "returns_caused": int(x.returns), "per_month": round(x.returns / months, 1),
             "unit_cost": round(float(x.unit_cost or 0), 2)} for r, x in add.iterrows()],
    "remove": [{"ref": r, "label": dict(zip(cat.ref, cat.libelle)).get(r, r), "uses": int(n)} for r, n in remove.items()],
    "returns_avoidable": int(add.returns.sum()),
    "hours_per_return": round(ret_hours_each, 2),
    "stock_cost_all_vans": round(float((add.unit_cost.fillna(0)).sum() * techs_n), 2),
    "remove_count": int(len(remove_all)),
    "freed_stock_value": round(freed_value, 2),
    "safeguard_limit": 10000,
    "method": "A part fitted on a return visit was missing from the van on the first visit. We add the 15 parts that caused the most return visits and are not in the 2019 kit; we return to the warehouse the ones used less than once a month across the company.",
}

# =============================================================== RISK SCORE BACKTEST
# Score each Paris machine with ONLY what was known on the cutoff date, then count real breakdowns after it.
cut = pd.Timestamp("2026-06-01")
bk = vi[vi.kind == "breakdown"]
before = bk[bk.start < cut].groupby("equipement_id").size()
rets = vi[(vi.kind == "return") & (vi.start < cut)].groupby("equipement_id").size()
after = bk[bk.start >= cut].groupby("equipement_id").size()
pe = eq[eq.agence == "Gennevilliers"].set_index("equipement_id")
age = (cut - pe.installed).dt.days / 365.25
b0 = before.reindex(pe.index).fillna(0)
score = ((age > 10) * .25 + ((age > 6) & (age <= 10)) * .12 + (pe.fluide == "R404A") * .2 + (b0 >= 4) * .25 + ((b0 >= 2) & (b0 < 4)) * .12
         + (rets.reindex(pe.index).fillna(0) >= 2) * .1 + pe.contrat_id.isna() * .05)
bt = pd.DataFrame({"score": score, "after": after.reindex(pe.index).fillna(0)})
bt["bucket"] = pd.cut(bt.score, [-.01, .2, .4, 1.01], labels=["faible", "moyen", "élevé"])
res = bt.groupby("bucket", observed=True).agg(machines=("after", "size"), broke=("after", lambda x: float((x > 0).mean())))
losses["risk_backtest"] = {
    "cutoff": str(cut.date()), "after_until": str(vi.start.max().date()),
    "buckets": [{"bucket": k, "machines": int(v.machines), "broke_after": round(v.broke, 3)} for k, v in res.iterrows()],
    "lift": round(float(res.broke.iloc[-1] / max(1e-9, res.broke.iloc[0])), 1),
}
losses["total_eur"] = round(sum(b["eur"] for b in losses["bars"]), 2)

def clean(o):
    if isinstance(o, dict):
        return {k: clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [clean(v) for v in o]
    if isinstance(o, float) and o != o:
        return None
    if o is pd.NaT:
        return None
    return o


# =============================================================== FULL LISTS FOR THE ADMINISTRATION DESKS (data/desk.json)
# actions.json keeps the first 120-200 lines per tab; the desks need every line so that groups and totals are exact.
def _nm(code):
    return src_name.get(code, (None, None))
desk = {
    "as_of": str(TODAY.date()),
    "reminders": [{"id": x.id, "branch": x.branch, "client": x.client, "client_id": _nm(x.client)[0], "client_name": _nm(x.client)[1],
                   "amount": round(float(x.amount), 2), "days_late": int(x.days_late), "reminders": int(x.reminders),
                   "due": str(x.due.date()) if pd.notna(x.due) else None, "grade": score_of.get(x.client, "?")}
                  for x in od.sort_values(["id"]).itertuples()],
    "invoices": [dict(inv_item(x), client_id=_nm(x.client)[0], client_name=_nm(x.client)[1]) for x in un.sort_values(["id"]).itertuples()],
    "quotes": [{"id": x.devis_id, "client": x.client_ref, "client_id": _nm(x.client_ref)[0], "client_name": _nm(x.client_ref)[1], "branch": x.branch,
                "object": x.objet, "amount": round(float(x.montant_ht), 2), "sent": str(x.sent.date()) if pd.notna(x.sent) else None,
                "asked": str(x.asked.date()) if pd.notna(x.asked) else None, "age_days": int(x.age), "status": x.statut, "origin": x.origine}
               for x in open_q.sort_values(["devis_id"]).itertuples()],
    "warranties": [{"id": f"{x.intervention_id}/{x.ref_piece}", "visit": x.intervention_id, "machine": x.equipement_id, "brand": x.marque,
                    "part": x.ref_piece, "date": str(x.start.date()) if pd.notna(x.start) else None, "installed": str(x.installed.date()) if pd.notna(x.installed) else None,
                    "amount": float(x.claim), "in_time": bool(x.in_time), "age_days": int(x.age) if pd.notna(x.age) else None}
                   for x in miss.sort_values(["intervention_id", "ref_piece"]).itertuples()],
}
(OUT / "desk.json").write_text(json.dumps(clean(desk), ensure_ascii=False, default=str, allow_nan=False, separators=(",", ":")))

# =============================================================== PER-CLIENT SCORES FOR THE CLIENTS PAGE (data/client_scores.json)
# payer grade for every client with invoices (both branches), and the yearly margin of every active Paris contract
scores = {"as_of": str(TODAY.date()), "payer": {}, "contract_margin": {}}
for code, r in sc.iterrows():
    cid = _nm(code)[0]
    if not cid:
        continue
    prev = scores["payer"].get(cid)
    if prev and prev["invoices"] >= int(r.invoices):
        continue
    scores["payer"][cid] = {"grade": r.grade, "invoices": int(r.invoices), "late_pct": round(float(r.late_rate) * 100), "avg_late_d": round(float(r.avg_late)),
                            "open_late": int(r.open_late), "open_late_eur": round(float(r.open_eur), 2)}
for x in act.itertuples():
    scores["contract_margin"][x.contrat_id] = {"fee": round(float(x.fee)), "extra_y": round(float(x.extra_y)), "cost_y": round(float(x.cost_y)),
                                               "margin_y": round(float(x.margin_y)), "visits_y": round(float(x.visits / x.years_in), 1), "proposed": float(x.proposed)}
(OUT / "client_scores.json").write_text(json.dumps(clean(scores), ensure_ascii=False, default=str, allow_nan=False, separators=(",", ":")))

for name, obj in [("shadow", shadow), ("actions", actions), ("losses", losses)]:
    (OUT / f"{name}.json").write_text(json.dumps(clean(obj), ensure_ascii=False, default=str, allow_nan=False))
print(json.dumps({"shadow": {k: shadow[k] for k in ("invoices_replayed", "agreement_rate", "agreement_rate_with_saturday")},
                  "cases": [(c["why"], c["n"], c["gap_eur"]) for c in shadow["cases"]],
                  "actions": {k: (v["count"], v["total_eur"]) for k, v in actions.items()},
                  "losses": [(b["label"], b["eur"]) for b in losses["bars"]]}, ensure_ascii=False, indent=1))
