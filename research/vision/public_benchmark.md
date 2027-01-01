# Public footage / detector validation — 2027-01-01

This is a narrow, reproducible evaluation of our existing browser-local YOLOX-Nano and its anchor-guided crop. We did not change the pretrained weights, ask users to upload footage to a third party, or train on validation images.

## Data and protocol

[Football-Image-Dataset](https://github.com/skaczylo/Football-Image-Dataset) by skaczylo, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), revision `264212872f1bfa6a9a3413f298793474da741aec`. The author supplies 612 annotated frames (512 train, 100 validation). The benchmark reads 40 seeded development images from train; its held-out evaluation uses all 57 non-PES validation images drawn from three labelled football match sources. The 43 video-game frames are excluded. Raw footage and labels are downloaded into a local cache only; no media is redistributed or committed. Each original file is checked against its Git blob SHA.

Images are resized to the same 1280-pixel analysis cap as the website. The detector receives a simulated anchor guide perturbed by 9–26 pixels from a labelled ball and a separately perturbed prediction, since a single still cannot supply real temporal anchors. Negative examples have no annotated ball and use deterministic guides near a player. A correct detection lies within the larger of six analysis pixels or the annotation's equivalent radius of any annotated ball center. No detection is a miss; a prediction outside the tolerance is false. Small-ball subgroup: estimated guide radius ≤8 pixels.

Three candidate approaches were considered on the development subset: a tighter crop, a lower confidence cutoff and a wider context crop. The tight crop reduced recall; lowering confidence introduced a false positive. We retained the existing 0.25 primary threshold, tried a wider crop only after a miss and required the retry to meet a stronger 0.30 confidence threshold, a plausible size and closeness to both guides. The thresholds were selected using the development subset before running the held-out split. The site also honors the original 12-second inference budget and 35-second overall trace deadline. The offline benchmark has one inference per crop and is not affected by phone timing limits.

## Results (held-out annotated match stills)

| Metric | Primary only | Primary + stricter context retry |
| --- | ---: | ---: |
| Correct / annotated ball present | 22/46 (47.8%) | 33/46 (71.7%) |
| Wrong-location detections | 0 | 0 |
| False positives on 11 no-ball-label images | 0 | 0 |
| Misses on ball-present frames | 24 | 13 |
| Small-ball correct / present | 16/38 (42.1%) | 26/38 (68.4%) |
| Average error on correct detections | 0.57 px | 0.59 px |
| Mean WASM inference time (first run, workstation CPU, not phone) | 111 ms | 179 ms |

Development subset: 15/29 → 20/29 correct, no false positives on 11 no-ball-label cases and no wrong locations. A second execution reproduced all held-out detection counts. Reported precision is conditional on this small, correlated sample, not a guarantee of no false positives. These are independent published **image annotations**, not independent real-world amateur free-kick video validation. No claim about speed, technique or probability-model accuracy follows from this test. In particular, ground-truth approximations of anchor size and location make this easier than unrestricted ball search.

## Reproduce the image benchmark

Run from repository root:

```sh
npm ci
npm run build
python -m pip install pillow
python research/vision/prepare_public_benchmark.py
node research/vision/benchmark_public_frames.mjs train
node research/vision/benchmark_public_frames.mjs val
```

## Real video regression

[Penalty shootout.webm](https://commons.wikimedia.org/wiki/File:Penalty_shootout.webm), Samson Ssemakadde, CC0. Original SHA256: `5f1812ffb6630a4bbff42ce6652100434e6f998749dc77b0d6c5778be27382cf`. 320×240 at 25 fps. Hand-marked native-frame ball centers from the earlier exploratory pass (not external annotator ground truth): frames 672–679, (62,115), (82,114), (102,114), (121,113), (140,113), (158,112), (177,112), (195,112). Frames 672 and 679 are user anchors and are excluded from accuracy. Six intermediate frames were originally tracked with mean center error 0.83 px using the pixel fallback; YOLO supplied none on this low-resolution segment. The old editor displayed 6/8 samples tracked because two seeks decoded repeated pictures. With identical frames and endpoint duplicates excluded, the new editor reports 6/6 distinct intermediate frames. It saves an unknown result only after explicit confirmation and keeps it out of player calibration. The new wider context retry is not credited for that separate duplicate-frame fix.

To replay the actual public clip through the phone-sized browser test (not a physical device):

```sh
mkdir -p .cache/vision-public
curl --fail --location --max-time 60 --max-filesize 15000000 \
  'https://upload.wikimedia.org/wikipedia/commons/f/fd/Penalty_shootout.webm' \
  -o .cache/vision-public/penalty.webm
# Verify the source hash above before decoding. Use the original Commons file if URL changes.
ffmpeg -v error -i .cache/vision-public/penalty.webm \
  -vf 'trim=start_frame=672:end_frame=686,setpts=PTS-STARTPTS' \
  -c:v libvpx-vp9 -lossless 1 -an -y .cache/vision-public/penalty-pilot.webm
FIVE_REAL_PENALTY="$PWD/.cache/vision-public/penalty-pilot.webm" \
  node scripts/mobile-video-test.cjs
```

The remaining release gate is real-device Safari/Chrome plus independently annotated sequences, including phone-camera clips in varied settings and measured reference speeds for speed accuracy. No model promotion or real-world calibration changes are triggered by this benchmark.

Additional footage screening: three CC0 clips by Ssemakadde ([Bka final](https://commons.wikimedia.org/wiki/File:2025_Bka_finals_penalty_shoot_out_at_Muteesa_II_stadium.webm), [Ngabi/Ndiga 2](https://commons.wikimedia.org/wiki/File:Ngabi_Nsamba_Clan_penalty_shoot_out_against_Ndiga_clan2.webm), [Ngabi/Ndiga](https://commons.wikimedia.org/wiki/File:Ngabi_Nsamba_clan_and_Ndiga_clan_penalty_shoot_out.webm)) were inspected, but their 320×240 ball pixels were too ambiguous amid the action/crowd to annotate confidently. We did not count those clips as successes or fabricate center labels. The same limitation applied to the initial free-kick and aerial clips. Clear, independently annotated amateur clips are still necessary.
