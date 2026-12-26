#!/usr/bin/env bash
# Use the tracked git hooks in this clone. Run once after cloning.
set -euo pipefail

cd "$(dirname "$0")/.."
# Relative, so every worktree runs its own checkout's hooks.
git config core.hooksPath .githooks
echo "Git hooks now run from .githooks/"
