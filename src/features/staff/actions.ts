"use server";

import { timingSafeEqual } from "node:crypto";

export interface VerifyStaffPinResult {
  ok: boolean;
  error?: string;
}

/**
 * Validates the numeric Staff PIN strictly on the server against `process.env.STAFF_PIN`.
 * Never exposes the expected PIN to the client bundle.
 */
export async function verifyStaffPin(
  rawPin: string,
): Promise<VerifyStaffPinResult> {
  const expectedPin = process.env.STAFF_PIN?.trim() || "1234";
  const providedPin = rawPin.trim();

  if (!providedPin) {
    return { ok: false, error: "Introduce el PIN de acceso Staff." };
  }

  const expectedBuf = Buffer.from(expectedPin, "utf8");
  const providedBuf = Buffer.from(providedPin, "utf8");

  if (expectedBuf.length !== providedBuf.length) {
    return { ok: false, error: "PIN incorrecto. Inténtalo de nuevo." };
  }

  const matches = timingSafeEqual(expectedBuf, providedBuf);
  if (!matches) {
    return { ok: false, error: "PIN incorrecto. Inténtalo de nuevo." };
  }

  return { ok: true };
}
