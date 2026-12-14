import { Ionicons } from "@expo/vector-icons";
import { useSignOutWithSyncGuard } from "@features/auth/sign-out-guard";
import { WEB_PANEL_URL } from "@shared/config/web-panel";
import { OPEN_URL_ERROR, openExternalUrl } from "@shared/lib/open-external-url";
import { colors } from "@theme/colors";
import { Button, Logo, Screen, Text, VStack } from "@ui/index";
import { router } from "expo-router";
import { cssInterop } from "nativewind";
import { ActivityIndicator, Alert, View } from "react-native";

cssInterop(View, { className: "style" });

const openPanel = async (url: string) => {
  if ((await openExternalUrl(url)) === "blocked") Alert.alert(OPEN_URL_ERROR);
};

export default function CoachGuidanceScreen() {
  const { syncing, signOut } = useSignOutWithSyncGuard(() => router.replace("/(auth)/welcome"));
  const panelUrl = WEB_PANEL_URL;

  function confirmSignOut() {
    Alert.alert("Sair da conta?", "Você precisará entrar novamente.", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Sair",
        style: "destructive",
        onPress: () => void signOut(),
      },
    ]);
  }

  return (
    <Screen>
      <VStack justify="between" className="flex-1 py-12">
        <VStack space={5} align="center" className="flex-1 items-center justify-center">
          <Logo size={64} />
          <View className="h-14 w-14 rounded-full bg-forest-100 items-center justify-center">
            <Ionicons name="desktop-outline" size={28} color={colors.forest[500]} />
          </View>
          <VStack space={2} align="center" className="px-4">
            <Text variant="title" className="text-center text-2xl">
              Acompanhamento no painel web
            </Text>
            <Text variant="bodySmall" className="text-center text-text-secondary">
              O IronForge para personal trainers é feito pelo painel web. Lá você acompanha seus
              alunos, ajusta planos e gerencia a assinatura.
            </Text>
            {panelUrl ? (
              <Text
                variant="bodySmall"
                className="text-center text-text-tertiary"
                accessibilityLabel={`Endereço do painel web: ${panelUrl}`}
              >
                {panelUrl}
              </Text>
            ) : null}
          </VStack>
        </VStack>

        <VStack space={3} className="px-4">
          {panelUrl ? (
            <Button
              label="Abrir painel web"
              variant="solid"
              size="lg"
              fullWidth
              accessibilityLabel="Abrir painel web no navegador"
              onPress={() => void openPanel(panelUrl)}
            />
          ) : null}
          <Button
            label="Sair da conta"
            variant="outline"
            size="md"
            fullWidth
            accessibilityLabel="Sair da conta"
            disabled={syncing}
            accessibilityState={{ busy: syncing, disabled: syncing }}
            leading={syncing ? <ActivityIndicator color={colors.forest[500]} /> : undefined}
            onPress={confirmSignOut}
          />
        </VStack>
      </VStack>
    </Screen>
  );
}
