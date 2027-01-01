"""Evaluate browser-displayed average goal-line speed against independent timing.
Local research only. No upload, model training or promotion.
"""
import argparse
import json
import math
import re
from pathlib import Path
from statistics import mean, median

def number(value):
    return type(value) in (int,float) and math.isfinite(value)

def read_rows(path):
    rows = [json.loads(line) for line in Path(path).read_text().splitlines() if line.strip()]
    seen = {}
    for row in rows:
        sid = row.get("shot_id") if isinstance(row,dict) else None
        if not isinstance(sid,str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}",sid) or sid in seen:
            raise ValueError("Invalid or duplicate anonymous shot ID")
        seen[sid] = row
    return seen

def evaluate(refs, predictions, development_participants, build):
    if not re.fullmatch(r"[0-9a-f]{40}",build): raise ValueError("Pin the full tested Git commit SHA")
    if set(predictions)-set(refs): raise ValueError("Unmatched predictions")
    subjects=set(); diffs=[]; errors=[]; within_interval=0; eligible=0; controls=0; control_failures=0
    intervals=[]; missing=0; invalid=0; real=True
    for sid,r in refs.items():
        subject=r.get("participant")
        if not isinstance(subject,str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}",subject):
            raise ValueError("Use anonymous participant codes")
        if subject in development_participants: raise ValueError("Development participant in held-out set")
        subjects.add(subject)
        real &= r.get("provenance")=="real-world-independent"
        p=predictions.get(sid)
        if p is not None and p.get("build")!=build: raise ValueError("Mixed or incorrect browser build")
        kind=r.get("kind")
        if kind=="abstain":
            controls+=1
            if p is None or p.get("displayed_speed_kmh","missing") is not None: control_failures+=1
            continue
        if kind!="measured-goal": raise ValueError("Unknown reference type")
        if (r.get("reference_method") not in ("calibrated_timing_gates","independent_side_camera") or
            r.get("reference_independent") is not True or r.get("real_time") is not True):
            raise ValueError("Independent real-time reference required; peak radar speed is not comparable")
        d,t,de,te=(r.get(k) for k in ("distance_m","elapsed_s","distance_uncertainty_m","time_uncertainty_s"))
        if not all(number(x) for x in (d,t,de,te)) or not (3<=d<=45 and .08<=t<=5 and 0<de<d and 0<te<t):
            raise ValueError("Invalid reference measurement or uncertainty")
        target=3.6*d/t
        if target>250: raise ValueError("Reference outside supported speed range")
        lower,upper=3.6*(d-de)/(t+te),3.6*(d+de)/(t-te)
        eligible+=1; intervals.append(upper-lower)
        value=p.get("displayed_speed_kmh") if p else None
        if value is None: missing+=1; continue
        if not number(value) or not 0<value<=250: invalid+=1; continue
        diffs.append(value-target); errors.append(abs(value-target))
        within_interval+=lower-.5<=value<=upper+.5  # displayed whole km/h
    coverage=len(errors)/eligible if eligible else 0
    mae=mean(errors) if errors else None
    gates={
        "independent_real_world":bool(real and eligible>=30 and len({r["participant"] for r in refs.values() if r["kind"]=="measured-goal"})>=10),
        "coverage":coverage>=.8 and invalid==0,
        "speed_mae":mae is not None and mae<=8,
        "reference_precision":bool(intervals and max(intervals)<=16),
        "negative_controls":controls>=5 and control_failures==0,
    }
    return {"build":build,"participants":len(subjects),"reference_goals":eligible,
            "measured":len(errors),"missing":missing,"invalid":invalid,"coverage":coverage,
            "mae_kmh":mae,"median_absolute_error_kmh":median(errors) if errors else None,
            "mean_signed_error_kmh":mean(diffs) if diffs else None,
            "within_reference_interval":within_interval/len(errors) if errors else None,
            "largest_reference_interval_kmh":max(intervals) if intervals else None,
            "abstention_controls":controls,"failed_controls":control_failures,
            "gates":gates,"status":"manual-review-required" if all(gates.values()) else "not-validated",
            "prediction_eligible":False}

if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("references_jsonl");parser.add_argument("browser_jsonl")
    parser.add_argument("--development-participants",required=True);parser.add_argument("--build",required=True)
    args=parser.parse_args()
    dev=json.loads(Path(args.development_participants).read_text())
    if not isinstance(dev,list) or not all(isinstance(s,str) and s for s in dev): parser.error("Development participants must be a JSON array")
    print(json.dumps(evaluate(read_rows(args.references_jsonl),read_rows(args.browser_jsonl),set(dev),args.build),indent=2,allow_nan=False))
