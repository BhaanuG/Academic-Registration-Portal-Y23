import { useState } from "react";
import AdminPresence from "./AdminPresence";
import BulkDataPanel from "./BulkDataPanel";
import StudentListDialog, { clusterLabel } from "./StudentListDialog";
import { BookOpen, Boxes, GraduationCap, UserRound, Plus, ArrowRight, ShieldCheck, Clock } from "lucide-react";

// The same rule the server counts by (src/lib/academic.js crtCategory), so a list always matches its box.
const crtCategory = (type) => (/^crt/i.test(type || "") ? "CRT" : /^noncrt/i.test(type || "") ? "NonCRT" : "Other");
const CGPA_BANDS = [
  ["9 and above", 9, Infinity],
  ["8 to 8.99", 8, 9],
  ["7 to 7.99", 7, 8],
  ["6 to 6.99", 6, 7],
  ["Below 6", -Infinity, 6],
];

// of: what the percentage is out of (defaults to the rows' sum); null shows plain counts.
// Every row is a button that lists the students behind its count.
function Breakdown({ title, rows, of, onOpen }) {
  const total = (of === undefined ? rows.reduce((sum, row) => sum + row.count, 0) : of) || 1;
  return (
    <div>
      <h3 className="mb-2 text-sm font-bold text-slate-800">{title}</h3>
      <ul className="flex flex-col gap-1.5 text-sm">
        {rows.map((row) => (
          <li key={row.label}>
            <button
              type="button"
              className="breakdown-row flex w-full items-center justify-between gap-3 rounded border border-slate-200 bg-white px-3 py-1.5 text-left"
              onClick={() => onOpen(title, row)}
              title={`Show the ${row.count} ${row.count === 1 ? "student" : "students"}`}
            >
              <span className="min-w-0 truncate text-slate-700">{row.label}</span>
              <strong className="shrink-0 text-slate-900">
                {row.count} {of !== null && <span className="font-normal text-slate-500">({Math.round((row.count / total) * 100)}%)</span>}
              </strong>
            </button>
          </li>
        ))}
        {!rows.length && <li className="text-slate-500">No data yet.</li>}
      </ul>
    </div>
  );
}

export default function AdminDashboard({ summary, stats, onNavigate, onQuickCreate, onImported, ownId }) {
  const recent = [...summary.students].sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))).slice(0, 4);
  const { registrations = {}, discrepancies = {}, examResults } = stats || {};
  const [list, setList] = useState(null);
  const people = stats?.people || [];
  const open = (title, row) =>
    setList({ title: `${title}: ${row.label}`, subtitle: row.subtitle, people: people.filter(row.match), extra: row.extra });
  const byValue = (field, value) => (p) => (p[field] ?? null) === (value ?? null);

  const statCards = [
    {
      key: "Students",
      category: "TOTAL REGISTERED STUDENTS",
      count: stats?.students ?? summary.students.length,
      icon: GraduationCap,
      accent: "blue",
      actionText: "Manage Students List →",
    },
    {
      key: "Faculty",
      category: "TOTAL FACULTY ALLOCATIONS",
      count: stats?.allocations ?? summary.faculty.length,
      icon: UserRound,
      accent: "indigo",
      actionText: "Manage Faculty Allocations →",
    },
    {
      key: "Buckets",
      category: "ACTIVE CURRICULUM BUCKETS",
      count: stats?.buckets ?? summary.buckets.length,
      icon: Boxes,
      accent: "amber",
      actionText: "Manage Curriculum Buckets →",
    },
    {
      key: "Courses",
      category: "TOTAL OFFERED COURSES",
      count: stats?.courses ?? summary.courses.length,
      icon: BookOpen,
      accent: "emerald",
      actionText: "Manage Course Catalog →",
    },
  ];

  return (
    <section className="admin-dashboard-container">
      <div className="admin-dashboard-header">
        <div>
          <span className="kicker">System Overview</span>
          <h1 className="admin-page-title">Registration Control Center</h1>
          <p className="admin-page-desc">
            Centralized monitoring for student enrollments, faculty component assignments, and active course curriculum.
          </p>
        </div>
      </div>

      {/* KPI Stats Grid matching the pill capsule card format */}
      <div className="admin-stat-grid">
        {statCards.map(({ key, category, count, icon: Icon, accent }) => (
          <div
            key={key}
            className={`admin-stat-pill-card accent-${accent}`}
            role="button"
            tabIndex={0}
            onClick={() => onNavigate(key)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onNavigate(key);
              }
            }}
          >
            <div className="stat-pill-body">
              <div className="stat-pill-main">
                <span className="stat-pill-category">{category}</span>
                <strong className="stat-pill-value">{count}</strong>
              </div>
              <div className={`stat-pill-icon-circle icon-circle-${accent}`}>
                <Icon size={20} />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="admin-dashboard-split">
        {/* Recent Student Activity Panel */}
        <section className="admin-panel admin-recent-panel">
          <div className="admin-panel-heading">
            <div>
              <span className="kicker">Student Directory</span>
              <h2>Recently Updated Students</h2>
            </div>
            <button
              type="button"
              className="secondary-btn btn-sm"
              onClick={() => onNavigate("Students")}
            >
              <span>View All Students</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="admin-recent-list">
            {recent.map((student) => (
              <div
                key={student.id}
                className="admin-recent-row"
                role="button"
                tabIndex={0}
                onClick={() => onNavigate("Students")}
              >
                <div className="admin-student-avatar">
                  {student.name?.split(" ").map((p) => p[0]).slice(0, 2).join("")}
                </div>
                <div className="admin-recent-info">
                  <strong>{student.name}</strong>
                  <small>{student.username} · {student.cluster || "Pending institutional verification"}</small>
                </div>
                <div className="admin-recent-badge">
                  <span>{student.residencyStatus || "Hosteler"}</span>
                </div>
              </div>
            ))}

            {!recent.length && (
              <div className="admin-empty-state">
                <Clock size={24} className="text-slate-400" />
                <p>No student records are currently registered in the database.</p>
              </div>
            )}
          </div>
        </section>

        {/* Common Quick Actions Panel */}
        <aside className="admin-panel admin-actions-panel">
          <div className="admin-panel-heading">
            <div>
              <span className="kicker">Administration Tasks</span>
              <h2>Quick Actions</h2>
            </div>
          </div>

          <div className="admin-actions-list">
            <button
              type="button"
              className="admin-action-btn"
              onClick={() => (onQuickCreate ? onQuickCreate("Students") : onNavigate("Students"))}
            >
              <div className="action-icon-wrap bg-blue-50 text-blue-600">
                <Plus size={18} />
              </div>
              <div className="action-info">
                <strong>Create Student Profile</strong>
                <span>Add new student registration record</span>
              </div>
            </button>

            <button
              type="button"
              className="admin-action-btn"
              onClick={() => (onQuickCreate ? onQuickCreate("Faculty") : onNavigate("Faculty"))}
            >
              <div className="action-icon-wrap bg-indigo-50 text-indigo-600">
                <UserRound size={18} />
              </div>
              <div className="action-info">
                <strong>Allocate Faculty Member</strong>
                <span>Assign teaching components to courses</span>
              </div>
            </button>

            <button
              type="button"
              className="admin-action-btn"
              onClick={() => (onQuickCreate ? onQuickCreate("Buckets") : onNavigate("Buckets"))}
            >
              <div className="action-icon-wrap bg-amber-50 text-amber-600">
                <Boxes size={18} />
              </div>
              <div className="action-info">
                <strong>Manage Academic Buckets</strong>
                <span>Configure registration groups and limits</span>
              </div>
            </button>

            <button
              type="button"
              className="admin-action-btn"
              onClick={() => (onQuickCreate ? onQuickCreate("Courses") : onNavigate("Courses"))}
            >
              <div className="action-icon-wrap bg-emerald-50 text-emerald-600">
                <BookOpen size={18} />
              </div>
              <div className="action-info">
                <strong>Add Course Offering</strong>
                <span>Register new course in academic catalog</span>
              </div>
            </button>
          </div>
        </aside>
      </div>

      {stats && (
        <section className="admin-panel mt-5">
          <div className="admin-panel-heading">
            <div>
              <span className="kicker">Registration Progress</span>
              <h2>Overview &amp; Breakdowns</h2>
            </div>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Breakdown title="Registration" of={summary.students.length} onOpen={open} rows={[
              { label: "Started", count: registrations.started || 0, match: (p) => p.registration !== null },
              { label: "Finalized", count: registrations.finalized || 0, match: (p) => p.registration === "FINALIZED" },
              { label: "Not started", count: Math.max(0, (stats.students || 0) - (registrations.started || 0)), match: (p) => p.registration === null },
            ]} />
            <Breakdown title="Clusters" onOpen={open} rows={(stats.clusterDist || []).map((r) => ({ label: clusterLabel(r.cluster_id), count: r.count, match: byValue("cluster_id", r.cluster_id) }))} />
            <Breakdown title="CRT / Non-CRT" onOpen={open} rows={(stats.crtDist || []).map((r) => ({ label: r.category, count: r.count, match: (p) => crtCategory(p.student_type) === r.category }))} />
            <Breakdown title="Placement" onOpen={open} rows={(stats.placementDist || []).map((r) => ({ label: r.placement_status || "—", count: r.count, match: byValue("placement_status", r.placement_status) }))} />
            <Breakdown title="Add-on" onOpen={open} rows={(stats.addonDist || []).map((r) => ({ label: r.addon_status || "—", count: r.count, match: byValue("addon_status", r.addon_status) }))} />
            <Breakdown title="Needs attention" of={null} onOpen={open} rows={[
              { label: "Clusters not verified", count: discrepancies.unverifiedClusters || 0, match: byValue("cluster_id", "UNVERIFIED") },
              {
                label: "Course assignments without a section",
                count: discrepancies.missingSections || 0,
                match: (p) => p.missingSections > 0,
                subtitle: `${discrepancies.missingSections || 0} course assignments`,
                extra: ["missingSections"],
              },
            ]} />
            {examResults && (
              <>
                <Breakdown
                  title={examResults.averageCgpa !== null ? `CGPA (average ${examResults.averageCgpa})` : "CGPA"}
                  onOpen={open}
                  rows={CGPA_BANDS.map(([label, min, max]) => ({
                    label,
                    count: examResults.bands?.find((b) => b.label === label)?.count || 0,
                    match: (p) => p.cgpa !== null && p.cgpa >= min && p.cgpa < max,
                    extra: ["credits", "notPassed"],
                  }))}
                />
                <Breakdown title="Exam results" of={null} onOpen={open} rows={[
                  { label: "Results loaded", count: examResults.students || 0, match: (p) => p.results, extra: ["credits", "notPassed"] },
                  { label: "With courses not cleared", count: examResults.notCleared || 0, match: (p) => p.notPassed > 0, extra: ["notPassed"] },
                  { label: "Results not loaded", count: examResults.missing || 0, match: (p) => !p.results },
                ]} />
              </>
            )}
          </div>
        </section>
      )}

      <StudentListDialog list={list} onClose={() => setList(null)} />
      <AdminPresence admins={summary.admins} ownId={ownId} />
      <BulkDataPanel onImported={onImported} />
    </section>
  );
}
