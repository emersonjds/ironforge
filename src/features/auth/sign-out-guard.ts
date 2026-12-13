import { Alert } from "react-native";
import { syncUserData } from "@shared/lib/storage/user-data";
import { useAuthStore } from "./store";

export async function signOutWithSyncGuard(onSignedOut: () => void): Promise<void> {
  const signOut = () => {
    void useAuthStore.getState().signOut().catch(() => undefined);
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
