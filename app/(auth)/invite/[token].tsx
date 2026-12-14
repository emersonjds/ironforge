import {
  INVALID_INVITE_MESSAGE,
  inviteErrorMessage,
  NO_CONNECTION_MESSAGE,
  useInvitePreview,
} from "@entities/invite";
import { Ionicons } from "@expo/vector-icons";
import { useSignOutWithSyncGuard } from "@features/auth/sign-out-guard";
import { useAuthStore } from "@features/auth/store";
import { colors } from "@theme/colors";
import { Button, Card, Screen, Text, VStack } from "@ui/index";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { cssInterop } from "nativewind";
import { Pressable, View } from "react-native";

cssInterop(View, { className: "style" });
cssInterop(Pressable, { className: "style" });

const goToWelcome = () => router.replace("/(auth)/welcome");

export default function InviteScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const preview = useInvitePreview(token);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const { syncing, signOut } = useSignOutWithSyncGuard(() => undefined);

  if (isAuthenticated) {
    return (
      <Screen edges={["top", "bottom"]} padded>
        <VStack space={6} className="flex-1 pt-8">
          <Card variant="raised" padding="lg">
            <VStack space={2} className="items-center">
              <Text className="text-xl font-bold text-text-primary text-center">
                Você já está conectado
              </Text>
              <Text className="text-sm text-text-secondary text-center">
                Para aceitar este convite, saia da conta atual.
              </Text>
            </VStack>
          </Card>
          <VStack space={3} className="mt-auto">
            <Button
              label="Sair e continuar"
              variant="solid"
              size="lg"
              fullWidth
              disabled={syncing}
              onPress={signOut}
            />
            <Button
              label="Voltar"
              variant="outline"
              size="lg"
              fullWidth
              onPress={() => router.replace("/")}
            />
          </VStack>
        </VStack>
      </Screen>
    );
  }

  if (token && preview.isPending) {
    return (
      <Screen edges={["top", "bottom"]} padded>
        <VStack space={4} className="flex-1 items-center justify-center">
          <Text variant="bodySmall">Carregando convite…</Text>
        </VStack>
      </Screen>
    );
  }

  if (!token || !preview.data) {
    const message = token ? inviteErrorMessage(preview.error) : INVALID_INVITE_MESSAGE;
    return (
      <Screen edges={["top", "bottom"]} padded>
        <VStack space={6} className="flex-1 pt-8">
          <Text className="text-2xs text-text-tertiary uppercase tracking-widest text-center">
            Convite de personal
          </Text>
          <Card variant="raised" padding="lg">
            <VStack space={4} className="items-center">
              <View className="w-16 h-16 rounded-full bg-surface-300 items-center justify-center">
                <Ionicons name="link-outline" size={28} color={colors.text.tertiary} />
              </View>
              <Text
                accessibilityLiveRegion="polite"
                className="text-sm text-text-secondary text-center"
              >
                {message}
              </Text>
            </VStack>
          </Card>
          {message === NO_CONNECTION_MESSAGE ? (
            <Button
              label="Tentar de novo"
              variant="solid"
              size="lg"
              fullWidth
              onPress={() => preview.refetch()}
            />
          ) : null}
          <Button
            label="Ir para o início"
            variant="outline"
            size="lg"
            fullWidth
            onPress={goToWelcome}
          />
        </VStack>
      </Screen>
    );
  }

  const invite = preview.data;

  function handleAccept() {
    router.push({ pathname: "/(auth)/sign-up", params: { inviteToken: token } });
  }

  return (
    <Screen edges={["top", "bottom"]} padded>
      <VStack space={6} className="flex-1 pt-8 pb-4">
        <Text className="text-2xs text-text-tertiary uppercase tracking-widest text-center mb-2">
          Convite de personal
        </Text>

        <Card variant="raised" padding="lg">
          <VStack space={5} className="items-center">
            {invite.coachAvatarUrl ? (
              <Image
                source={{ uri: invite.coachAvatarUrl }}
                style={{ width: 72, height: 72, borderRadius: 36 }}
                contentFit="cover"
              />
            ) : (
              <View className="w-18 h-18 rounded-full bg-forest-100 items-center justify-center">
                <Ionicons name="person" size={32} color={colors.forest[500]} />
              </View>
            )}

            <VStack space={1} className="items-center">
              <Text className="text-xl font-bold text-text-primary text-center">
                {invite.coachName}
              </Text>
              <Text className="text-sm text-text-secondary text-center">Personal Trainer</Text>
            </VStack>

            {invite.coachBio ? (
              <>
                <View className="w-full h-px bg-border-subtle" />
                <Text className="text-sm text-text-secondary text-center leading-relaxed">
                  {invite.coachBio}
                </Text>
              </>
            ) : null}

            <View className="w-full h-px bg-border-subtle" />

            <Text className="text-sm text-text-secondary text-center leading-relaxed">
              Você receberá treinos personalizados, acompanhamento de evolução e suporte direto
              deste profissional.
            </Text>
          </VStack>
        </Card>

        <VStack space={3} className="mt-auto">
          <Button
            label="CRIAR MINHA CONTA"
            variant="solid"
            size="lg"
            fullWidth
            onPress={handleAccept}
          />
          <Pressable
            onPress={goToWelcome}
            accessibilityRole="button"
            className="h-11 justify-center items-center active:opacity-60"
          >
            <Text className="text-sm text-text-tertiary">Recusar convite</Text>
          </Pressable>
          <Text className="text-2xs text-text-disabled text-center px-4">
            Ao aceitar, seu progresso e treinos ficam visíveis ao personal. Você pode encerrar o
            vínculo a qualquer momento em Perfil.
          </Text>
        </VStack>
      </VStack>
    </Screen>
  );
}
