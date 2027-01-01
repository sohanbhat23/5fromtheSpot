# Blind video and speed validation

## What we are measuring

The current website measures average forward speed toward a goal line, not radar peak or instantaneous launch speed. The browser estimate is based on two user-marked times and tape-measured perpendicular distance. The ball tracker helps review the path; it does not independently measure metres or time. Validate the *whole* user flow (video decoding, marking, tracing, correction, optional speed, review and local save), rather than measuring a standalone detector in isolation.

## Pilot: two phones and a tape measure

Use adult volunteers who consent to recording. Do not collect names, email addresses, account IDs, faces unnecessarily, location metadata or raw footage in a shared repository. Keep clips private. Record 5–10 pilot attempts, including missed shots and at least one clip for which speed should remain blank.

1. Set two clearly visible ground markers: the starting ball position and goal line. Measure the perpendicular distance between them with a tape, in metres. A backyard or small goal is fine; no keeper or wall is needed. The browser supports distances from 3 to 45 m. Use a fixed starting point and roughly straight shots for the initial pilot.
2. Record the same kick with an everyday phone from the angle a user would choose, and a **separate** stationary side-on reference camera that clearly sees contact and the goal-line crossing. Prefer normal-speed 60 or 120 fps; avoid edited or slowed playback. Keep both timing events visible. Ball-center crossing must be clear. Record the actual source frame rate/valid timestamps, not a guessed playback rate.
3. Give every attempt a random shot ID. Do not tell the person operating the website the independent timing result. In the app, enter only the measured distance, mark the contact frame and goal-line crossing frame, trace, review, and record the number displayed (or blank). Log tracking failure/correction and end-to-end processing time. Save locally as casual practice; it must not change match probabilities.
4. A second observer separately identifies the contact and the goal-line crossing in the reference recording, before seeing browser outputs. For constant-rate real-time footage, elapsed time is (crossing frame index − contact frame index) / source fps. For variable-rate footage use verified capture timestamps. Mark ambiguous crossings rather than guessing; use timing gates or better footage if a reference cannot be established.
5. Reference speed = 3.6 × distance / elapsed time. Use conservative timing uncertainty of at least two source frame periods for a frame-based measurement, or the equipment's known timing accuracy if larger; record tape-measure uncertainty. Reference speed bounds = 3.6 × (distance ± distance uncertainty) / (time ∓ time uncertainty). This is not an instantaneous 3D velocity measurement.

Use the same process for an independent held-out test, including shots in varied lighting, distances, kit colors, camera angles and phone types. Include occlusion, no-goal and slow-motion clips; those are abstention controls when a valid speed is impossible. Do not tune using held-out data; document excluded/unreadable reference clips separately and report them. A speed result missing on an otherwise valid reference shot counts against coverage.

## Local result analysis

For the *pilot*, pre-register a separate development cohort. For sign-off, proposed criteria (confirm before collecting held-out samples): at least 30 independent measurable goals by at least 10 held-out adult participants, 80% or better speed coverage, mean absolute error at most 8 km/h, reference intervals no wider than 16 km/h, and five or more abstention controls with no false speed estimates. This speed-specific gate does not replace the more extensive independent path/pose benchmark in evaluate.py.

The following records are example formats, **not measured results**. Keep them outside the repository in local JSONL files. The browser value is the displayed rounded estimate, or null when no speed is displayed. Keep a separate tracking worksheet for each shot (path acceptable, corrections, elapsed processing seconds, outcome/save). A participant code is random and independent of account identity. Match the preview build to the full Git commit SHA.

Reference JSONL:
```json
{"shot_id":"pilot-01","participant":"volunteer-01","provenance":"synthetic","kind":"measured-goal","reference_method":"independent_side_camera","reference_independent":true,"real_time":true,"distance_m":20,"elapsed_s":0.8,"distance_uncertainty_m":0.05,"time_uncertainty_s":0.0333}
{"shot_id":"pilot-02","participant":"volunteer-01","provenance":"synthetic","kind":"abstain"}
```
Browser JSONL:
```json
{"shot_id":"pilot-01","build":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","displayed_speed_kmh":90}
{"shot_id":"pilot-02","build":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","displayed_speed_kmh":null}
```

Run the offline evaluator:
```sh
python research/vision/validate_browser_speed.py references.jsonl browser.jsonl --development-participants development.json --build FULL_COMMIT_SHA
```
The development file is an array of development participant codes. Only properly sourced, independently measured held-out shots may be labelled real-world-independent. The evaluator rejects mismatched builds and development overlap, tracks missing measurements and reports mean absolute error, bias, reference uncertainty and false estimates on negative controls. It cannot authenticate provenance; manual review of the independent measurements is mandatory. Even an all-pass report never promotes the prediction model or establishes pose accuracy.

Physical iPhone/Android sign-off uses the [mobile release checklist](../mobile-qa.md). Do the pilot first to find usability problems, then freeze a release candidate for independent evaluation.
