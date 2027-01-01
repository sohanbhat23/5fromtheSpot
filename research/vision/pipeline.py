"""Offline, experimental free-kick measurement. No production integration."""
from __future__ import annotations
import argparse
import json
import math
from pathlib import Path
import subprocess
import threading
from dataclasses import dataclass
from fractions import Fraction
import numpy as np

VERSION = "vision-prototype-0.1"
LIMIT_BYTES = 100 * 1024**2
CODECS = {".mp4": "mov", ".mov": "mov", ".webm": "matroska"}
# COCO 17-keypoint convention; x and y are image coordinates.
JOINTS = {"left": (5, 11, 13, 15), "right": (6, 12, 14, 16)}

def finite(x):
    return type(x) in (int, float) and math.isfinite(x)

def point(p):
    return isinstance(p, (list, tuple)) and len(p) == 2 and all(finite(v) and 0 <= v <= 1 for v in p)

def inspect_video(path):
    path = Path(path)
    if path.is_symlink() or not path.is_file() or path.suffix.lower() not in CODECS or not 0 < path.stat().st_size <= LIMIT_BYTES:
        raise ValueError("Choose a local MP4, MOV or WebM up to 100 MB.")
    fmt = CODECS[path.suffix.lower()]
    cmd = ["ffprobe", "-v", "error", "-protocol_whitelist", "file,pipe", "-f", fmt,
           "-show_entries", "format=duration:stream=codec_type,width,height,avg_frame_rate", "-of", "json", str(path.resolve())]
    data = json.loads(subprocess.check_output(cmd, timeout=12, stderr=subprocess.DEVNULL))
    streams = [s for s in data["streams"] if s.get("codec_type") == "video"]
    if len(streams) != 1:
        raise ValueError("Expected exactly one video stream.")
    s = streams[0]
    w, h = int(s["width"]), int(s["height"])
    duration = float(data["format"]["duration"])
    source_fps = float(Fraction(s["avg_frame_rate"]))
    if not (.08 < duration <= 30 and 32 <= w <= 4096 and 32 <= h <= 4096 and w*h <= 9_000_000 and 1 <= source_fps <= 240):
        raise ValueError("Clip duration, resolution or frame rate outside limits.")
    return {"width":w, "height":h, "duration":duration, "source_fps":source_fps, "format":fmt}

def frames(path, meta, begin, end):
    # Bound output and inference work. Sampled timestamps are approximate (constant-rate grid).
    fps = min(60., meta["source_fps"])
    scale = min(1., 640/meta["width"], 480/meta["height"])
    w,h = max(2,int(meta["width"]*scale)//2*2),max(2,int(meta["height"]*scale)//2*2)
    count = min(330, math.floor((end-begin)*fps)+1)
    cmd = ["ffmpeg","-v","error","-nostdin","-threads","1","-protocol_whitelist","file,pipe",
           "-f",meta["format"],"-i",str(Path(path).resolve()),"-ss",str(begin),"-map","0:v:0","-an","-sn","-dn",
           "-vf",f"fps={fps},scale={w}:{h}","-frames:v",str(count),"-f","rawvideo","-pix_fmt","bgr24","pipe:1"]
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    watchdog = threading.Timer(180, proc.kill)
    watchdog.daemon = True
    watchdog.start()
    try:
        for i in range(count):
            buf = proc.stdout.read(w*h*3)
            if len(buf) != w*h*3:
                break
            yield begin+i/fps, np.frombuffer(buf,dtype=np.uint8).reshape(h,w,3).copy()
        proc.stdout.close()
        if proc.wait(timeout=10) != 0:
            raise ValueError("Could not safely decode video.")
    finally:
        watchdog.cancel()
        if proc.poll() is None:
            proc.kill()
        proc.wait()
        proc.stdout.close()

@dataclass(frozen=True)
class Detection:
    x: float
    y: float
    confidence: float

class YOLOBall:
    """Optional adapter. Load only locally supplied, trusted weights."""
    def __init__(self, weights):
        from ultralytics import YOLO
        self.model = YOLO(str(Path(weights).resolve()))
        self.ids = [int(i) for i,n in self.model.names.items() if n.casefold().replace("_"," ") in {"sports ball","soccer ball","football","ball"}]
        if not self.ids:
            raise ValueError("Model needs a named soccer ball / sports ball class.")
    def __call__(self, frame):
        r = self.model.predict(source=frame, classes=self.ids, conf=.20, imgsz=640, verbose=False, max_det=20)[0]
        out=[]
        for box in r.boxes:
            x1,y1,x2,y2 = box.xyxyn[0].cpu().tolist()
            out.append(Detection((x1+x2)/2,(y1+y2)/2,float(box.conf[0].cpu())))
        return out

class MMPoseKicker:
    """Optional COCO17 pose adapter. Single visible person required; abstain otherwise."""
    def __init__(self, config, weights, det_config, det_weights):
        from mmpose.apis import MMPoseInferencer
        self.infer = MMPoseInferencer(pose2d=str(Path(config).resolve()), pose2d_weights=str(Path(weights).resolve()),
            det_model=str(Path(det_config).resolve()),det_weights=str(Path(det_weights).resolve()),device="cpu")
    def __call__(self, frame):
        result = next(self.infer(frame, show=False, return_vis=False))
        people = result["predictions"][0]
        if len(people) != 1:
            return None
        p = people[0]
        xy, scores = np.asarray(p["keypoints"],float),np.asarray(p["keypoint_scores"],float)
        if xy.shape != (17,2) or scores.shape != (17,):
            return None
        # Preserve image aspect ratio for angles.
        return np.column_stack((xy,scores))

def choose(detections, previous, last_velocity=(0.,0.), max_jump=.23):
    """Simple motion continuity; ambiguous detections intentionally yield no measurement."""
    forecast = np.asarray(previous) + np.asarray(last_velocity)
    options=[]
    for d in detections:
        if not point((d.x,d.y)) or not finite(d.confidence) or not .35<=d.confidence<=1:
            continue
        dist=float(np.linalg.norm(np.asarray((d.x,d.y))-forecast))
        if dist <= max_jump:
            options.append((dist+.07*(1-d.confidence),d))
    options.sort(key=lambda x:x[0])
    if not options or (len(options)>1 and options[1][0]-options[0][0]<.025):
        return None
    return options[0][1]

def project_goal(p, corners):
    # Four normalized image coordinates: TL, TR, BR, BL.
    if not point(p) or not isinstance(corners,list) or len(corners)!=4 or not all(point(c) for c in corners):
        return None
    src=np.asarray(corners,float)
    edges=np.roll(src,-1,axis=0)-src
    cross=edges[:,0]*np.roll(edges,-1,axis=0)[:,1]-edges[:,1]*np.roll(edges,-1,axis=0)[:,0]
    if np.any(cross<.001):
        return None
    area=.5*abs(np.dot(src[:,0],np.roll(src[:,1],-1))-np.dot(src[:,1],np.roll(src[:,0],-1)))
    if area < .015:
        return None
    A,b=[],[]
    for (x,y),(u,v) in zip(src,[(0,0),(1,0),(1,1),(0,1)]):
        A.extend(([x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]))
        b.extend((u,v))
    try:
        if np.linalg.cond(A)>1e5: return None
        a=np.linalg.solve(A,b)
        x,y=p
        q=np.array([a[0]*x+a[1]*y+a[2],a[3]*x+a[4]*y+a[5],a[6]*x+a[7]*y+1])
        if abs(q[2])<1e-9: return None
        uv=q[:2]/q[2]
        if np.any(uv<0) or np.any(uv>1): return None
        u,v=map(float,uv)
        return {"u":u,"v":v,"zone":f"{['top','middle','bottom'][min(2,int(v*3))]}-{['left','centre','right'][min(2,int(u*3))]}"}
    except np.linalg.LinAlgError:
        return None

def angle(a,b,c):
    x,y=np.asarray(a)-b,np.asarray(c)-b
    norm=float(np.linalg.norm(x)*np.linalg.norm(y))
    if norm<1e-8: return None
    return float(np.degrees(np.arccos(np.clip(np.dot(x,y)/norm,-1,1))))

def pose_metrics(keypoints, foot, side_on):
    if not side_on or keypoints is None or foot not in JOINTS: return None
    p=np.asarray(keypoints,float)
    ids=JOINTS[foot]
    if p.shape!=(17,3) or not np.isfinite(p).all() or min(p[i,2] for i in ids)<.65 or max(p[i,2] for i in ids)>1:
        return None
    shoulder,hip,knee,ankle=[p[i,:2] for i in ids]
    a=angle(hip,knee,ankle)
    if a is None or np.linalg.norm(shoulder-hip)<1: return None
    return {"knee_angle_deg":a,"trunk_lean_deg":float(np.degrees(np.arctan2(abs(shoulder[0]-hip[0]),abs(shoulder[1]-hip[1])))),
            "min_keypoint_confidence":float(min(p[i,2] for i in ids))}

def validate_spec(spec, meta):
    if not isinstance(spec,dict) or not isinstance(spec.get("sample_id"),str) or not 1<=len(spec["sample_id"])<=80:
        raise ValueError("A pseudonymous sample_id is required.")
    a,b=spec.get("contact_s"),spec.get("end_s")
    if not finite(a) or not finite(b) or a<0 or b>meta["duration"] or not .08<=b-a<=5 or not point(spec.get("ball_seed")):
        raise ValueError("Supply contact/end times (0.08–5 s apart) and normalized initial ball centre.")
    if spec.get("outcome") not in ("goal","save","wall","miss","unknown"):
        raise ValueError("Supply reviewed outcome or unknown.")
    if spec.get("distance_m") is not None and (not finite(spec["distance_m"]) or not 3<=spec["distance_m"]<=45):
        raise ValueError("Distance outside 3–45 m.")
    if spec.get("foot") not in (None,"left","right"):
        raise ValueError("Supply striking foot or omit it.")

def analyse(path, spec, detector, pose=None):
    meta=inspect_video(path)
    validate_spec(spec,meta)
    a,b=spec["contact_s"],spec["end_s"]
    fps=min(60.,meta["source_fps"])
    trace=[]; misses=0; longest_gap=0; current_gap=0; previous=tuple(spec["ball_seed"]); velocity=(0.,0.); contact_pose=None
    total=0
    for t, frame in frames(path,meta,a,b):
        if total == 0 and pose is not None:
            contact_pose=pose_metrics(pose(frame),spec.get("foot"),spec.get("side_on") is True)
        total+=1
        d=choose(detector(frame),previous,velocity if current_gap==0 else (0.,0.),max_jump=.06 if total==1 else .23)
        if d is None:
            misses+=1; current_gap+=1; longest_gap=max(longest_gap,current_gap)
            continue
        velocity=((d.x-previous[0])/(current_gap+1),(d.y-previous[1])/(current_gap+1)) if trace else (0.,0.)
        previous=(d.x,d.y);current_gap=0
        trace.append({"t":t,"x":d.x,"y":d.y,"confidence":d.confidence})
    coverage=len(trace)/max(1,total)
    quality=(total>=3 and coverage>=.8 and longest_gap<=2 and len(trace)>0 and
        abs(trace[0]["t"]-a)<=1.1/fps and abs(trace[-1]["t"]-b)<=1.1/fps and
        float(np.mean([v["confidence"] for v in trace]))>=.5)
    endpoint=[trace[-1]["x"],trace[-1]["y"]] if quality else None
    crossing=(spec.get("outcome")=="goal" and spec.get("outcome_verified") is True and spec.get("goal_crossing_verified") is True)
    placement=project_goal(endpoint,spec.get("goal_corners")) if endpoint and crossing else None
    speed=None
    dt=b-a
    # Horizontal distance / elapsed time, not instantaneous or radar speed.
    if endpoint and crossing and placement and spec.get("distance_verified") is True and spec.get("distance_m") is not None and fps>=24 and dt>2/fps:
        distance=spec["distance_m"]
        val=distance/dt*3.6
        if 0<val<=250:
            speed={"kmh":val,"timing_only_low":distance/(dt+2/fps)*3.6,
                   "timing_only_high":distance/(dt-2/fps)*3.6}
    return {"version":VERSION,"sample_id":spec["sample_id"],"prediction_eligible":False,
            "status":"research_only","source_fps":meta["source_fps"],"sample_fps":fps,
            "frames":total,"coverage":coverage,"longest_gap":longest_gap,"tracking_accepted":bool(quality),
            "endpoint":endpoint,"placement":placement,"average_horizontal_speed":speed,
            "contact_pose_2d":contact_pose,"trace":trace}

def local_file(v):
    p=Path(v)
    if p.is_symlink() or not p.is_file(): raise argparse.ArgumentTypeError("Use an existing trusted local file.")
    return p

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video",type=local_file)
    parser.add_argument("spec",type=local_file)
    parser.add_argument("--ball-weights",type=local_file,required=True,help="Trusted, locally licensed YOLO checkpoint")
    for name in ["pose-config","pose-weights","person-det-config","person-det-weights"]:
        parser.add_argument("--"+name,type=local_file)
    args=parser.parse_args()
    if args.spec.stat().st_size>32*1024: parser.error("Shot spec is too large.")
    try:
        meta=inspect_video(args.video)
        spec=json.loads(args.spec.read_text())
        validate_spec(spec,meta)
        params=[args.pose_config,args.pose_weights,args.person_det_config,args.person_det_weights]
        if any(params) and not all(params): parser.error("Specify all four pose/detector config and weight files, or none.")
        result=analyse(args.video,spec,YOLOBall(args.ball_weights),MMPoseKicker(*params) if all(params) else None)
        print(json.dumps(result,allow_nan=False))
    except (ValueError,OSError,subprocess.SubprocessError,ImportError,KeyError,ZeroDivisionError) as exc:
        parser.exit(1,"Analysis refused: "+str(exc)+"\n")

if __name__=="__main__":
    main()
