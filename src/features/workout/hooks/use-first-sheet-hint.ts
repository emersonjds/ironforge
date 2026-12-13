import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { STORAGE_KEYS } from "@lib/storage/keys";

export function useFirstSheetHint(): { showHint: boolean; dismissHint: () => void } {
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEYS.hasOpenedExerciseSheet).then((value) => {
      if (!cancelled) setShowHint(value === null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function dismissHint() {
    setShowHint(false);
    AsyncStorage.setItem(STORAGE_KEYS.hasOpenedExerciseSheet, "1").catch(() => {});
  }

  return { showHint, dismissHint };
}
