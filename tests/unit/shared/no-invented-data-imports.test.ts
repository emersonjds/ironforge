import { sep } from "node:path";

import { findFilesContaining } from "../../utils/find-files-containing";

const TESTS_DIR = `${sep}tests${sep}`;
const MOCKS_MODULE = "shared/mocks";

describe.each([MOCKS_MODULE, "seed-plan"])("shipped code importing %s", (module) => {
  it("does not exist under app/ or src/", () => {
    const shipped = findFilesContaining(module).filter((path) => !path.includes(TESTS_DIR));

    expect(shipped).toEqual([]);
  });
});

it.each(["@shared/mocks", "@/shared/mocks", "../../shared/mocks"])(
  "the mocks guard matches the %s import form",
  (importForm) => {
    expect(importForm).toContain(MOCKS_MODULE);
  },
);
