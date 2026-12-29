# Development roadmap and release gates

This matrix tracks the 32-section product brief. "Partial" means a real implemented subset exists, not that the requested professional system is complete. The next release is gated on further implementation and test evidence.

| Brief section | Current status | Remaining work |
| --- | --- | --- |
| 1 Product identity | Established | Product polish and onboarding; supplied logo integrated. |
| 2 Architecture | Partial | Native geometry crate added; deeper Rust engine, shared WASM runtime, deeper WebGPU coverage (initial WGSL backend and WebGL2 implemented), platform adapters, mobile. |
| 3 Professional UI | Partial | Design/Motion/Paint layouts, project hub, command palette and preferences implemented; dockable panels, shortcuts customization and touch QA remain. |
| 4 Document | Partial | Named pages, artboards, templates and local recent snapshots implemented; native atomic save, tabs, revisions, recovery safeguards remain; IndexedDB quota fallback implemented. |
| 5 Vector engine | Partial | Exact curve topology, offset, stroke outline, alpha/live masks (outline clip geometry implemented), live boolean groups and precision transforms. |
| 6 30+ vector tools | Partial | Complete requested tool catalog, knife/scissor workflows and precision/interaction QA. |
| 7 40+ brushes | 48 procedural presets | Physical paint, imported custom tip assets, dynamics, advanced stroke editing and realistic stylus QA. |
| 8 30+ paint tools | Partial | 45 real RGBA8 tools, freeform/elliptical/wand masks, selected-pixel move, multilayer compositing, 12 blend modes and material-aware approximate wet-pigment simulation implemented; advanced masks, pressure-device QA, accurate fluid/pigment physical modeling remain. |
| 9 Color management | Partial | ICC, calibrated CMYK, spot/process colors, soft proof, print workflows and color history. |
| 10 Gradient/material | Partial | Mesh/conic gradients, advanced editing, procedural materials and effects. |
| 11 Typography | Partial | Rich text ranges implemented; professional font management, shaping, text-on-path, advanced layout and typography remain. |
| 12 Objects/layers | Partial | Outline clipping and basic blend modes implemented; independent group transforms, alpha/live masks, dependencies and constraints remain. |
| 13 Animation | Partial | Full channel set, curves editor, motion paths, markers, loops, visibility, audio/video and export parity. |
| 14 Sketch | Partial, high priority | Editable ZIP writer, pinned v146 schema, outline masks, shared style export references, nested overrides, mixed runs and asset deduplication implemented; real fixture matrix, native Sketch open, native live symbols, simple responsive resize, bitmap/shared layer style overrides, uniform alpha mask snapshots and raster stack metadata implemented; variable alpha masks, advanced transformed instances/overrides and full multi-version fidelity remain. |
| 15 Import/export | Partial | SVG/PNG artboard batch ZIP implemented; PDF, vector interchange, optimized SVG, animated formats and video remain. |
| 16 Asset/icon studio | Partial | Local reusable assets and style library implemented; linked component library implemented; icon export and advanced management remain. |
| 17 AI infrastructure | Partial | Live API tests, secure OS vault, custom structured provider support, multimodal workflows, advanced history. |
| 18 Prompt library | 34 templates | User libraries, prompt editing/versioning, richer context and export. |
| 19 MCP | Partial | OAuth, stdio client, full transport compatibility, live document integration and richer capabilities. |
| 20 Plugins | Partial | Professional SDK, docs, permission audit, signing, update distribution and independent sandbox review. |
| 21 Components/design systems | Partial | Local tokens, live masters/instances, variants, overrides, master updates and five responsive constraint modes per axis implemented; nested dependency graph, automatic layout and richer instance editing remain. |
| 22 Workflow | Partial | Command palette and project presets implemented; keyboard configuration, batch automation and guides remain. |
| 23 Cloud/collaboration | Open/optional | Identity, sync, conflict resolution, shared editing and privacy design. |
| 24 Performance | Partial | Canvas2D spatial index, WebGL2 shaders, native bitmap texture cache and ordered fallback implemented; WGSL WebGPU batches supported vectors and caches native bitmap textures with pinned LRU budgets and ordered fallback; physical GPU stress/driver matrix, advanced batching and large-scene benchmarks remain. |
| 25 Security/integrity | Partial | Further adversarial imports, native storage safety, key vault, dependency review and fuzzing. |
| 26 Accessibility | Partial | Keyboard-only, screen readers, contrast, touch and usability tests. |
| 27 QA | Partial | Unit/browser/Rust regressions exist; expand fixtures, visual regression, cross-platform runtime and install/uninstall smoke. |
| 28 Roadmap | Maintained | Revise based on evidence. |
| 29 Development rules | Active | No fake controls or premature release claims. |
| 30 First actions | Started | Keep auditing all real subsystem behavior. |
| 31 First working release | Not released | Finish agreed scope, run manual CI, inspect exact artifacts, smoke test and obtain release approval. |
| 32 Final standard | Not achieved | Full professional scope remains a multi-phase engineering effort. |

## Release gate

1. Finish scope and document known limitations without claiming untested features.
2. Verify strict type checking, unit tests, native model parity, browser workflows, import safety, and real-world compatibility fixtures.
3. Dispatch the manual CI workflow only when release preparation is authorized.
4. Check exact commit and platform builds; exercise installers and native startup/shutdown, core editor flows, smoke exports and accessibility on the target systems.
5. Review third-party license notices and provide corresponding source with distribution. Sign/notarize where applicable.
6. Only then tag/publish a version and verified artifacts with release notes.
