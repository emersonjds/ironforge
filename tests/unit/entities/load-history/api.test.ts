import {
  fetchLoadHistory,
  fetchLoadHistorySummary,
  fetchPersonalRecords,
} from "@entities/load-history/api";

function mockFetchOk(payload: unknown, status = 200) {
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    status,
    json: async () => payload,
  }) as unknown as typeof fetch;
}

describe("fetchLoadHistorySummary", () => {
  it("busca /load-history/summary e retorna as semanas parseadas", async () => {
    mockFetchOk({
      weeks: [
        { weekStart: "2026-08-03T00:00:00.000Z", totalVolume: 4200, maxWeight: 120 },
        { weekStart: "2026-08-10T00:00:00.000Z", totalVolume: 4600, maxWeight: 125 },
      ],
    });

    const weeks = await fetchLoadHistorySummary(12);

    expect(weeks).toHaveLength(2);
    expect(weeks[0]).toEqual({
      weekStart: "2026-08-03T00:00:00.000Z",
      totalVolume: 4200,
      maxWeight: 120,
    });
    const [url] = (global.fetch as jest.Mock).mock.calls[0] as [string];
    expect(url).toContain("/load-history/summary");
    expect(url).toContain("weeks=12");
  });

  it("resposta vazia: retorna lista vazia sem lançar", async () => {
    mockFetchOk({ weeks: [] });

    const weeks = await fetchLoadHistorySummary();

    expect(weeks).toEqual([]);
  });

  it("lança quando a resposta não bate com o schema esperado", async () => {
    mockFetchOk({ weeks: [{ weekStart: "2026-08-03T00:00:00.000Z" }] });

    await expect(fetchLoadHistorySummary()).rejects.toThrow();
  });
});

describe("fetchPersonalRecords", () => {
  it("busca /load-history/personal-records e retorna a lista parseada", async () => {
    mockFetchOk([
      { exerciseId: "ex-1", weight: 120, reps: 3, performedAt: "2026-03-28T12:00:00.000Z" },
    ]);

    const records = await fetchPersonalRecords();

    expect(records).toHaveLength(1);
    expect(records[0]).toEqual({
      exerciseId: "ex-1",
      weight: 120,
      reps: 3,
      performedAt: "2026-03-28T12:00:00.000Z",
    });
    const [url] = (global.fetch as jest.Mock).mock.calls[0] as [string];
    expect(url).toContain("/load-history/personal-records");
  });

  it("resposta vazia: retorna lista vazia sem lançar", async () => {
    mockFetchOk([]);

    await expect(fetchPersonalRecords()).resolves.toEqual([]);
  });
});

describe("fetchLoadHistory", () => {
  it("asks /load-history for one exercise and parses the rows", async () => {
    const row = {
      id: "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e10",
      athleteId: "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e11",
      exerciseId: "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e12",
      sessionId: "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e13",
      setLogId: "6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e14",
      weight: 82.5,
      reps: 8,
      rir: null,
      setType: "working",
      performedAt: "2026-11-24T10:10:00.000Z",
    };
    mockFetchOk([row]);

    expect(await fetchLoadHistory("6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e12")).toEqual([row]);
    const [url] = (global.fetch as jest.Mock).mock.calls[0] as [string];
    expect(url).toContain(
      "/load-history?exerciseId=6f1c2b9e-1d2a-4c3b-8e4f-5a6b7c8d9e12&limit=200",
    );
  });

  it("rejects a row outside the contract", async () => {
    mockFetchOk([{ id: "not-a-uuid" }]);

    await expect(fetchLoadHistory("ex-1")).rejects.toThrow();
  });
});
