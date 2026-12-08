import { useMemo, useState } from "react";
import { Download, Search, Users, X } from "lucide-react";
import OverlayPortal from "../../components/common/OverlayPortal";
import { toCsv } from "./bulkExport";

export const clusterLabel = (id) => (id === "UNVERIFIED" ? "Pending verification" : String(id || "").replace("-", " ") || "—");
const registrationLabel = (status) => (status === "FINALIZED" ? "Finalized" : status === "STARTED" ? "Started" : "Not started");

/** The columns of the list; `extra` columns are shown only for the boxes they explain. */
const COLUMNS = [
  ["Student ID", (p) => p.id, "mono"],
  ["Name", (p) => p.name || "—"],
  ["Cluster", (p) => clusterLabel(p.cluster_id)],
  ["Specialization", (p) => p.specialization || "—"],
  ["Type", (p) => p.student_type || "—"],
  ["Placement", (p) => p.placement_status || "—"],
  ["Add-on", (p) => p.addon_status || "—"],
  ["Registration", (p) => registrationLabel(p.registration)],
  ["CGPA", (p) => (p.cgpa ?? "—"), "num"],
];
const EXTRA = {
  missingSections: ["Assignments without a section", (p) => p.missingSections, "num"],
  notPassed: ["Courses not cleared", (p) => p.notPassed, "num"],
  credits: ["Credits earned", (p) => (p.credits ?? "—"), "num"],
};

/**
 * The students behind one figure on the dashboard: how many, who they are, searchable, and downloadable as CSV.
 * `list` is { title, subtitle, people, extra }.
 */
export default function StudentListDialog({ list, onClose, onOpenStudent }) {
  const [query, setQuery] = useState("");
  const columns = useMemo(() => [...COLUMNS, ...(list?.extra || []).map((key) => EXTRA[key])], [list]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!list) return [];
    return q ? list.people.filter((p) => columns.some(([, value]) => String(value(p)).toLowerCase().includes(q))) : list.people;
  }, [list, query, columns]);
  if (!list) return null;

  const download = () => {
    const rows = [columns.map(([label]) => label), ...shown.map((p) => columns.map(([, value]) => value(p)))];
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv" }));
    link.download = `CSE2-${list.title.replace(/[^A-Za-z0-9]+/g, "-")}-${new Date().toLocaleDateString("en-CA")}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  };

  return (
    <OverlayPortal isOpen onClose={onClose} className="clean-popup-backdrop" closeOnOutsideClick>
      <section className="clean-popup-card dashboard-list-card" role="dialog" aria-modal="true" aria-label={list.title} onClick={(e) => e.stopPropagation()}>
        <header className="clean-popup-header">
          <div className="clean-popup-header-icon">
            <Users size={20} className="text-white" />
          </div>
          <div className="clean-popup-header-text">
            <h3>{list.title}</h3>
            <p>
              {list.people.length} {list.people.length === 1 ? "student" : "students"}
              {list.subtitle ? ` · ${list.subtitle}` : ""}
            </p>
          </div>
          <button type="button" className="clean-popup-close-btn" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        <div className="dashboard-list-tools">
          <label className="dashboard-list-search">
            <Search size={15} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by ID, name or any column" aria-label="Search this list" autoFocus />
          </label>
          {query && (
            <span className="dashboard-list-count">
              {shown.length} of {list.people.length}
            </span>
          )}
          <button type="button" className="clean-popup-btn-dismiss dashboard-list-download" onClick={download} disabled={!shown.length}>
            <Download size={15} /> Download CSV
          </button>
        </div>

        <div className="clean-popup-body dashboard-list-body">
          {shown.length ? (
            <table className="dashboard-list-table">
              <thead>
                <tr>
                  <th className="num">#</th>
                  {columns.map(([label, , kind]) => (
                    <th key={label} className={kind || ""}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((p, i) => (
                  <tr key={p.id} onClick={onOpenStudent ? () => onOpenStudent(p.id) : undefined} className={onOpenStudent ? "clickable" : ""} title={onOpenStudent ? "Open in Students List" : undefined}>
                    <td className="num muted">{i + 1}</td>
                    {columns.map(([label, value, kind]) => (
                      <td key={label} className={kind || ""}>
                        {value(p)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="dashboard-list-empty">{list.people.length ? "No student in this list matches the search." : "No students in this list."}</p>
          )}
        </div>
      </section>
    </OverlayPortal>
  );
}
