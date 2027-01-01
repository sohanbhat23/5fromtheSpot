# Real-world vision research (offline only)

This is a separate experimental tool, **not part of the game API, account storage, or fitted prediction model**. The live game uses its own browser-based YOLOX-assisted video review; this offline pipeline is separate and does not change it or its prediction inputs. The prototype contains no footage-upload or external API integration. Run the ML packages with network disabled after trusted model setup; package behavior depends on the checkpoint/config. The CLI runs on a private research workstation with local model files. Do not commit footage, ground truth tied to personal information, or checkpoints.

## Run

Python 3.11+ with NumPy and FFmpeg/FFprobe on PATH:

```sh
python -m pip install numpy
python research/vision/test_pipeline.py
```

The test suite uses six generated videos with independently specified geometric endpoints and a simple synthetic white-ball detector. It also tests ambiguity, occlusion, invalid clips, missing verification, geometry, joint confidence, subject leakage and the release gate. These are integration/contract tests, not benchmarks of YOLO or MMPose on football footage.

For real inference, install the documented model packages in a separate environment after checking license compatibility:
- [Ultralytics prediction API](https://docs.ultralytics.com/modes/predict/) / [licenses](https://docs.ultralytics.com/)
- [MMPose inference API](https://mmpose.readthedocs.io/en/latest/user_guides/inference.html) (COCO 17 human joints); [Sports2D](https://github.com/davidpagnon/Sports2D) is an alternative for 2D biomechanics.

Use trusted, locally stored checkpoints and configs from model authors; PyTorch checkpoints and Python model configs can execute code when loaded. No automatic downloads are implemented. Verify your detector and pose checkpoint licenses before use; Ultralytics AGPL/enterprise licensing is especially relevant to a closed-source public game. These adapters are implemented against documented APIs, but neither pretrained model has been installed/executed in the current test environment. Version-pin the chosen runtime and record licenses, checksums, configuration and hardware in the evaluation manifest once the models are selected.

```sh
python research/vision/pipeline.py /private/kick.mp4 /private/shot.json \
  --ball-weights /private/weights/ball.pt \
  --pose-config /private/weights/coco17.py --pose-weights /private/weights/pose.pth \
  --person-det-config /private/weights/person.py --person-det-weights /private/weights/person.pth \
  > /private/shot-result.json
```

All four pose options can be omitted for ball-only analysis. The ball checkpoint must have a class named ball, football, soccer ball or sports ball. A soccer-specific small-object detector is preferable to a default general-purpose model; a sports-ball class alone does not establish accuracy.

### Shot annotation

Coordinates normalized to [0,1] in the source image; contact/end times in seconds. The ball seed is the ball center at contact. For a verified goal, the end is the first ball crossing of the goal plane. Order corners top-left, top-right, bottom-right, bottom-left from shooter perspective. Only declare side-on for a footage view aligned to the motion plane. Use a verified physical ground distance to the crossing location, not a distance derived from the image.

```json
{
  "sample_id": "anonymous-clip-001",
  "contact_s": 0.5,
  "end_s": 1.4,
  "ball_seed": [0.12, 0.77],
  "foot": "right",
  "side_on": false,
  "outcome": "goal",
  "outcome_verified": true,
  "goal_crossing_verified": true,
  "distance_m": 20,
  "distance_verified": true,
  "goal_corners": [[0.52, 0.10], [0.98, 0.14], [0.95, 0.84], [0.55, 0.80]]
}
```

The example values above are illustrative, not measurements. Mark verification false when in doubt. The pipeline estimates only average horizontal flight speed from verified ground distance / elapsed time, reports a timing-only range, and withholds speed when a verified crossing or usable track is missing. It projects a ball crossing into the goal plane using a four-corner homography; it does not infer a goal or target from an arbitrary final frame. At contact, MMPose estimates a 2D knee angle and trunk lean where one subject and sufficient landmark confidence are available. It does not measure leg force, ball spin, true 3D curvature, technique superiority, or camera-independent joint angles. Frame sampling is constant-rate and approximate; record native frame times or use timing gates for a real reference. The confidence criteria are engineering heuristics awaiting calibration.

## Independent validation before prediction use

1. Pilot 10–20 clips from consenting adult volunteers to identify recording failures. Keep pilot/development participants entirely out of the independent holdout.
2. Record at least 100 *independent* attempts from 20 or more adult participants. Include misses, saves, wall strikes, varied boots/balls/grounds, left and right foot, changing conditions, wide and close camera views, blur and occlusion. Do not collect minors' clips during this study. Fix camera, record at 60 fps where possible, and use visible goal posts. For biomechanics, film side-on and obtain separate reference annotations (ideally calibrated motion capture); for goal flight, film with goal visible and measure physical distance and time with independent calibrated reference timing. A radar's initial velocity is not directly comparable to average horizontal flight speed.
3. Have an independent reviewer label outcomes and endpoints; for a subset use a second reviewer and resolve disagreements without seeing model predictions. Use separate consenting participant IDs (not names/emails). Retain raw video privately only with explicit consent and fixed deletion date. Strip audio/metadata/identifying background when feasible, and never store reference video in Git, Vercel, Supabase or the app.
4. Freeze definitions and thresholds before held-out evaluation. Record missing measurements as abstentions; do not drop hard cases. Run:

```sh
python research/vision/evaluate.py /private/reference.jsonl /private/predictions.jsonl \
   --development-participants /private/dev-participant-ids.json
```

Reference JSONL rows: sample_id, participant_id, provenance ("real-world-independent" only after actual independent collection), endpoint (normalized x,y), zone (top/middle/bottom-left/centre/right), average_horizontal_speed_kmh (independently measured equivalent definition), knee_angle_deg (independently annotated 2D angle). Omit unavailable reference values rather than inventing values. Predictions JSONL rows come from the CLI. The development participant file is a JSON string array. Check each sample identifier and independently establish provenance: the evaluator cannot verify that labels are truthful. Keep all test samples in the denominator; annotate difficult shots even when the detector abstains. Further analysis should break results down by camera, subject, blur and device, include boot/leg occlusion, inter-rater agreement, and participant-clustered confidence intervals.

Proposed gates (research design targets; not established clinical or sports standards):
- 100+ held-out clips with 20+ independent participants
- at least 30 independent labels per metric, at least 80% coverage per metric;
- mean endpoint error <= 3.5% of normalized image diagonal units; zone accuracy >=85% across all labeled shots (including abstentions);
- average horizontal speed MAE <=8 km/h, 2D knee-angle MAE <=10 degrees on accepted measurements;
- no overlap with development subject IDs.

Passing these gates only outputs "manual-review-required". **prediction_eligible is always false.** Before any model connection, separately fit prediction weights on a representative training cohort of comparable free-kick attempts (without the holdout), then test goal probabilities on a fresh participant-disjoint cohort using Brier score, log loss, reliability curves, calibration and baseline comparisons. Do not train on simulated results, selectively recorded goals or derived scores from this pipeline.

## Production safety boundary

No API routes, user-data tables, uploads, model weights or probability equations are added. If a later deployment is approved, run video parsing and ML in an isolated non-root worker with no network, constrained CPU/GPU/memory/time/storage, vetted codecs/checkpoints, private job identifiers, abuse limits, opt-in consent, explicit retention/deletion, and no raw footage in logs. Never run untrusted media in a privileged process. The prototype limits file type, duration, size, dimensions, frame count and decode time, but is not a hardened sandbox or a malware scanner. Keep current guest-only access for ages 10–12.

## Browser speed evaluation

See the [independent browser speed protocol](browser_speed_validation.md) for a paired-phone timing experiment and the local speed-only evaluator. This is separate from the offline pose/path pipeline. Synthetic test results do not certify accuracy.
