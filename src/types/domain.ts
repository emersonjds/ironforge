/**
 * Fachada pública do domínio v2.
 * Cada entidade vive em src/entities/<name>/schema.ts.
 * Este arquivo reexporta tudo para não quebrar imports existentes
 * enquanto a migração incremental de imports ocorre.
 */

export type { AthleteProfile } from "@/entities/athlete/schema";
// Perfis
export { AthleteProfileSchema } from "@/entities/athlete/schema";
export type { CoachAthleteRelation, CoachProfile } from "@/entities/coach/schema";
export { CoachAthleteRelationSchema, CoachProfileSchema } from "@/entities/coach/schema";
export type { Exercise } from "@/entities/exercise/schema";
// Exercício e vídeo
export { ExerciseSchema } from "@/entities/exercise/schema";
export type { AdaptationLog, LoadHistoryEntry } from "@/entities/load-history/schema";
// Histórico de carga
export {
  AdaptationLogSchema,
  LoadHistoryEntrySchema,
  withoutDeleted,
} from "@/entities/load-history/schema";
export type {
  AssignedPlan,
  PlanDay,
  PlanExercise,
  PlanTemplate,
  WeekConfig,
} from "@/entities/plan/schema";
// Planos
export {
  AssignedPlanSchema,
  PlanDaySchema,
  PlanExerciseSchema,
  PlanTemplateSchema,
  WeekConfigSchema,
} from "@/entities/plan/schema";
export type { Session, SetLog } from "@/entities/session/schema";
// Sessão e sets
export { SessionSchema, SetLogSchema } from "@/entities/session/schema";
export type { ExerciseDemo, Playback } from "@/entities/video/schema";
export { ExerciseDemoSchema, PlaybackSchema } from "@/entities/video/schema";
export type {
  Equipment,
  Experience,
  Goal,
  MovementPattern,
  Muscle,
  MuscleEmphasis,
  PerformerGender,
  SetType,
  UnitSystem,
} from "./enums";
// Enums compartilhados
export {
  EquipmentSchema,
  ExperienceSchema,
  GoalSchema,
  MovementPatternSchema,
  MuscleEmphasisSchema,
  MuscleSchema,
  PerformerGenderSchema,
  SetTypeSchema,
  UnitSystemSchema,
} from "./enums";
export type { User } from "./user";
// Identidade
export { UserSchema } from "./user";
