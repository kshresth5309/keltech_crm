// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import {
  capturePasswordSetupFlow,
  clearPasswordSetupFlow,
  isPasswordSetupPending,
} from "./authFlow";

afterEach(() => {
  clearPasswordSetupFlow();
  window.history.replaceState({}, "", "/");
});

describe("password setup flow", () => {
  it("preserves an invitation while Supabase consumes the URL fragment", () => {
    window.history.replaceState({}, "", "/#access_token=token&type=invite");

    capturePasswordSetupFlow();
    window.history.replaceState({}, "", "/");

    expect(isPasswordSetupPending()).toBe(true);
  });

  it("does not redirect a normal authentication callback", () => {
    window.history.replaceState({}, "", "/#access_token=token&type=signup");

    capturePasswordSetupFlow();

    expect(isPasswordSetupPending()).toBe(false);
  });

  it("clears the flow after a password is saved", () => {
    window.history.replaceState({}, "", "/?type=recovery");
    capturePasswordSetupFlow();

    clearPasswordSetupFlow();

    expect(isPasswordSetupPending()).toBe(false);
  });
});
