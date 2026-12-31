# Free GIF Maker
Video to GIF, entirely in the browser. Plain HTML, CSS and JavaScript. No build step, keys or backend.

## Files
`index.html`, `style.css`, `app.js` (interface), `worker.js` (conversion).

## Dependencies
Only `@ffmpeg/core@0.12.6`, loaded automatically from jsDelivr (about 31 MB, needs internet). Nothing to install.
FFmpeg core is GPL-licensed; see https://github.com/ffmpegwasm/ffmpeg.wasm

## Run locally
In this folder run `python -m http.server 8000` (or `npx serve`), then open http://localhost:8000.
Opening index.html directly from disk will not work.

## Deploy on GitHub Pages
1. Create a public repository and upload these files to its root.
2. Settings > Pages > Source: "Deploy from a branch", choose `main` and `/ (root)`, Save.
3. Your address appears on that page after a minute or two.

## Deploy on Cloudflare Pages
In the Cloudflare dashboard open Workers & Pages, create a Pages project with "direct upload" (drag in this folder), or connect the GitHub repository with no build command and output directory `/`.

## Limits
- 500 MB input, 60 second GIF; phones may manage much less.
- URLs must point to a video file on a server that allows cross-origin requests (CORS).
- Very old devices and in-app browsers may not work.
