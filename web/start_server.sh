#!/bin/sh
# Serves the repository root, because the game reads ../resources.
# The server also saves the levels and tile sets sent by the editor (see server.mjs).
cd "$(dirname "$0")/.." && exec node web/server.mjs
