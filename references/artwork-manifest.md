# What the current artwork is built from

Written 11 Dec 2026 while answering "are these derived from his references or invented".
Short answer: invented. None of it was traced from a reference image, and the repo
holds no record of any reference, because the 9 Dec images were never stored.

## In-app icon set (Settings -> App icon, splash mark)
- Files: `public/icons/<id>-{32,180,192,512}.png` plus `<id>-maskable-512.png`
- Ids: monogram, climber, chess, crown, hourglass, target
- Also: `public/manifest-<id>.webmanifest`, `public/app-icon-512.png`, `public/icon.svg`
- Produced outside the repo: there is no generator script or image library in
  `package.json`, so the PNGs are the only artefact. Provenance is the commits
  8bf17b7 (first six icons), ab7e72a (cinematic set), 8f8d6f4 (current family).
- Verdict: original artwork made for the app, not derived from the user's references.

## In-app splash variants (Settings -> Splash screen)
- Nine ids: crimson-moon, embers, grandmaster, study-desk, math-board,
  mountain-dawn, red-moon, aurora, minimal
- No image assets at all: each is a hand-authored inline SVG layer in `index.html`
  (`.bs-scene.s-<id>`) over a CSS gradient, with the chosen icon drawn as `.bs-mark`.
- Verdict: invented scenes, written to match each variant's name.

## Android launcher and system splash (what shows before the web layer loads)
- `android/app/src/main/res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/` 15 files each:
  six `ic_<id>.png`, six `ic_<id>_foreground.png`, `ic_launcher.png`,
  `ic_launcher_round.png`, `ic_launcher_foreground.png`
- `mipmap-anydpi-v26/`: adaptive XML per icon (`ic_<id>.xml`) with background
  `@drawable/jee_planner_icon_background`, foreground `@mipmap/ic_<id>_foreground`,
  and monochrome set to the same foreground drawable
- `drawable/`: vector foregrounds (`ic_crown_fg.xml`, `ic_flame_fg.xml`,
  `ic_orbit_fg.xml`, `ic_scholar_fg.xml`, `ic_target_fg.xml`),
  `jee_planner_icon{,_background,_foreground}.xml`, `splash_logo.xml`,
  `splash_logo_animated.xml`
- System splash: `values/styles.xml` uses `windowSplashScreenBackground`
  `@color/jee_planner_splash_background` (#0A0B10) and
  `windowSplashScreenAnimatedIcon` `@drawable/splash_logo_animated`, a white vector
  mark (108dp, rotated -18 degrees)
- Verdict: same invented family as the in-app icons, at five densities.

## Splash variant set (decided 11 Dec, after his correction)
- Reference: `2026-12-09-splash-storyboard.jpg` is the real splash reference, sequence and timings.
- Backgrounds he named: embers (`2026-12-09-splash-embers.jpg`), mountain, chess.
- The five finished splash screens sent after the storyboard (study desk, climber, maths board,
  sunrise mountain, red moon lake) were **sent in error**. They are kept for provenance only and
  are not targets; they are marked as such in README.md.
- Gap to raise: the only mountain art and the only chess art on hand are the square icon files
  (`2026-12-09-icon-climber.jpg`, `2026-12-09-icon-chess-king.jpg`), not 9:16 backgrounds.
