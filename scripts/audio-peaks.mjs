#!/usr/bin/env node
/* ====================================================================
   audio-peaks.mjs — waveform peaks JSON for :::audio blocks

   Usage: node scripts/audio-peaks.mjs <audio-file> [out.json] [buckets]

   Decodes the file with ffmpeg (must be on PATH, locally only — the site
   build just reads the JSON), takes the loudest sample of both channels
   per bucket, normalises to 0..255 and writes:
     { duration, buckets, resolution, peaks: [ … ] }
   ==================================================================== */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [, , input, outArg, bucketsArg] = process.argv;
if (!input){
  console.error('usage: node scripts/audio-peaks.mjs <audio-file> [out.json] [buckets]');
  process.exit(1);
}
const buckets = Math.max(16, Number(bucketsArg) || 1024);
const out = outArg || path.join(path.dirname(input), path.basename(input).replace(/\.[^.]+$/, '') + '.peaks.json');

const probe = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate', '-of', 'default=nw=1:nk=1', input], { encoding: 'utf8' });
if (probe.status !== 0) { console.error(probe.stderr || 'ffprobe failed'); process.exit(1); }
const rate = Number(probe.stdout.trim());
if (!rate) { console.error('cannot read sample rate'); process.exit(1); }

const dec = spawnSync('ffmpeg', ['-v', 'error', '-i', input, '-f', 'f32le', '-ac', '2', '-'], { maxBuffer: 2 * 1024 * 1024 * 1024 });
if (dec.status !== 0) { console.error(dec.stderr.toString() || 'ffmpeg decode failed'); process.exit(1); }
const buf = dec.stdout;
const samples = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 4));
const frames = Math.floor(samples.length / 2);
const duration = frames / rate;

const peaks = new Array(buckets).fill(0);
for (let b = 0; b < buckets; b++){
  const a = Math.floor(b * frames / buckets), z = Math.max(a + 1, Math.floor((b + 1) * frames / buckets));
  let m = 0;
  for (let i = a; i < z; i++){
    const l = Math.abs(samples[i * 2]), r = Math.abs(samples[i * 2 + 1]);
    if (l > m) m = l;
    if (r > m) m = r;
  }
  peaks[b] = m;
}
const max = Math.max(...peaks) || 1;
const q = peaks.map(v => Math.round((v / max) * 255));

const json = { duration: Math.round(duration * 1000) / 1000, buckets, resolution: Math.round(duration / buckets * 10000) / 10000, peaks: q };
fs.writeFileSync(out, JSON.stringify(json));
console.log(`${out}: ${duration.toFixed(3)} s, ${buckets} buckets, ${fs.statSync(out).size} bytes`);
