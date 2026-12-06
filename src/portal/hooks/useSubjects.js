import { useEffect, useState } from "react";

export function useSubjects(studentId) {
  const [selections, setSelections] = useState({});

  // Load saved subject selections directly from server database
  useEffect(() => {
    if (!studentId) return;
    fetch(`/portal-api/student-selections?studentId=${studentId}`)
      .then((r) => r.json())
      .then((res) => {
        if (res.ok && res.data && Object.keys(res.data).length > 0) {
          setSelections(res.data);
        }
      })
      .catch((err) => console.error("Error loading remote selections:", err));
  }, [studentId]);

  // Persist each selected course directly to server database
  useEffect(() => {
    if (!studentId) return;
    Object.entries(selections).forEach(([bucketId, courseCode]) => {
      if (!courseCode || courseCode === 'NONE') return;
      fetch('/portal-api/student-selections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, bucketId, courseCode }),
      }).catch((err) => console.error('Error auto-saving subject selection to DB:', err));
    });
  }, [selections, studentId]);

  return { selections, setSelections };
}
