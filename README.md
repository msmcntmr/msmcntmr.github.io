# msmcntmr.github.io — vuotogeometrico

Site shell and static-site generator for [vuotogeometrico](https://msmcntmr.github.io/).

Articles live in a **private** content repo (`vuotogeometrico-content`) as markdown.
Pushing there runs its `publish` workflow, which checks out this repo for the
templates + generator, builds the site, and force-publishes the result to this
repo's `gh-pages` branch, which GitHub Pages serves. Only rendered HTML and
processed images (EXIF stripped, resized) ever become public.

```
templates/article.html   page template (from the Claude Design mockup)
templates/index.html     index template
assets/shared.css        design system: tweaks panel, transitions
assets/shared.js         palettes, typefaces, morphing mark, text-size, panel swap
assets/article.js        article runtime: image modal, pan-to-explore, footnote hover
scripts/build.mjs        markdown → static site generator
scripts/audio-peaks.mjs  peaks JSON for :::audio blocks (needs ffmpeg locally)
```

## Article blocks

Besides plain markdown, an article can contain `:::image` and `:::audio`
blocks (YAML between `:::` lines); the generator pulls them out before
parsing markdown. The content repo README documents both. In short, an
`:::audio` block renders a SoundCloud-style player (canvas waveform from a
precomputed `peaks` JSON, play/pause, click-drag seek, hover time, keyboard,
Media Session), a spec sheet that doubles as the download list, and falls
back to a native `<audio controls>` without JavaScript. `/assets/audio.js`
is only loaded on pages that have an audio block.

Generate the streaming derivative and the peaks JSON from a master locally:

```sh
ffmpeg -i master.flac -c:a aac -b:a 256k -ar 48000 -ac 2 -movflags +faststart track.m4a
node scripts/audio-peaks.mjs master.flac track.peaks.json   # 1024 buckets, 0-255 peaks
```

## Local build

```sh
npm install
node scripts/build.mjs --content ../vuotogeometrico-content --out _site
cd _site && python3 -m http.server 8422
```

## After changing templates/assets/generator

Push to `main` here, then re-run the publisher:

```sh
gh workflow run publish -R msmcntmr/vuotogeometrico-content
```

(Article pushes to the content repo republish automatically.)
