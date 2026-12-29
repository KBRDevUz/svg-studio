import { CompatibilityReport } from "./sketch";
import { download } from "./format";
import { X, Download, FileCheck } from "lucide-react";
export function SketchReport({
  report,
  close,
}: {
  report: CompatibilityReport;
  close: () => void;
}) {
  return (
    <div className="modal-backdrop">
      <section
        role="dialog"
        aria-label="Sketch compatibility report"
        className="studio-modal"
      >
        <header>
          <div>
            <FileCheck size={20} /> Sketch compatibility report
          </div>
          <button onClick={close} title="Close report">
            <X size={18} />
          </button>
        </header>
        <div className="report-summary">
          <div>
            <strong>{report.imported}</strong>
            <span>Editable layers</span>
          </div>
          <div>
            <strong>{report.partial}</strong>
            <span>Partial notes</span>
          </div>
          <div>
            <strong>{report.unsupported}</strong>
            <span>Unsupported notes</span>
          </div>
        </div>
        <p>
          Source version: {report.sourceVersion}. The original Sketch file is
          unchanged.
        </p>
        <div className="report-notes">
          {report.notes.map((n, i) => (
            <div key={i}>
              <span className={"report-level " + n.level}>{n.level}</span>
              <div>
                <b>{n.layer}</b>
                <p>{n.message}</p>
              </div>
            </div>
          ))}
        </div>
        <footer>
          <button
            className="sub-button"
            onClick={() =>
              download(
                "sketch-compatibility.json",
                new Blob([JSON.stringify(report, null, 2)], {
                  type: "application/json",
                }),
              )
            }
          >
            <Download size={14} /> Export report
          </button>
          <button className="primary-button" onClick={close}>
            Continue editing
          </button>
        </footer>
      </section>
    </div>
  );
}
