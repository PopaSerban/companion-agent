#!/bin/sh
# Makes the word-writing skill available in every project on this computer.
set -eu
source_dir="$(cd "$(dirname "$0")/../skills/puzzle-words" && pwd)"
target_dir="$HOME/.claude/skills/puzzle-words"
mkdir -p "$target_dir"
cp "$source_dir/SKILL.md" "$target_dir/SKILL.md"
echo "Installed $target_dir"
