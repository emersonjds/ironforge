import { useExercises } from "@entities/exercise";
import { muscleLabel } from "@entities/exercise/lib/muscle-labels";
import {
  type AssignedPlan,
  type PlanDay,
  pickActiveAssignment,
  resolveNextSession,
  useAssignments,
} from "@entities/plan";
import { Ionicons } from "@expo/vector-icons";
import { useAuthStore } from "@features/auth/store";
// Frequência semanal ainda não tem endpoint — SEED_PLAN segue mock só para essa seção.
import { SEED_PLAN } from "@features/plans/data/seed-plan";
import { DaySessionSheet } from "@features/workout/components/day-session-sheet";
import type { StoredSession } from "@features/workout/hooks/use-last-finished-session";
import { useLastFinishedSession } from "@features/workout/hooks/use-last-finished-session";
import { useSessionHistory } from "@features/workout/hooks/use-session-history";
import { reconcileActiveSession } from "@features/workout/store";
// Hidratação, suplementação e lembrete ainda não têm endpoint — seguem mock só pra essas seções.
import { mockHydration, mockReminder, mockSupplements, type Supplement } from "@shared/mocks";
import { colors } from "@theme/colors";
import { AppHeader, Button, Card, EmptyState, HStack, Screen, Text, VStack } from "@ui/index";
import { router } from "expo-router";
import { cssInterop } from "nativewind";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import type { Exercise } from "@/types/domain";

cssInterop(ScrollView, { className: "style" });
cssInterop(View, { className: "style" });
cssInterop(Pressable, { className: "style" });

const HERO_IMAGE =
  "https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=900&q=70&fit=crop";
const DAY_SHORT = ["SEG", "TER", "QUA", "QUI", "SEX", "SAB", "DOM"];

function summarizeMuscles(day: PlanDay, byId: Map<string, Exercise>): string {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const pe of day.exercises) {
    const ex = byId.get(pe.exerciseId);
    if (ex && !seen.has(ex.primaryMuscle)) {
      seen.add(ex.primaryMuscle);
      labels.push(muscleLabel(ex.primaryMuscle));
      if (labels.length >= 3) break;
    }
  }
  return labels.join(" · ");
}

function dayAbbrev(day: PlanDay): string {
  const dow = day.targetDaysOfWeek[0];
  if (dow === undefined) return day.slotLabel;
  return DAY_SHORT[(dow + 6) % 7] ?? day.slotLabel;
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

export default function DashboardScreen() {
  const sessionHistory = useSessionHistory();
  const [supplements, setSupplements] = useState<Supplement[]>(mockSupplements);
  const [sheetSession, setSheetSession] = useState<StoredSession | null>(null);
  const [sheetDateLabel, setSheetDateLabel] = useState("");
  const [sheetVisible, setSheetVisible] = useState(false);

  function openDaySheet(date: Date, session: StoredSession | null) {
    setSheetSession(session);
    setSheetDateLabel(
      date.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }),
    );
    setSheetVisible(true);
  }

  function toggleSupplement(id: string) {
    setSupplements((prev) => prev.map((s) => (s.id === id ? { ...s, taken: !s.taken } : s)));
  }

  const authUser = useAuthStore((s) => s.user);
  const firstName = authUser?.displayName.split(" ")[0] ?? "Atleta";

  return (
    <Screen edges={["top"]} padded={false}>
      <AppHeader
        avatarUrl={authUser?.avatarUrl ?? null}
        showBell={false}
        onPressAvatar={() => router.push("/(app)/profile")}
      />
      <ScrollView showsVerticalScrollIndicator={false}>
        <View className="px-5 pt-1 pb-28">
          <VStack space={6}>
            <VStack space={1}>
              <Text variant="title">
                {getGreeting()}, {firstName}
              </Text>
              <Text variant="bodySmall">Pronto para superar seus limites hoje?</Text>
            </VStack>

            <TodayHeroCard />

            <HydrationCard />

            <SupplementsCard items={supplements} onToggle={toggleSupplement} />

            <WeekStrip sessionHistory={sessionHistory} onOpenDay={openDaySheet} />

            <UpcomingSessions />

            <Card variant="sunken" padding="lg">
              <VStack space={2}>
                <Text variant="label">Lembrete</Text>
                <Text variant="bodySmall" className="text-text-secondary leading-relaxed">
                  {mockReminder}
                </Text>
              </VStack>
            </Card>
          </VStack>
        </View>
      </ScrollView>

      <DaySessionSheet
        visible={sheetVisible}
        session={sheetSession}
        dateLabel={sheetDateLabel}
        onClose={() => setSheetVisible(false)}
      />
    </Screen>
  );
}

function TodayHeroCard() {
  const assignments = useAssignments();
  const exercises = useExercises();
  const lastSession = useLastFinishedSession();

  const plan = pickActiveAssignment(assignments.data ?? []);
  const isLoading = assignments.isLoading || exercises.isLoading;

  useEffect(() => {
    if (!assignments.data) return;
    void reconcileActiveSession(assignments.data);
  }, [assignments.data]);

  const byId = useMemo(
    () => new Map((exercises.data ?? []).map((exercise) => [exercise.id, exercise])),
    [exercises.data],
  );

  const resolved = useMemo(
    () =>
      plan
        ? resolveNextSession(plan, lastSession ? { planDayId: lastSession.planDayId } : null)
        : null,
    [plan, lastSession],
  );

  const musclesSummary = useMemo(
    () => (resolved ? summarizeMuscles(resolved.planDay, byId) : ""),
    [resolved, byId],
  );

  const estimatedMin = useMemo(() => {
    if (!resolved) return 0;
    return Math.round(
      resolved.planDay.exercises.reduce(
        (acc, ex) => acc + ex.targetSets * (1 + ex.restSeconds / 60),
        0,
      ),
    );
  }, [resolved]);

  if (isLoading) {
    return (
      <View className="py-10 items-center">
        <ActivityIndicator color={colors.forest[500]} />
      </View>
    );
  }

  if (assignments.isError) {
    return (
      <EmptyState
        title="Não foi possível carregar seu treino"
        description="Verifique sua conexão e tente de novo."
        actionLabel="Tentar de novo"
        onAction={() => assignments.refetch()}
      />
    );
  }

  if (!resolved) {
    return (
      <EmptyState
        title="Nenhum plano ativo"
        description="Seu personal ainda não enviou uma ficha para você."
      />
    );
  }

  const { planDay, isToday } = resolved;
  const badgeLabel = isToday
    ? `Treino de Hoje · ${planDay.slotLabel}`
    : `Próximo · ${planDay.slotLabel}`;

  return (
    <Card variant="raised" padding="lg">
      <VStack space={4}>
        <View className="self-start bg-forest-500 rounded-full px-3 py-1">
          <Text
            className="text-2xs font-bold uppercase tracking-widest"
            style={{ color: "#FFFFFF" }}
          >
            {badgeLabel}
          </Text>
        </View>
        <VStack space={1}>
          <Text className="font-display text-2xl font-black text-text-primary tracking-tight">
            {planDay.name}
          </Text>
          {musclesSummary ? (
            <Text className="text-sm text-text-secondary">{musclesSummary}</Text>
          ) : null}
          <Text className="text-xs text-text-tertiary mt-1">
            {planDay.exercises.length} exercícios · ~{estimatedMin} min
          </Text>
        </VStack>
        <View className="h-px bg-border-subtle" />
        <Button
          label="INICIAR TREINO"
          variant="solid"
          size="lg"
          fullWidth
          trailing={<Ionicons name="arrow-forward" size={18} color="#FFFFFF" />}
          onPress={() =>
            router.push({ pathname: "/(workout)/preview", params: { dayId: planDay.id } })
          }
        />
      </VStack>
    </Card>
  );
}

function HydrationCard() {
  const pct = Math.min(mockHydration.currentLiters / mockHydration.goalLiters, 1);
  return (
    <Card variant="raised" padding="lg">
      <VStack space={3}>
        <HStack justify="between" align="center">
          <HStack space={2} align="center">
            <Ionicons name="water-outline" size={16} color={colors.forest[500]} />
            <Text variant="label">Hidratação</Text>
          </HStack>
          <Text variant="caption" className="normal-case tracking-normal">
            Meta: {mockHydration.goalLiters.toFixed(1)}L
          </Text>
        </HStack>
        <View className="flex-row items-baseline gap-1.5">
          <Text className="font-display text-4xl font-black text-text-primary leading-none">
            {mockHydration.currentLiters.toFixed(1)}
          </Text>
          <Text className="text-base font-semibold text-text-tertiary leading-none">Litros</Text>
        </View>
        <View className="h-2 rounded-full bg-surface-300 overflow-hidden">
          <View className="h-2 rounded-full bg-forest-500" style={{ width: `${pct * 100}%` }} />
        </View>
      </VStack>
    </Card>
  );
}

function SupplementsCard({
  items,
  onToggle,
}: {
  items: Supplement[];
  onToggle: (id: string) => void;
}) {
  return (
    <Card variant="raised" padding="lg">
      <VStack space={4}>
        <HStack space={2} align="center">
          <Ionicons name="nutrition-outline" size={16} color={colors.forest[500]} />
          <Text variant="label">Suplementação</Text>
        </HStack>
        <VStack space={3}>
          {items.map((s) => (
            <Pressable
              key={s.id}
              onPress={() => onToggle(s.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: s.taken }}
              accessibilityLabel={`${s.name}, ${s.dose}`}
              className="flex-row items-center gap-3 active:opacity-70"
            >
              <Ionicons
                name={s.taken ? "checkmark-circle" : "ellipse-outline"}
                size={24}
                color={s.taken ? colors.forest[500] : colors.text.tertiary}
              />
              <Text
                className={`text-base flex-1 ${
                  s.taken ? "text-text-tertiary line-through" : "text-text-primary"
                }`}
              >
                {s.name}
              </Text>
              <Text variant="bodySmall">{s.dose}</Text>
            </Pressable>
          ))}
        </VStack>
      </VStack>
    </Card>
  );
}

function WeekStrip({
  sessionHistory,
  onOpenDay,
}: {
  sessionHistory: Record<string, StoredSession>;
  onOpenDay: (date: Date, session: StoredSession | null) => void;
}) {
  const today = new Date();
  const dayIdx = (today.getDay() + 6) % 7;

  return (
    <VStack space={3}>
      <HStack justify="between" align="center">
        <Text variant="label">Frequência Semanal</Text>
        <Text variant="caption" className="normal-case tracking-normal">
          {Object.keys(sessionHistory).length} de {SEED_PLAN.days.length} sessões
        </Text>
      </HStack>
      <HStack space={2}>
        {DAY_SHORT.map((abbrev, idx) => {
          const isToday = idx === dayIdx;
          const dayDate = new Date(today);
          dayDate.setDate(today.getDate() - dayIdx + idx);
          const dateKey = dayDate.toISOString().slice(0, 10);
          const sessionForDay = sessionHistory[dateKey] ?? null;
          const isDone = sessionForDay !== null;

          const containerClass = isToday
            ? "bg-forest-500 border border-forest-500"
            : isDone
              ? "bg-forest-100 border border-forest-500"
              : "bg-bg-sunken border border-border";

          return (
            <Pressable
              key={abbrev}
              onPress={() => onOpenDay(dayDate, sessionForDay)}
              accessibilityLabel={`Ver treino de ${abbrev} ${dayDate.getDate()}`}
              className={`flex-1 rounded-lg items-center justify-center py-2.5 gap-1 active:opacity-70 ${containerClass}`}
            >
              <Text
                className={`text-2xs font-bold tracking-wide ${
                  isToday ? "text-white/80" : "text-text-tertiary"
                }`}
              >
                {abbrev}
              </Text>
              <Text
                className={`text-sm font-bold ${
                  isToday ? "text-white" : isDone ? "text-forest-600" : "text-text-secondary"
                }`}
              >
                {dayDate.getDate()}
              </Text>
              <View
                className={`h-1.5 w-1.5 rounded-full ${
                  isDone ? "bg-forest-500" : isToday ? "bg-white/60" : "bg-transparent"
                }`}
              />
            </Pressable>
          );
        })}
      </HStack>
    </VStack>
  );
}

function upcomingDays(
  plan: AssignedPlan,
  resolved: ReturnType<typeof resolveNextSession>,
): PlanDay[] {
  const days = [...plan.days].sort((a, b) => a.slotIndex - b.slotIndex);
  return days.filter((d) => d.id !== resolved.planDay.id).slice(0, 3);
}

function UpcomingSessions() {
  const assignments = useAssignments();
  const exercises = useExercises();
  const lastSession = useLastFinishedSession();

  const plan = pickActiveAssignment(assignments.data ?? []);
  const byId = useMemo(
    () => new Map((exercises.data ?? []).map((exercise) => [exercise.id, exercise])),
    [exercises.data],
  );

  const days = useMemo(() => {
    if (!plan || !plan.days.length) return [];
    const resolved = resolveNextSession(
      plan,
      lastSession ? { planDayId: lastSession.planDayId } : null,
    );
    return upcomingDays(plan, resolved);
  }, [plan, lastSession]);

  if (assignments.isLoading || exercises.isLoading || days.length === 0) return null;

  return (
    <VStack space={3}>
      <HStack justify="between" align="center">
        <Text variant="label">Próximos Treinos</Text>
        <Pressable onPress={() => router.push("/(app)/workouts")} hitSlop={8}>
          <Text className="text-xs font-semibold text-forest-500">Ver agenda</Text>
        </Pressable>
      </HStack>
      <Card variant="raised" padding="none">
        {days.map((day, i) => (
          <Pressable
            key={day.id}
            onPress={() =>
              router.push({ pathname: "/(workout)/preview", params: { dayId: day.id } })
            }
            accessibilityRole="button"
            accessibilityLabel={`Ver treino ${day.name}`}
            className={`flex-row items-center gap-3 px-4 py-3 active:opacity-70 ${
              i > 0 ? "border-t border-border-subtle" : ""
            }`}
          >
            <View className="h-11 w-11 rounded-xl bg-forest-500 items-center justify-center">
              <Text className="text-[11px] font-black tracking-widest text-white leading-none">
                {dayAbbrev(day)}
              </Text>
            </View>
            <VStack space={1} className="flex-1">
              <Text className="text-sm font-semibold text-text-primary">{day.name}</Text>
              <Text className="text-xs text-text-tertiary" numberOfLines={1}>
                {summarizeMuscles(day, byId)}
              </Text>
            </VStack>
            <Ionicons name="chevron-forward" size={18} color={colors.text.tertiary} />
          </Pressable>
        ))}
      </Card>
    </VStack>
  );
}
