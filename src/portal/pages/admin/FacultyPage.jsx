import { useState, useMemo, useEffect } from "react";
import {
  Pencil,
  Plus,
  RefreshCcw,
  Search,
  Trash2,
  ArrowUpDown,
  UserRound,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { componentNames } from "../../services/academicData";
import { toTitleCase } from "../../utils/validation";
import Select from "../../components/common/Select";
import OverlayPortal from "../../components/common/OverlayPortal";

export default function FacultyPage({
  records,
  onRefresh,
  onAdd,
  onEdit,
  onDelete,
  loading,
  status,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [componentFilter, setComponentFilter] = useState("all");
  const [courseFilter, setCourseFilter] = useState("all");
  const [sortBy, setSortBy] = useState("employeeId");
  const [sortOrder, setSortOrder] = useState("asc");
  const [selectedFaculty, setSelectedFaculty] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());

  const handleToggleSelectAll = () => {
    if (selectedIds.size === paginatedRecords.length && paginatedRecords.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(paginatedRecords.map((f) => f.id)));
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

  const handleRowClick = (facultyItem) => {
    setSelectedFaculty(facultyItem);
  };

  // Pagination states to eliminate lag for 11,000+ faculty records
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Reset page when filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, componentFilter, courseFilter, pageSize]);

  // Extract unique courses for filtering
  const courseOptions = useMemo(() => {
    const set = new Set();
    records.forEach((r) => {
      if (r.courseCode) set.add(r.courseCode);
    });
    return Array.from(set).sort();
  }, [records]);

  const filteredAndSorted = useMemo(() => {
    let result = [...records];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (f) =>
          f.facultyName?.toLowerCase().includes(q) ||
          f.employeeId?.toLowerCase().includes(q) ||
          f.courseCode?.toLowerCase().includes(q) ||
          f.courseName?.toLowerCase().includes(q) ||
          f.section?.toLowerCase().includes(q) ||
          f.department?.toLowerCase().includes(q)
      );
    }

    if (componentFilter !== "all") {
      result = result.filter((f) => {
        if (Array.isArray(f.component)) return f.component.includes(componentFilter);
        return f.component === componentFilter;
      });
    }

    if (courseFilter !== "all") {
      result = result.filter((f) => f.courseCode === courseFilter);
    }

    result.sort((a, b) => {
      let valA = a[sortBy] || "";
      let valB = b[sortBy] || "";

      // Composite sort: When sorting by course name or course code, combine Name + Code
      if (sortBy === "courseName") {
        valA = `${a.courseName || ""} ${a.courseCode || ""}`.trim();
        valB = `${b.courseName || ""} ${b.courseCode || ""}`.trim();
      } else if (sortBy === "courseCode") {
        valA = `${a.courseCode || ""} ${a.courseName || ""}`.trim();
        valB = `${b.courseCode || ""} ${b.courseName || ""}`.trim();
      } else if (sortBy === "section") {
        const secA = parseInt(String(a.section || "").replace(/\D/g, ""), 10) || 0;
        const secB = parseInt(String(b.section || "").replace(/\D/g, ""), 10) || 0;
        if (secA !== secB) return sortOrder === "asc" ? secA - secB : secB - secA;
      }

      if (typeof valA === "string") valA = valA.toLowerCase();
      if (typeof valB === "string") valB = valB.toLowerCase();

      if (valA < valB) return sortOrder === "asc" ? -1 : 1;
      if (valA > valB) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });

    return result;
  }, [records, searchQuery, componentFilter, courseFilter, sortBy, sortOrder]);

  // Paginated records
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
    setComponentFilter("all");
    setCourseFilter("all");
    setCurrentPage(1);
  };

  const hasActiveFilters = searchQuery || componentFilter !== "all" || courseFilter !== "all";

  return (
    <section className="admin-records-container">
      {/* Page Header */}
      <div className="admin-records-header">
        <div>
          <span className="kicker">University Academics</span>
          <h1 className="admin-page-title">Faculty Allocations</h1>
          <p className="admin-page-desc">
            Manage faculty course assignments, section allocations, and component responsibilities (L, T, P, S).
          </p>
        </div>
        <div className="admin-header-actions">
          <button type="button" className="primary-btn" onClick={onAdd}>
            <Plus size={16} />
            <span>Allocate Faculty</span>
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
            placeholder="Search by faculty name, EMP ID, course, or section..."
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
          value={componentFilter}
          onChange={(e) => setComponentFilter(e.target.value)}
        >
          <option value="all">All Components</option>
          <option value="L">Lecture (L)</option>
          <option value="T">Tutorial (T)</option>
          <option value="P">Practical (P)</option>
          <option value="S">Skilling (S)</option>
        </Select>

        <Select
          className="admin-filter-select"
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
        >
          <option value="all">All Courses</option>
          {courseOptions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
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

      {/* Strictly Formatted Faculty Table with Grid Borderlines */}
      <div className="admin-table-container">
        <table className="admin-data-table admin-grid-bordered">
          <thead>
            <tr>
              <th style={{ width: "6%", textAlign: "center" }}>
                <span>SL NO</span>
              </th>
              <th
                onClick={() => toggleSort("employeeId")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleSort("employeeId");
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Sort by Employee ID, currently ${sortBy === "employeeId" ? sortOrder : "none"}`}
                className="sortable-th"
                style={{ width: "11%" }}
              >
                <div className="th-content">
                  <span>EMP ID</span>
                  <ArrowUpDown size={13} className={sortBy === "employeeId" ? "text-blue-600" : "text-slate-400"} />
                </div>
              </th>
              <th
                onClick={() => toggleSort("facultyName")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleSort("facultyName");
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Sort by Faculty Name, currently ${sortBy === "facultyName" ? sortOrder : "none"}`}
                className="sortable-th"
                style={{ width: "18%" }}
              >
                <div className="th-content">
                  <span>EMP NAME</span>
                  <ArrowUpDown size={13} className={sortBy === "facultyName" ? "text-blue-600" : "text-slate-400"} />
                </div>
              </th>
              <th
                onClick={() => toggleSort("courseCode")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleSort("courseCode");
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Sort by Course Code, currently ${sortBy === "courseCode" ? sortOrder : "none"}`}
                className="sortable-th"
                style={{ width: "15%" }}
              >
                <div className="th-content">
                  <span>ASSIGNED COURSE CODE</span>
                  <ArrowUpDown size={13} className={sortBy === "courseCode" ? "text-blue-600" : "text-slate-400"} />
                </div>
              </th>
              <th
                onClick={() => toggleSort("courseName")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleSort("courseName");
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Sort by Course Name, currently ${sortBy === "courseName" ? sortOrder : "none"}`}
                className="sortable-th"
                style={{ width: "23%" }}
              >
                <div className="th-content">
                  <span>ASSIGNED COURSE NAME</span>
                  <ArrowUpDown size={13} className={sortBy === "courseName" ? "text-blue-600" : "text-slate-400"} />
                </div>
              </th>
              <th
                onClick={() => toggleSort("section")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleSort("section");
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Sort by Section, currently ${sortBy === "section" ? sortOrder : "none"}`}
                className="sortable-th"
                style={{ width: "9%", textAlign: "center" }}
              >
                <div className="th-content justify-center">
                  <span>SECTION</span>
                  <ArrowUpDown size={13} className={sortBy === "section" ? "text-blue-600" : "text-slate-400"} />
                </div>
              </th>
              <th style={{ width: "9%", textAlign: "center" }}>
                <span>COMPONENT</span>
              </th>
              <th style={{ width: "9%", textAlign: "center" }}>
                <span>ACTIONS</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {paginatedRecords.map((record, index) => {
              const serialNo = (safeCurrentPage - 1) * pageSize + index + 1;
              const compList = Array.isArray(record.component) ? record.component : [record.component].filter(Boolean);
              return (
                <tr
                  key={record.id}
                  className={`admin-table-row ${selectedFaculty?.id === record.id ? "row-selected" : ""} ${selectedIds.has(record.id) ? "row-checked" : ""}`}
                >
                  {/* 1. SL NO */}
                  <td style={{ textAlign: "center", fontWeight: "600", color: "#64748b" }}>
                    {serialNo}
                  </td>

                  {/* 2. EMP ID */}
                  <td onClick={(e) => handleRowClick(record, e)} className="clickable-td">
                    <span className="font-mono font-bold text-slate-900 tracking-wide text-xs">
                      {record.employeeId}
                    </span>
                  </td>

                  {/* 3. EMP NAME */}
                  <td onClick={(e) => handleRowClick(record, e)} className="clickable-td">
                    <div className="admin-cell-user">
                      <div className="admin-avatar-sm">
                        <UserRound size={15} />
                      </div>
                      <div>
                        <strong className="capitalize">{toTitleCase(record.facultyName)}</strong>
                        <span className="text-slate-400 text-xs block">{record.designation || "Faculty Member"}</span>
                      </div>
                    </div>
                  </td>

                  {/* 4. ASSIGNED COURSE CODE */}
                  <td onClick={(e) => handleRowClick(record, e)} className="clickable-td">
                    <span className="admin-course-tag">{record.courseCode}</span>
                  </td>

                  {/* 5. ASSIGNED COURSE NAME */}
                  <td onClick={(e) => handleRowClick(record, e)} className="clickable-td">
                    <span className="font-medium text-slate-800 text-xs block capitalize">
                      {toTitleCase(record.courseName)}
                    </span>
                  </td>

                  {/* 6. SECTION */}
                  <td style={{ textAlign: "center" }} onClick={(e) => handleRowClick(record, e)} className="clickable-td">
                    <span className="admin-section-pill">Sec {String(record.section).replace(/^S-?/i, "")}</span>
                  </td>

                  {/* 7. COMPONENT */}
                  <td style={{ textAlign: "center" }}>
                    <div className="admin-component-chips justify-center">
                      {compList.map((c) => (
                        <span key={c} className="admin-comp-tag" title={componentNames[c] || c}>
                          {c}
                        </span>
                      ))}
                    </div>
                  </td>

                  {/* 8. ACTIONS */}
                  <td style={{ textAlign: "center" }}>
                    <div className="admin-row-actions justify-center">
                      <button
                        type="button"
                        className="admin-action-btn edit-btn"
                        onClick={() => onEdit(record)}
                        title="Edit allocation"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="admin-action-btn delete-btn"
                        onClick={() => onDelete(record)}
                        title="Delete allocation"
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
                <td colSpan={8} className="admin-empty-table">
                  <div className="admin-empty-state">
                    <UserRound size={32} className="text-slate-300" />
                    <strong>No faculty allocations found</strong>
                    <p>Try modifying your search or filter parameters.</p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls - Stops Lag Instantly */}
      {totalRecords > 0 && (
        <div className="admin-pagination-bar">
          <div className="pagination-info">
            Showing <strong>{(safeCurrentPage - 1) * pageSize + 1}</strong> to{" "}
            <strong>{Math.min(safeCurrentPage * pageSize, totalRecords)}</strong> of{" "}
            <strong>{totalRecords}</strong> faculty allocations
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

      {/* Faculty Detail View - Positioned via OverlayPortal directly to body */}
      {selectedFaculty && (
        <OverlayPortal
          isOpen={Boolean(selectedFaculty)}
          onClose={() => setSelectedFaculty(null)}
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
                  <UserRound size={24} />
                </div>
                <div>
                  <span className="drawer-kicker">Faculty Profile</span>
                  <h2>{toTitleCase(selectedFaculty.facultyName)}</h2>
                  <span className="drawer-badge">{selectedFaculty.employeeId}</span>
                </div>
              </div>
              <button
                type="button"
                className="drawer-close-btn"
                onClick={() => setSelectedFaculty(null)}
                aria-label="Close details"
              >
                <X size={18} />
              </button>
            </div>

            <div className="drawer-body">
              <div className="drawer-section">
                <h3>Allocation Information</h3>
                <dl className="drawer-dl">
                  <div>
                    <dt>Assigned Course</dt>
                    <dd>{selectedFaculty.courseCode} - {toTitleCase(selectedFaculty.courseName)}</dd>
                  </div>
                  <div>
                    <dt>Class Section</dt>
                    <dd>Section {String(selectedFaculty.section).replace(/^S-?/i, "")}</dd>
                  </div>
                  <div>
                    <dt>Components</dt>
                    <dd>
                      {(Array.isArray(selectedFaculty.component)
                        ? selectedFaculty.component
                        : [selectedFaculty.component]
                      )
                        .filter(Boolean)
                        .join(", ")}
                    </dd>
                  </div>
                  <div>
                    <dt>Department</dt>
                    <dd>{toTitleCase(selectedFaculty.department || "Computer Science & Engineering")}</dd>
                  </div>
                </dl>
              </div>

              <div className="drawer-actions">
                <button
                  type="button"
                  className="primary-btn w-full"
                  onClick={() => {
                    onEdit(selectedFaculty);
                    setSelectedFaculty(null);
                  }}
                >
                  <Pencil size={15} />
                  <span>Edit Faculty Allocation</span>
                </button>
              </div>
            </div>
          </aside>
        </OverlayPortal>
      )}
    </section>
  );
}
