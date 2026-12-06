import AdminPresence from "./AdminPresence";
import BulkDataPanel from "./BulkDataPanel";
import { BookOpen, Boxes, GraduationCap, UserRound, Plus, ArrowRight, ShieldCheck, Clock } from "lucide-react";

const clusterLabel = (id) => (id === "UNVERIFIED" ? "Pending verification" : String(id || "").replace("-", " "));

// of: what the percentage is out of (defaults to the rows' sum); null shows plain counts.
function Breakdown({ title, rows, of }) {
  const total = (of === undefined ? rows.reduce((sum, row) => sum + row.count, 0) : of) || 1;
  return (
    <div>
      <h3 className="mb-2 text-sm font-bold text-slate-800">{title}</h3>
      <ul className="flex flex-col gap-1.5 text-sm">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center justify-between gap-3 rounded border border-slate-200 bg-white px-3 py-1.5">
            <span className="min-w-0 truncate text-slate-700">{row.label}</span>
            <strong className="shrink-0 text-slate-900">
              {row.count} {of !== null && <span className="font-normal text-slate-500">({Math.round((row.count / total) * 100)}%)</span>}
            </strong>
          </li>
        ))}
        {!rows.length && <li className="text-slate-500">No data yet.</li>}
      </ul>
    </div>
  );
}

export default function AdminDashboard({ summary, stats, onNavigate, onQuickCreate, onImported, ownId }) {
  const recent = [...summary.students].sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))).slice(0, 4);
  const { registrations = {}, discrepancies = {} } = stats || {};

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
            <Breakdown title="Registration" of={summary.students.length} rows={[
              { label: "Started", count: registrations.started || 0 },
              { label: "Finalized", count: registrations.finalized || 0 },
            ]} />
            <Breakdown title="Clusters" rows={(stats.clusterDist || []).map((r) => ({ label: clusterLabel(r.cluster_id), count: r.count }))} />
            <Breakdown title="CRT / Non-CRT" rows={(stats.crtDist || []).map((r) => ({ label: r.category, count: r.count }))} />
            <Breakdown title="Placement" rows={(stats.placementDist || []).map((r) => ({ label: r.placement_status || "—", count: r.count }))} />
            <Breakdown title="Add-on" rows={(stats.addonDist || []).map((r) => ({ label: r.addon_status || "—", count: r.count }))} />
            <Breakdown title="Needs attention" of={null} rows={[
              { label: "Clusters not verified", count: discrepancies.unverifiedClusters || 0 },
              { label: "Course assignments without a section", count: discrepancies.missingSections || 0 },
            ]} />
          </div>
        </section>
      )}

      <AdminPresence admins={summary.admins} ownId={ownId} />
      <BulkDataPanel onImported={onImported} />
    </section>
  );
}
