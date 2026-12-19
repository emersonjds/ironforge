import {
  DemoVideoPreferences,
  type OwnPreferencesInput,
  useUpdateOwnPreferences,
} from "@entities/athlete";
import { useAuthStore } from "@features/auth/store";
import { useOnboardingDraftStore } from "@features/auth/store/onboarding-draft.store";
import { Button, Screen, Text, VStack } from "@ui/index";
import { router } from "expo-router";
import { useState } from "react";
import { Alert } from "react-native";

export default function OnboardingDemoVideos() {
  const completeOnboarding = useAuthStore((s) => s.completeOnboarding);
  const draft = useOnboardingDraftStore();
  const updatePreferences = useUpdateOwnPreferences();
  const [choice, setChoice] = useState<OwnPreferencesInput>({});
  const [saving, setSaving] = useState(false);

  async function finish(save: boolean) {
    setSaving(true);
    if (save && Object.keys(choice).length > 0) {
      await updatePreferences.mutateAsync(choice).catch(() => {
        Alert.alert("Não foi possível salvar sua preferência. Tente de novo.");
      });
    }
    completeOnboarding({
      goal: draft.goal ?? "hypertrophy",
      experienceLevel: draft.experienceLevel ?? "intermediate",
      unitSystem: draft.unitSystem,
      bodyweightKg: draft.bodyweightKg,
      restrictions: draft.restrictions,
      onboardingCompleted: true,
    });
    draft.reset();
    router.replace("/(app)");
  }

  return (
    <Screen padded>
      <VStack space={8} className="flex-1 pt-8 pb-6">
        <VStack space={1}>
          <Text variant="title">Vídeos de demonstração</Text>
          <Text variant="bodySmall">Opcional. Você pode mudar depois no perfil.</Text>
        </VStack>

        <DemoVideoPreferences
          gender={choice.gender ?? null}
          videoPerformerPref={choice.videoPerformerPref ?? null}
          disabled={saving}
          onChange={(input) => setChoice((previous) => ({ ...previous, ...input }))}
        />

        <VStack space={3} className="mt-auto">
          <Button
            label={saving ? "Salvando…" : "Continuar"}
            variant="solid"
            size="xl"
            fullWidth
            disabled={saving}
            onPress={() => finish(true)}
          />
          <Button
            label="Pular"
            variant="ghost"
            size="lg"
            fullWidth
            disabled={saving}
            onPress={() => finish(false)}
          />
        </VStack>
      </VStack>
    </Screen>
  );
}
