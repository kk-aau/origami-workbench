#!/bin/bash
# Rebuild the 自动预折 wasm kernel and regenerate the JS glue in src/wasm/precrease/.
# needs: rustup target add wasm32-unknown-unknown; wasm-bindgen CLI 0.2.121 (= Cargo.toml pin)
set -euo pipefail
cd "$(dirname "$0")"
cargo build --release --target wasm32-unknown-unknown
WASM_BINDGEN="${WASM_BINDGEN:-wasm-bindgen}"
"$WASM_BINDGEN" --target web --out-dir ../../src/wasm/precrease --out-name zhezhi_precrease_wasm \
  target/wasm32-unknown-unknown/release/zhezhi_precrease_wasm.wasm
