import { fetchOwnDiet } from "@entities/diet/api";

function mockFetch(ok: boolean, status: number, payload: unknown) {
  global.fetch = jest.fn().mockResolvedValue({
    ok,
    status,
    json: async () => payload,
  }) as unknown as typeof fetch;
}

const DIET = {
  id: "diet-1",
  athleteId: "athlete-1",
  coachId: "coach-1",
  templateId: null,
  name: "Cutting verão",
  content: "Café: ovos\nAlmoço: frango",
  version: 2,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-10T12:00:00.000Z",
};

describe("fetchOwnDiet", () => {
  it("fetches /athletes/me/diet and returns the parsed diet", async () => {
    mockFetch(true, 200, DIET);

    await expect(fetchOwnDiet()).resolves.toEqual(DIET);
    const [url] = (global.fetch as jest.Mock).mock.calls[0] as [string];
    expect(url).toContain("/athletes/me/diet");
  });

  it("returns null when the trainer has not assigned a diet (404)", async () => {
    mockFetch(false, 404, { error: { code: "DIET_NOT_FOUND", message: "not found" } });

    await expect(fetchOwnDiet()).resolves.toBeNull();
  });

  it("rethrows other errors", async () => {
    mockFetch(false, 500, { error: { code: "INTERNAL", message: "boom" } });

    await expect(fetchOwnDiet()).rejects.toThrow();
  });
});
