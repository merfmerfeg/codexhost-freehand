# FreeHand for CodexHost

Open a project in CodexHost, start a new chat and select **FreeHand**. Choose a model and, if available, its reasoning level before sending the first message. The chat displays replies, shell commands and their output. You can stop a running turn and continue the conversation after restarting CodexHost.

Open **Plugins → FreeHand → Подключения** to add an OpenAI-compatible model server. Enter its API base URL and optional key. **Получить модели** previews the server catalog. **Сохранить** adds those models alongside the ones from your primary FreeHand provider. Crew reads the same Host catalog when you assign a role.

## Runtime

Install and update [Microsoft FreeHand](https://github.com/microsoft/FreeHand#install) independently. Sign in with its CLI in the same environment the adapter will use. On Windows, the plugin runs FreeHand in a user-owned WSL2 distribution. Commands have the permissions of that Linux user.

[Build and installation](docs/setup.md) · [Tested scenarios](docs/integration.md) · [Documentation index](docs/index.md)
