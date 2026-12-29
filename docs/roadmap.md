# Development roadmap and release gates

This matrix tracks the 32-section product brief. "Partial" means a real implemented subset exists, not that the requested professional system is complete. The next release is gated on further implementation and test evidence.

| Brief section | Current status | Remaining work |
| --- | --- | --- |
| 1 Product identity | Established | Product polish, onboarding, brand assets. |
| 2 Architecture | Partial | Deeper Rust engine crates, shared WASM runtime, GPU backend, platform adapters, mobile. |
| 3 Professional UI | Partial | Responsive/dockable workspaces, commands, customizable layout, preferences and richer panels. |
| 4 Document | Partial | Native atomic save, pages, tabs, templates, recent files, revisions, recovery safeguards. |
| 5 Vector engine | Partial | Exact curve topology, offset, stroke outline, masks, clipping, live boolean groups and precision transforms. |
| 6 30+ vector tools | Partial | Complete requested tool catalog, knife/scissor workflows and precision/interaction QA. |
| 7 40+ brushes | 48 procedural presets | Physical paint, imported custom tip assets, dynamics, advanced stroke editing and realistic stylus QA. |
| 8 30+ paint tools | Partial | Dedicated raster paint engine, selection and masking, eraser, smudge, blur, clone and retouching. |
| 9 Color management | Partial | ICC, calibrated CMYK, spot/process colors, soft proof, print workflows and color history. |
| 10 Gradient/material | Partial | Mesh/conic gradients, advanced editing, procedural materials and effects. |
| 11 Typography | Partial | Professional font management, shaping, text-on-path, typography controls and text styles. |
| 12 Objects/layers | Partial | Independent group transforms, masks, blend modes, dependencies and constraints. |
| 13 Animation | Partial | Full channel set, curves editor, motion paths, markers, loops, visibility, audio/video and export parity. |
| 14 Sketch | Partial, high priority | Real fixture matrix, fidelity, symbols/styles/overrides, version support, save/export round-trip. |
| 15 Import/export | Partial | PDF, vector interchange formats, optimized SVG, animated formats, video and batch export. |
| 16 Asset/icon studio | Open | Libraries, searchable assets, reusable symbols, icon export and management. |
| 17 AI infrastructure | Partial | Live API tests, secure OS vault, custom structured provider support, multimodal workflows, advanced history. |
| 18 Prompt library | 34 templates | User libraries, prompt editing/versioning, richer context and export. |
| 19 MCP | Partial | OAuth, stdio client, full transport compatibility, live document integration and richer capabilities. |
| 20 Plugins | Partial | Professional SDK, docs, permission audit, signing, update distribution and independent sandbox review. |
| 21 Components/design systems | Open | Component instances, variants, tokens, constraints and reuse. |
| 22 Workflow | Partial | Command palette, keyboard configuration, presets, batch automation and professional guides. |
| 23 Cloud/collaboration | Open/optional | Identity, sync, conflict resolution, shared editing and privacy design. |
| 24 Performance | Open | Large artwork benchmarks, spatial index, incremental rendering/GPU, memory/latency budgets. |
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
