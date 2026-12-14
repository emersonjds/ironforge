import { ApiError } from "@shared/lib/api/client";

export const INVALID_INVITE_MESSAGE =
  "Este convite não é válido. Peça um novo link ao seu personal.";
export const NO_CONNECTION_MESSAGE = "Sem conexão. Verifique a internet e tente de novo.";

const MESSAGES_BY_CODE: Record<string, string> = {
  INVALID_INVITE: INVALID_INVITE_MESSAGE,
  INVITE_NOT_FOUND: INVALID_INVITE_MESSAGE,
  INVITE_EXPIRED: "Este convite expirou. Peça um novo link ao seu personal.",
  INVITE_EMAIL_MISMATCH: "Use o e-mail que recebeu o convite.",
  ATHLETE_LIMIT_REACHED: "Seu personal atingiu o limite de alunos. Fale com ele.",
  EMAIL_ALREADY_REGISTERED: "Este e-mail já tem conta. Entre com ele.",
};

const GENERIC_MESSAGE = "Não foi possível concluir agora. Tente de novo em instantes.";

const isNetworkFailure = (error: unknown): boolean =>
  error instanceof TypeError || (error instanceof Error && error.name === "AbortError");

export const inviteErrorMessage = (error: unknown): string => {
  if (isNetworkFailure(error)) return NO_CONNECTION_MESSAGE;
  if (!(error instanceof ApiError)) return GENERIC_MESSAGE;
  if (error.status === 429) return "Muitas tentativas. Tente de novo em alguns minutos.";
  return MESSAGES_BY_CODE[error.code ?? ""] ?? GENERIC_MESSAGE;
};
