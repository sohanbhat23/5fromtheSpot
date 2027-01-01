# Browser-local ball detector preview

The video workflow keeps two user-confirmed endpoints, correction marks, review, and verified outcome. YOLOX-Nano is a general COCO object detector (class 32, sports ball) layered over the existing tracker, with no upload, account data, or prediction-model changes.

## Provenance and build

- [Official YOLOX-Nano ONNX release / preprocessing contract](https://github.com/Megvii-BaseDetection/YOLOX/tree/main/demo/ONNXRuntime). Release 0.1.1rc0, input 1×3×416×416 float32 BGR, output 1×3549×85. SHA-256: `c789161ed43c8269fcd4e67c67eeeb4e80c622da2eb296a20bc6007bd18a0b7d`. Upstream YOLOX is Apache-2.0; see licenses/YOLOX.txt.
- ONNX Runtime Web 1.22.0 (MIT, licenses/ONNX-Runtime.txt), pinned in package-lock.json.
- `npm ci && npm run verify` downloads the model at build time using HTTPS and checks its SHA-256 before copying it to public/vision-assets. It reuses a valid local cached file. If the model is unavailable or mismatched the preview build fails, so the existing production version is preserved.
- The ~3.7 MB ONNX weights and ~11 MB uncompressed WASM engine are delivered from the site's own origin, on demand when tracing. They are not bundled into the landing page or the serverless API. No inference API keys or fees. The only CSP addition is `wasm-unsafe-eval` (not JavaScript `unsafe-eval`).

## Detection

The crop is centered between the anchor-based guide and motion prediction, and limited to 180–480 pixels (clipped to frame dimensions). The 416px model input uses bilinear resize, BGR values in [0,255], and 114 padding. Decode grid offsets at strides 8, 16, 32. Objectness × class score must be at least 0.25, then same-class IoU 0.45 NMS and plausible size/path checks remove competing candidates. If candidates are ambiguous, use the original shape/motion matcher. A score is not a calibrated probability. At most about 24 frames per trace receive detector inference, with 12 seconds of inference budget, 12 seconds initialization timeout, 2.2 seconds per request, and the existing 35-second trace deadline after initialization. Cancellation closes the worker. Uncertain frames are kept unresolved by the fallback tracker.

## Validation

- Automated tests exercise real weights in the WASM runtime, the class index, preprocessing, decoding, crop remapping, non-max suppression, rejection of ambiguity and a blank frame. Existing synthetic tracking, codec (separate script), editor, gameplay and account security fixtures remain in place.
- Local Chromium smoke test at 390×844 with production CSP, model initialization and blank-frame detection: passed. An end-to-end video test using a locally converted WebM from supplied footage also passed profile creation, clip selection, endpoint marking, trace (11/11, nine detector-assisted), confirmation and save. This is a browser emulation, not a physical phone.
- Exploratory check of two previously provided real clips, using 720×1280 analysis frames and approximate visually marked centers, not independently measured ground truth. In the first, across 11 intermediate frames, original tracking center error averaged 8.1 pixels vs 3.8 pixels with hybrid tracking; YOLO supplied 9 detections, and both trackers located 11. In the second, the detector supplied no accepted boxes; the original tracker filled all seven intermediate frames, with the same approximate 4.7 pixel mean error. This does not establish general performance or prove accuracy gains on every type of footage. Footage and private labels have not been added to GitHub.
- Next: test actual iOS/Android hardware, a larger independently labeled sample of varied footballs and conditions, and measure miss rates, wrong-object tracking and runtime before production merge. Fine-tune a football-specific detector if needed.

No changes to calibration, prediction parameters, accounts, or database schema. The user still confirms the shot result; optional speed or placement estimates still need manual review and cannot automatically change the model.
