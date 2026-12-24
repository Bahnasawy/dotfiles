#!/bin/sh
# Git clean filter for config/claude/settings.json: drops machine-local keys
# (autoMode holds work context) so they never reach a commit. The working file,
# which ~/.claude/settings.json links to, keeps them.
exec jq --indent 2 'del(.autoMode)'
