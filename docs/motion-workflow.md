# Advanced motion workflow

- Select an animated key that has a following key on its track, then open **Curve**. Drag either handle, use arrow keys or enter X/Y coordinates. X remains in 0–1; Y supports anticipation and overshoot in −1–2. The preview scrubber reports interpolated progress and the physically clamped property value. Apply commits a single history step; Cancel leaves the project unchanged.
- Select a track and click **Retime** for a single channel, or choose all active-artboard channels. A shared span preserves relative timing. Target times are snapped to the current project FPS, with the exact project endpoint allowed; collisions are rejected, not silently overwritten. Reverse also reverses the outgoing easing, including hold/hold-start. Shift to playhead retains the span and requires enough project duration.
- Existing sub-frame key times are preserved when changing only the value or curve. Selecting a key or marker seeks its exact timestamp. Duplicate/copy/paste carries all numeric tracks; position keys are translated with the copied object. Pasting a longer animation extends the destination project duration.
- **Export → Export animated GIF** renders the active artboard using the same frame evaluator as SVG and PNG. Adaptive local palettes, GIF LZW, looping or one-shot output, cancellation and bounded encoded/pixel sizes are implemented. GIF only supports binary transparency and 256 palette entries (255 opaque colors plus transparency); 50 fps is the maximum practical GIF rate. Duration is rounded to centiseconds, with a minimum 20ms frame delay.
- The inspector's **Geometry measurements** section reports geometric outline bounds, approximate curved path length and signed outline area. It excludes strokes, masks, effects and actual glyph outlines; overlapping or self-intersecting paths are not measured as a rendered pixel union. Resizing rotated/flipped shapes keeps the opposite local corner fixed in world space.
- Set **In** and **Out** at the playhead to save a work area with the native project and recovery state. Changes are undoable. Playback starts inside the saved range, and the Export menu offers explicit work-area GIF, animated SVG and PNG sequence commands. PNG manifests distinguish absolute source time from relative output offset and include actual per-frame durations.
- **Export → Export WebM video / Export MP4 video** opens the video settings. Choose whole project, saved work area or a custom range; set even output dimensions, FPS, bitrate and the opaque background matte. Video is silent. WebCodecs encodes actual rendered project frames with microsecond timestamps and precise partial end-frame duration; WebM uses VP9 or VP8 and MP4 uses H.264 with AVC configuration. Containers are finite, seekable and MP4 is fast-start. Native encoder support is probed at the chosen settings; unavailable encoders are reported, never replaced with fake video files. Render cancellation discards incomplete video. Video is bounded to 1800 frames, 4096 per axis, 8.4 million pixels per frame, 1.8 billion total rendered pixels and 128 MiB encoded payload.
- Older builds may reject new hold-start easing or overshooting cubic Y values. Preserve the original project before moving it between versions. Lottie and editable animated SVG/GIF animation import are not implemented.

## Practical workflow

1. Open or create a project; switch to the Motion layout and select an unlocked layer.
2. Set duration and FPS. Add a channel key at the playhead; enable Auto-key before adjusting the inspector at another time. Drag keys or use keyboard step controls. Duration reductions require confirmation when keys or markers would be removed.
3. Open Curve to adjust the outgoing segment; use Retime for an atomic change, or reverse while preserving easing relationships. Preview and step through exact frames.
4. Use In/Out to save a range, and reset it to use the full timeline. Explicit range exports sample original source time, not a separately duplicated document. Retime and range changes remain undoable.
5. Export a native .svgstudio backup before sharing a flattened raster/video or sampled vector file.

## Output choices

| Need | Choose |
| --- | --- |
| Editable project and exact keys | .svgstudio |
| Self-contained vector animation (sampled) | Animated SVG |
| Transparent individual frames and timestamps | PNG sequence ZIP |
| Small looping raster animation | GIF |
| Silent web video | WebM, with native VP9/VP8 |
| Silent standard video container | MP4, with native H.264 only |

Use FPS, bitrate and dimensions appropriate to the destination. Video export limits are listed above and in [compatibility](compatibility.md). Video evaluates each frame within the requested source range; a final partial duration is represented at microsecond precision. Codec support is checked before rendering. MP4 container tests use actual synthetic H.264 samples; end-to-end H.264 encoding on target desktop WebViews needs separate validation. WebM browser tests decode, seek and measure actual rendered video. See [UI guide](custom-ui.md) for dialog controls and [roadmap](roadmap.md) for remaining audio, motion-path and format work.
