#!/bin/bash
# Repaint all Blender atlases with the AI pass. Run from project root.
PY="$1"
for k in ffSoldier saiyan rrTrooper saibaman ffHeavy ffElite zorvath namekian kragg nyx gpOfficer resistance voss quarro rrRobot civilian dot hollis linshui; do
  [ -f assets/sprites_ai/$k.done ] && continue
  if "$PY" -I tools/sprites/ai_sprites.py assets/sprites/$k.png assets/sprites_ai/$k.png $k --free > assets/sprites_ai/$k.log 2>&1; then touch assets/sprites_ai/$k.done; echo "$k ok"; else echo "$k FAILED"; fi
done
echo ALLDONE
