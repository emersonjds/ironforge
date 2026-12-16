# Testers: Expo Go preview

Testers run the app in Expo Go (SDK 54) from an EAS Update on the `preview` branch. No store release and no local Metro server.

## Publish a new version

```sh
EXPO_PUBLIC_API_URL=https://api-production-2a7c791b.up.railway.app \
EXPO_PUBLIC_WEB_PANEL_URL=https://web-production-fe757aee.up.railway.app \
EXPO_NO_DOTENV=1 \
npx eas update --branch preview --platform all --message "Versao de testes" --non-interactive \
  --private-key-path ~/.ironforge/keys/private-key.pem
```

- Updates must be signed: builds made after IRON-66 reject an unsigned update. Key, rotation and recovery: `docs/ota-code-signing.md`.

- `eas update` does not read `eas.json` build env; the API URL comes from the shell. `EXPO_NO_DOTENV=1` keeps a local `.env` (localhost, dev password) out of the bundle.
- The dev-login shortcut is gated by `__DEV__`, so it never ships in an update.
- Check: `npx eas update:list --branch preview --json --non-interactive` lists `android, ios` with runtime `exposdk:54.0.0`.

## Runtime version

`app.json` uses `runtimeVersion: { "policy": "sdkVersion" }` (`exposdk:54.0.0`), the only runtime Expo Go accepts. Preview APKs built from now on share that runtime and receive the same updates. Tradeoff: the runtime no longer changes with `version`; a native dependency outside Expo Go or an SDK bump needs a new build (the SDK bump changes the runtime by itself).

## Link and QR

- Expo Go link: `exp://u.expo.dev/0269a230-d442-4fa6-8062-33eee62435a3?runtime-version=exposdk:54.0.0&channel-name=preview`
- QR: `npx -y qrcode -o expo-go-preview-qr.png "<link above>"`

## iOS

Expo Go on iOS opens only projects of accounts the signed-in user belongs to. Each iPhone tester needs an Expo account invited to the `ironforgeapp` organization: expo.dev, switch to `ironforgeapp`, Settings > Members > Invite, email of the tester, role Viewer. The tester accepts the email invite and signs in to Expo Go with that account.

## Instrucoes para testers (pt-BR)

1. Instale o **Expo Go** (Play Store ou App Store). No iPhone, aceite o convite do Expo que chegou no seu e-mail e entre no Expo Go com essa conta.
2. Abra a camera e leia o QR code (ou toque no link `exp://...`). O app abre dentro do Expo Go.
3. Entre com `aluno1@ironforge.test` (ate `aluno7`) e senha `teste123`.
