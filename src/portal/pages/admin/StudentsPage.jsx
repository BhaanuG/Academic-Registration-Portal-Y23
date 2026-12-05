import { useState, useMemo, useEffect } from "react";
import {
  Pencil,
  Plus,
  RefreshCcw,
  Search,
  Trash2,
  KeyRound,
  ArrowUpDown,
  GraduationCap,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toTitleCase } from "../../utils/validation";
import { request } from "../../services/request";
import Select from "../../components/common/Select";
import OverlayPortal from "../../components/common/OverlayPortal";

export default function StudentsPage({
  records,
  onRefresh,
  onAdd,
  onEdit,
  onDelete,
  onResetPassword,
  loading,
  status,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("username");
  const [sortOrder, setSortOrder] = useState("asc");
  const [clusterFilter, setClusterFilter] = useState("all");
  const [residencyFilter, setResidencyFilter] = useState("all");
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [studentAcademicData, setStudentAcademicData] = useState(null);
  const [loadingAcademicData, setLoadingAcademicData] = useState(false);
  const [clickPos, setClickPos] = useState(null);

  // Fetch live academic subjects, buckets and sections when a student is selected
  useEffect(() => {
    if (!selectedStudent || !selectedStudent.username) {
      setStudentAcademicData(null);
      return;
    }
    setLoadingAcademicData(true);
    let current = true; // an answer for a student who is no longer open is ignored
    request(`student-subjects?studentId=${encodeURIComponent(selectedStudent.username)}`)
      .then((res) => current && setStudentAcademicData(Array.isArray(res.data) ? res.data : []))
      .catch(() => current && setStudentAcademicData([]))
      .finally(() => current && setLoadingAcademicData(false));
    return () => {
      current = false;
    };
  }, [selectedStudent]);

  const [selectedIds, setSelectedIds] = useState(new Set());

  const handleToggleSelectAll = () => {
    if (selectedIds.size === paginatedRecords.length && paginatedRecords.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(paginatedRecords.map((s) => s.id)));
    }
  };

  const handleToggleSelectRow = (id, e) => {
    e.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleRowClick = (student) => {
    setSelectedStudent(student);
  };

  // Pagination to completely eliminate lag with thousands of records
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        setSelectedStudent(null);
      }
    };
    if (selectedStudent) {
      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener("keydown", handleKeyDown);
    }
  }, [selectedStudent]);

  // Reset to page 1 whenever filters or search change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, clusterFilter, residencyFilter, pageSize]);

  const filteredAndSorted = useMemo(() => {
    let result = [...records];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (s) =>
          s.name?.toLowerCase().includes(q) ||
          s.username?.toLowerCase().includes(q) ||
          s.universityEmail?.toLowerCase().includes(q) ||
          s.personalEmail?.toLowerCase().includes(q) ||
          s.mobileNumber?.toLowerCase().includes(q) ||
          s.residencyStatus?.toLowerCase().includes(q) ||
          s.counselor?.name?.toLowerCase().includes(q) ||
          s.counselor?.employeeId?.toLowerCase().includes(q)
      );
    }

    if (clusterFilter !== "all") {
      result = result.filter((s) => s.cluster === clusterFilter);
    }

    if (residencyFilter !== "all") {
      result = result.filter((s) => s.residencyStatus === residencyFilter);
    }

    result.sort((a, b) => {
      let valA = a[sortBy] || "";
      let valB = b[sortBy] || "";

      if (typeof valA === "string") valA = valA.toLowerCase();
      if (typeof valB === "string") valB = valB.toLowerCase();

      if (valA < valB) return sortOrder === "asc" ? -1 : 1;
      if (valA > valB) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });

    return result;
  }, [records, searchQuery, clusterFilter, residencyFilter, sortBy, sortOrder]);

  // Paginated slice
  const totalRecords = filteredAndSorted.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedRecords = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredAndSorted.slice(start, start + pageSize);
  }, [filteredAndSorted, safeCurrentPage, pageSize]);

  const toggleSort = (field) => {
    if (sortBy === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(field);
      setSortOrder("asc");
    }
  };

  const clearFilters = () => {
    setSearchQuery("");
    setClusterFilter("all");
    setResidencyFilter("all");
    setCurrentPage(1);
  };

  const hasActiveFilters = searchQuery || clusterFilter !== "all" || residencyFilter !== "all";

  return (
    <section className="admin-records-container">
      {/* Page Header */}
      <div className="admin-records-header">
        <div>
          <span className="kicker">Student Directory</span>
          <h1 className="admin-page-title">Students Management</h1>
          <p className="admin-page-desc">
            Manage enrolled student profiles, cohort cluster allocations, and contact verification.
          </p>
        </div>
        <div className="admin-header-actions">
          <button type="button" className="primary-btn" onClick={onAdd}>
            <Plus size={16} />
            <span>Add Student Profile</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="admin-filter-bar">
        <div className="admin-search-box">
          <Search size={16} />
          <input
            type="text"
            className="admin-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by student name, ID, contact, residency..."
          />
          {searchQuery && (
            <button
              type="button"
              className="text-slate-400 hover:text-slate-600 p-1"
              onClick={() => setSearchQuery("")}
            >
              <X size={14} />
            </button>
          )}
        </div>

        <Select
          className="admin-filter-select"
          value={clusterFilter}
          onChange={(e) => setClusterFilter(e.target.value)}
        >
          <option value="all">All Clusters</option>
          <option value="Cluster 1">Cluster 1</option>
          <option value="Cluster 2">Cluster 2</option>
        </Select>

        <Select
          className="admin-filter-select"
          value={residencyFilter}
          onChange={(e) => setResidencyFilter(e.target.value)}
        >
          <option value="all">All Residency</option>
          <option value="Hosteler">Hosteler</option>
          <option value="Day Scholar">Day Scholar</option>
        </Select>

        <div className="admin-filter-meta">
          {hasActiveFilters && (
            <button type="button" className="admin-clear-filter-btn" onClick={clearFilters}>
              Reset filters
            </button>
          )}
          <button type="button" className="secondary-btn btn-sm" onClick={onRefresh}>
            <RefreshCcw size={14} />
            <span>Refresh</span>
          </button>
          <span className="admin-record-counter">
            <strong>{filteredAndSorted.length}</strong> records
          </span>
        </div>
      </div>

      {status && (
        <div className="admin-status-toast">
          <span>{status}</span>
        </div>
      )}

      {/* Strictly Formatted Students Data Table with Full Grid Borderlines */}
      <div className="admin-table-container">
        <table className="admin-data-table admin-grid-bordered">
          <thead>
            <tr>
              <th style={{ width: "4%", textAlign: "center" }}>
                <input
                  type="checkbox"
                  aria-label="Select all students on current page"
                  checked={paginatedRecords.length > 0 && selectedIds.size === paginatedRecords.length}
                  onChange={handleToggleSelectAll}
                  style={{ cursor: "pointer", width: "16px", height: "16px" }}
                />
              </th>
              <th style={{ width: "6%", textAlign: "center" }}>
                <span>SL NO</span>
              </th>
              <th
                onClick={() => toggleSort("username")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleSort("username");
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Sort by Student ID, currently ${sortBy === "username" ? sortOrder : "none"}`}
                className="sortable-th"
                style={{ width: "16%" }}
              >
                <div className="th-content">
                  <span>STUDENT ID</span>
                  <ArrowUpDown size={13} className={sortBy === "username" ? "text-blue-600" : "text-slate-400"} />
                </div>
              </th>
              <th
                onClick={() => toggleSort("name")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleSort("name");
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Sort by Student Name, currently ${sortBy === "name" ? sortOrder : "none"}`}
                className="sortable-th"
                style={{ width: "28%" }}
              >
                <div className="th-content">
                  <span>NAME</span>
                  <ArrowUpDown size={13} className={sortBy === "name" ? "text-blue-600" : "text-slate-400"} />
                </div>
              </th>
              <th
                onClick={() => toggleSort("mobileNumber")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleSort("mobileNumber");
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Sort by Contact Number, currently ${sortBy === "mobileNumber" ? sortOrder : "none"}`}
                className="sortable-th"
                style={{ width: "20%" }}
              >
                <div className="th-content">
                  <span>CONTACT NUMBER</span>
                  <ArrowUpDown size={13} className={sortBy === "mobileNumber" ? "text-blue-600" : "text-slate-400"} />
                </div>
              </th>
              <th
                onClick={() => toggleSort("residencyStatus")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleSort("residencyStatus");
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Sort by Residency Status, currently ${sortBy === "residencyStatus" ? sortOrder : "none"}`}
                className="sortable-th"
                style={{ width: "14%" }}
              >
                <div className="th-content">
                  <span>RESIDENCY</span>
                  <ArrowUpDown size={13} className={sortBy === "residencyStatus" ? "text-blue-600" : "text-slate-400"} />
                </div>
              </th>
              <th style={{ width: "14%", textAlign: "center" }}>
                <span>ACTIONS</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {paginatedRecords.map((student, index) => {
              const serialNo = (safeCurrentPage - 1) * pageSize + index + 1;
              return (
                <tr
                  key={student.id}
                  className={`admin-table-row ${selectedStudent?.id === student.id ? "row-selected" : ""} ${selectedIds.has(student.id) ? "row-checked" : ""}`}
                >
                  {/* Select Checkbox */}
                  <td style={{ textAlign: "center" }} onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Select student ${student.username}`}
                      checked={selectedIds.has(student.id)}
                      onChange={(e) => handleToggleSelectRow(student.id, e)}
                      style={{ cursor: "pointer", width: "15px", height: "15px" }}
                    />
                  </td>

                  {/* 1. SL NO */}
                  <td style={{ textAlign: "center", fontWeight: "600", color: "#64748b" }}>
                    {serialNo}
                  </td>

                  {/* 2. STUDENT ID */}
                  <td onClick={(e) => handleRowClick(student, e)} className="clickable-td">
                    <span className="font-mono font-bold text-slate-900 tracking-wide text-xs">
                      {student.username}
                    </span>
                  </td>

                  {/* 3. NAME */}
                  <td onClick={(e) => handleRowClick(student, e)} className="clickable-td">
                    <div className="admin-cell-user">
                      <div className="admin-avatar-sm">
                        <GraduationCap size={15} />
                      </div>
                      <div>
                        <strong className="capitalize">{toTitleCase(student.name)}</strong>
                      </div>
                    </div>
                  </td>

                  {/* 4. CONTACT NUMBER */}
                  <td onClick={(e) => handleRowClick(student, e)} className="clickable-td">
                    <span className="font-medium text-slate-800 text-xs">
                      {student.mobileNumber || "—"}
                    </span>
                  </td>

                  {/* 5. RESIDENCY */}
                  <td>
                    <span className="admin-residency-pill">{student.residencyStatus || "Hosteler"}</span>
                  </td>

                  {/* 6. CRUD ACTIONS */}
                  <td style={{ textAlign: "center" }}>
                    <div className="admin-row-actions justify-center">
                      <button
                        type="button"
                        className="admin-action-btn edit-btn"
                        onClick={() => onResetPassword && onResetPassword(student)}
                        title="Reset password to mobile number"
                      >
                        <KeyRound size={15} />
                      </button>
                      <button
                        type="button"
                        className="admin-action-btn edit-btn"
                        onClick={() => onEdit(student)}
                        title="Edit student"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="admin-action-btn delete-btn"
                        onClick={() => onDelete(student)}
                        title="Delete student"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}

            {paginatedRecords.length === 0 && (
              <tr>
                <td colSpan={6} className="admin-empty-table">
                  <div className="admin-empty-state">
                    <GraduationCap size={32} className="text-slate-300" />
                    <strong>No student records found</strong>
                    <p>Try modifying your search query or cluster filter.</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls - Eliminates Lag Effortlessly */}
      {totalRecords > 0 && (
        <div className="admin-pagination-bar">
          <div className="pagination-info">
            Showing <strong>{(safeCurrentPage - 1) * pageSize + 1}</strong> to{" "}
            <strong>{Math.min(safeCurrentPage * pageSize, totalRecords)}</strong> of{" "}
            <strong>{totalRecords}</strong> student records
          </div>

          <div className="pagination-controls">
            <div className="page-size-picker">
              <span>Show</span>
              <Select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="page-select"
              >
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={200}>200</option>
              </Select>
              <span>per page</span>
            </div>

            <div className="pagination-buttons">
              <button
                type="button"
                className="page-btn"
                disabled={safeCurrentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={16} />
                <span>Prev</span>
              </button>

              <span className="page-current">
                Page {safeCurrentPage} of {totalPages}
              </span>

              <button
                type="button"
                className="page-btn"
                disabled={safeCurrentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                <span>Next</span>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Student Detail View - Rendered via OverlayPortal directly to body */}
      {selectedStudent && (
        <OverlayPortal
          isOpen={Boolean(selectedStudent)}
          onClose={() => setSelectedStudent(null)}
          className="student-detail-drawer-scrim"
        >
          <aside
            className="student-detail-drawer"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-header">
              <div className="drawer-title-group">
                <div className="drawer-avatar">
                  <GraduationCap size={24} />
                </div>
                <div>
                  <span className="drawer-kicker">Student Profile</span>
                  <h2>{toTitleCase(selectedStudent.name)}</h2>
                  <span className="drawer-badge">{selectedStudent.username}</span>
                </div>
              </div>
              <button
                type="button"
                className="drawer-close-btn"
                onClick={() => setSelectedStudent(null)}
                aria-label="Close details"
              >
                <X size={18} />
              </button>
            </div>

            <div className="drawer-body">
              {/* Section: Academic Status */}
              <div className="drawer-section">
                <h3>Academic Registration Status</h3>
                <dl className="drawer-dl">
                  <div>
                    <dt>Cohort Cluster</dt>
                    <dd>{selectedStudent.cluster || "Pending institutional verification"}</dd>
                  </div>
                  <div>
                    <dt>Residency Status</dt>
                    <dd>{selectedStudent.residencyStatus || "Not verified"}</dd>
                  </div>
                  <div>
                    <dt>Date of Birth</dt>
                    <dd>{selectedStudent.dateOfBirth || "—"}</dd>
                  </div>
                  <div>
                    <dt>Specialization</dt>
                    <dd>{selectedStudent.specialization || "—"}</dd>
                  </div>
                  <div>
                    <dt>Gender</dt>
                    <dd>{selectedStudent.gender || "—"}</dd>
                  </div>
                </dl>
              </div>

              {/* Section: Contact & Identity */}
              <div className="drawer-section">
                <h3>Contact &amp; Identity Credentials</h3>
                <dl className="drawer-dl">
                  <div>
                    <dt>University Email</dt>
                    <dd>{selectedStudent.universityEmail}</dd>
                  </div>
                  <div>
                    <dt>Personal Email</dt>
                    <dd>{selectedStudent.personalEmail || "—"}</dd>
                  </div>
                  <div>
                    <dt>Mobile Number</dt>
                    <dd>{selectedStudent.mobileNumber || "—"}</dd>
                  </div>
                  <div>
                    <dt>Aadhaar Number</dt>
                    <dd>{selectedStudent.aadhaarNumber || "—"}</dd>
                  </div>
                  <div>
                    <dt>APAAR Number</dt>
                    <dd>{selectedStudent.aapaarNumber || "—"}</dd>
                  </div>
                </dl>
              </div>

              {/* Section: Parent & Counselor */}
              <div className="drawer-section">
                <h3>Counselor &amp; Guardian</h3>
                <dl className="drawer-dl">
                  <div>
                    <dt>Faculty Counselor</dt>
                    <dd>{selectedStudent.counselor?.name || "Not assigned"}</dd>
                  </div>
                  <div>
                    <dt>Counselor ID</dt>
                    <dd>{selectedStudent.counselor?.employeeId || "Not assigned"}</dd>
                  </div>
                  <div>
                    <dt>Parent Name</dt>
                    <dd>{selectedStudent.parentName || "—"}</dd>
                  </div>
                  <div>
                    <dt>Parent Phone</dt>
                    <dd>{selectedStudent.parentPhoneNumber || "—"}</dd>
                  </div>
                </dl>
              </div>

              {/* Section: Live Academic Curricular Allotments (Buckets, Courses & Sections) */}
              <div className="drawer-section">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="mb-0">Curriculum Buckets &amp; Course Allocations</h3>
                  {loadingAcademicData && (
                    <span className="text-xs text-blue-600 font-medium animate-pulse">Loading live data…</span>
                  )}
                </div>
                {studentAcademicData && studentAcademicData.length > 0 ? (
                  <div className="flex flex-col gap-2 mt-2">
                    {studentAcademicData.map((item, idx) => (
                      <div
                        key={`${item.bucket_id}-${item.course_code || idx}`}
                        className="p-2.5 rounded border border-slate-200 bg-slate-50 flex flex-col gap-1 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-800 bg-white px-1.5 py-0.5 rounded border border-slate-300">
                            {item.bucket_id} · {item.bucket_name}
                          </span>
                          <span className="font-mono font-semibold text-blue-700">
                            {item.course_code}
                          </span>
                        </div>
                        <div className="font-semibold text-slate-900">
                          {item.course_name}
                        </div>
                        <div className="flex items-center gap-3 text-slate-600">
                          <span>
                            <strong>Lec:</strong> {item.sections?.lecSection || "NA"}
                          </span>
                          <span>
                            <strong>Prac:</strong> {item.sections?.pracSection || "NA"}
                          </span>
                          <span>
                            <strong>Skill:</strong> {item.sections?.skillSection || "NA"}
                          </span>
                          {item.components && (
                            <span className="ml-auto font-medium text-slate-500">
                              [{item.components.join(", ")}]
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  !loadingAcademicData && (
                    <p className="text-xs text-slate-500 italic mt-1">
                      No custom curriculum bucket mappings recorded for this student ID.
                    </p>
                  )
                )}
              </div>

              <div className="drawer-actions flex gap-2">
                <button
                  type="button"
                  className="secondary-btn flex-1"
                  onClick={() => {
                    if (onResetPassword && selectedStudent) {
                      onResetPassword(selectedStudent);
                    }
                  }}
                  title="Reset student's password back to their mobile number"
                >
                  <KeyRound size={15} />
                  <span>Reset Password</span>
                </button>
                <button
                  type="button"
                  className="primary-btn flex-1"
                  onClick={() => {
                    onEdit(selectedStudent);
                    setSelectedStudent(null);
                  }}
                >
                  <Pencil size={15} />
                  <span>Edit Profile</span>
                </button>
              </div>
            </div>
          </aside>
        </OverlayPortal>
      )}
    </section>
  );
}
