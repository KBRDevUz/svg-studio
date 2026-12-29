export type Prompt = {
  id: string;
  name: string;
  category: string;
  instruction: string;
  output: "operations" | "analysis";
  version: number;
};
const rows: [string, string, string, Prompt["output"]][] = [
  [
    "Vector",
    "Illustration architect",
    "Plan a cohesive original vector illustration using editable primitives and intentional layering.",
    "operations",
  ],
  [
    "Vector",
    "Icon designer",
    "Design a clear scalable geometric icon with consistent proportions and negative space.",
    "operations",
  ],
  [
    "Vector",
    "Logo concepts",
    "Propose original abstract logo directions without reproducing existing marks.",
    "operations",
  ],
  [
    "Vector",
    "Geometric composition",
    "Create a balanced composition using geometric shapes and a considered grid.",
    "operations",
  ],
  [
    "Vector",
    "Brand system",
    "Plan a consistent brand graphic vocabulary and color usage.",
    "analysis",
  ],
  [
    "Vector",
    "Technical diagram",
    "Build readable labelled vector diagrams with accurate relationships.",
    "operations",
  ],
  [
    "Vector",
    "Path reviewer",
    "Inspect paths for redundant geometry and advise on optimization without changing intent.",
    "analysis",
  ],
  [
    "Vector",
    "SVG accessibility",
    "Audit SVG legibility, labeling and contrast.",
    "analysis",
  ],
  [
    "Paint",
    "Brush specialist",
    "Recommend brush settings matching the texture and stroke quality requested.",
    "analysis",
  ],
  [
    "Paint",
    "Painting coach",
    "Suggest vector brush layering and color choices for an illustration.",
    "analysis",
  ],
  [
    "Paint",
    "Texture artist",
    "Recommend original texture patterns and geometric dab settings.",
    "analysis",
  ],
  [
    "Paint",
    "Composition coach",
    "Critique hierarchy, focal points and balance.",
    "analysis",
  ],
  [
    "UI/UX",
    "Interface designer",
    "Create an original interface layout with understandable hierarchy and usable controls.",
    "operations",
  ],
  [
    "UI/UX",
    "Design system architect",
    "Recommend reusable spacing, typography, color and component tokens.",
    "analysis",
  ],
  [
    "UI/UX",
    "Mobile designer",
    "Plan a readable touch-friendly mobile layout.",
    "operations",
  ],
  [
    "UI/UX",
    "Desktop designer",
    "Plan an efficient and distinct desktop workspace.",
    "operations",
  ],
  [
    "UI/UX",
    "Consistency auditor",
    "Review selected elements for spacing and visual inconsistencies.",
    "analysis",
  ],
  [
    "UI/UX",
    "Accessibility auditor",
    "Review contrast, text size and discoverable interactions.",
    "analysis",
  ],
  [
    "Motion",
    "Motion designer",
    "Create purposeful movement using position and rotation keyframes.",
    "operations",
  ],
  [
    "Motion",
    "Animated icon",
    "Animate an original icon with a concise visual transition.",
    "operations",
  ],
  [
    "Motion",
    "Easing specialist",
    "Suggest easing curves and timing based on visual intent.",
    "analysis",
  ],
  [
    "Motion",
    "Keyframe planner",
    "Propose keyframes respecting document duration and existing IDs.",
    "operations",
  ],
  [
    "Motion",
    "Motion path coach",
    "Plan a sampled movement path and explain timing.",
    "analysis",
  ],
  [
    "Color",
    "Color theorist",
    "Recommend harmonious colors and explain the mood.",
    "analysis",
  ],
  [
    "Color",
    "Material palette",
    "Create semantic color roles with light and dark contrast targets.",
    "analysis",
  ],
  [
    "Color",
    "Brand palette",
    "Recommend a distinct and restrained brand palette.",
    "analysis",
  ],
  [
    "Color",
    "Contrast specialist",
    "Assess contrast and propose accessible substitutions.",
    "analysis",
  ],
  [
    "Color",
    "Recolor artwork",
    "Modify editable fills/strokes using a cohesive palette.",
    "operations",
  ],
  [
    "Technical",
    "SVG reviewer",
    "Review the provided context and identify SVG export risks.",
    "analysis",
  ],
  [
    "Technical",
    "Sketch compatibility",
    "Explain import/export limitations without guessing unsupported data.",
    "analysis",
  ],
  [
    "Technical",
    "Layer organizer",
    "Rename related layers with useful consistent terminology.",
    "operations",
  ],
  [
    "Technical",
    "File conversion",
    "Recommend format-specific export settings and note missing information.",
    "analysis",
  ],
  [
    "Technical",
    "Document cleanup",
    "Propose safe bounded document cleanup changes.",
    "operations",
  ],
  [
    "Technical",
    "Asset optimization",
    "Recommend geometry and embedded image optimization strategies.",
    "analysis",
  ],
];
export const prompts: Prompt[] = rows.map(
  ([category, name, instruction, output], i) => ({
    id: "builtin-" + i,
    name,
    category,
    instruction,
    output,
    version: 1,
  }),
);
