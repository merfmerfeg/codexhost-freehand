# Install FreeHand for CodexHost

## Install a release

1. Install the [FreeHand CLI](https://github.com/microsoft/FreeHand#install) on the computer running the Host. On Windows, install it inside WSL2. Configure the primary provider there and check that `freehand models` lists its models.
2. Download **freehand-harness.tar.gz** from the [latest release](https://github.com/merfmerfeg/codexhost-freehand/releases/latest). Extract it into the Host’s user plugin directory, normally `~/.codexhost/plugins/`. The archive contains the `freehand/` folder. On Windows, extract it on the Windows side. For example, from PowerShell in the download directory:

   ```powershell
   $pluginDir = Join-Path $env:USERPROFILE '.codexhost/plugins'
   New-Item -ItemType Directory -Force -Path $pluginDir | Out-Null
   tar -xzf freehand-harness.tar.gz -C $pluginDir
   ```

3. In the plugin directory’s `enabled.json`, add `freehand` to the existing `enabled` list. For a first install the file can contain `{"version":1,"enabled":["freehand"]}`. Restart the shared Host when its chats are idle. Check **Settings → Agents → FreeHand**.
4. Install **FreeHand** from **Plugins → Marketplace** when listed, or import **freehand-settings.zip** from the same release using **Plugins → Import plugin → Local .zip**. Open **Plugins → FreeHand** to configure servers.
5. Start a new chat and choose **FreeHand**, a model and its reasoning mode if available. Shell commands run with the permissions of the FreeHand runtime user.

## Build from source

1. Install FreeHand and configure a provider. In the intended runtime, check that `freehand --version` and `freehand models` work. On Windows, specify the WSL distribution, for example `wsl -d FreeHand --exec freehand models`.
2. With Node.js 22 or later, run `npm ci`, `npm test` and `npm run build` from this checkout. The build produces a self-contained harness plugin in `dist/freehand/`.
3. Copy that folder into the CodexHost user plugin directory. The default destination is `~/.codexhost/plugins/freehand/`. A custom `CODEXHOST_PLUGIN_DIRECTORY` or `CODEXHOST_DATA_DIR` changes the location.
4. Add `freehand` to the `enabled` array in the plugin directory's `enabled.json`, preserving other entries. For a new directory the complete file is `{"version":1,"enabled":["freehand"]}`.
5. Enable FreeHand in **Settings → Agents**. Upgrading an already loaded harness requires restarting the shared Host when its chats are idle.
6. Import `dist/freehand-settings.zip` through the Host's Plugins screen. Open the **FreeHand** page. The settings page is shared by Desktop and Web.

On Windows the adapter prefers a distribution named `FreeHand`, then the only user distribution if there is just one. Set `FREEHAND_WSL_DISTRO` in the Host's environment to choose another. Set `FREEHAND_EXECUTABLE` when the CLI is outside the runtime's default PATH. On Windows this is a Linux path.

To build both release downloads, run `npm run build -- --release` with `tar` on the path. The Marketplace ZIP contains the connections page and its backend. The companion archive contains the chat adapter and its dependency licenses.

## Add a server

Open **Plugins → FreeHand → Connections → Add server**. Give it a name and enter the API root (for example `http://server:8000/v1`) and the server's API key if required. The address must be reachable from the FreeHand runtime. **Test connection** calls its models endpoint. **Save server** checks the connection and publishes its models. For a server that expects a reasoning effort, open **Advanced settings** before saving.

In a new chat select **FreeHand** and the model labeled with the server name. Native provider models keep their original names and login. Choose **Edit** beside a server to change its name or key. Saving refreshes its models. A blank password field on an existing connection retains its key. For a different endpoint, add a new connection. **Remove server** hides the server from new chats and retains its FreeHand credential for existing sessions.

The extension stores endpoint metadata and model IDs in its Host data directory. It stores a supplied key under a dedicated name in FreeHand's own credential store. Sessions resume with their original provider, model and working directory. The adapter accepts text messages.

## Choose a reasoning mode

Select the model and reasoning mode while creating a FreeHand chat or configuring a Crew role. FreeHand 0.1.5 keeps that choice for the lifetime of the native session. Start a new chat to use a different mode.

The native provider uses FreeHand's per-model effort list. The local Bonsai 2.5 27B profile offers `medium` and `xhigh`. Gemma 4 12B IT offers `direct` and `thinking`. For other servers, saving the connection imports effort levels when its model endpoint publishes them. A model without published levels can use the connection's configured effort. [Bonsai model card](https://huggingface.co/prism-ml/Ternary-Bonsai-2.5-27B-GGUF) · [Gemma chat template](https://huggingface.co/google/gemma-4-12B-it/blob/main/chat_template.jinja)

[Plugin loader and directory layout](https://github.com/BytePioneer-AI/codex-host/blob/v0.44.1/docs/architecture/harness-plugin-runtime.md) · [FreeHand ACP](https://github.com/microsoft/FreeHand/blob/main/docs/acp.md)
