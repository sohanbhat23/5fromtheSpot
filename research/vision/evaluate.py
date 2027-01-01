"""Evaluate against independent annotations. Never promotes a model automatically."""
import argparse
import json
import math
from collections import Counter
from pathlib import Path
from pipeline import finite, point

def unique_rows(path):
    rows=[json.loads(s) for s in Path(path).read_text().splitlines() if s.strip()]
    if any(not isinstance(r,dict) or not isinstance(r.get("sample_id"),str) or not r["sample_id"] for r in rows):
        raise ValueError("Invalid sample ID")
    ids=[r["sample_id"] for r in rows]
    if len(set(ids))!=len(ids): raise ValueError("Duplicate sample IDs")
    return {r["sample_id"]:r for r in rows}

def evaluate(refs,preds,development_participants):
    if set(preds)-set(refs): raise ValueError("Predictions contain unmatched samples.")
    subjects={r.get("participant_id") for r in refs.values()}
    if None in subjects or "" in subjects or not all(isinstance(s,str) for s in subjects):
        raise ValueError("Pseudonymous participant IDs required.")
    if subjects & set(development_participants): raise ValueError("Participant leakage: held-out and development groups overlap.")
    kinds=Counter(r.get("provenance") for r in refs.values())
    endpoint_errors=[]; speed_errors=[]; pose_errors=[]; zones=0; needs=Counter(); covered=Counter()
    def compare_number(ref,pred,key,errors):
        if finite(ref):
            needs[key]+=1
            if finite(pred):
                covered[key]+=1;errors.append(abs(ref-pred))
    for sid,r in refs.items():
        p=preds.get(sid,{})
        target=r.get("endpoint")
        if point(target):
            needs["endpoint"]+=1
            if point(p.get("endpoint")) and p.get("tracking_accepted") is True:
                covered["endpoint"]+=1
                endpoint_errors.append(math.dist(target,p["endpoint"]))
        if r.get("zone") in {f"{a}-{b}" for a in ("top","middle","bottom") for b in ("left","centre","right")}:
            needs["zone"]+=1
            zone=(p.get("placement") or {}).get("zone")
            if zone: covered["zone"]+=1
            zones+=zone==r["zone"]
        compare_number(r.get("average_horizontal_speed_kmh"),(p.get("average_horizontal_speed") or {}).get("kmh"),"speed",speed_errors)
        compare_number(r.get("knee_angle_deg"),(p.get("contact_pose_2d") or {}).get("knee_angle_deg"),"pose",pose_errors)
    def mean(a): return sum(a)/len(a) if a else None
    def coverage(k): return covered[k]/needs[k] if needs[k] else 0.
    metrics={"endpoint_mae_normalized":mean(endpoint_errors),"speed_mae_kmh":mean(speed_errors),
             "knee_angle_mae_deg":mean(pose_errors),"zone_accuracy_all":zones/needs["zone"] if needs["zone"] else None,
             "coverage":{k:coverage(k) for k in ("endpoint","speed","zone","pose")}, "reference_counts":dict(needs)}
    # Proposed acceptance thresholds, requiring manual pre-registration and review, not a fitted prediction model.
    gates={"independent_real_world":len(refs)>=100 and len(subjects)>=20 and set(kinds)=={"real-world-independent"},
           "sample_coverage":all(needs[k]>=30 and coverage(k)>=.8 for k in ("endpoint","speed","zone","pose")),
           "endpoint":bool(endpoint_errors) and mean(endpoint_errors)<=.035,
           "speed":bool(speed_errors) and mean(speed_errors)<=8,
           "pose":bool(pose_errors) and mean(pose_errors)<=10,
           "placement":needs["zone"]>0 and zones/needs["zone"]>=.85}
    return {"samples":len(refs),"participants":len(subjects),"provenance":dict(kinds),"metrics":metrics,"gates":gates,
            "status":"manual-review-required" if all(gates.values()) else "not-validated","prediction_eligible":False}

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("reference_jsonl");p.add_argument("predictions_jsonl");p.add_argument("--development-participants",required=True)
    args=p.parse_args()
    dev=json.loads(Path(args.development_participants).read_text())
    if not isinstance(dev,list) or not all(isinstance(x,str) and x for x in dev): p.error("Expected a JSON array of pseudonymous IDs.")
    print(json.dumps(evaluate(unique_rows(args.reference_jsonl),unique_rows(args.predictions_jsonl),dev),indent=2,allow_nan=False))
