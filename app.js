const $ = id => document.getElementById(id);
const MB = 1048576, LIMIT = 500 * MB;
let file, total = 0, ratio = 0, worker, gifURL, videoURL, loading;

function say(text) { $('msg').textContent = text; $('msg').hidden = !text; if (text) $('msg').scrollIntoView({ block: 'nearest' }); }
const round = n => Math.round(n * 10) / 10;

function setFile(f) {
  if (!f) return;
  say('');
  if (!/^video\//.test(f.type) && !/\.(mp4|webm|mov|mkv|avi|m4v|ogv|3gp)$/i.test(f.name || ''))
    return say('That file isn’t a supported video. Try MP4, WebM or MOV.');
  if (!f.size) return say('That file is empty. Choose another video.');
  if (f.size > LIMIT) return say('That video is over 500 MB, too large for a browser. Trim or compress it first.');
  loading?.abort();
  clearResult();
  file = f; total = ratio = 0;
  URL.revokeObjectURL(videoURL);
  videoURL = URL.createObjectURL(f);
  $('video').hidden = false;
  $('video').src = videoURL;
  $('info').textContent = `${f.name || 'Video from URL'} (${(f.size / MB).toFixed(1)} MB)`;
  $('go').disabled = false;
  if (f.size > 100 * MB) say('Large video: converting may use a lot of memory and can fail on phones.');
}
$('video').onloadedmetadata = () => {
  const v = $('video');
  total = isFinite(v.duration) ? v.duration : 0;
  ratio = v.videoWidth / v.videoHeight || 0;
  $('start').value = 0;
  $('end').value = $('dur').value = total ? Math.max(0.1, Math.floor(Math.min(total, 5) * 10) / 10) : 5;
  $('w').value = Math.min(480, v.videoWidth || 480);
  $('h').value = ratio ? Math.round($('w').value / ratio) : '';
};
$('video').onerror = () => {
  if (!file) return;
  $('video').hidden = true;
  say('Your browser can’t preview this format. You can still try converting it: set the times by hand.');
};

$('start').oninput = $('dur').oninput = () => $('end').value = round(+$('start').value + +$('dur').value);
$('end').oninput = () => $('dur').value = round($('end').value - $('start').value);
$('w').oninput = () => { if (ratio) $('h').value = Math.round($('w').value / ratio) || ''; };
$('h').oninput = () => { if (ratio && $('h').value) $('w').value = Math.round($('h').value * ratio); };

$('file').onchange = e => { setFile(e.target.files[0]); e.target.value = ''; };
const drop = $('drop');
addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
addEventListener('dragleave', () => drop.classList.remove('over'));
addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); if (!worker) setFile(e.dataTransfer.files[0]); });

$('load').onclick = async () => {
  let u;
  try { u = new URL($('url').value.trim()); if (!/^https?:$/.test(u.protocol)) throw 0; }
  catch { return say('Enter a full web address starting with https://'); }
  if (/(^|\.)(youtube\.com|youtu\.be|instagram\.com|facebook\.com|fb\.watch|tiktok\.com|x\.com|twitter\.com|vimeo\.com)$/.test(u.hostname))
    return say('Links from Twitter/X, YouTube, Instagram and similar sites can’t be converted. If you have permission to use the video, save it to your device, then tap Browse Video.');
  loading?.abort();
  const ctl = loading = new AbortController();
  $('load').disabled = true;
  say('Downloading video…');
  try {
    const r = await fetch(u, { signal: ctl.signal, credentials: 'omit' });
    if (!r.ok) throw new Error(`The website couldn’t provide that video. Check the link, or upload the file instead.`);
    const type = r.headers.get('content-type') || '';
    if (/text|json|image/.test(type)) { ctl.abort(); throw new Error('That link is a web page or other file, not a video. Use a direct video file link.'); }
    const parts = []; let got = 0;
    const reader = r.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.length;
      if (got > LIMIT) { ctl.abort(); throw new Error('That video is over 500 MB, too large for a browser.'); }
      parts.push(value);
      say(`Downloading video… ${(got / MB).toFixed(1)} MB`);
    }
    const name = u.pathname.split('/').pop() || 'video';
    setFile(new File(parts, name, { type: type.startsWith('video/') ? type : '' }));
  } catch (e) {
    if (e.name !== 'AbortError') say(e instanceof TypeError
      ? 'Couldn’t download it. Either the network failed or the website blocks other sites from reading its videos (CORS). If you have permission, save the video and upload it.'
      : e.message);
  }
  $('load').disabled = false;
};
$('url').onkeydown = e => { if (e.key === 'Enter') $('load').click(); };

function finish() {
  worker?.terminate(); // frees all FFmpeg memory, including input and output
  worker = null;
  $('busy').hidden = true;
  $('pick').inert = $('opts').inert = false;
}
function clearResult() {
  URL.revokeObjectURL(gifURL);
  $('gif').removeAttribute('src'); $('dl').removeAttribute('href');
  $('result').hidden = true;
}
const errors = {
  load: 'The converter didn’t load. Check your internet connection and try again.',
  convert: 'Conversion failed. The video may be unsupported or damaged, the start time may be past its end, or the device ran out of memory. Try a shorter clip or smaller width.'
};

$('opts').onsubmit = e => {
  e.preventDefault();
  if (!file || worker) return;
  const o = { file, start: +$('start').value, dur: +$('dur').value, fps: +$('fps').value,
    w: Math.round($('w').value), h: Math.round($('h').value), q: $('q').value, loop: $('loop').value };
  if (o.dur <= 0 || o.dur > 60) return say('Choose a duration between 0.1 and 60 seconds. End must be after start.');
  if (total && o.start >= total) return say('Start time is past the end of the video.');
  if (total) o.dur = Math.min(o.dur, total - o.start);
  if (o.w * (o.h || o.w) * o.fps * o.dur > 150e6) return say('This GIF would need too much memory. Reduce the duration, size or frame rate.');
  say(''); clearResult();
  $('video').pause();
  $('pick').inert = $('opts').inert = true;
  $('busy').hidden = false;
  $('bar').value = 0; $('pct').textContent = '0%';
  const fail = code => { finish(); say(errors[code] || errors.convert); };
  worker = new Worker('worker.js');
  worker.onerror = () => fail('convert');
  worker.onmessage = ({ data }) => {
    if (data.stage) $('stage').textContent = data.stage;
    if (data.pct !== undefined) { $('bar').value = data.pct; $('pct').textContent = Math.round(data.pct) + '%'; }
    if (data.error) fail(data.error);
    if (data.gif) {
      const blob = new Blob([data.gif], { type: 'image/gif' });
      finish();
      gifURL = URL.createObjectURL(blob);
      $('gif').src = $('dl').href = gifURL;
      $('size').textContent = 'File size: ' + (blob.size < MB ? Math.ceil(blob.size / 1024) + ' KB' : (blob.size / MB).toFixed(2) + ' MB');
      const shared = new File([blob], 'free-gif-maker.gif', { type: blob.type });
      $('share').hidden = !navigator.canShare?.({ files: [shared] });
      $('share').onclick = () => navigator.share({ files: [shared] }).catch(() => {});
      $('result').hidden = false;
      $('result').scrollIntoView();
    }
  };
  worker.postMessage(o);
};
$('cancel').onclick = () => { finish(); say('Conversion cancelled.'); };
$('again').onclick = () => {
  clearResult();
  URL.revokeObjectURL(videoURL);
  file = null;
  $('video').removeAttribute('src'); $('video').load(); $('video').hidden = true;
  $('opts').reset(); $('info').textContent = $('url').value = ''; $('go').disabled = true;
  say(''); scrollTo(0, 0);
};
