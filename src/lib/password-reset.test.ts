import { describe, expect, it } from "vitest";
import { ApiClientError } from "./api-client";
import {
  RESET_ANTIBOT_MESSAGE,
  RESET_RATE_LIMIT_MESSAGE,
  RESET_UNAVAILABLE_MESSAGE,
  passwordResetFailure,
} from "./password-reset";

const api = (status: number, code = "X", message = "Compte inconnu : a@b.cd") => new ApiClientError(status, code, message);

describe("passwordResetFailure", () => {
  it("annonce une panne réseau ou une réponse illisible", () => {
    expect(passwordResetFailure(new TypeError("Failed to fetch"))).toBe(RESET_UNAVAILABLE_MESSAGE);
    expect(passwordResetFailure(new SyntaxError("JSON"))).toBe(RESET_UNAVAILABLE_MESSAGE);
  });

  it("annonce les refus qui ne dépendent pas du compte", () => {
    for (const status of [400, 408, 413, 422, 500, 502, 503]) {
      expect(passwordResetFailure(api(status)), String(status)).toBe(RESET_UNAVAILABLE_MESSAGE);
    }
    expect(passwordResetFailure(api(429))).toBe(RESET_RATE_LIMIT_MESSAGE);
    expect(passwordResetFailure(api(403, "ALTCHA_INVALID"))).toBe(RESET_ANTIBOT_MESSAGE);
  });

  it("reste neutre quand la réponse pourrait dépendre de l'existence du compte", () => {
    for (const status of [401, 403, 404, 409, 410]) {
      expect(passwordResetFailure(api(status)), String(status)).toBeNull();
    }
  });

  it("ne reprend jamais le message du serveur", () => {
    for (const status of [400, 429, 500]) {
      expect(passwordResetFailure(api(status))).not.toContain("a@b.cd");
    }
  });
});
