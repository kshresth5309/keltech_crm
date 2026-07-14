import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, Loader2, LockKeyhole } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { useAuth } from "./AuthProvider";
import { clearPasswordSetupFlow } from "./authFlow";

export function SetPasswordPage() {
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return (
      <main className="auth-state">
        <Loader2 className="spin" size={22} />
        Validating your secure invitation…
      </main>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Use at least 8 characters for your password.");
      return;
    }

    if (password !== confirmation) {
      setError("The passwords do not match.");
      return;
    }

    setSubmitting(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });

    if (updateError) {
      setError(updateError.message);
      setSubmitting(false);
      return;
    }

    clearPasswordSetupFlow();
    navigate("/units", { replace: true });
  }

  return (
    <main className="login-screen">
      <section className="login-panel" aria-label="Set Keltech CRM password">
        <div className="brand-mark" aria-hidden="true">
          <Building2 size={28} />
        </div>
        <div>
          <h1>Set your password</h1>
          <p>Complete your Keltech CRM account setup.</p>
        </div>

        {session ? (
          <form onSubmit={handleSubmit} className="login-form">
            <div className="auth-email">Account: {session.user.email}</div>
            <label>
              <span>New password</span>
              <div className="input-with-icon">
                <LockKeyhole size={16} />
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </div>
            </label>
            <label>
              <span>Confirm password</span>
              <div className="input-with-icon">
                <LockKeyhole size={16} />
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  required
                />
              </div>
            </label>
            {error ? <div className="form-error">{error}</div> : null}
            <button type="submit" className="primary-button" disabled={submitting}>
              {submitting ? <Loader2 className="spin" size={16} /> : <LockKeyhole size={16} />}
              Save password and continue
            </button>
          </form>
        ) : (
          <div className="expired-invite">
            <div className="form-error">
              This invitation is invalid or has expired. Ask an administrator to send a new invitation.
            </div>
            <Link to="/login">Return to sign in</Link>
          </div>
        )}
      </section>
    </main>
  );
}
