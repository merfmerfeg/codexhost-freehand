# Build and install

1. Install FreeHand and configure a provider. In the intended runtime, check that `freehand --version` and `freehand models` work. On Windows, specify the WSL distribution, for example `wsl -d FreeHand --exec freehand models`.
2. With Node.js 22 or later, run `npm ci`, `npm test` and `npm run build` from this checkout. The build produces a self-contained harness plugin in `dist/freehand/`.
3. Copy that folder into the CodexHost user plugin directory. The default destination is `~/.codexhost/plugins/freehand/`. A custom `CODEXHOST_PLUGIN_DIRECTORY` or `CODEXHOST_DATA_DIR` changes the location.
4. Add `freehand` to the `enabled` array in the plugin directory's `enabled.json`, preserving other entries. For a new directory the complete file is `{"version":1,"enabled":["freehand"]}`.
5. Enable FreeHand in the Host's Connections settings, or reopen CodexHost. Run `codexhost harness inspect freehand` to verify the catalog. Open a new chat and select FreeHand and a model.

On Windows the adapter prefers a distribution named `FreeHand`, then the only user distribution if there is just one. Set `FREEHAND_WSL_DISTRO` in the Host's environment to choose another. Set `FREEHAND_EXECUTABLE` when the CLI is outside the runtime's default PATH. On Windows this is a Linux path.

FreeHand provides the models for its current default provider and applies its native reasoning settings. Pick the model when creating a chat. Existing chats resume the saved model in the original working directory. The current adapter accepts text messages.

[Plugin loader and directory layout](https://github.com/BytePioneer-AI/codex-host/blob/v0.44.1/docs/architecture/harness-plugin-runtime.md) · [FreeHand ACP](https://github.com/microsoft/FreeHand/blob/main/docs/acp.md)
