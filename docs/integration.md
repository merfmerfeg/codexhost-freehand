# Integration design

## Opening a chat

The first target is a user opening a project in CodexHost, selecting FreeHand and a model, and starting a normal chat. Crew can use the same executor and model catalog for a role. Both workflows should work with the public CodexHost harness plugin interface. [CodexHost harness plugin runtime](https://github.com/BytePioneer-AI/codex-host/blob/v0.44.1/docs/architecture/harness-plugin-runtime.md)

## Finding the runtime

The proposed settings show the FreeHand executable, detected version and a connection check. On Windows the user can select the WSL2 distribution that already holds their FreeHand configuration. Sign-in happens in that environment. Users install and update FreeHand independently of this plugin. [FreeHand installation](https://github.com/microsoft/FreeHand#install)

### Verified on Windows

On 12 December 2026 a Windows process launched FreeHand 0.1.5 in Ubuntu 24.04 under WSL2. The CLI completed ACP v1 initialization over standard input and output and created a session in a project on the mounted Windows drive. The check used a temporary FreeHand home and made no model request. The end-to-end CodexHost chat is the next milestone.

## Launching and resuming

The adapter will map each published model to its provider and launch settings. Pass the chosen settings before the `acp` subcommand when creating a conversation. Translate the project path into the chosen runtime's filesystem. Record the FreeHand session ID, execution environment and working directory so that reopening a thread loads the correct conversation. [FreeHand ACP interface](https://github.com/microsoft/FreeHand/blob/main/docs/acp.md)

## First acceptance check

1. Open a disposable project in CodexHost with the plugin installed and Crew absent. Select FreeHand and a configured model.
2. Ask it to create a small file. Check the file on the host and the command output in the chat.
3. Stop a running command from the chat and continue in the same thread.
4. Restart the test host, reopen the thread and verify that an earlier message and the project file are still available.
5. With Crew installed, select the same model for a role and verify that the assigned task opens a FreeHand child chat.
