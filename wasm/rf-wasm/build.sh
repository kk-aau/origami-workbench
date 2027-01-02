#!/bin/bash
# Rebuild the static ReferenceFinder wasm (C++ core via Emscripten) → src/wasm/rf/rf.js + rf.wasm.
# needs Emscripten (emsdk) on PATH, e.g.  source ~/emsdk/emsdk_env.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
CORE=vendor/precrease/ori-studio/third_party/reference-finder/src/core
SRCS=$(find "$CORE" -name '*.cpp' ! -name main.cpp | tr '\n' ' ')
mkdir -p src/wasm/rf
em++ -O3 -std=c++20 -D_USE_MATH_DEFINES -I "$CORE" $SRCS wasm/rf-wasm/rf_query.cpp \
  -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web,worker,node \
  -sEXPORTED_FUNCTIONS=_zhezhi_rf_query -sEXPORTED_RUNTIME_METHODS=ccall,UTF8ToString \
  -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=64MB -o src/wasm/rf/rf.js
