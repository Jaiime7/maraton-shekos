"use client";

import { useState, useTransition } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { verifyStaffPin } from "../actions";

interface StaffPinGateProps {
  onAuthenticated: (verifiedPin: string) => void;
}

/**
 * High-contrast outdoor PIN gate for /staff.
 * Delegates validation to the server action `verifyStaffPin`.
 */
export function StaffPinGate({ onAuthenticated }: StaffPinGateProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await verifyStaffPin(pin);
      if (result.ok) {
        onAuthenticated(pin);
      } else {
        setError(result.error ?? "PIN incorrecto.");
        setPin("");
      }
    });
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-slate-950 px-6 py-10 text-white">
      <div className="w-full max-w-sm rounded-3xl bg-slate-900 p-6 shadow-2xl ring-1 ring-white/10">
        <div className="mb-6 text-center">
          <span className="inline-block rounded-full bg-rose-600/20 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-rose-400">
            Control Maestro
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white">
            Acceso Staff
          </h1>
          <p className="mt-1.5 text-sm text-slate-300">
            Introduce el PIN numérico de dirección de carrera para abrir el radar
            en vivo.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="staff-pin-input"
              className="block text-xs font-bold uppercase tracking-wider text-slate-300"
            >
              PIN de Staff
            </label>
            <input
              id="staff-pin-input"
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="one-time-code"
              placeholder="••••"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              disabled={isPending}
              className="mt-2 min-h-12 w-full rounded-xl bg-slate-950 px-4 text-center font-mono text-2xl tracking-[0.4em] text-white ring-1 ring-slate-700 placeholder:text-slate-600 focus:ring-2 focus:ring-rose-500 focus:outline-none"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-rose-950/80 px-3.5 py-2.5 text-center text-xs font-bold text-rose-200 ring-1 ring-rose-500/40"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isPending || pin.trim().length === 0}
            className="flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl bg-rose-600 px-5 text-base font-extrabold text-white shadow-lg transition hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? "Verificando..." : "Entrar al Panel Staff"}
          </button>
        </form>

        <div className="mt-6 text-center">
          <Link
            href="/"
            className="inline-flex min-h-12 items-center justify-center rounded-xl px-4 text-sm font-bold text-slate-300 transition hover:text-white"
          >
            ← Volver a inicio
          </Link>
        </div>
      </div>
    </main>
  );
}
