const PASSWORD_SETUP_KEY = "keltech.crm.password-setup";

type PasswordSetupFlow = "invite" | "recovery";

function getBrowserStorage() {
  if (typeof window === "undefined") return null;

  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export function capturePasswordSetupFlow() {
  if (typeof window === "undefined") return;

  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const search = new URLSearchParams(window.location.search);
  const flow = (hash.get("type") ?? search.get("type")) as PasswordSetupFlow | null;

  if (flow === "invite" || flow === "recovery") {
    getBrowserStorage()?.setItem(PASSWORD_SETUP_KEY, flow);
  }
}

export function isPasswordSetupPending() {
  return Boolean(getBrowserStorage()?.getItem(PASSWORD_SETUP_KEY));
}

export function clearPasswordSetupFlow() {
  getBrowserStorage()?.removeItem(PASSWORD_SETUP_KEY);
}
