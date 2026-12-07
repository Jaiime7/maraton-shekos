"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Checkpoint, CheckpointSelfie } from "@/types/marathon";
import {
  triggerCheckpointConfetti,
  triggerCheckpointVibration,
} from "../feedback";
import { compressSelfieFile, uploadCheckpointSelfie } from "../selfie";

export interface CheckpointModalProps {
  checkpoint: Checkpoint | null;
  requireSelfie?: boolean;
  existingSelfie?: CheckpointSelfie | null;
  existingGroupPhoto?: CheckpointSelfie | null;
  onSelfieSaved?: (selfie: CheckpointSelfie) => void;
  onContinue: () => void;
}

export const GROUP_FINAL_PHOTO_ID = "cp-group-final";

function renderMedia(mediaUrl: string, title: string) {
  const lower = mediaUrl.toLowerCase();

  if (/\.(mp4|webm|mov)(\?|$)/.test(lower)) {
    return (
      <video
        src={mediaUrl}
        controls
        playsInline
        className="max-h-56 w-full rounded-2xl border border-neutral-200 bg-black object-cover"
      />
    );
  }

  if (/\.(mp3|wav|ogg|m4a)(\?|$)/.test(lower)) {
    return <audio src={mediaUrl} controls className="w-full" />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={mediaUrl}
      alt={title}
      className="max-h-56 w-full rounded-2xl border border-neutral-200 object-cover"
    />
  );
}

export function CheckpointModal({
  checkpoint,
  requireSelfie = false,
  existingSelfie = null,
  existingGroupPhoto = null,
  onSelfieSaved,
  onContinue,
}: CheckpointModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const groupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [capturedSelfie, setCapturedSelfie] =
    useState<CheckpointSelfie | null>(existingSelfie);
  const [capturedGroupPhoto, setCapturedGroupPhoto] =
    useState<CheckpointSelfie | null>(existingGroupPhoto);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingGroup, setIsUploadingGroup] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!checkpoint) return;
    triggerCheckpointVibration([200, 100, 200]);
    triggerCheckpointConfetti();
  }, [checkpoint]);

  const activeSelfie =
    capturedSelfie && capturedSelfie.checkpointId === checkpoint?.id
      ? capturedSelfie
      : existingSelfie && existingSelfie.checkpointId === checkpoint?.id
        ? existingSelfie
        : null;

  const activeGroupPhoto = capturedGroupPhoto ?? existingGroupPhoto;

  const handleFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !checkpoint) return;

    setIsUploading(true);
    setUploadError(null);

    try {
      const compressedDataUrl = await compressSelfieFile(file);
      const result = await uploadCheckpointSelfie(
        checkpoint.id,
        checkpoint.friendName,
        compressedDataUrl,
      );

      if (!result.ok || !result.selfie) {
        setUploadError(
          result.error ?? "No se pudo guardar el selfie. Inténtalo de nuevo.",
        );
        return;
      }

      setCapturedSelfie(result.selfie);
      onSelfieSaved?.(result.selfie);
    } catch {
      setUploadError("No se pudo procesar la foto. Inténtalo de nuevo.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleGroupFileSelected = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setIsUploadingGroup(true);
    setUploadError(null);

    try {
      const compressedDataUrl = await compressSelfieFile(file, 1440, 0.8);
      const result = await uploadCheckpointSelfie(
        GROUP_FINAL_PHOTO_ID,
        "Foto de grupo",
        compressedDataUrl,
      );

      if (!result.ok || !result.selfie) {
        setUploadError(
          result.error ??
            "No se pudo guardar la foto de grupo. Inténtalo de nuevo.",
        );
        return;
      }

      setCapturedGroupPhoto(result.selfie);
      onSelfieSaved?.(result.selfie);
    } catch {
      setUploadError("No se pudo procesar la foto de grupo.");
    } finally {
      setIsUploadingGroup(false);
    }
  };

  const isFriend =
    checkpoint?.type === "friend" || checkpoint?.type === "finish";
  const isFinish = checkpoint?.type === "finish";
  const needsSelfie = Boolean(requireSelfie && checkpoint && isFriend);
  const needsGroupPhoto = Boolean(needsSelfie && isFinish);
  const canContinue =
    !needsSelfie ||
    (Boolean(activeSelfie) && (!needsGroupPhoto || Boolean(activeGroupPhoto)));
  const isBusy = isUploading || isUploadingGroup;

  return (
    <AnimatePresence>
      {checkpoint && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkpoint-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end justify-center bg-neutral-950/75 p-4 backdrop-blur-sm sm:items-center"
        >
          <motion.div
            initial={{ opacity: 0, y: 36, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            className="flex max-h-[92dvh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-2xl border-2 border-zinc-900 bg-[#fbfaf6] p-6 text-zinc-900 shadow-2xl ring-4 ring-[#2ca6a4]/40"
          >
            {/* Visual pulse header (iOS fallback when vibrate() is unavailable) */}
            <div className="flex items-center justify-between gap-2 border-b border-[#2ca6a4]/30 pb-3">
              <motion.span
                initial={{ scale: 0.85 }}
                animate={{ scale: [1, 1.08, 1] }}
                transition={{ duration: 0.5, repeat: 1 }}
                className="inline-flex items-center rounded-full bg-[#2ca6a4] px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-white"
              >
                {isFinish ? "SHEKOS RACE · Meta" : "SHEKOS RACE · Parada"}
              </motion.span>
              <span className="font-mono text-sm font-extrabold text-zinc-900 tabular-nums">
                Km {checkpoint.kilometer.toFixed(1).replace(".", ",")}
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <h2
                id="checkpoint-modal-title"
                className="text-2xl font-extrabold leading-tight text-neutral-950"
              >
                {checkpoint.title}
              </h2>
              {isFriend && (
                <p className="text-base font-bold text-rose-600">
                  {isFinish
                    ? "¡Llegasteis a la meta! Último selfie de todo el equipo."
                    : "Mira a tu alrededor… ¡nuevo fichaje para la bola de nieve!"}
                </p>
              )}
            </div>

            {isFriend && (
              <div className="flex items-center gap-3.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-rose-600 bg-gradient-to-br from-rose-500 to-amber-500 text-lg font-extrabold text-white shadow-sm">
                  {checkpoint.friendAvatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={checkpoint.friendAvatarUrl}
                      alt={checkpoint.friendName ?? "Amigo del pelotón"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>
                      {(checkpoint.friendName ?? "AM").slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
                    {isFinish ? "Os espera en meta" : "Se une al pelotón"}
                  </p>
                  <p className="truncate text-lg font-extrabold text-neutral-950">
                    {checkpoint.friendName ?? "Amigo sorpresa"}
                  </p>
                </div>
              </div>
            )}

            {checkpoint.mediaUrl &&
              renderMedia(checkpoint.mediaUrl, checkpoint.title)}

            <div className="flex flex-col gap-1.5 rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                {isFriend ? "Juego / Sorpresa del punto" : "Reto digital"}
              </p>
              <p className="text-base font-extrabold text-neutral-950">
                {checkpoint.rewardOrGameTitle}
              </p>
              <p className="text-sm font-medium leading-relaxed text-neutral-700">
                {checkpoint.rewardOrGameDescription}
              </p>
            </div>

            {/* Mandatory selfie capture for Guide / Couple before advancing */}
            {needsSelfie && (
              <div className="flex flex-col gap-3 rounded-2xl border-2 border-neutral-900 bg-neutral-50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-neutral-900">
                    {needsGroupPhoto ? "Paso 1 de 2 · " : ""}Selfie obligatorio
                    con {checkpoint.friendName ?? "el equipo"}
                  </p>
                  {activeSelfie && (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                      Guardado ✓
                    </span>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="user"
                  onChange={handleFileSelected}
                  className="hidden"
                />

                {activeSelfie ? (
                  <div className="flex flex-col gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={activeSelfie.photoData}
                      alt={`Selfie con ${checkpoint.friendName ?? "el equipo"}`}
                      className="max-h-56 w-full rounded-xl border border-neutral-300 object-cover"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => fileInputRef.current?.click()}
                      className="flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl border border-neutral-300 bg-white px-4 text-xs font-bold text-neutral-800 hover:bg-neutral-100 disabled:opacity-50"
                    >
                      {isUploading ? "Subiendo foto..." : "Repetir selfie"}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-neutral-800 disabled:opacity-50"
                  >
                    {isUploading
                      ? "Guardando selfie en el álbum..."
                      : `📸 Hacer selfie con ${checkpoint.friendName ?? "el pelotón"}`}
                  </button>
                )}

                {/* Step 2 on finish: full group photo right after the selfie with Anthony */}
                {needsGroupPhoto && activeSelfie && (
                  <div className="mt-2 flex flex-col gap-2.5 border-t border-neutral-200 pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-rose-700">
                        Paso 2 de 2 · Foto final de grupo (¡Todos juntos!)
                      </p>
                      {activeGroupPhoto && (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                          Guardada ✓
                        </span>
                      )}
                    </div>

                    <input
                      ref={groupFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleGroupFileSelected}
                      className="hidden"
                    />

                    {activeGroupPhoto ? (
                      <div className="flex flex-col gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={activeGroupPhoto.photoData}
                          alt="Foto final de grupo"
                          className="max-h-56 w-full rounded-xl border border-rose-300 object-cover"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => groupFileInputRef.current?.click()}
                          className="flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl border border-neutral-300 bg-white px-4 text-xs font-bold text-neutral-800 hover:bg-neutral-100 disabled:opacity-50"
                        >
                          {isUploadingGroup
                            ? "Subiendo foto de grupo..."
                            : "Repetir foto de grupo"}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => groupFileInputRef.current?.click()}
                        className="flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-50"
                      >
                        {isUploadingGroup
                          ? "Guardando foto de grupo..."
                          : "📸 Hacer foto final de grupo (todos juntos)"}
                      </button>
                    )}
                  </div>
                )}

                {uploadError && (
                  <p
                    role="alert"
                    className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700"
                  >
                    {uploadError}
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={!canContinue || isBusy}
              onClick={onContinue}
              className="mt-1 flex min-h-14 w-full cursor-pointer items-center justify-center rounded-2xl bg-rose-600 px-5 text-base font-extrabold text-white shadow-sm transition active:scale-[0.99] hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-500"
            >
              {isFinish
                ? !activeSelfie
                  ? `Haz primero el selfie con ${checkpoint.friendName ?? "meta"}`
                  : needsGroupPhoto && !activeGroupPhoto
                    ? "Haz ahora la foto final de grupo"
                    : "Ver Gran Final y álbum"
                : needsSelfie && !activeSelfie
                  ? "Haz el selfie para avanzar"
                  : "Continuar carrera"}
            </button>

            {needsSelfie && !canContinue && (
              <button
                type="button"
                onClick={onContinue}
                className="mx-auto cursor-pointer py-1 text-xs font-semibold text-neutral-400 underline underline-offset-4 hover:text-neutral-700"
              >
                ¿Falla la cámara? Continuar sin foto
              </button>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
