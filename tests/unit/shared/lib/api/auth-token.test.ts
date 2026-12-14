import {
  clearTokens,
  getApiAuthToken,
  getRefreshToken,
  getTokenGeneration,
  saveTokens,
} from "@shared/lib/api/auth-token";
import * as SecureStore from "expo-secure-store";

const ACCESS_TOKEN_KEY = "ironforge.access-token";
const REFRESH_TOKEN_KEY = "ironforge.refresh-token";
const ROTATED_TOKENS = {
  accessToken: "rotated-access-token",
  refreshToken: "rotated-refresh-token",
};

afterEach(async () => {
  await clearTokens();
  jest.mocked(SecureStore.setItemAsync).mockClear();
});

describe("saveTokens", () => {
  it("writes the refresh token before the access token", async () => {
    await saveTokens(ROTATED_TOKENS);

    const writtenKeys = jest.mocked(SecureStore.setItemAsync).mock.calls.map(([key]) => key);
    expect(writtenKeys).toEqual([REFRESH_TOKEN_KEY, ACCESS_TOKEN_KEY]);
  });

  it("ignores a pair from a refresh started before the tokens were cleared", async () => {
    const generationAtRefreshStart = getTokenGeneration();
    await clearTokens();

    await saveTokens(ROTATED_TOKENS, generationAtRefreshStart);

    expect(getApiAuthToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    expect(await SecureStore.getItemAsync(REFRESH_TOKEN_KEY)).toBeNull();
  });
});

describe("saveTokens racing a sign-out", () => {
  const write = jest.mocked(SecureStore.setItemAsync).getMockImplementation();

  afterEach(() => {
    if (write) jest.mocked(SecureStore.setItemAsync).mockImplementation(write);
  });

  it.each([
    ["refresh", 0],
    ["access", 1],
  ])(
    "deletes both keys when the tokens are cleared while the %s token is written",
    async (_key, writeIndex) => {
      let writes = 0;
      jest.mocked(SecureStore.setItemAsync).mockImplementation(async (key, value) => {
        if (writes++ === writeIndex) await clearTokens();
        await write?.(key, value);
      });

      await saveTokens(ROTATED_TOKENS);

      expect(await SecureStore.getItemAsync(REFRESH_TOKEN_KEY)).toBeNull();
      expect(await SecureStore.getItemAsync(ACCESS_TOKEN_KEY)).toBeNull();
    },
  );
});

describe("clearTokens", () => {
  it("deletes every key even when one delete fails", async () => {
    await saveTokens(ROTATED_TOKENS);
    jest.mocked(SecureStore.deleteItemAsync).mockRejectedValueOnce(new Error("keychain locked"));

    await expect(clearTokens()).resolves.toBeUndefined();

    expect(getRefreshToken()).toBeNull();
    expect(await SecureStore.getItemAsync(REFRESH_TOKEN_KEY)).toBeNull();
  });
});
