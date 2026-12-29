import { StudioSelect } from "./StudioControls";
import { useState } from "react";
import {
  Box,
  Plus,
  Copy,
  Link2,
  Unlink2,
  RefreshCw,
  Layers,
} from "lucide-react";
import {
  Document,
  activeBoard,
  constraintModes,
  ConstraintMode,
} from "./model";
import {
  createComponent,
  insertComponent,
  instanceOf,
  reviseInstance,
  updateMaster,
  setComponentConstraint,
} from "./components";
import { DialogShell } from "./WorkspaceDialogs";

export function ComponentStudio({
  doc,
  selected,
  apply,
  close,
}: {
  doc: Document;
  selected: string[];
  apply: (doc: Document, ids?: string[]) => void;
  close: () => void;
}) {
  const selectedLeaves = instanceOf(doc, selected),
    link = selectedLeaves[0]?.component;
  const defs = doc.components ?? [];
  const [choice, setChoice] = useState(link?.componentId ?? defs[0]?.id ?? "");
  const [variant, setVariant] = useState(
    link?.variantId ?? defs[0]?.variants[0]?.id ?? "",
  );
  const [name, setName] = useState("Component"),
    [variantName, setVariantName] = useState("Variant");
  const [w, setW] = useState(link?.w ?? 100),
    [h, setH] = useState(link?.h ?? 100),
    [error, setError] = useState("");
  const def = defs.find((c) => c.id === choice) ?? defs[0],
    v = def?.variants.find((v) => v.id === variant) ?? def?.variants[0];
  const master = defs.find((c) => c.id === link?.componentId);
  const selectedNode = activeBoard(doc).objects.find(
      (s) => selected.includes(s.id) && s.component,
    ),
    nodeId = selectedNode?.component?.nodeId;
  const masterVariant = master?.variants.find((v) => v.id === link?.variantId),
    constraint = nodeId ? masterVariant?.constraints?.[nodeId] : undefined;
  const applyConstraint = (
    axis: "horizontal" | "vertical",
    value: ConstraintMode,
  ) =>
    run(() =>
      apply(
        setComponentConstraint(doc, selected, {
          horizontal: constraint?.horizontal ?? "scale",
          vertical: constraint?.vertical ?? "scale",
          [axis]: value,
        }),
      ),
    );

  const run = (fn: () => void) => {
    try {
      fn();
      setError("");
    } catch (e) {
      setError(String(e));
    }
  };
  return (
    <DialogShell
      title="Live Components"
      icon={<Box size={18} />}
      close={close}
      wide
    >
      <div className="component-studio">
        <section>
          <h3>
            <Layers size={17} /> Component library
          </h3>
          <div className="component-create">
            <label>
              Master name
              <input
                aria-label="Component name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <button
              className="primary"
              disabled={!selected.length || !!link}
              onClick={() =>
                run(() => {
                  const r = createComponent(doc, selected, name);
                  apply(r.doc, r.ids);
                  setChoice(r.component);
                  setVariant(r.doc.components!.at(-1)!.variants[0].id);
                  setW(r.doc.components!.at(-1)!.variants[0].width);
                  setH(r.doc.components!.at(-1)!.variants[0].height);
                })
              }
            >
              <Plus size={15} /> Create from selection
            </button>
          </div>
          {defs.length === 0 ? (
            <p className="component-empty">
              Select artwork to create a reusable master. Insert instances on
              any artboard; master updates propagate to all linked instances.
            </p>
          ) : (
            <div className="component-library-list">
              {defs.map((c) => (
                <button
                  key={c.id}
                  className={def?.id === c.id ? "active" : ""}
                  onClick={() => {
                    setChoice(c.id);
                    setVariant(c.variants[0].id);
                  }}
                >
                  <Box size={18} />
                  <span>
                    <b>{c.name}</b>
                    <small>
                      {c.variants.length} variant
                      {c.variants.length === 1 ? "" : "s"} ·{" "}
                      {c.variants[0].objects.length} layers
                    </small>
                  </span>
                </button>
              ))}
            </div>
          )}
          {def && v && (
            <>
              <label>
                Variant
                <StudioSelect
                  aria-label="Library component variant"
                  value={v.id}
                  onChange={(e) => setVariant(e.target.value)}
                >
                  {def.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </StudioSelect>
              </label>
              <button
                className="primary"
                onClick={() =>
                  run(() => {
                    const b = activeBoard(doc),
                      r = insertComponent(
                        doc,
                        def.id,
                        v.id,
                        Math.max(0, (b.width - v.width) / 2),
                        Math.max(0, (b.height - v.height) / 2),
                      );
                    apply(r.doc, r.ids);
                    setW(v.width);
                    setH(v.height);
                  })
                }
              >
                <Copy size={15} /> Insert linked instance
              </button>
            </>
          )}
        </section>
        <section>
          <h3>
            <Link2 size={17} /> Selected instance
          </h3>
          {!link ? (
            <p className="component-empty">
              Select a linked layer to inspect its instance, update the master,
              switch variants or detach it.
            </p>
          ) : (
            <>
              <p>
                <b>{master?.name}</b> · {selectedLeaves.length} layers ·{" "}
                {selectedLeaves.reduce(
                  (n, s) => n + s.component!.overrides.length,
                  0,
                )}{" "}
                overrides
              </p>
              <label>
                Instance variant
                <StudioSelect
                  aria-label="Instance variant"
                  value={link.variantId}
                  onChange={(e) =>
                    run(() => {
                      const variantId = e.target.value,
                        r = reviseInstance(doc, selected, "variant", variantId);
                      apply(r.doc, r.ids);
                    })
                  }
                >
                  {master?.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </StudioSelect>
              </label>
              <h3>Responsive layer constraints</h3>
              <p className="component-empty">
                Selected node: {selectedNode?.name}. Applies to the same master
                node in all instances.
              </p>
              <div className="component-dimensions">
                <label>
                  Horizontal
                  <StudioSelect
                    aria-label="Horizontal constraint"
                    value={constraint?.horizontal ?? "scale"}
                    onChange={(e) =>
                      applyConstraint(
                        "horizontal",
                        e.target.value as ConstraintMode,
                      )
                    }
                  >
                    {constraintModes.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </StudioSelect>
                </label>
                <label>
                  Vertical
                  <StudioSelect
                    aria-label="Vertical constraint"
                    value={constraint?.vertical ?? "scale"}
                    onChange={(e) =>
                      applyConstraint(
                        "vertical",
                        e.target.value as ConstraintMode,
                      )
                    }
                  >
                    {constraintModes.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </StudioSelect>
                </label>
              </div>
              <div className="component-dimensions">
                <label>
                  Width
                  <input
                    aria-label="Instance width"
                    type="number"
                    min={1}
                    max={16384}
                    value={w}
                    onChange={(e) => setW(+e.target.value)}
                  />
                </label>
                <label>
                  Height
                  <input
                    aria-label="Instance height"
                    type="number"
                    min={1}
                    max={16384}
                    value={h}
                    onChange={(e) => setH(+e.target.value)}
                  />
                </label>
              </div>
              <button
                onClick={() =>
                  run(() => {
                    const r = reviseInstance(
                      doc,
                      selected,
                      "resize",
                      undefined,
                      { w, h },
                    );
                    apply(r.doc, r.ids);
                  })
                }
              >
                Resize instance
              </button>
              <button
                onClick={() =>
                  run(() => {
                    const r = reviseInstance(doc, selected, "reset");
                    apply(r.doc, r.ids);
                  })
                }
              >
                <RefreshCw size={15} /> Reset overrides
              </button>
              <button
                onClick={() =>
                  run(() => {
                    const r = updateMaster(doc, selected);
                    apply(
                      r.doc,
                      selectedLeaves.map((s) => s.id),
                    );
                  })
                }
              >
                <Link2 size={15} /> Update master from instance
              </button>
              <label>
                New variant name
                <input
                  aria-label="New variant name"
                  value={variantName}
                  onChange={(e) => setVariantName(e.target.value)}
                />
              </label>
              <button
                onClick={() =>
                  run(() => {
                    const r = updateMaster(
                      doc,
                      selected,
                      variantName || "Variant",
                    );
                    apply(
                      r.doc,
                      selectedLeaves.map((s) => s.id),
                    );
                    setChoice(link.componentId);
                    setVariant(r.variant);
                  })
                }
              >
                <Plus size={15} /> Save as new variant
              </button>
              <button
                onClick={() =>
                  run(() => {
                    const r = reviseInstance(doc, selected, "detach");
                    apply(r.doc, r.ids);
                  })
                }
              >
                <Unlink2 size={15} /> Detach instance
              </button>
            </>
          )}
        </section>
      </div>
      {error && (
        <div className="paint-bottom" role="alert">
          {error}
        </div>
      )}
    </DialogShell>
  );
}
