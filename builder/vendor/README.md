# Third-party files used by the builder only

These load from this folder. Nothing is fetched from the internet when the builder runs,
and exported userscripts never include them.

| File | What | Version | Size |
|---|---|---|---|
| `gsap.min.js` | GSAP, the animation library | 3.15.1 | 73,357 bytes |
| `MotionPathPlugin.min.js` | GSAP's plugin that moves things along a path | 3.15.1 | 22,002 bytes |

Both come unchanged from the npm package `gsap@3.15.1` (`dist/` folder).
GSAP is not under an open-source license: it is free to use under GreenSock's standard
"no charge" license, https://gsap.com/standard-license. Read it before you reuse these files.

To update: `npm pack gsap` in a temporary folder, unpack, and copy the two files from `dist/`.
