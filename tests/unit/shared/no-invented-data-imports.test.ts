import { sep } from "node:path";

import { findFilesContaining } from "../../utils/find-files-containing";

const TESTS_DIR = `${sep}tests${sep}`;

describe.each(["@shared/mocks", "seed-plan"])("shipped code importing %s", (module) => {
  it("does not exist under app/ or src/", () => {
    const shipped = findFilesContaining(module).filter((path) => !path.includes(TESTS_DIR));

    expect(shipped).toEqual([]);
  });
});
