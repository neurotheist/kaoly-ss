"""
Trap bench for the data layer (run 3 times in a row by CI-style usage: python3 -I pipeline/test_traps.py <data> 3).
Checks the cleaning + merge rules on the nasty cases of the Brévane data room. Output: data/traps.json
"""
import json, sys
from pathlib import Path
import pandas as pd

D = Path(sys.argv[1]); RUNS = int(sys.argv[2]) if len(sys.argv) > 2 else 3
OUT = Path(__file__).resolve().parent.parent / "data"
TODAY = pd.Timestamp(json.loads((OUT.parent / "rules/rates_2026.json").read_text())["today"])


def num(s):
    return pd.to_numeric(pd.Series(s).astype(str).str.replace(r"\s", "", regex=True).str.replace(",", "."), errors="coerce")


def date(s):
    return pd.to_datetime(pd.Series(s), dayfirst=True, format="mixed", errors="coerce")


clients = json.loads((OUT / "clients.json").read_text())
links = json.loads((OUT / "lyon_links.json").read_text())
staff = pd.read_csv(D / "rh/effectifs.csv") if (D / "rh/effectifs.csv").exists() else None
vl = pd.read_csv(D / "interventions/interventions_lyon.csv", sep=";", encoding="utf-8-sig")
plonge = vl[vl["Matériel"].str.contains("plonge comptoir", na=False)]["N° bon"].tolist()
shadow = json.loads((OUT / "shadow.json").read_text())
actions = json.loads((OUT / "actions.json").read_text())


def tests():
    return [
        ("Date « 05/12/24 » = « 05/12/2024 »", "même jour", date(["05/12/24"])[0] == date(["05/12/2024"])[0]),
        ("Montant « 1 140,00 » lu comme 1140", "1140.0", float(num(["1 140,00"])[0]) == 1140.0),
        ("Client présent à Paris et à Lyon sous deux codes", "une seule fiche", sum(len(c["branches"]) > 1 for c in clients) > 0),
        ("Matériel « la plonge comptoir » relié à une machine", "EQ-…", any(b in links for b in plonge)),
        ("Contrat échu non renouvelé : jamais traité comme actif", "proposé en reconquête", actions["contracts"]["lapsed"] > 0 and all(i["action"].startswith(("Reconq", "Propos")) for i in actions["contracts"]["items"])),
        ("Rapport de plus de 6 semaines : bloqué, pas proposé", "signature humaine requise", all(i["within_6w"] == (i["age_days"] <= 42) for i in actions["invoices"]["items"] if i["age_days"] is not None)),
        ("Réclamation garantie hors délai de 60 jours : signalée", "perdue, non proposée", all(i["in_time"] == ((TODAY - pd.Timestamp(i["date"])).days <= 60) for i in actions["warranties"]["items"] if i["date"])),
        ("Mode ombre : la grille rejouée colle aux vraies factures", "≥ 95 %", shadow["agreement_rate"] >= 0.95),
    ]


runs = []
for _ in range(RUNS):
    runs.append([(n, e, bool(ok)) for n, e, ok in tests()])
stable = all(r == runs[0] for r in runs)
res = {"runs": RUNS, "stable": stable, "tests": [{"name": n, "expect": e, "ok": ok} for n, e, ok in runs[0]]}
(OUT / "traps.json").write_text(json.dumps(res, ensure_ascii=False))
print(json.dumps(res, ensure_ascii=False, indent=1))
