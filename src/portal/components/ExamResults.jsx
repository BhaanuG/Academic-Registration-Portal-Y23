import { Fragment, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Award, ChevronDown } from "lucide-react";
import { request } from "../services/request";

const formatDate = (iso) => {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "";
};

const statusClass = (status) =>
  /^pass/i.test(status || "") ? "exam-status-pass" : status && status !== "-" ? "exam-status-fail" : "exam-status-none";

/** The terms of a record, in the order they were taken, each with its courses. */
function groupByTerm(courses) {
  const terms = [];
  for (const course of courses) {
    const label = [course.year, course.semester].filter(Boolean).join(" · ") || "Term not given";
    if (terms.at(-1)?.label !== label) terms.push({ label, courses: [] });
    terms.at(-1).courses.push(course);
  }
  return terms;
}

function CourseTable({ courses, showCredits = true }) {
  return (
    <div className="exam-table-wrap">
      <table className="exam-table">
        <thead>
          <tr>
            <th>Code</th>
            <th>Course</th>
            {showCredits && <th className="num">Credits</th>}
            <th>Grade</th>
            <th className="num">Grade point</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {courses.map((c) => (
            <tr key={`${c.code}-${c.year}-${c.semester}`}>
              <td className="mono">{c.code}</td>
              <td>{c.name || "—"}</td>
              {showCredits && <td className="num">{c.credits ?? "—"}</td>}
              <td>
                <strong>{c.grade || "—"}</strong>
                {c.discrepancy && (
                  <span className="exam-discrepancy" title={`CGPA sheet: ${c.cgpaGrade || "—"} · Semester results: ${c.semGrade || "—"}`}>
                    <AlertTriangle size={12} /> CGPA sheet {c.cgpaGrade || "—"}, semester results {c.semGrade || "—"}
                  </span>
                )}
              </td>
              <td className="num">{c.gradePoint ?? "—"}</td>
              <td>
                <span className={`exam-status ${statusClass(c.status)}`}>{c.status && c.status !== "-" ? c.status : "Not graded"}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * A student's exam results, read from the merged results workbook an admin imported.
 * Used on the student's Academic Overview and in the admin's student details.
 */
export default function ExamResults({ studentId, compact = false }) {
  const [state, setState] = useState({ loading: true, data: null, error: "" });
  const [open, setOpen] = useState(() => new Set());

  useEffect(() => {
    if (!studentId) return undefined;
    let live = true;
    setState({ loading: true, data: null, error: "" });
    request(`student-results?studentId=${encodeURIComponent(studentId)}`)
      .then(({ data }) => live && setState({ loading: false, data, error: "" }))
      .catch((err) => live && setState({ loading: false, data: null, error: err.message }));
    return () => {
      live = false;
    };
  }, [studentId]);

  const data = state.data;
  const terms = useMemo(() => groupByTerm((data?.courses || []).filter((c) => !c.valueAdded)), [data]);
  const valueAdded = useMemo(() => (data?.courses || []).filter((c) => c.valueAdded), [data]);
  const toggle = (key) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const body = () => {
    if (state.loading) return <p className="exam-empty">Loading exam results…</p>;
    if (state.error) return <p className="exam-empty exam-error">Exam results could not be loaded: {state.error}</p>;
    if (!data) return <p className="exam-empty">Exam results have not been published here yet.</p>;
    const tiles = [
      ["CGPA", data.cgpa ?? "—", "exam-kpi-blue"],
      ["Credits earned", data.creditsEarned, "exam-kpi-green"],
      ["Courses passed", `${data.passedCount} of ${data.courseCount}`, "exam-kpi-purple"],
      ["Not cleared", data.notPassedCount, data.notPassedCount ? "exam-kpi-red" : "exam-kpi-green"],
    ];
    if (data.valueAddedCount) tiles.push(["Value-added courses", `${data.valueAddedPassed} of ${data.valueAddedCount}`, "exam-kpi-amber"]);
    return (
      <>
        <div className={`exam-kpis ${compact ? "exam-kpis-compact" : ""}`}>
          {tiles.map(([label, value, tone]) => (
            <div key={label} className={`exam-kpi ${tone}`}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </div>
        {data.discrepancyCount > 0 && (
          <p className="exam-note">
            <AlertTriangle size={14} /> {data.discrepancyCount} {data.discrepancyCount === 1 ? "grade differs" : "grades differ"} between the CGPA sheet and the
            semester results. The grade shown is the one the university's merged sheet gives.
          </p>
        )}
        <div className="exam-terms">
          {terms.map((term) => {
            const credits = term.courses.reduce((sum, c) => sum + (/^pass/i.test(c.status || "") ? c.credits || 0 : 0), 0);
            const failed = term.courses.filter((c) => c.status && !/^pass/i.test(c.status)).length;
            const isOpen = open.has(term.label);
            return (
              <Fragment key={term.label}>
                <button type="button" className={`exam-term ${isOpen ? "open" : ""}`} onClick={() => toggle(term.label)} aria-expanded={isOpen}>
                  <span className="exam-term-label">{term.label}</span>
                  <span className="exam-term-meta">
                    {term.courses.length} courses · {credits} credits earned
                    {failed > 0 && <em> · {failed} not cleared</em>}
                  </span>
                  <ChevronDown size={16} />
                </button>
                {isOpen && <CourseTable courses={term.courses} />}
              </Fragment>
            );
          })}
          {valueAdded.length > 0 && (
            <>
              <button type="button" className={`exam-term ${open.has("vac") ? "open" : ""}`} onClick={() => toggle("vac")} aria-expanded={open.has("vac")}>
                <span className="exam-term-label">
                  <Award size={14} /> Value-added courses
                </span>
                <span className="exam-term-meta">{valueAdded.length} courses · no credits, not part of the CGPA</span>
                <ChevronDown size={16} />
              </button>
              {open.has("vac") && <CourseTable courses={valueAdded} showCredits={false} />}
            </>
          )}
        </div>
        <p className="exam-source">
          From the university's merged exam results{data.updated_at ? `, updated ${formatDate(data.updated_at)}` : ""}. For any correction, contact the Academic
          Cell.
        </p>
      </>
    );
  };

  return compact ? (
    <div className="exam-results exam-results-compact">{body()}</div>
  ) : (
    <section className="plain-section exam-results">
      <div className="section-title">
        <h2>Academic Record</h2>
      </div>
      {body()}
    </section>
  );
}
