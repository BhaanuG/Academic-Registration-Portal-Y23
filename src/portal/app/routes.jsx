import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Navigate, Route, Routes, useNavigate, useParams, useLocation } from "react-router";
import PortalShell from "../components/layout/PortalShell";
import { useAuth } from "../hooks/useAuth";
import AcademicOverview from "../pages/AcademicOverview";
import ClusterSelection from "../pages/ClusterSelection";
import Developer from "../pages/Developer";
import FacultyDirectory from "../pages/FacultyDirectory";
import FacultyPreferences from "../pages/FacultyPreferences";
import Login from "../pages/Login";
import MyPreferences from "../pages/MyPreferences";
import MyProfile from "../pages/MyProfile";
import SubjectSelection from "../pages/SubjectSelection";
import Admin from "../pages/Admin";
import RegistrationGuidelinesModal from "../components/academic/RegistrationGuidelinesModal";
import { buckets } from "../services/academicData";
import { getRegistration, getSaveError, subscribeToSaveError, updateRegistration } from "../services/registrationService";
import { findStudentById, getStudentCluster } from "../services/studentData";
import { HOME, portalPath, segmentPages } from "../utils/routes";

function PortalRoute() {
  const navigate = useNavigate();
  const location = useLocation();
  const params = useParams();

  const studentId = params.studentId || "";
  let studentName = params.studentName || "";

  // Determine active bucket and course from deep URL params if present
  const urlBucketNum = params.bucketNum || "";
  const urlBucketCode = params.bucketCode || "";
  const urlCourseName = params.courseName || "";
  const urlCourseCode = params.courseCode || "";

  // Resolve page from pageName param or deep route path
  let pageName = params.pageName || "";
  if (location.pathname.includes("/Subject-Selection")) {
    pageName = "Subject-Selection.php";
  } else if (location.pathname.includes("/Faculty-Preferences")) {
    pageName = "Faculty-Preferences.php";
  }

  const page = segmentPages[pageName] || "overview";
  const { studentId: authenticatedStudent, signOut, showGuidelines, dismissGuidelines } = useAuth();
  const studentRecord = useMemo(() => findStudentById(studentId), [studentId]);
  if (studentRecord?.name) studentName = studentRecord.name;
  const [selections, setSelections] = useState(() => getRegistration(studentId).selections);
  const [preferences, setPreferences] = useState(() => getRegistration(studentId).preferences);
  const saveError = useSyncExternalStore(subscribeToSaveError, getSaveError);
  // Fixed by the student's specialization; not something they can change.
  const cluster = getStudentCluster(studentId);

  // Everything the student chooses, and the page they are on, is autosaved to the server.
  useEffect(() => {
    updateRegistration(studentId, { selections, preferences, lastRoute: location.pathname });
  }, [studentId, selections, preferences, location.pathname]);

  const setPage = (nextPage) => {
    if (nextPage === "subjects") {
      const savedBId = localStorage.getItem(`klef-active-bucket-${studentId}`) || "C0";
      const bObj = buckets.find((b) => b.id === savedBId) || buckets[0];
      navigate(portalPath(studentId, studentName, "subjects", {
        bucketId: bObj.id,
        bucketShort: bObj.short,
      }));
      return;
    }

    if (nextPage === "preferences") {
      const savedBId = localStorage.getItem(`klef-active-bucket-${studentId}`) || "C0";
      const bObj = buckets.find((b) => b.id === savedBId) || buckets[0];
      const selectedCourseCode = selections[bObj.id];
      const sub = bObj.subjects.find((s) => s.code === selectedCourseCode) || bObj.subjects[0];
      navigate(portalPath(studentId, studentName, "preferences", {
        bucketId: bObj.id,
        bucketShort: bObj.short,
        courseName: sub?.name || "Course",
        courseCode: sub?.code || "NONE",
      }));
      return;
    }

    navigate(portalPath(studentId, studentName, nextPage));
  };

  // Handlers for bucket changes that update URL dynamically
  const handleSubjectBucketChange = (newBucketId) => {
    localStorage.setItem(`klef-active-bucket-${studentId}`, newBucketId);
    const bObj = buckets.find((b) => b.id === newBucketId) || buckets[0];
    const newPath = portalPath(studentId, studentName, "subjects", {
      bucketId: bObj.id,
      bucketShort: bObj.short,
    });
    navigate(newPath, { replace: true });
  };

  const handlePreferencesBucketChange = (newBucketId, subjectObj) => {
    localStorage.setItem(`klef-active-bucket-${studentId}`, newBucketId);
    const bObj = buckets.find((b) => b.id === newBucketId) || buckets[0];
    const sub = subjectObj || bObj.subjects.find((s) => s.code === selections[newBucketId]) || bObj.subjects[0];
    const newPath = portalPath(studentId, studentName, "preferences", {
      bucketId: bObj.id,
      bucketShort: bObj.short,
      courseName: sub?.name || "Course",
      courseCode: sub?.code || "NONE",
    });
    navigate(newPath, { replace: true });
  };

  // Resolve initial active bucket from URL param or localStorage
  const activeBucketFromUrl = urlBucketNum || localStorage.getItem(`klef-active-bucket-${studentId}`) || "C0";

  const content = useMemo(() => {
    if (page === "overview") return <AcademicOverview studentId={studentId} />;
    if (page === "cluster")
      return (
        <ClusterSelection
          studentId={studentId}
          cluster={cluster}
          goTo={setPage}
        />
      );
    if (page === "subjects")
      return (
        <SubjectSelection
          studentId={studentId}
          studentName={studentName}
          selections={selections}
          setSelections={setSelections}
          goTo={setPage}
          activeBucketId={activeBucketFromUrl}
          onBucketChange={handleSubjectBucketChange}
        />
      );
    if (page === "preferences")
      return (
        <FacultyPreferences
          studentId={studentId}
          studentName={studentName}
          selections={selections}
          prefs={preferences}
          setPrefs={setPreferences}
          cluster={cluster}
          activeBucketId={activeBucketFromUrl}
          onBucketChange={handlePreferencesBucketChange}
        />
      );
    if (page === "directory") return <FacultyDirectory cluster={cluster} studentId={studentId} selections={selections} />;
    if (page === "my-preference")
      return (
        <MyPreferences
          studentId={studentId}
          selections={selections}
          setSelections={setSelections}
          prefs={preferences}
          setPrefs={setPreferences}
          cluster={cluster}
          onResetAll={() => {
            setSelections({});
            setPreferences({});
          }}
        />
      );
    return <MyProfile studentId={studentId} />;
  }, [activeBucketFromUrl, cluster, page, preferences, selections, studentId, studentName]);

  if (authenticatedStudent !== studentId) return <Navigate to={HOME} replace />;

  return (
    <>
      <PortalShell page={page} setPage={setPage} studentId={studentId} onLogout={signOut}>
        {saveError && (
          <div className="admin-feedback-banner feedback-error mb-4" role="alert">
            <div className="admin-feedback-body">
              <strong>{saveError}</strong>
            </div>
          </div>
        )}
        {content}
      </PortalShell>
      {showGuidelines && <RegistrationGuidelinesModal studentId={studentId} onAgree={dismissGuidelines} />}
    </>
  );
}

function AdminRoute() {
  const { user } = useAuth();
  return user?.role === "admin" ? <Admin /> : <Navigate to={HOME} replace />;
}

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname]);

  return null;
}

// Older student links: /8-2/... (Bhaanu's) and /4-2/{id}/{name}/{page} without /Student/.
function LegacyStudentRedirect() {
  const { pathname } = useLocation();
  const [, , id, name, ...rest] = pathname.split("/");
  if (rest[0] === "Student") rest.shift();
  return <Navigate to={rest.length ? `/4-2/${id}/${name}/Student/${rest.join("/")}` : HOME} replace />;
}

export function PortalRoutes() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path={HOME} element={<Login />} />
        <Route path="/4-2/Developer/G-Bhaanu-Sai.php" element={<Developer />} />
        <Route path="/4-2/Developer/G-Bhaanu-Sai" element={<Developer />} />

        {/* Administrator portal */}
        <Route path="/4-2/Admin/G-Bhaanu-Sai/:pageName?" element={<AdminRoute />} />

        {/* Deep routes for Subject Selection and Faculty Preferences */}
        <Route path="/4-2/:studentId/:studentName/Student/Subject-Selection/:bucketNum/:bucketCode" element={<PortalRoute />} />
        <Route
          path="/4-2/:studentId/:studentName/Student/Faculty-Preferences/:bucketNum/:bucketCode/:courseName/:courseCode"
          element={<PortalRoute />}
        />

        {/* Standard student pages */}
        <Route path="/4-2/:studentId/:studentName/Student/:pageName" element={<PortalRoute />} />

        <Route path="/8-2/:studentId/:studentName/*" element={<LegacyStudentRedirect />} />
        <Route path="/4-2/:studentId/:studentName/*" element={<LegacyStudentRedirect />} />

        {/* "/", /KLEF/... and anything unknown go to the sign-in page. */}
        <Route path="*" element={<Navigate to={HOME} replace />} />
      </Routes>
    </>
  );
}
