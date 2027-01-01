# Mobile release checklist

Use the public production site only as a guest and without entering real identifying information. Do not create cloud accounts or submit research records during testing.

## Repeatable automation

```sh
npm ci
npm install --no-save --no-package-lock playwright@1.58.2
npx playwright install chromium
npm run build
node scripts/mobile-video-test.cjs
```

A loopback HTTP server serves the built Worker and pinned local vision assets under production security headers, with network requests to external origins blocked and API calls returning offline errors. No real user records or statistics are used. The test uses generated video only. The test covers 320×568, 390×844, 430×932 and 768×1024 viewports, avatar preview and palette selection, onboarding gate, scoreboard/pitch/primary sliders/kick button visibility, overflow, guest age gate, full five-kick match and Shot Lab, and corrupted/valid video review. A viewport emulation is not physical-device testing.

## Physical phones required before marking mobile validated

Ask a tester to run Safari on an iPhone (a compact device and a recent large device) and Chrome on Android (a budget device and a recent device). Use portrait orientation, then landscape, Wi-Fi and cellular. Record device/OS/browser, screen dimensions, status and a screenshot with no personal details.

| Task | Expected behavior |
| --- | --- |
| First visit | Intro completes; profile builder opens; no hidden steps can be bypassed |
| Head and kit | Preview remains visible while scrolling to hairstyle/color options; selections update immediately |
| Touch | Controls aren't obscured by sticky preview; no accidental page scroll when aiming; zoom and keyboard work |
| Play | Score, pitch, power and curve visible together with normal browser chrome; lock wall, five kicks, post-match options |
| Shot Lab | Win odds update after each individual kick; map contains nine zones; no sideways page scroll |
| Age 10 | Can play a complete guest match, no cloud saving or video input |
| Age 13+ (test profile) | Video input opens; no real footage leaves browser |
| Video review | Corrupt/overlarge clips rejected; valid short MP4/MOV/WebM where browser supports format; clear unsupported-codec message; correct an uncertain endpoint before saving |
| Interruption | Rotate, background app, cancel tracking, leave tab; old clip released and stale overlay cannot save |
| Share | Text result copies correctly; native share sheet opens only when supported |
| Performance | Record 3 cold starts, first interaction time, long frames during animation, memory/battery symptoms; do not infer field Core Web Vitals from desktop |

For physical testing, use an adult volunteer's consented video or synthetic clip; no child footage. Keep recorded evidence private. No research measurements feed prediction until independently validated.

## Quick physical-device pilot (owner + Android tester)

For this release, use your own short recorded clip in the device's photo gallery (one kick, under 30 seconds, stable camera, ball stays in view). A backyard or small net is fine. A full-size goal, measured distance or keeper is optional. Use a guest test profile, not an actual age/name/address.

1. Open the candidate preview in **Safari on iPhone** or **Chrome on Android**. Note device model, OS, browser and network (Wi-Fi/cellular).
2. Create a test player, scroll through hair/kit options, and confirm the preview remains visible. Check the scoreboard, pitch, power, curve and shot button together in portrait.
3. Take five shots and view Shot Lab. Confirm the final options and score work, then open Real-world trials.
4. Tap the upload control and choose a video directly from Photos/gallery. Mark the ball just after contact and at the end. Time the trace wall-clock; note errors, gaps or obvious shoe/leg tracking. Try one correction.
5. Confirm only what actually happened and save as a casual session. Check the result in the local log; ensure no speed appears without a valid distance/measurement and no casual session calibrates match odds.
6. Repeat on the other phone. Test a slow-motion clip (leave the real-time measurement confirmation unchecked; speed must stay blank even with a measured distance), rotate once, and cancel a trace before saving. Never submit personal footage to shared research or create fake research records.

Record:
- Device / OS / browser:
- Photo/gallery picker: pass / fail
- Avatar and play layout: pass / fail
- Decode and trace wall-clock seconds:
- Ball path: clear / needs correction / incorrect
- Review and local save: pass / fail
- Notes and optional screenshot (no private details):

**Release sign-off:** physical devices are not validated until both testers actually complete and report the checks. Browser viewport emulation cannot satisfy this gate.

For a paired normal-speed recording with a separate side-on camera, follow the [independent speed protocol](vision/browser_speed_validation.md). Record acceptance results on the exact preview commit, not production or a different build.
