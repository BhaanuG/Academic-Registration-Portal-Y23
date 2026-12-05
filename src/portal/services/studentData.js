// The signed-in student's own record, loaded after sign-in.
let student = null;

export function hydrateStudent(record) {
  student = record || null;
}

export function findStudentById(studentId) {
  return student && student.student_id === studentId ? student : null;
}

/** "Cluster 1" | "Cluster 2" | "UNVERIFIED", from the student's stored cluster. */
export function clusterOf(record) {
  if (record?.cluster_id === "Cluster-1") return "Cluster 1";
  if (record?.cluster_id === "Cluster-2") return "Cluster 2";
  return "UNVERIFIED";
}

export function getStudentRosterInfo(studentId) {
  const record = findStudentById(studentId);
  return {
    name: record?.name || "Student",
    specialization: record?.specialization || "",
    cluster: clusterOf(record),
  };
}

/** The cluster used to pick sections; an unverified student is shown Cluster 2 and cannot save. */
export function getStudentCluster(studentId) {
  const cluster = getStudentRosterInfo(studentId).cluster;
  return cluster === "UNVERIFIED" ? "Cluster 2" : cluster;
}
