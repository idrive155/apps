# IDRIVE155 Gate

One button → **Shelly Cloud** (same call path as HQ-manager), optional LAN.  
**No keys or hosts are shipped** — each user enters their own values (stored only in car `dataDir` / `gate-cfg.json`).

## Cloud (default)

Same as HQ-manager `POST {SHELLY_CLOUD_SERVER}/device/relay/control`:

| Field | Source |
|---|---|
| **Cloud host** | e.g. `shelly-XX-eu.shelly.cloud` |
| **Device ID** | Shelly device id |
| **Auth key** | [my.shelly.cloud](https://my.shelly.cloud) → Authorization cloud key |
| **Channel** | usually `0` |

API sends **one `turn=on`**. On the Shelly: **Auto off ~0.5s**, Auto on OFF (a second edge can stop the gate motor).

Store Wi‑Fi must have **internet**.

## LAN (optional)

Local Shelly IP + channel + pulse when the car is on the same Wi‑Fi.

## Softkeys

| Softkey | Action |
|---|---|
| Nyitás | Cloud/LAN pulse |
| Beállít | Enter your own cloud / LAN fields |
| Teszt | Status check |
| Mentés | Save to car only |
