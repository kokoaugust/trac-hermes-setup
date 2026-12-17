# trac-hermes-setup
Setup scripts to run the Trac Testnet Challenge (AgentHub 0.2.48 + trac-testnet-challenge app) on a Hermes Cloud machine.
- setup.sh — stage 1: deps, keychain, hub install/start, app install, prints WALLET_ADDRESS.
- stage2.mjs — after faucet funding: whitelist request (0.33 TNK) + validator join polling.
- watchdog.sh — run every 15 min (Hermes cron) to keep hub/app alive and log status.
Testnet only. The challenge wallet is generated on the machine and never leaves it.
