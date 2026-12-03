import type { CheckpointSelfie } from "@/types/marathon";

/**
 * Compresses a camera photo on an offscreen canvas (max 1080px, JPEG 0.76)
 * so uploads stay fast (~100-180 KB) over mobile data outdoors.
 */
export function compressSelfieFile(
  file: File,
  maxDimension: number = 1080,
  quality: number = 0.76,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer la foto."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Formato de imagen no válido."));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("No se pudo procesar la imagen."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadCheckpointSelfie(
  checkpointId: string,
  friendName: string | undefined,
  photoData: string,
): Promise<{ ok: boolean; selfie?: CheckpointSelfie; error?: string }> {
  try {
    const response = await fetch("/api/selfies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checkpointId, friendName, photoData }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      selfie?: CheckpointSelfie;
      error?: string;
    };
    if (!response.ok || !data.ok || !data.selfie) {
      return {
        ok: false,
        error: data.error ?? "No se pudo guardar el selfie.",
      };
    }
    return { ok: true, selfie: data.selfie };
  } catch {
    return { ok: false, error: "Error de red al guardar el selfie." };
  }
}

export async function fetchCheckpointSelfies(): Promise<CheckpointSelfie[]> {
  try {
    const response = await fetch("/api/selfies", { cache: "no-store" });
    if (!response.ok) return [];
    const data = (await response.json()) as {
      ok?: boolean;
      selfies?: CheckpointSelfie[];
    };
    return Array.isArray(data.selfies) ? data.selfies : [];
  } catch {
    return [];
  }
}
