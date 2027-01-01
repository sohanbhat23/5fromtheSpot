import json
import math
from pathlib import Path
import subprocess
import tempfile
import unittest
import numpy as np
from pipeline import analyse, Detection, choose, inspect_video, project_goal, pose_metrics
from evaluate import evaluate

W,H,FPS=320,180,30
CORNERS=[[.52,.10],[.98,.14],[.95,.84],[.55,.80]]
def track_centroid(frame):
    # Synthetic-only detector. White marker is intentionally easy to identify.
    yy,xx=np.nonzero(np.min(frame,axis=2)>210)
    if not len(xx): return []
    return [Detection(float(xx.mean()/frame.shape[1]),float(yy.mean()/frame.shape[0]),.95)]

def make_clip(path, x0,y0,dx,dy,occlusion=()):
    y,x=np.ogrid[:H,:W]; raw=[]
    for i in range(31):
        f=np.full((H,W,3),(20,105,35),np.uint8)
        if i not in occlusion: f[(x-x0-dx*i)**2+(y-y0-dy*i)**2<=25]=[250,250,250]
        raw.append(f.tobytes())
    subprocess.run(["ffmpeg","-v","error","-y","-f","rawvideo","-pix_fmt","rgb24","-s",f"{W}x{H}","-r",str(FPS),
                    "-i","pipe:0","-c:v","libvpx","-crf","5","-b:v","0",str(path)],
                   input=b"".join(raw),check=True,timeout=30)
    return [(x0+dx*27)/W,(y0+dy*27)/H]

class VisionTests(unittest.TestCase):
    def test_real_decode_with_synthetic_reference(self):
        refs={};preds={}
        with tempfile.TemporaryDirectory() as d:
            for i,(x,y,dx,dy) in enumerate([(40,130,7,-3),(60,115,6,-2),(40,80,7,1),(70,90,5,1),(50,100,7,-1),(45,95,7,0)]):
                p=Path(d)/f"case-{i}.webm"
                target=make_clip(p,x,y,dx,dy)
                sid=f"case-{i}"
                spec={"sample_id":sid,"contact_s":0,"end_s":.9,"ball_seed":[x/W,y/H],"distance_m":20,
                      "distance_verified":True,"outcome":"goal","outcome_verified":True,
                      "goal_crossing_verified":True,"goal_corners":CORNERS}
                out=analyse(p,spec,track_centroid)
                self.assertTrue(out["tracking_accepted"],out)
                self.assertFalse(out["prediction_eligible"])
                self.assertLess(math.dist(out["endpoint"],target),.03)
                goal=project_goal(target,CORNERS)
                self.assertIsNotNone(goal)
                self.assertEqual(out["placement"]["zone"],goal["zone"])
                self.assertAlmostEqual(out["average_horizontal_speed"]["kmh"],80)
                refs[sid]={"participant_id":f"synthetic-{i}","provenance":"synthetic","endpoint":target,
                           "zone":goal["zone"],"average_horizontal_speed_kmh":80}
                preds[sid]=out
            result=evaluate(refs,preds,[])
            print("Synthetic decoded-video results:",json.dumps(result,sort_keys=True))
            self.assertEqual(result["metrics"]["zone_accuracy_all"],1)
            self.assertEqual(result["status"],"not-validated")
            with self.assertRaises(ValueError):evaluate(refs,preds,["synthetic-1"])
            path=Path(d)/"missing.webm"
            make_clip(path,40,130,7,-3,occlusion=range(8,28))
            spec.update(sample_id="occluded",ball_seed=[40/W,130/H])
            lost=analyse(path,spec,track_centroid)
            self.assertFalse(lost["tracking_accepted"])
            self.assertIsNone(lost["endpoint"]);self.assertIsNone(lost["average_horizontal_speed"])
            good=Path(d)/"case-0.webm"
            spec.update(sample_id="unverified",goal_crossing_verified=False)
            unverified=analyse(good,spec,track_centroid)
            self.assertTrue(unverified["tracking_accepted"])
            self.assertIsNone(unverified["placement"]);self.assertIsNone(unverified["average_horizontal_speed"])
            bad=Path(d)/"invalid.mp4";bad.write_text("not a video")
            with self.assertRaises((ValueError,subprocess.SubprocessError)): inspect_video(bad)
            bad2=Path(d)/"bad.html";bad2.write_text("not a video")
            with self.assertRaises(ValueError): inspect_video(bad2)
    def test_ambiguous_and_invalid(self):
        self.assertIsNone(choose([Detection(.4,.4,.9),Detection(.4,.42,.9)],(.4,.41)))
        self.assertIsNone(choose([Detection(.4,.4,.01)],(.4,.4)))
        self.assertIsNone(choose([Detection(float("nan"),.4,.9)],(.4,.4)))
        self.assertIsNone(project_goal([.2,.2],CORNERS))
        self.assertIsNone(project_goal([.7,.2],[[.1,.1]]*4))
        self.assertIsNone(project_goal([.7,.2],CORNERS[::-1]))
        for r in range(3):
            for c in range(3):
                corners=[[.1,.1],[.9,.1],[.9,.9],[.1,.9]]
                q=project_goal([.1+.8*(c+.5)/3,.1+.8*(r+.5)/3],corners)
                self.assertEqual(q["zone"],f"{['top','middle','bottom'][r]}-{['left','centre','right'][c]}")
    def test_pose_and_abstention(self):
        joints=np.zeros((17,3));joints[:,2]=.95
        joints[5,:2]=[50,20];joints[11,:2]=[50,50];joints[13,:2]=[50,75];joints[15,:2]=[75,75]
        got=pose_metrics(joints,"left",True)
        self.assertAlmostEqual(got["knee_angle_deg"],90)
        self.assertAlmostEqual(got["trunk_lean_deg"],0)
        self.assertIsNone(pose_metrics(joints,"left",False))
        joints[15,2]=.3
        self.assertIsNone(pose_metrics(joints,"left",True))
    def test_release_gate(self):
        refs={str(i):{"participant_id":str(i//5),"provenance":"synthetic","endpoint":[.5,.5],"zone":"middle-centre",
                      "average_horizontal_speed_kmh":90,"knee_angle_deg":90} for i in range(100)}
        preds={k:{"endpoint":[.5,.5],"tracking_accepted":True,"placement":{"zone":"middle-centre"},
                  "average_horizontal_speed":{"kmh":90},"contact_pose_2d":{"knee_angle_deg":90}} for k in refs}
        report=evaluate(refs,preds,[])
        self.assertEqual(report["status"],"not-validated")
        for r in refs.values():r["provenance"]="real-world-independent" # contract fixture, not real clips
        report=evaluate(refs,preds,[])
        self.assertEqual(report["status"],"manual-review-required")
        self.assertFalse(report["prediction_eligible"])
        report=evaluate(refs,{},[])
        self.assertEqual(report["status"],"not-validated")
        self.assertEqual(report["metrics"]["zone_accuracy_all"],0)

if __name__=="__main__":unittest.main(verbosity=2)
