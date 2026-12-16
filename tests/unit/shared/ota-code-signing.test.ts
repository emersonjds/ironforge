/**
 * @jest-environment node
 */
import { spawnSync } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import appJson from "../../../app.json";

const repoRoot = join(__dirname, "../../..");
const updates: { codeSigningCertificate?: string; codeSigningMetadata?: Record<string, string> } =
  appJson.expo.updates;

describe("OTA code signing", () => {
  it("points app.json at an existing certificate", () => {
    expect(updates.codeSigningCertificate).toBe("./certs/certificate.pem");
    expect(existsSync(join(repoRoot, "certs/certificate.pem"))).toBe(true);
  });

  it("declares the signing metadata", () => {
    expect(updates.codeSigningMetadata).toEqual({ keyid: "main", alg: "rsa-v1_5-sha256" });
  });

  it("ships an X.509 certificate that has not expired", () => {
    const certificate = new X509Certificate(readFileSync(join(repoRoot, "certs/certificate.pem")));
    expect(new Date(certificate.validTo).getTime()).toBeGreaterThan(Date.now());
  });

  it("tracks no private key in git", () => {
    const search = spawnSync(
      "git",
      ["grep", "-l", "-E", "BEGIN (RSA )?PRIVATE KEY"],
      { cwd: repoRoot, encoding: "utf8" },
    );
    expect(search.status).toBe(1);
    expect(search.stdout).toBe("");
  });
});
