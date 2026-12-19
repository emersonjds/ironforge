import { useExercises } from "@entities/exercise";
import { type ExerciseEvolutionPoint, useExerciseEvolution } from "@entities/load-history";
import { Ionicons } from "@expo/vector-icons";
import { formatWeight } from "@lib/utils/format";
import { colors } from "@theme/colors";
import { Card, EmptyState, HStack, Screen, Text, VStack } from "@ui/index";
import { router, useLocalSearchParams } from "expo-router";
import { cssInterop } from "nativewind";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";

cssInterop(ScrollView, { className: "style" });
cssInterop(View, { className: "style" });
cssInterop(Pressable, { className: "style" });

const kg = (weight: number): string => formatWeight(weight).replace(".", ",");

const dayMonth = (iso: string): string =>
  new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

export default function ExerciseProgressScreen() {
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  const exercises = useExercises();
  const evolution = useExerciseEvolution(exerciseId);
  const name = exercises.data?.find((exercise) => exercise.id === exerciseId)?.name ?? "Exercício";
  const points = evolution.data ?? [];

  return (
    <Screen edges={["top"]} padded={false}>
      <HStack space={3} align="center" className="px-5 pt-2 pb-3">
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Voltar"
          hitSlop={8}
          className="h-11 w-11 items-center justify-center -ml-2"
        >
          <Ionicons name="arrow-back" size={24} color={colors.text.primary} />
        </Pressable>
        <Text variant="title" className="flex-1" numberOfLines={1}>
          {name}
        </Text>
      </HStack>
      <ScrollView showsVerticalScrollIndicator={false}>
        <View className="px-5 pt-1 pb-28">
          {evolution.isLoading ? (
            <View className="py-8 items-center">
              <ActivityIndicator color={colors.forest[500]} />
            </View>
          ) : evolution.isError ? (
            <EmptyState title="Não foi possível carregar a evolução. Tente de novo." />
          ) : points.length === 0 ? (
            <EmptyState title="Você ainda não registrou séries deste exercício." />
          ) : (
            <EvolutionDetail points={points} />
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

function EvolutionDetail({ points }: { points: ExerciseEvolutionPoint[] }) {
  const latest = points[points.length - 1]!;
  const delta = latest.weight - points[0]!.weight;
  const recent = points.slice(-12);
  const weights = recent.map((point) => point.weight);
  const min = Math.min(...weights) - 1;
  const max = Math.max(...weights) + 1;

  return (
    <VStack space={5}>
      <Card variant="raised" padding="lg">
        <VStack space={4}>
          <Text variant="label">Melhor carga por sessão</Text>
          <HStack space={2} align="end">
            <Text className="font-display text-4xl font-black text-text-primary">
              {kg(latest.weight)}
            </Text>
            {points.length > 1 ? (
              <HStack space={1} align="center" className="mb-2">
                <Ionicons
                  name={delta >= 0 ? "trending-up" : "trending-down"}
                  size={16}
                  color={colors.forest[500]}
                />
                <Text className="text-sm font-semibold text-forest-500">
                  {delta >= 0 ? "+" : "-"}
                  {kg(Math.abs(delta))}
                </Text>
              </HStack>
            ) : null}
          </HStack>
          <View>
            <View className="flex-row items-end gap-2" style={{ height: 96 }}>
              {recent.map((point) => (
                <View
                  key={point.sessionId}
                  className={`flex-1 rounded-md ${point === latest ? "bg-forest-500" : "bg-forest-100"}`}
                  style={{ height: `${Math.max(((point.weight - min) / (max - min)) * 100, 8)}%` }}
                />
              ))}
            </View>
            <View className="flex-row gap-2 mt-2">
              {recent.map((point) => (
                <Text
                  key={point.sessionId}
                  className="flex-1 text-center text-2xs text-text-tertiary"
                >
                  {dayMonth(point.performedAt)}
                </Text>
              ))}
            </View>
          </View>
        </VStack>
      </Card>

      <VStack space={3}>
        <Text variant="label">Últimas sessões</Text>
        <Card variant="raised" padding="none">
          {points
            .slice(-5)
            .reverse()
            .map((point, index) => (
              <Text
                key={point.sessionId}
                className={`px-4 py-3 text-sm text-text-primary ${index > 0 ? "border-t border-border-subtle" : ""}`}
              >
                {`${dayMonth(point.performedAt)} · ${kg(point.weight)} × ${point.reps} · 1RM est. ${kg(point.e1rm)}`}
              </Text>
            ))}
        </Card>
      </VStack>
    </VStack>
  );
}
