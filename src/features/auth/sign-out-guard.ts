import { syncUserData } from "@shared/lib/storage/user-data";
import { useState } from "react";
import { Alert } from "react-native";
import { useAuthStore } from "./store";

export async function signOutWithSyncGuard(onSignedOut: () => void): Promise<void> {
  const signOut = () => {
    void useAuthStore
      .getState()
      .signOut()
      .catch(() => undefined);
    onSignedOut();
  };
  if (await syncUserData()) return signOut();
  Alert.alert(
    "Treinos não sincronizados",
    "Você tem treinos que ainda não foram enviados. Se sair agora, eles serão apagados deste aparelho.",
    [
      { text: "Cancelar", style: "cancel" },
      { text: "Sair mesmo assim", style: "destructive", onPress: signOut },
    ],
  );
}

export function useSignOutWithSyncGuard(onSignedOut: () => void) {
  const [syncing, setSyncing] = useState(false);
  const signOut = async () => {
    setSyncing(true);
    try {
      await signOutWithSyncGuard(onSignedOut);
    } finally {
      setSyncing(false);
    }
  };
  return { syncing, signOut };
}
