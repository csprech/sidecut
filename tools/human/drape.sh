#!/bin/sh
# Drapes everything, what can run side by side does (about 15 minutes): sh drape.sh <blender> base.blend dir
B=$1; S=$(dirname "$0")/drape.py; run() { "$B" -b --factory-startup --python "$S" -- "$BL" "$D" "$@" 2>&1 | grep -E "^(pants|jacket|hood|done|Traceback|[A-Za-z]*Error)"; }; BL=$2; D=$3
run pants ride; (run pants slim,wide,short,long) & (run pants half; run pants crouch) & (run pants stand) &
run jacket ride; (run jacket slim,wide,short,long) & (run jacket half; run jacket crouch) & (run jacket arms) & (run hood) & wait
