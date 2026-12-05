import { useEffect, useMemo, useState, useRef } from "react";
import PageHeading from "../components/common/PageHeading";
import PasswordInput from "../components/common/PasswordInput";
import PasswordRules from "../components/common/PasswordRules";
import { useAutoClear } from "../hooks/useAutoClear";
import { passwordsMatch, weakPassword } from "../utils/validation";
import { request } from "../services/request";
import { findStudentById } from "../services/studentData";
import { Check, CheckCircle2, Lock, Shield, User, KeyRound, AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";

export default function Profile({ studentId }) {
  const [email] = useState(studentId ? `${studentId}@kluniversity.in` : "");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordStatus, setPasswordStatus] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);
  useAutoClear(passwordMessage, () => setPasswordMessage(""));
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Sensitive credential 5-second unmask state
  const [revealedAadhaar, setRevealedAadhaar] = useState(null);
  const [aadhaarLoading, setAadhaarLoading] = useState(false);

  const [revealedApaar, setRevealedApaar] = useState(null);
  const [apaarLoading, setApaarLoading] = useState(false);

  const [revealedParentPhone, setRevealedParentPhone] = useState(null);
  const [parentPhoneLoading, setParentPhoneLoading] = useState(false);

  const [revealedCounselorMobile, setRevealedCounselorMobile] = useState(null);
  const [counselorMobileLoading, setCounselorMobileLoading] = useState(false);

  const aadhaarTimerRef = useRef(null);
  const apaarTimerRef = useRef(null);
  const parentPhoneTimerRef = useRef(null);
  const counselorMobileTimerRef = useRef(null);

  // Clear timers on unmount
  useEffect(() => {
    return () => {
      if (aadhaarTimerRef.current) clearTimeout(aadhaarTimerRef.current);
      if (apaarTimerRef.current) clearTimeout(apaarTimerRef.current);
      if (parentPhoneTimerRef.current) clearTimeout(parentPhoneTimerRef.current);
      if (counselorMobileTimerRef.current) clearTimeout(counselorMobileTimerRef.current);
    };
  }, []);

  const handleToggleAadhaar = async () => {
    if (revealedAadhaar) {
      if (aadhaarTimerRef.current) clearTimeout(aadhaarTimerRef.current);
      setRevealedAadhaar(null);
      return;
    }

    setAadhaarLoading(true);
    try {
      const data = await request("reveal-student-credential", { method: "POST", body: { studentId, field: "aadhaar" } });
      if (data.value) {
        setRevealedAadhaar(data.value);
        if (aadhaarTimerRef.current) clearTimeout(aadhaarTimerRef.current);
        aadhaarTimerRef.current = setTimeout(() => {
          setRevealedAadhaar(null);
        }, 7000);
      }
    } catch (err) {
      console.error("Failed to reveal aadhaar:", err);
    } finally {
      setAadhaarLoading(false);
    }
  };

  const handleToggleApaar = async () => {
    if (revealedApaar) {
      if (apaarTimerRef.current) clearTimeout(apaarTimerRef.current);
      setRevealedApaar(null);
      return;
    }

    setApaarLoading(true);
    try {
      const data = await request("reveal-student-credential", { method: "POST", body: { studentId, field: "apaar" } });
      if (data.value) {
        setRevealedApaar(data.value);
        if (apaarTimerRef.current) clearTimeout(apaarTimerRef.current);
        apaarTimerRef.current = setTimeout(() => {
          setRevealedApaar(null);
        }, 7000);
      }
    } catch (err) {
      console.error("Failed to reveal apaar:", err);
    } finally {
      setApaarLoading(false);
    }
  };

  const handleToggleParentPhone = async () => {
    if (revealedParentPhone) {
      if (parentPhoneTimerRef.current) clearTimeout(parentPhoneTimerRef.current);
      setRevealedParentPhone(null);
      return;
    }

    setParentPhoneLoading(true);
    try {
      const data = await request("reveal-student-credential", { method: "POST", body: { studentId, field: "parent_phone" } });
      if (data.value) {
        setRevealedParentPhone(data.value);
        if (parentPhoneTimerRef.current) clearTimeout(parentPhoneTimerRef.current);
        parentPhoneTimerRef.current = setTimeout(() => {
          setRevealedParentPhone(null);
        }, 7000);
      }
    } catch (err) {
      console.error("Failed to reveal parent_phone:", err);
    } finally {
      setParentPhoneLoading(false);
    }
  };

  const handleToggleCounselorMobile = async () => {
    if (revealedCounselorMobile) {
      if (counselorMobileTimerRef.current) clearTimeout(counselorMobileTimerRef.current);
      setRevealedCounselorMobile(null);
      return;
    }

    setCounselorMobileLoading(true);
    try {
      const data = await request("reveal-student-credential", { method: "POST", body: { studentId, field: "counselor_mobile" } });
      if (data.value) {
        setRevealedCounselorMobile(data.value);
        if (counselorMobileTimerRef.current) clearTimeout(counselorMobileTimerRef.current);
        counselorMobileTimerRef.current = setTimeout(() => {
          setRevealedCounselorMobile(null);
        }, 7000);
      }
    } catch (err) {
      console.error("Failed to reveal counselor_mobile:", err);
    } finally {
      setCounselorMobileLoading(false);
    }
  };

  // The profile arrives with sign-in; Aadhaar and APAAR numbers are masked until revealed.
  const profile = useMemo(() => {
    const s = findStudentById(studentId);
    if (!s) return null;
    return {
      name: s.name,
      rollNumber: s.student_id,
      department: `${s.program || 'CSE'} · Computer Science & Engineering`,
      specialization: s.specialization || "Not verified",
      batch: "2023–2027",
      term: "Fourth Year · Semester 8 (2026–27 EVEN)",
      gender: s.gender || "—",
      dateOfBirth: s.date_of_birth || "—",
      aadhaarNumber: s.aadhaar_number || "—",
      apaarNumber: s.apaar_number || "—",
      residencyStatus: s.residency_status || "—",
      parentName: s.parent_name || "—",
      parentPhoneNumber: s.parent_phone_number || "—",
      counselorName: s.counselor_name || "—",
      counselorMobile: s.counselor_mobile || "—",
      counselorEmail: s.counselor_email || "—",
    };
  }, [studentId]);
  const mobile = findStudentById(studentId)?.mobile_number || "—";

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setIsUpdating(true);
    setPasswordStatus("");
    setPasswordMessage("");

    try {
      if (!passwordsMatch(newPassword, confirmPassword)) {
        setPasswordStatus("error");
        setPasswordMessage("New passwords do not match.");
        return;
      }

      const problem = weakPassword(newPassword);
      if (problem) {
        setPasswordStatus("error");
        setPasswordMessage(problem);
        return;
      }

      await request("auth", { method: "PUT", body: { currentPassword, newPassword } });

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordStatus("success");
      setPasswordMessage("Password updated successfully. Use your new password the next time you sign in.");
    } catch (err) {
      setPasswordStatus("error");
      setPasswordMessage(err.message);
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <>
      <PageHeading
        title="My Profile"
        description="Review your verified university enrollment credentials and manage student contact information."
      />

      <div className="profile-layout">
        {/* Main Profile Information Form */}
        <section className="plain-section profile-card-main">
          <div className="section-title">
            <div className="profile-header-title">
              <div className="profile-avatar-wrap">
                <User size={24} className="text-blue-600" />
              </div>
              <div>
                <h2>Student Information</h2>
              </div>
            </div>
          </div>

          <div className="profile-fields-grid">
            <div className="field-block">
              <span className="field-label">Student Name</span>
              <input disabled value={profile?.name || "—"} readOnly className="field-input readonly" />
            </div>

            <div className="field-block">
              <span className="field-label">Roll Number</span>
              <input disabled value={profile?.rollNumber || "—"} readOnly className="field-input readonly" />
            </div>

            <div className="field-block">
              <span className="field-label">Department</span>
              <input disabled value={profile?.department || "—"} readOnly className="field-input readonly" />
            </div>

            <div className="field-block">
              <span className="field-label">Specialization</span>
              <input disabled value={profile?.specialization || "—"} readOnly className="field-input readonly" />
            </div>

            <div className="field-block">
              <span className="field-label">Batch</span>
              <input disabled value={profile?.batch || "—"} readOnly className="field-input readonly" />
            </div>

            <div className="field-block">
              <span className="field-label">Current Term</span>
              <input disabled value={profile?.term || "—"} readOnly className="field-input readonly" />
            </div>

            <div className="field-block">
              <span className="field-label">University Email</span>
              <input disabled value={email} readOnly className="field-input readonly" />
            </div>

            <div className="field-block">
              <span className="field-label">Date of Birth</span>
              <input disabled value={profile?.dateOfBirth || "—"} readOnly className="field-input readonly" />
            </div>

            <div className="field-block">
              <span className="field-label">Mobile Number</span>
              <input
                disabled
                type="tel"
                value={mobile}
                readOnly
                className="field-input readonly"
              />
            </div>

            <div className="field-block">
              <span className="field-label">Gender</span>
              <input disabled value={profile?.gender || "—"} readOnly className="field-input readonly" />
            </div>

            <div className="field-block">
              <span className="field-label">Aadhaar Number</span>
              <div className="credential-input-wrap">
                <input
                  disabled
                  value={revealedAadhaar || profile?.aadhaarNumber || "—"}
                  readOnly
                  className={`field-input readonly credential-input`}
                />
                <button
                  type="button"
                  onClick={handleToggleAadhaar}
                  disabled={aadhaarLoading}
                  className="credential-toggle-btn"
                  title={revealedAadhaar ? "Hide Aadhaar" : "Click to view full Aadhaar"}
                  aria-label="Toggle Aadhaar visibility"
                >
                  {aadhaarLoading ? (
                    <Loader2 size={16} className="animate-spin text-gray-500" />
                  ) : revealedAadhaar ? (
                    <EyeOff size={16} className="text-amber-600" />
                  ) : (
                    <Eye size={16} className="text-gray-500 hover:text-gray-800" />
                  )}
                </button>
              </div>
            </div>

            <div className="field-block">
              <span className="field-label">APAAR Number</span>
              <div className="credential-input-wrap">
                <input
                  disabled
                  value={revealedApaar || profile?.apaarNumber || profile?.aapaarNumber || "—"}
                  readOnly
                  className={`field-input readonly credential-input`}
                />
                <button
                  type="button"
                  onClick={handleToggleApaar}
                  disabled={apaarLoading}
                  className="credential-toggle-btn"
                  title={revealedApaar ? "Hide APAAR" : "Click to view full APAAR"}
                  aria-label="Toggle APAAR visibility"
                >
                  {apaarLoading ? (
                    <Loader2 size={16} className="animate-spin text-gray-500" />
                  ) : revealedApaar ? (
                    <EyeOff size={16} className="text-amber-600" />
                  ) : (
                    <Eye size={16} className="text-gray-500 hover:text-gray-800" />
                  )}
                </button>
              </div>
            </div>

            <div className="field-block">
              <span className="field-label">Residential Status</span>
              <input disabled value={profile?.residencyStatus || "—"} readOnly className="field-input readonly" />
            </div>

            <div className="field-block">
              <span className="field-label">Parent / Guardian Name</span>
              <input disabled value={profile?.parentName || "—"} readOnly className="field-input readonly" />
            </div>

            <div className="field-block">
              <span className="field-label">Parent Contact Number</span>
              <div className="credential-input-wrap">
                <input
                  disabled
                  value={revealedParentPhone || profile?.parentPhoneNumber || "—"}
                  readOnly
                  className={`field-input readonly credential-input`}
                />
                <button
                  type="button"
                  onClick={handleToggleParentPhone}
                  disabled={parentPhoneLoading}
                  className="credential-toggle-btn"
                  title={revealedParentPhone ? "Hide Contact" : "Click to view full Parent Contact"}
                  aria-label="Toggle Parent Contact visibility"
                >
                  {parentPhoneLoading ? (
                    <Loader2 size={16} className="animate-spin text-gray-500" />
                  ) : revealedParentPhone ? (
                    <EyeOff size={16} className="text-amber-600" />
                  ) : (
                    <Eye size={16} className="text-gray-500 hover:text-gray-800" />
                  )}
                </button>
              </div>
            </div>

            <div className="field-block">
              <span className="field-label">Faculty Counselor</span>
              <input disabled value={profile?.counselorName || "—"} readOnly className="field-input readonly" />
            </div>

            <div className="field-block">
              <span className="field-label">Counselor Mobile Number</span>
              <div className="credential-input-wrap">
                <input
                  disabled
                  value={revealedCounselorMobile || profile?.counselorMobile || "—"}
                  readOnly
                  className={`field-input readonly credential-input`}
                />
                <button
                  type="button"
                  onClick={handleToggleCounselorMobile}
                  disabled={counselorMobileLoading}
                  className="credential-toggle-btn"
                  title={revealedCounselorMobile ? "Hide Contact" : "Click to view full Counselor Contact"}
                  aria-label="Toggle Counselor Contact visibility"
                >
                  {counselorMobileLoading ? (
                    <Loader2 size={16} className="animate-spin text-gray-500" />
                  ) : revealedCounselorMobile ? (
                    <EyeOff size={16} className="text-amber-600" />
                  ) : (
                    <Eye size={16} className="text-gray-500 hover:text-gray-800" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Account Security & Password Management */}
        <aside className="account-sidebar">
          <section className="security-card">
            <div className="security-header">
              <div className="security-icon-wrap">
                <KeyRound size={20} className="text-amber-600" />
              </div>
              <div>
                <p className="eyebrow">Account Security</p>
                <h2>Change Password</h2>
              </div>
            </div>

            <p className="security-desc">
              Changing your password is optional. Your first password is your registered mobile number. Portal administrators can see the password you set here so they can help you sign in, so do not use one from your email, ERP or any other account.
            </p>

            <form className="security-form" onSubmit={handlePasswordSubmit}>
              <div className="field-block">
                <span className="field-label">Current Password</span>
                <PasswordInput
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  autoComplete="current-password"
                  placeholder="Enter current password"
                  required
                />
              </div>

              <div className="field-block">
                <span className="field-label">New Password</span>
                <PasswordInput
                  minLength={8}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  autoComplete="new-password"
                  placeholder="Minimum 8 characters"
                  required
                />
                <PasswordRules password={newPassword} />
              </div>

              <div className="field-block">
                <span className="field-label">Confirm New Password</span>
                <PasswordInput
                  minLength={8}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  placeholder="Re-enter new password"
                  required
                />
              </div>

              {passwordMessage && (
                <div className={`form-feedback-pill ${passwordStatus}`} role="status">
                  {passwordStatus === "success" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                  <span>{passwordMessage}</span>
                </div>
              )}

              <button type="submit" className="primary-btn w-full" disabled={isUpdating}>
                <span>{isUpdating ? "Updating Password…" : "Update Password"}</span>
              </button>
            </form>
          </section>
        </aside>
      </div>
    </>
  );
}
