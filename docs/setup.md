# Build and install

1. Install FreeHand and configure a provider. In the intended runtime, check that `freehand --version` and `freehand models` work. On Windows, specify the WSL distribution, for example `wsl -d FreeHand --exec freehand models`.
2. With Node.js 22 or later, run `npm ci`, `npm test` and `npm run build` from this checkout. The build produces a self-contained harness plugin in `dist/freehand/`.
3. Copy that folder into the CodexHost user plugin directory. The default destination is `~/.codexhost/plugins/freehand/`. A custom `CODEXHOST_PLUGIN_DIRECTORY` or `CODEXHOST_DATA_DIR` changes the location.
4. Add `freehand` to the `enabled` array in the plugin directory's `enabled.json`, preserving other entries. For a new directory the complete file is `{"version":1,"enabled":["freehand"]}`.
5. Enable FreeHand in **Settings → Agents**. Upgrading an already loaded harness requires restarting the shared Host when its chats are idle.
6. Import `dist/freehand-settings.zip` through the Host's Plugins screen. Open the **FreeHand** page. The settings page is shared by Desktop and Web.

On Windows the adapter prefers a distribution named `FreeHand`, then the only user distribution if there is just one. Set `FREEHAND_WSL_DISTRO` in the Host's environment to choose another. Set `FREEHAND_EXECUTABLE` when the CLI is outside the runtime's default PATH. On Windows this is a Linux path.

## Add a server

Open **Plugins → FreeHand → Подключения → Добавить сервер**. Give it a name and enter the API root (for example `http://server:8000/v1`) and the server's API key if required. The address must be reachable from the FreeHand runtime. **Получить модели** calls its models endpoint. **Сохранить** checks the connection and publishes its models. For a server that expects a reasoning effort, open **Дополнительные параметры** before saving.

In a new chat select **FreeHand** and the model labeled with the server name. Native provider models keep their original names and login. In **Настроить** you can change the name or key and save again to refresh a server's models. A blank password field on an existing connection retains its key. For a different endpoint, add a new connection. **Убрать из каталога** hides the server from new chats and retains its FreeHand credential for existing sessions.

The extension stores endpoint metadata and model IDs in its Host data directory. It stores a supplied key under a dedicated name in FreeHand's own credential store. Sessions resume with their original provider, model and working directory. The adapter accepts text messages.

## Choose a reasoning mode

Select the model and reasoning mode while creating a FreeHand chat or configuring a Crew role. FreeHand 0.1.5 keeps that choice for the lifetime of the native session. Start a new chat to use a different mode.

The native provider uses FreeHand's per-model effort list. The local Bonsai 2.5 27B profile offers `medium` and `xhigh`. Gemma 4 12B IT offers `direct` and `thinking`. For other servers, saving the connection imports effort levels when its model endpoint publishes them. A model without published levels can use the connection's configured effort. [Bonsai model card](https://huggingface.co/prism-ml/Ternary-Bonsai-2.5-27B-GGUF) · [Gemma chat template](https://huggingface.co/google/gemma-4-12B-it/blob/main/chat_template.jinja)

[Plugin loader and directory layout](https://github.com/BytePioneer-AI/codex-host/blob/v0.44.1/docs/architecture/harness-plugin-runtime.md) · [FreeHand ACP](https://github.com/microsoft/FreeHand/blob/main/docs/acp.md)
