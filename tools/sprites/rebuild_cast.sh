#!/bin/bash
# Rebuild all character atlases + portraits in Blender, then AI-repaint them. Run from project root.
B="$1"; PY="$2"
"$B" -b -P tools/sprites/build_sprites.py -- assets/sprites all > assets/sprites/_blender.log 2>&1 || { echo BLENDER FAILED; exit 1; }
P=$(ls assets/sprites/portrait_*.png | sed 's#.*/portrait_##; s#\.png##' | sed 's/^/portrait:/' | paste -sd, -)
"$B" -b -P tools/sprites/build_sprites.py -- assets/sprites "$P" >> assets/sprites/_blender.log 2>&1 || { echo PORTRAITS FAILED; exit 1; }
echo BLENDER DONE
OLD="C:/Users/PC USER/AppData/Local/Temp/claude/s/539955216328/scratchpad/sprites_ai_old"; mkdir -p "$OLD" && mv assets/sprites_ai/* "$OLD"/ 2>/dev/null
bash tools/sprites/ai_batch.sh "$PY"
