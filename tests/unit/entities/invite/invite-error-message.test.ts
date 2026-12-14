import { inviteErrorMessage } from "@entities/invite";
import { ApiError } from "@shared/lib/api/client";

const GENERIC_MESSAGE = "Não foi possível concluir agora. Tente de novo em instantes.";
const NO_CONNECTION_MESSAGE = "Sem conexão. Verifique a internet e tente de novo.";

describe("inviteErrorMessage", () => {
  it.each([
    [404, "INVITE_NOT_FOUND", "Este convite não é válido. Peça um novo link ao seu personal."],
    [409, "EMAIL_ALREADY_REGISTERED", "Este e-mail já tem conta. Entre com ele."],
  ])("maps API %i %s to its pt-BR message", (status, code, message) => {
    expect(inviteErrorMessage(new ApiError("mensagem crua da API", status, code))).toBe(message);
  });

  it("says there is no connection when fetch fails or times out", () => {
    const timeout = new Error("Aborted");
    timeout.name = "AbortError";
    expect(inviteErrorMessage(new TypeError("Network request failed"))).toBe(NO_CONNECTION_MESSAGE);
    expect(inviteErrorMessage(timeout)).toBe(NO_CONNECTION_MESSAGE);
  });

  it("shows the generic message for any other failure", () => {
    expect(inviteErrorMessage(new Error("keychain locked"))).toBe(GENERIC_MESSAGE);
    expect(inviteErrorMessage(undefined)).toBe(GENERIC_MESSAGE);
  });
});
