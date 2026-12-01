"use client";

import { useEffect, useState } from "react";
import { fetchCheckpoints, MOCK_CHECKPOINTS } from "@/lib/supabase";
import type { Checkpoint } from "@/types/marathon";

/**
 * Loads checkpoints from Supabase `public.checkpoints` ordered by kilometer,
 * falling back seamlessly to `MOCK_CHECKPOINTS` if empty or offline.
 */
export function useCheckpoints() {
  const [checkpoints, setCheckpoints] =
    useState<Checkpoint[]>(MOCK_CHECKPOINTS);
  const [source, setSource] = useState<"supabase" | "mock">("mock");

  useEffect(() => {
    let active = true;

    void fetchCheckpoints().then((result) => {
      if (!active) return;
      setCheckpoints(result.checkpoints);
      setSource(result.source);
    });

    return () => {
      active = false;
    };
  }, []);

  return { checkpoints, source };
}
