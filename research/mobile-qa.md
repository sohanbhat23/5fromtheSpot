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
