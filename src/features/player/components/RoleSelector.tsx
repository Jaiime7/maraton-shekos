"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  fetchClaimedFriends,
  subscribeToClaimedFriends,
} from "@/lib/supabase";
import type { UserRole } from "@/types/marathon";
import { useCheckpoints } from "../hooks/useCheckpoints";
import { usePlayerSession } from "../hooks/usePlayerSession";

const ROLE_LABELS: Record<UserRole, string> = {
  couple: "Novios · Fernando & Karla (Emite GPS)",
  guide: "Jaime · Guía Km 0 (Emite GPS)",
  friend: "Pelotón (En vivo)",
  staff: "Staff",
};

function formatDatePinInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 6);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export function RoleSelector() {
  const router = useRouter();
  const { session, selectRole, resetSession } = usePlayerSession();
  const { checkpoints } = useCheckpoints();
  const [pendingRole, setPendingRole] = useState<
    "couple" | "guide" | "friend" | null
  >(null);
  const [selectedFriendName, setSelectedFriendName] = useState("");
  const [claimedFriends, setClaimedFriends] = useState<string[]>([]);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [isVerifyingPin, setIsVerifyingPin] = useState(false);
  const [confirmRoleReset, setConfirmRoleReset] = useState(false);

  const pelotonFriends = useMemo(
    () =>
      checkpoints
        .filter((cp, index) => index > 0 && Boolean(cp.friendName))
        .map((cp) => cp.friendName as string),
    [checkpoints],
  );

  const claimedSet = useMemo(
    () => new Set(claimedFriends.map((name) => name.toLowerCase())),
    [claimedFriends],
  );

  useEffect(() => {
    if (pendingRole !== "friend") return;
    let active = true;

    void fetchClaimedFriends().then((list) => {
      if (active) setClaimedFriends(list);
    });

    const unsubscribe = subscribeToClaimedFriends((nextList) => {
      if (active) setClaimedFriends(nextList);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [pendingRole]);

  const handleOpenProtectedRole = (role: "couple" | "guide" | "friend") => {
    setPendingRole(role);
    setSelectedFriendName("");
    setPin("");
    setPinError(null);
  };

  const handleConfirmProtectedRole = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!pendingRole || !pin.trim()) return;
    if (pendingRole === "friend" && !selectedFriendName) {
      setPinError("Selecciona tu nombre de la lista del pelotón.");
      return;
    }

    const normalizedPin =
      pendingRole === "couple" ? pin.replace(/\D/g, "") : pin.trim();
    if (!normalizedPin) return;

    setIsVerifyingPin(true);
    setPinError(null);

    const action =
      pendingRole === "couple" ? "verify_couple_pin" : "verify_pin";

    try {
      const response = await fetch("/api/staff/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pin: normalizedPin,
          action,
          claimFriendName:
            pendingRole === "friend" ? selectedFriendName : undefined,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        claimedFriends?: string[];
      };

      if (!response.ok) {
        if (Array.isArray(data.claimedFriends)) {
          setClaimedFriends(data.claimedFriends);
        }
        setPinError(
          response.status === 409 && data.error
            ? data.error
            : pendingRole === "couple"
              ? "Fecha incorrecta. Pista: **/**/** (DD/MM/AA)."
              : "PIN incorrecto. Solo el equipo tiene acceso a este modo.",
        );
        if (response.status === 409) {
          setSelectedFriendName("");
        } else {
          setPin("");
        }
        return;
      }

      selectRole(
        pendingRole,
        pendingRole === "friend" ? selectedFriendName : undefined,
      );
      router.push("/run");
    } catch {
      setPinError("Error de conexión al verificar el PIN. Inténtalo de nuevo.");
    } finally {
      setIsVerifyingPin(false);
    }
  };

  const handleContinueSession = () => {
    if (!session) return;
    router.push(session.role === "staff" ? "/staff" : "/run");
  };

  return (
    <main className="flex min-h-dvh flex-col justify-between bg-[#f6f4ee] px-4 py-6 text-zinc-900">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: "easeOut" }}
        className="mx-auto my-auto flex w-full max-w-md flex-col rounded-2xl border-2 border-zinc-900 bg-[#f6f4ee] p-2 shadow-lg"
      >
        <div className="flex flex-col gap-5 rounded-xl border-2 border-[#2ca6a4] bg-[#fbfaf6] px-5 py-6">
          <header className="flex flex-col items-center gap-2 text-center">
            <div className="flex w-full items-center justify-between text-xs font-extrabold uppercase tracking-widest text-zinc-800">
              <span>07 DIC</span>
              <span className="h-2 w-14 rounded-xs shekos-checkered opacity-80" />
              <span className="text-[#2ca6a4]">EL RETIRO</span>
            </div>

            <h1 className="mt-1 text-4xl font-black italic tracking-tight text-[#2ca6a4] sm:text-5xl">
              SHEKOS RACE
            </h1>

            <div className="flex w-full items-center gap-2 pt-1">
              <span className="h-px flex-1 bg-[#2ca6a4]/50" />
              <span className="font-serif text-sm font-bold tracking-[0.18em] text-zinc-900 uppercase">
                FER Y KARLA
              </span>
              <span className="h-px flex-1 bg-[#2ca6a4]/50" />
            </div>
            <p className="font-serif text-xs font-semibold tracking-[0.22em] text-zinc-600 uppercase">
              20 FEBRERO 2027
            </p>
          </header>

        {session ? (
          <div className="flex flex-col gap-3 rounded-2xl border-2 border-neutral-900 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  Sesión recuperada
                </p>
                <p className="text-lg font-extrabold text-neutral-950">
                  {session.displayName}
                </p>
                <p className="text-sm font-medium text-neutral-600">
                  {ROLE_LABELS[session.role]}
                </p>
              </div>
              <span className="rounded-xl bg-neutral-950 px-3 py-1.5 font-mono text-base font-bold text-white">
                {session.dorsalNumber}
              </span>
            </div>

            <button
              type="button"
              onClick={handleContinueSession}
              className="flex min-h-14 w-full cursor-pointer items-center justify-center rounded-xl bg-[#2ca6a4] px-5 text-base font-extrabold text-white shadow-sm transition active:scale-[0.99] hover:bg-[#1f8280]"
            >
              Volver a la carrera →
            </button>

            {!confirmRoleReset ? (
              <button
                type="button"
                onClick={() => setConfirmRoleReset(true)}
                className="mx-auto mt-1 cursor-pointer py-2 text-xs font-semibold text-neutral-500 underline underline-offset-4 transition hover:text-neutral-800"
              >
                ¿Elegiste el rol equivocado? Cambiar de perfil
              </button>
            ) : (
              <div className="mt-1 flex flex-col gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-left">
                <p className="text-xs font-bold text-amber-950">
                  ¿Seguro que quieres cambiar de rol? El recorrido global sigue
                  guardado, pero saldrás de tu dorsal actual (
                  {session.dorsalNumber}).
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmRoleReset(false)}
                    className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg bg-white px-3 text-xs font-bold text-neutral-800 ring-1 ring-neutral-300 hover:bg-neutral-100"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmRoleReset(false);
                      resetSession();
                    }}
                    className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg bg-neutral-900 px-3 text-xs font-bold text-white hover:bg-neutral-800"
                  >
                    Sí, cambiar rol
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Primary hero option: Fernando & Karla (protected by couple PIN 200227) */}
            <button
              type="button"
              onClick={() => handleOpenProtectedRole("couple")}
              className="flex min-h-24 w-full cursor-pointer flex-col items-start justify-center rounded-2xl border-2 border-zinc-900 bg-[#2ca6a4] px-5 py-4 text-left text-white shadow-md transition active:scale-[0.99] hover:bg-[#1f8280]"
            >
              <span className="inline-flex items-center rounded-full bg-zinc-900/20 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-white">
                Protagonistas · Dorsal 01
              </span>
              <span className="mt-1.5 text-2xl font-black leading-tight">
                Soy Fernando o Karla
              </span>
              <span className="mt-1 text-sm font-medium text-teal-50">
                ¡Empieza vuestra Shekos Race por El Retiro!
              </span>
            </button>

            {/* Secondary PIN-protected team options: Guide & Peloton */}
            {!pendingRole ? (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => handleOpenProtectedRole("guide")}
                  className="flex min-h-14 w-full cursor-pointer flex-col items-start justify-center rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-left text-neutral-900 shadow-xs transition active:scale-[0.99] hover:border-neutral-400 hover:bg-neutral-50"
                >
                  <span className="text-sm font-extrabold leading-tight">
                    Soy el Guía 🔒
                  </span>
                  <span className="mt-0.5 text-xs font-medium text-neutral-500">
                    Emite GPS y controla checkpoints
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenProtectedRole("friend")}
                  className="flex min-h-14 w-full cursor-pointer flex-col items-start justify-center rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-left text-neutral-900 shadow-xs transition active:scale-[0.99] hover:border-neutral-400 hover:bg-neutral-50"
                >
                  <span className="text-sm font-extrabold leading-tight">
                    Soy del Pelotón 🔒
                  </span>
                  <span className="mt-0.5 text-xs font-medium text-neutral-500">
                    Ver en vivo la bola de nieve
                  </span>
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleConfirmProtectedRole}
                className="flex flex-col gap-3 rounded-2xl border border-neutral-300 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-extrabold text-neutral-950">
                    {pendingRole === "couple"
                      ? "Acceso Fernando & Karla ❤️"
                      : pendingRole === "guide"
                        ? "Acceso Guía Km 0 🔒"
                        : "Acceso Pelotón 🔒"}
                  </p>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                    Requiere PIN
                  </span>
                </div>

                {pendingRole === "friend" && (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-bold text-neutral-700">
                      ¿Quién eres del pelotón?
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      {pelotonFriends.map((name) => {
                        const hasJoined = claimedSet.has(name.toLowerCase());
                        const isSelected = selectedFriendName === name;

                        return (
                          <button
                            key={name}
                            type="button"
                            disabled={isVerifyingPin}
                            onClick={() => {
                              setSelectedFriendName(name);
                              setPinError(null);
                            }}
                            className={`flex min-h-11 cursor-pointer items-center justify-between rounded-xl border px-3 text-xs font-extrabold transition ${
                              isSelected
                                ? "border-neutral-950 bg-neutral-950 text-white"
                                : "border-neutral-300 bg-neutral-50 text-neutral-900 hover:border-neutral-500 hover:bg-white"
                            }`}
                          >
                            <span className="truncate">{name}</span>
                            {hasJoined && (
                              <span
                                className={`ml-1 shrink-0 text-[10px] font-bold ${
                                  isSelected
                                    ? "text-emerald-300"
                                    : "text-emerald-700"
                                }`}
                              >
                                ✓
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="team-pin-input"
                    className="text-xs font-bold text-neutral-700"
                  >
                    {pendingRole === "couple"
                      ? "Vuestra fecha especial — **/**/** (DD/MM/AA)"
                      : "Contraseña / PIN del equipo"}
                  </label>
                  <input
                    id="team-pin-input"
                    type={pendingRole === "couple" ? "text" : "password"}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={pendingRole === "couple" ? 8 : 12}
                    placeholder={
                      pendingRole === "couple" ? "**/**/**" : "••••"
                    }
                    value={pin}
                    onChange={(event) =>
                      setPin(
                        pendingRole === "couple"
                          ? formatDatePinInput(event.target.value)
                          : event.target.value,
                      )
                    }
                    disabled={isVerifyingPin}
                    className={`min-h-12 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-4 text-center font-mono text-xl text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none ${
                      pendingRole === "couple"
                        ? "tracking-[0.2em]"
                        : "tracking-[0.35em]"
                    }`}
                  />
                  {pendingRole === "couple" && (
                    <p className="text-center text-[11px] font-semibold text-neutral-500">
                      Formato: día / mes / año (DD/MM/AA)
                    </p>
                  )}
                </div>

                {pinError && (
                  <p
                    role="alert"
                    className="rounded-xl bg-rose-50 px-3 py-2 text-center text-xs font-bold text-rose-700 ring-1 ring-rose-200"
                  >
                    {pinError}
                  </p>
                )}

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingRole(null);
                      setPin("");
                      setPinError(null);
                    }}
                    disabled={isVerifyingPin}
                    className="flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-xl border border-neutral-300 bg-neutral-100 px-4 text-sm font-semibold text-neutral-800 hover:bg-neutral-200"
                  >
                    Volver
                  </button>
                  <button
                    type="submit"
                    disabled={
                      isVerifyingPin ||
                      pin.trim().length === 0 ||
                      (pendingRole === "friend" && !selectedFriendName)
                    }
                    className="flex min-h-12 flex-[2] cursor-pointer items-center justify-center rounded-xl bg-neutral-950 px-4 text-sm font-bold text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isVerifyingPin ? "Verificando..." : "Entrar"}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
        </div>
      </motion.section>

      <footer className="mx-auto mt-6 flex w-full max-w-md items-center justify-center gap-4 pt-2">
        <Link
          href="/history"
          className="inline-flex min-h-11 items-center px-3 text-xs font-bold uppercase tracking-wider text-zinc-600 underline underline-offset-4 transition hover:text-[#2ca6a4]"
        >
          Historial
        </Link>
        <span className="text-zinc-300">·</span>
        <Link
          href="/staff"
          className="inline-flex min-h-11 items-center px-3 text-xs font-bold uppercase tracking-wider text-zinc-600 underline underline-offset-4 transition hover:text-zinc-950"
        >
          Acceso Staff 🔒
        </Link>
      </footer>
    </main>
  );
}
