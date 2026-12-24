# Native route map

Read the [mobile README](../../README.md) and [delivery contract](../MB-611_MOBILE_DELIVERY_CONTRACT_V1.md) before tracing a native screen. Expo Router files in `src/app/` define entry points and layouts; feature modules under `src/` own most screen behavior.

Follow the protected route group, its screen or route component, API client, and backend contract. Confirm both signed-in and signed-out transitions when navigation changes.

Keep route parameters bounded and avoid placing sensitive assessment or journal content in a URL or deep link.
