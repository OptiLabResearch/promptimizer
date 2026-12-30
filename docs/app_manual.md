# App Manual: Controls & Features

This guide explains how to use each control in the Promptimizer interface to fine-tune your results.

## Engine v2 controls

- **Intended use** defaults to Auto-detect. Choose chat, coding, research, autonomous work, system instructions, a reusable template, AGENTS.md, CLAUDE.md or SKILL.md to guide the rewrite.
- **Style** controls how much detail to add. **Optimize for** identifies the destination model. API settings choose the model that edits the prompt.
- **Standard** uses one pass. **Deep** reviews the first draft and can keep it. A warning tells you when review was unavailable.
- **Techniques** request verification, examples, XML, variables, voice preservation, clarification, acceptance criteria, agent boundaries, source grounding, structured answers or removal of repetition. Older saved reasoning preferences map to verification.
- **Prompt Health** adds a task-specific assessment. Open the feedback above the result and use Refine to supply missing context. Copy takes only the prompt.

## Workflow

**Refine** applies a targeted revision using the original settings. Name a placeholder explicitly to remove or rename it. Attachments are available during the active session until removed or replaced. Reloaded history and library entries contain text only.

**Test Bench** executes both prompts with the same model and token budget. Choose a hosted comparison model or use the current API settings for your own provider. The target preference alone does not switch the execution model. Optional test data is appended to both prompts. The comparison displays truncation warnings and the model used. Pick either answer or record a tie to save the comparison locally.

## Management & Sharing

- **Library & History:** Saved prompts are persisted in your browser's localStorage. You can rename prompts, add tags, track version history (v1, v2, v3), or access recent runs.
- **Export:** Save your prompt to your local machine as Markdown (.md) with frontmatter, Plain Text (.txt), or structured JSON (containing the variable schema).
- **Variables Sandbox:** If your prompt contains placeholders like `{{name}}` or `[UPPERCASE]`, the UI displays form fields where you can enter test values and preview the compiled prompt in real-time.

## Keyboard Shortcuts & Drag-and-Drop

- **Keyboard Shortcuts:**
  - Press `Ctrl+Enter` (or `Cmd+Enter` on macOS) to quickly trigger the primary action (Optimize when focused on the main input, or Run comparison when inside the Test Bench).
  - Press `Escape` to close any open panels, settings, guide, or modals.
- **File Drag-and-Drop:** Drag and drop a plain text file (with a `.txt` or `.md` extension) directly onto the raw prompt textarea to instantly load its contents.
