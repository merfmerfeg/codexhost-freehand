# FreeHand for CodexHost

FreeHand is a coding agent from Microsoft Research. It gives the model a Bash shell and control over its own context. This community plugin brings it into CodexHost so you can ask a model to trace a bug, edit files or run tests in your project. Start a standalone chat and choose **FreeHand**, or assign the same model to a Crew role.

## Models and accounts

- **OpenAI** supports ChatGPT Plus or Pro sign-in through the FreeHand CLI. An OpenAI API key also works.
- **Other cloud models** use their provider API or an OpenAI-compatible gateway in the supported setup. Upstream FreeHand also documents an experimental GitHub Copilot integration. [Upstream provider guide](https://github.com/microsoft/FreeHand#models-and-providers)
- **Local models** connect through an OpenAI-compatible server. Enter its API base URL and supply a key only if the server requires one. Local Bonsai and Gemma models have been tested with this plugin.

## What Microsoft measured

In a controlled side-by-side timing comparison using frontier models, the other agent harnesses took **17–62% longer** than FreeHand. The researchers measured the harness on benchmark tasks. Local model performance depends on the hardware, model and workload. [Microsoft Research’s benchmark results](https://microsoft.github.io/FreeHand/)

## Getting started

Install the standalone FreeHand CLI, the companion chat adapter and the connections page. The release provides prebuilt downloads for both CodexHost components. [Release downloads](https://github.com/merfmerfeg/codexhost-freehand/releases/latest) · [Installation guide](docs/setup.md)

Open a project in CodexHost, start a new chat and select **FreeHand**. Choose a model and, if available, its reasoning level before sending the first message. The chat displays replies, shell commands and their output. You can stop a running turn and continue the conversation after restarting CodexHost.

Open **Plugins → FreeHand → Connections** to add an OpenAI-compatible model server. Enter its API base URL and optional key. **Test connection** previews the server catalog. **Save server** adds those models alongside the ones from your primary FreeHand provider. Crew reads the same Host catalog when you assign a role.

## Runtime

Install and update [Microsoft FreeHand](https://github.com/microsoft/FreeHand#install) independently. Sign in with its CLI in the same environment the adapter will use. On Windows, the plugin runs FreeHand in a user-owned WSL2 distribution. Commands have the permissions of that Linux user.

[Build and installation](docs/setup.md) · [Tested scenarios](docs/integration.md) · [Documentation index](docs/index.md)
