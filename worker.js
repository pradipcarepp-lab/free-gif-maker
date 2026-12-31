// Runs FFmpeg.wasm (single-threaded) off the main thread.
const BASE = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd/';
let core, duration = 1, from = 0, span = 100;

async function load() {
  importScripts(BASE + 'ffmpeg-core.js');
  const res = await fetch(BASE + 'ffmpeg-core.wasm');
  if (!res.ok) throw new Error('load');
  const reader = res.body.getReader(), parts = [];
  for (let got = 0;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    postMessage({ stage: `Loading the converter… ${(got / 1048576).toFixed(1)} MB of about 31 MB` });
  }
  const wasmURL = URL.createObjectURL(new Blob(parts, { type: 'application/wasm' }));
  const hash = btoa(JSON.stringify({ wasmURL, workerURL: '' }));
  core = await createFFmpegCore({ mainScriptUrlOrBlob: BASE + 'ffmpeg-core.js#' + hash });
  core.setLogger(({ message }) => {
    const m = /pts_time:\s*([\d.]+)/.exec(message); // printed by the showinfo filter
    if (m) postMessage({ pct: from + span * Math.min(m[1] / duration, 1) });
  });
}
function run(args) {
  core.exec(...args);
  const code = core.ret;
  core.reset();
  if (code !== 0) throw new Error('convert');
}
onmessage = async ({ data: o }) => {
  try {
    postMessage({ stage: 'Loading the converter (first time takes longer)…' });
    try { await load(); } catch { throw new Error('load'); }
    postMessage({ stage: 'Reading your video…' });
    core.FS.writeFile('in', new Uint8Array(await o.file.arrayBuffer()));
    duration = o.dur;
    const cut = ['-ss', String(o.start), '-t', String(o.dur), '-i', 'in'];
    const size = `fps=${o.fps},scale=${o.w}:${o.h || -1}:flags=lanczos,showinfo`;
    const [colors, dither] = { low: [64, 'none'], med: [128, 'bayer:bayer_scale=3'], high: [256, 'sierra2_4a'] }[o.q];
    postMessage({ stage: 'Choosing colors…' });
    from = 0; span = 40;
    run([...cut, '-vf', `${size},palettegen=max_colors=${colors}`, '-y', 'pal.png']);
    postMessage({ stage: 'Making your GIF…' });
    from = 40; span = 59;
    run([...cut, '-i', 'pal.png', '-lavfi', `[0:v]${size}[v];[v][1:v]paletteuse=dither=${dither}`, '-loop', o.loop, '-y', 'out.gif']);
    const out = core.FS.readFile('out.gif');
    if (!out.length) throw new Error('convert');
    postMessage({ gif: out.buffer }, [out.buffer]);
  } catch (e) {
    postMessage({ error: e.message });
  }
};
