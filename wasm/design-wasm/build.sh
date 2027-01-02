#!/bin/bash
# Rebuild the 基础形设计 wasm kernel and regenerate the JS glue in src/wasm/design/.
# 需要: rustup target add wasm32-unknown-unknown;  wasm-bindgen CLI 0.2.121 (与 Cargo.toml 的 =0.2.121 对齐)
set -euo pipefail
cd "$(dirname "$0")"
cargo build --release --target wasm32-unknown-unknown
WASM_BINDGEN="${WASM_BINDGEN:-wasm-bindgen}"
"$WASM_BINDGEN" --target web --out-dir ../../src/wasm/design --out-name zhezhi_design_wasm \
  target/wasm32-unknown-unknown/release/zhezhi_design_wasm.wasm
