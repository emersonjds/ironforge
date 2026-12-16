# OTA code signing

Every installed build (store or dev build) only runs an EAS Update signed with the project private key. An update without a valid signature is rejected and the app keeps the embedded bundle. This closes remote code execution for anyone who only holds the EAS publish credential.

## Where things live

| File        | Where                                                            | In git |
| ----------- | ---------------------------------------------------------------- | ------ |
| Certificate | `certs/certificate.pem` (CN `IronForge`, valid until 2036-12-16) | Yes    |
| Private key | `~/.ironforge/keys/private-key.pem` (dir `700`, file `600`)      | Never  |
| Public key  | `~/.ironforge/keys/public-key.pem`                               | Never  |

`app.json` carries `updates.codeSigningCertificate` and `updates.codeSigningMetadata` (`keyid` `main`, `alg` `rsa-v1_5-sha256`). `.gitignore` ignores every `*.pem` except the certificate, and `tests/unit/shared/ota-code-signing.test.ts` fails if a private key is ever tracked.

**Back up the private key** (`private-key.pem` and `public-key.pem`) in the owner's password manager. It exists on one machine only.

## Publish

```sh
EXPO_PUBLIC_API_URL=... EXPO_NO_DOTENV=1 \
npx eas update --channel preview --platform all --message "..." \
  --private-key-path ~/.ironforge/keys/private-key.pem --non-interactive
```

Without `--private-key-path` the update is unsigned and every signed build rejects it.

## Rotate

1. Generate a new key pair and certificate into a new directory, with a new `keyid` (for example `main-2`) in `codeSigningMetadata`.
2. Ship a store build that embeds the new certificate.
3. Once that build is the minimum in use, publish with the new key. Old builds only accept the old key, so keep publishing to their runtime with the old key until they are gone.

## Lost key

A lost private key means no installed build can receive an update again. The only way out is a new key, a new certificate in `app.json`, and a new store build for every user.

## Negative test

Run once per store or dev build that changes the certificate:

1. Generate a throwaway key pair in a temp directory with `npx expo-updates codesigning:generate` (never commit or reuse it).
2. Publish to a test branch with `--private-key-path <throwaway>/private-key.pem`, pointing a test build at it.
3. Open the installed build twice. It must reject the update and keep running the embedded bundle (no new code, no crash).
4. Delete the throwaway key and the test update.

## Expo Go

Expo Go does not enforce the project certificate. Testers on Expo Go are not protected; only store builds and dev builds are.
