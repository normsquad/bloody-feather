# Bloody Feather on Steam

## 1. Make the Windows version

Install Node.js (LTS), then double-click `desktop/build-windows.bat`. The game appears in `desktop/dist/Bloody Feather-win32-x64`. Start `BloodyFeather.exe` there to try it.

## 2. Get an App ID

1. Sign up at https://partner.steamgames.com with your legal name, bank and tax details. Whoever signs has to be old enough to sign a contract; under 18, a parent or guardian does it.
2. Pay the 100 US dollar fee for the game. Steam then gives it an **App ID** and a **Depot ID**.
3. A new partner waits about three to four weeks after paying before the first release (the partner site shows your date), and the store page has to be public as "coming soon" for at least two weeks.

## 3. Upload

1. In `desktop/steam/app_build.vdf`, replace `1000` with your App ID and `1001` with your Depot ID.
2. Download the Steamworks SDK from the partner site. Copy everything in `tools/ContentBuilder/builder` into `desktop/steam`.
3. Run `desktop/steam/upload.bat` and log in.
4. On the partner site: **Installation, General**: the launch option is `BloodyFeather.exe`. **Builds**: put your upload on the `default` branch. **Publish**.

Steam then updates every player by itself whenever you upload a new build and set it live.

## 4. Save games in the Steam Cloud

On the partner site under **Steam Cloud, Auto-Cloud**: root `WinAppDataRoaming`, subdirectory `Bloody Feather`, pattern `save.json`.

## 5. Playing with other people

Without this step everybody plays against bots, and accounts, friends and lobbies stay switched off. `cloud/put-online.bat` puts the server on Cloudflare, free of charge; `ONLINE.md` explains it. Then write its address in `desktop/config.json`, for example `"online": "https://bloody-feather.example.workers.dev/"`, and build again.

## 6. The store page

- Capsule pictures, at least five screenshots, a trailer, a description, and the system requirements.
- The content survey asks about violence and blood, about random items (crates; here they never cost real money), and about anything made with AI: code, art, sounds or text. Answer that honestly. The game was made with the help of AI.
- If accounts are switched on: say on the store page that online play uses a separate account, and link your privacy policy. Playing against bots needs no account.
- Steam reviews the store page and the build, which usually takes a few days each.

## If the picture is white

The desktop version checks its own picture at the start. If it is wrong, it restarts with another graphics engine by itself (OpenGL, Direct3D 12, Vulkan). You can also choose one under Settings, Video. What it found is in `%APPDATA%\Bloody Feather\graphics.txt`.

Not included yet: Steam achievements, Steam friends and signing in with Steam. They need your App ID first.
