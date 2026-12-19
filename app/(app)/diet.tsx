import { type Diet, useOwnDiet } from "@entities/diet";
import { colors } from "@theme/colors";
import { Card, EmptyState, Screen, Text, VStack } from "@ui/index";
import { cssInterop } from "nativewind";
import { ActivityIndicator, RefreshControl, ScrollView, View } from "react-native";

cssInterop(View, { className: "style" });
cssInterop(ScrollView, { className: "style" });

function updatedLabel(updatedAt: string): string {
  return new Date(updatedAt).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function DietScreen() {
  const diet = useOwnDiet();

  return (
    <Screen edges={["top"]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={diet.isRefetching}
            onRefresh={() => diet.refetch()}
            tintColor={colors.forest[500]}
          />
        }
      >
        <VStack space={8} className="flex-1 pt-8 pb-16">
          <VStack space={2}>
            <Text className="text-2xs text-text-tertiary uppercase tracking-widest">DIETA</Text>
            <Text variant="title">{diet.data?.name ?? "Sua dieta"}</Text>
          </VStack>

          {diet.isLoading ? (
            <View className="py-16 items-center">
              <ActivityIndicator color={colors.forest[500]} />
            </View>
          ) : diet.isError ? (
            <EmptyState
              title="Não foi possível carregar sua dieta"
              description="Verifique sua conexão e tente de novo."
              actionLabel="Tentar de novo"
              onAction={() => diet.refetch()}
            />
          ) : diet.data ? (
            <DietDetails diet={diet.data} />
          ) : (
            <EmptyState
              title="Nenhuma dieta por aqui ainda"
              description="Quando seu personal passar uma dieta, ela aparece aqui."
            />
          )}
        </VStack>
      </ScrollView>
    </Screen>
  );
}

function DietDetails({ diet }: { diet: Diet }) {
  const hasContent = diet.content.trim() !== "";

  return (
    <VStack space={4}>
      <Text variant="caption" className="normal-case tracking-normal">
        Atualizada em {updatedLabel(diet.updatedAt)}
      </Text>
      <Card variant="raised" padding="lg">
        {hasContent ? (
          <Text selectable className="text-base text-text-primary">
            {diet.content}
          </Text>
        ) : (
          <Text className="text-sm text-text-secondary">
            Seu personal ainda não escreveu os detalhes desta dieta.
          </Text>
        )}
      </Card>
      <Text variant="caption" className="normal-case tracking-normal">
        Dúvidas sobre a dieta? Fale com seu personal.
      </Text>
    </VStack>
  );
}
