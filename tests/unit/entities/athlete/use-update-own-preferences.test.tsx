import { type OwnAthleteProfile, useUpdateOwnPreferences } from "@entities/athlete";
import { API_BASE_URL } from "@shared/lib/api/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HttpResponse, http } from "msw";
import { act, create } from "react-test-renderer";
import { server } from "../../../msw/server";

const PROFILE: OwnAthleteProfile = {
  goal: "hypertrophy",
  experienceLevel: "intermediate",
  unitSystem: "kg",
  gender: null,
  videoPerformerPref: "any",
  onboardingCompleted: true,
};
const PROFILE_KEY = ["athlete", "me"];
const DEMOS_KEY = ["exercise-demos", "exercise-1"];

type Mutation = ReturnType<typeof useUpdateOwnPreferences>;

const setup = async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  queryClient.setQueryData(PROFILE_KEY, PROFILE);
  queryClient.setQueryData(DEMOS_KEY, []);
  const holder: { mutation?: Mutation } = {};
  const Probe = () => {
    holder.mutation = useUpdateOwnPreferences();
    return null;
  };
  await act(async () => {
    create(
      <QueryClientProvider client={queryClient}>
        <Probe />
      </QueryClientProvider>,
    );
  });
  const mutate = async (input: Parameters<Mutation["mutate"]>[0]) => {
    await act(async () => {
      await holder.mutation?.mutateAsync(input).catch(() => undefined);
    });
  };
  return { queryClient, mutate };
};

const demosInvalidated = (queryClient: QueryClient): boolean =>
  queryClient.getQueryState(DEMOS_KEY)?.isInvalidated === true;

describe("useUpdateOwnPreferences", () => {
  it("shows the new gender while saving and rolls it back when the save fails", async () => {
    let seenDuringRequest: unknown;
    const { queryClient, mutate } = await setup();
    server.use(
      http.patch(`${API_BASE_URL}/athletes/me`, () => {
        seenDuringRequest = queryClient.getQueryData(PROFILE_KEY);
        return HttpResponse.json({ error: { code: "INTERNAL" } }, { status: 500 });
      }),
    );

    await mutate({ gender: "female" });

    expect(seenDuringRequest).toEqual({ ...PROFILE, gender: "female" });
    expect(queryClient.getQueryData(PROFILE_KEY)).toEqual(PROFILE);
  });

  it("saves female + same, then any, invalidating demos each time", async () => {
    const bodies: unknown[] = [];
    server.use(
      http.patch(`${API_BASE_URL}/athletes/me`, async ({ request }) => {
        const body = (await request.json()) as Partial<OwnAthleteProfile>;
        bodies.push(body);
        return HttpResponse.json({ ...PROFILE, gender: "female", ...body });
      }),
      http.get(`${API_BASE_URL}/athletes/me`, () =>
        HttpResponse.json({ ...PROFILE, gender: "female", videoPerformerPref: "any" }),
      ),
    );
    const { queryClient, mutate } = await setup();

    await mutate({ gender: "female", videoPerformerPref: "same" });
    expect(demosInvalidated(queryClient)).toBe(true);

    queryClient.setQueryData(DEMOS_KEY, []);
    expect(demosInvalidated(queryClient)).toBe(false);
    await mutate({ videoPerformerPref: "any" });

    expect(bodies).toEqual([
      { gender: "female", videoPerformerPref: "same" },
      { videoPerformerPref: "any" },
    ]);
    expect(demosInvalidated(queryClient)).toBe(true);
  });
});
