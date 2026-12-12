# FreeHand for CodexHost

Open a project in CodexHost, start a new chat and select **FreeHand**. Choose a model from your FreeHand provider and send a message. The chat displays replies, shell commands and their output. You can stop a running turn and continue the conversation after restarting CodexHost.

This development build targets standalone chats. The plugin publishes its models in the standard CodexHost catalog, which Crew also reads.

## Runtime

Install and update [Microsoft FreeHand](https://github.com/microsoft/FreeHand#install) independently. Sign in with its CLI in the same environment the adapter will use. On Windows, the plugin runs FreeHand in a user-owned WSL2 distribution. Commands have the permissions of that Linux user.

[Build and installation](docs/setup.md) · [Tested scenarios](docs/integration.md) · [Documentation index](docs/index.md)
