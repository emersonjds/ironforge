import { inviteErrorMessage, useInvitePreview } from "@entities/invite";
import { Button, HStack, Input, Logo, Screen, Text, VStack } from "@ui/index";
import { Link, router, useLocalSearchParams } from "expo-router";
import { cssInterop } from "nativewind";
import { useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { PasswordStrengthBar } from "../components/password-strength-bar";
import { useAuthStore } from "../store";

cssInterop(Pressable, { className: "style" });
cssInterop(View, { className: "style" });

export function SignUpScreen() {
  const { role: roleParam, inviteToken } = useLocalSearchParams<{
    role?: string;
    inviteToken?: string;
  }>();
  const invitedEmail = useInvitePreview(inviteToken).data?.athleteEmail;
  const [name, setName] = useState("");
  const [typedEmail, setEmail] = useState("");
  const email = invitedEmail ?? typedEmail;
  const trimmedName = name.trim();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signIn = useAuthStore((s) => s.signIn);
  const signUpWithInvite = useAuthStore((s) => s.signUpWithInvite);
  const role = roleParam === "coach" ? "coach" : "athlete";

  const canSignUp = __DEV__ || !!inviteToken;
  const canSubmit =
    canSignUp && trimmedName.length >= 2 && !!email && password.length >= 10 && !loading;
  const submitLabel = loading ? "Criando conta..." : "CRIAR CONTA";

  async function handleSignUp() {
    if (inviteToken) {
      setLoading(true);
      setError(null);
      try {
        await signUpWithInvite({ email, password, displayName: trimmedName, inviteToken });
        router.replace("/");
      } catch (signUpError) {
        setError(inviteErrorMessage(signUpError));
      } finally {
        setLoading(false);
      }
      return;
    }
    if (!__DEV__) return;
    setLoading(true);
    setError(null);
    // TODO: signup real via features/auth/api.ts
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));
      await signIn(
        {
          id: "mock-user-id",
          email,
          displayName: name,
          avatarUrl: null,
          createdAt: new Date().toISOString(),
        },
        { accessToken: "mock-token", refreshToken: "mock-refresh-token" },
        {
          userId: "mock-user-id",
          coachId: null,
          goal: "hypertrophy",
          experienceLevel: "intermediate",
          unitSystem: "kg",
          bodyweightKg: null,
          restrictions: [],
          videoPerformerPref: "any",
          onboardingCompleted: false,
        },
        role,
      );
      router.replace("/");
    } catch {
      setError("Não foi possível criar a conta agora.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <VStack space={8} className="flex-1 pt-4">
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/(auth)/welcome"))}
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          className="self-start -ml-1 h-11 px-1 justify-center"
        >
          <Text className="text-text-secondary text-base">← voltar</Text>
        </Pressable>

        <VStack space={6} className="flex-1">
          <HStack space={3} align="center">
            <Logo size={48} />
            <Text className="font-display text-xl font-bold text-text-primary tracking-tight">
              IRONFORGE
            </Text>
          </HStack>

          <VStack space={2}>
            <Text variant="title">Crie sua conta.</Text>
            <Text variant="bodySmall">Leva 2 minutos. Sem cartão.</Text>
          </VStack>

          <VStack space={5} className="pt-1">
            <Input
              label="Como quer ser chamado"
              placeholder="Seu primeiro nome"
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
              returnKeyType="next"
              value={name}
              onChangeText={setName}
            />
            <Input
              label="Email"
              placeholder="voce@exemplo.com"
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              value={email}
              editable={!invitedEmail}
              onChangeText={setEmail}
            />
            <VStack space={2}>
              <Input
                label="Senha"
                placeholder="••••••••"
                secureTextEntry
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="done"
                hint={password.length === 0 ? "mínimo 10 caracteres" : undefined}
                value={password}
                onChangeText={setPassword}
              />
              <PasswordStrengthBar password={password} />
            </VStack>
          </VStack>

          {error ? (
            <View
              accessibilityLiveRegion="polite"
              className="bg-error-muted border-l-2 border-error rounded-xs px-4 py-3"
            >
              <Text className="text-error text-sm">{error}</Text>
            </View>
          ) : null}

          <Button
            label={canSignUp ? submitLabel : "EM BREVE"}
            variant="solid"
            size="xl"
            fullWidth
            className="mt-1"
            disabled={!canSubmit}
            onPress={handleSignUp}
            leading={loading ? <ActivityIndicator size="small" color="#FFFFFF" /> : undefined}
          />

          <Link href={{ pathname: "/(auth)/sign-in", params: { role } }} asChild>
            <Pressable accessibilityRole="link" className="self-center h-11 justify-center">
              <Text className="text-sm text-text-secondary text-center">
                Já tem conta? <Text className="text-forest-500 font-semibold">Entrar</Text>
              </Text>
            </Pressable>
          </Link>
        </VStack>
      </VStack>
    </Screen>
  );
}
