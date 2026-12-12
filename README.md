# FreeHand for CodexHost

This project will let you select FreeHand when you open a chat in CodexHost. You will be able to use the same models when assigning a role in Crew. Crew is optional.

The plugin is in development. The first milestone is a standalone chat that can run a command in the selected project, stop a running turn and reopen the same conversation.

## Runtime

Install and update [Microsoft FreeHand](https://github.com/microsoft/FreeHand#install) independently. The adapter will start the installed CLI through its Agent Client Protocol (ACP) interface. The initial Windows target is FreeHand in a user-owned WSL2 distribution.

[Project documentation](docs/index.md)
