#!/bin/sh
# Makes the writing skills available in every project on this computer.
set -eu
source_dir="$(cd "$(dirname "$0")/../skills" && pwd)"
for skill in puzzle-words puzzle-clues; do
  target_dir="$HOME/.claude/skills/$skill"
  mkdir -p "$target_dir"
  cp "$source_dir/$skill/SKILL.md" "$target_dir/SKILL.md"
  echo "Installed $target_dir"
done
