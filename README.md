# VFX Studio Web (starter)

A browser-based VFX editor starter with:
- Three.js viewport and orbit camera
- Import video or still images and preview them on a 2D plane
- Original / pixelated image appearance modes with adjustable pixel size
- Export a processed still frame as PNG
- Adjustable chroma-key removal for green/blue/flat-color video backgrounds
- Basic Part and sample particle-effect creation
- PNG sequence export (most reliable route into Blender)
- Experimental WebM recording (alpha depends on browser support)
- Blender helper script to create a plane with a sequence texture

## Run locally
1. Install Node.js 18 or newer.
2. Open this folder in a terminal.
3. Run `npm start`.
4. Open `http://localhost:3000`.

Three.js is loaded from jsDelivr, so the browser needs an internet connection.

## Deploy
Push the folder to a GitHub repository. On Render choose **New > Web Service**, connect the repository, set:
- Build command: `npm install` (or leave empty; there are no dependencies)
- Start command: `npm start`

## Important limitations
- This starter includes chroma-key removal for a relatively uniform background. It does not yet include AI subject segmentation for arbitrary footage.
- Browser video codecs vary. MP4 H.264 is a good input choice in Chromium browsers.
- WebM alpha recording is experimental and must be checked in Blender. For predictable transparency, export PNG sequence.
- PNG frames are currently downloaded individually. For long clips, add ZIP packaging and/or server-side rendering in a later version.
- The editor is a working foundation, not a 100%-identical Roblox Studio clone. Advanced particle physics, curves, keyframe editor, AI background removal and one-click Blender integration are future modules.
