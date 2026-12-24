# Native account and session map

The [delivery contract](../MB-611_MOBILE_DELIVERY_CONTRACT_V1.md) defines the public API edge and credential-storage boundary. Start at `src/auth/` and `src/screens/`, then follow the relevant protected route in `src/app/`.

Review registration, verification, login, refresh, password recovery, logout, and access loss independently. A screen should not assume a cached role is current after a session failure.

Store credentials only through the approved secure-storage seam. Never copy tokens into AsyncStorage, public Expo configuration, logs, or fixtures.
