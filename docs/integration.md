# Integration design

## Opening a chat

The plugin registers a session harness called FreeHand. Ordinary CodexHost chats can select its models from the host catalog. Crew role selection uses that same catalog and is a separate acceptance scenario. [CodexHost harness plugin runtime](https://github.com/BytePioneer-AI/codex-host/blob/v0.44.1/docs/architecture/harness-plugin-runtime.md)

## Finding the runtime

The adapter calls the installed CLI to list models and run ACP. Windows discovery selects the configured WSL distribution and resolves the project directory inside that environment. Users manage sign-in and CLI updates in FreeHand. [Runtime configuration](setup.md)

### Verified on Windows

On 12 December 2026, CodexHost 0.44.1 loaded the built plugin in an isolated Host with Crew absent. A standalone chat using GPT-6.2-Sol through FreeHand 0.1.5 on Ubuntu 24.04 under WSL2 wrote a file to a Windows project whose path contained spaces. The Host returned a command item and a final reply. Interrupting a running shell command produced an interrupted turn. After restarting the isolated Host, the same thread reopened and the model recalled the original word without a tool call.

## Launching and resuming

For a new chat the adapter passes the selected model before the `acp` command. For an additional connection its Host model ID includes the connection ID. The adapter resolves it to the server's raw model ID, API root and dedicated key name. This lets two endpoints expose the same model name. CodexHost saves the FreeHand session ID, working directory, selected model and WSL distribution in its native session reference. Reopening loads the native session and reconstructs the chat from FreeHand's replay. Replay provides messages and tools but omits historical turn stop reasons. [FreeHand ACP interface](https://github.com/microsoft/FreeHand/blob/main/docs/acp.md)

Version 0.2 was verified with two separate authenticated model endpoints and the signed-in native provider. Both local models returned a reply in standalone CodexHost sessions. Browser checks covered discovering models, retrying after an authorization error, saving and editing a connection, and removing it from the catalog.

With adapter 0.3, an isolated Host exposed per-model reasoning options. A standalone GPT-6.2-Sol chat replied using `low`. Reopening it after restarting the Host restored the same FreeHand session and effort. Four new local sessions exercised both Bonsai levels and both Gemma modes. FreeHand's request builder produced the selected `chat_template_kwargs.reasoning_effort` or `chat_template_kwargs.enable_thinking` for each session. The ACP service accepts configuration at session creation.

## Connections page

The connections page uses the CodexHost theme. Settings extension 0.4.1 matches Crew 1.4.1 for primary and secondary buttons, including the neutral theme colors, hover fill and keyboard focus. The primary provider expands to show CLI models. Each additional server lists its address and models. **Test connection** previews the live catalog while **Save server** also publishes it for new chats. [Server setup and reasoning modes](setup.md)

Browser checks covered light and dark themes, widths down to 320 px, keyboard navigation, validation and retry, both save outcomes, blank keys on edit and confirmed removal. On the installed extension, the primary provider returned nine models, and the saved Bonsai and Gemma connections each returned one. Crew exposed both servers’ reasoning options.

## First acceptance check

1. Open a disposable project in CodexHost with the plugin installed and Crew absent. Select FreeHand and a configured model.
2. Ask it to create a small file. Check the file on the host and the command output in the chat.
3. Stop a running command from the chat and continue in the same thread.
4. Restart the test host, reopen the thread and verify that an earlier message and the project file are still available.
5. With Crew installed, select the same model for a role and verify that the assigned task opens a FreeHand child chat.
