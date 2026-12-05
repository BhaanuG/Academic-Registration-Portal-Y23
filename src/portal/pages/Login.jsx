import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import Brand from "../components/common/Brand";
import PasswordInput from "../components/common/PasswordInput";
import PasswordSupportModal from "../components/common/PasswordSupportModal";
import PortalFooter from "../components/layout/PortalFooter";
import { useAuth } from "../hooks/useAuth";
import { useAutoClear } from "../hooks/useAutoClear";
import { request } from "../services/request";
import { findStudentById } from "../services/studentData";
import { getRegistration } from "../services/registrationService";
import { ADMIN_HOME, HOME, portalPath } from "../utils/routes";
import { isValidStudentId } from "../utils/validation";

export default function Login() {
  const navigate = useNavigate();
  const { user, signIn } = useAuth();
  const [studentId, setStudentId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPasswordSupport, setShowPasswordSupport] = useState(false);
  useAutoClear(error, () => setError(""));

  // Already signed in, or just signed in: resume where the user left off.
  useEffect(() => {
    if (!user) return;
    const lastRoute = user.role === "student" ? getRegistration(user.username).lastRoute : null;
    const destination =
      user.role === "admin"
        ? ADMIN_HOME
        : lastRoute?.startsWith(`/4-2/${user.username}/`)
          ? lastRoute
          : portalPath(user.username, findStudentById(user.username)?.name, "overview");
    navigate(destination, { replace: true });
  }, [user, navigate]);

  const submit = async (event) => {
    event.preventDefault();
    if (!isValidStudentId(studentId)) {
      return setError("Student ID must contain exactly 10 digits.");
    }
    if (!password) return setError("Enter your account password.");
    setError("");
    setSubmitting(true);
    try {
      signIn(await request("auth", { method: "POST", body: { username: studentId, password } }));
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <main className="login-shell">
        <section className="login-context">
          <Brand />
          <div className="login-intro">
            <p className="eyebrow">CSE-2 · Batch 2023–2027 (Fourth Year)</p>
            <h1>Academic Registration Portal</h1>
            <p>
              Select semester subjects, record faculty preferences, and maintain your student
              profile in one focused academic workspace.
            </p>
          </div>
          <div className="term-note">
            <span>Current registration period</span>
            <strong>Semester 8 · Even semester</strong>
          </div>
        </section>
        <section className="login-panel">
          <div className="login-form-wrap">
            <div className="mobile-brand">
              <Brand />
            </div>
            <p className="eyebrow">Student access</p>
            <h2>Sign in to continue</h2>
            <form onSubmit={submit} className="login-form">
              <label>
                Student ID
                <input
                  inputMode="numeric"
                  autoComplete="username"
                  maxLength={10}
                  value={studentId}
                  onChange={(e) => {
                    setStudentId(e.target.value.replace(/\D/g, ""));
                    setPassword("");
                    setError("");
                  }}
                  placeholder="Enter Your Registration Number"
                />
              </label>

              <label>
                Password
                <PasswordInput
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter your account password"
                  autoComplete="current-password"
                  required
                />
              </label>

              {error && <p className="form-error">{error}</p>}
              <button className="primary-btn wide" type="submit" disabled={submitting}>
                {submitting ? "Signing in…" : "Sign in"}
              </button>
            </form>
            <div className="login-help">
              <button
                type="button"
                onClick={() => setShowPasswordSupport(true)}
                className="text-blue-600 hover:text-blue-800 font-medium text-xs underline cursor-pointer bg-transparent border-0 p-0 ml-auto"
              >
                Reset password
              </button>
            </div>
          </div>
        </section>
      </main>

      {showPasswordSupport && (
        <PasswordSupportModal onClose={() => setShowPasswordSupport(false)} />
      )}

      <PortalFooter returnTo={HOME} />
    </div>
  );
}
