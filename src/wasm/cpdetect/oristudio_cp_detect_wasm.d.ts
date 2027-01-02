/* tslint:disable */
/* eslint-disable */

export class WasmRectifiedImage {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    reportJson(): string;
    rgba(): Uint8Array;
    readonly height: number;
    readonly width: number;
}

export function cp_detect_ablate_dense_outputs(line_logits: Float32Array, junction_logits: Float32Array, assignment_logits: Float32Array, non_crease_logits: Float32Array, line_style_logits: Float32Array, boundary_contact_logits: Float32Array, image_size: number, threshold: number): any;

export function cp_detect_auto_rectify_rgba(rgba: Uint8Array, width: number, height: number, image_size: number): WasmRectifiedImage;

export function cp_detect_build_inspector_stage_bundle(outputs: any, options_json: string): any;

export function cp_detect_build_inspector_stage_bundle_with_source_image(outputs: any, options_json: string, rgba: Uint8Array, width: number, height: number): any;

/**
 * Does this image look like a crease pattern? The gate behind the offer on a
 * reference image dropped onto the Edit canvas. Any size; a copy no larger
 * than `likelihood::LIKELIHOOD_MAX_SIDE` on its longer side skips the
 * resample. Returns `{ score, likely, threshold, features }`.
 */
export function cp_detect_crease_pattern_likelihood(rgba: Uint8Array, width: number, height: number): any;

export function cp_detect_decode_dense_output_bundle(outputs: any, image_size: number, threshold: number, decoder_backend: string, junction_offset_radius_px?: number | null, exact_solve_timeout_seconds?: number | null): any;

export function cp_detect_decode_dense_output_bundle_with_junction_source(outputs: any, image_size: number, threshold: number, decoder_backend: string, junction_offset_radius_px: number | null | undefined, exact_solve_timeout_seconds: number | null | undefined, junction_source: string, refined_vertices_json: string): any;

export function cp_detect_decode_dense_output_bundle_with_refined_vertices(outputs: any, image_size: number, threshold: number, decoder_backend: string, junction_offset_radius_px: number | null | undefined, exact_solve_timeout_seconds: number | null | undefined, refined_vertices_json: string): any;

/**
 * The product decode path.
 *
 * This is the only decode export the browser calls — `DEFAULT_LINE_EVIDENCE_SOURCE`
 * is `"source-image"` and `cpDetectWorker.ts` branches on that first — which is
 * why `recognize_only` is here and on none of the other three.
 *
 * `recognize_only` is a trailing `Option<bool>`, so wasm-bindgen makes it an
 * omittable JS argument: every existing call site keeps its current meaning
 * (recognize *and* solve). Passing `true` stops after recognition and returns
 * the candidate crease pattern without spending up to 25 s solving topology the
 * user may be about to repair. The candidate self-identifies —
 * `cp_detector.source` is `"exact_solve_candidate"` rather than `"exact_solve"`.
 */
export function cp_detect_decode_dense_output_bundle_with_source_image_line_evidence(outputs: any, image_size: number, threshold: number, decoder_backend: string, junction_offset_radius_px: number | null | undefined, exact_solve_timeout_seconds: number | null | undefined, junction_source: string, refined_vertices_json: string, rgba: Uint8Array, width: number, height: number, recognize_only?: boolean | null): any;

export function cp_detect_decode_dense_outputs(line_logits: Float32Array, junction_logits: Float32Array, assignment_logits: Float32Array, non_crease_logits: Float32Array, line_style_logits: Float32Array, boundary_contact_logits: Float32Array, image_size: number, threshold: number): any;

export function cp_detect_decode_dense_outputs_with_backend(line_logits: Float32Array, junction_logits: Float32Array, assignment_logits: Float32Array, non_crease_logits: Float32Array, line_style_logits: Float32Array, boundary_contact_logits: Float32Array, image_size: number, threshold: number, decoder_backend: string): any;

export function cp_detect_decode_pixel_evidence(rgba: Uint8Array, crease_probability: Float32Array, auxiliary_probability: Float32Array, image_size: number, vertices_json: string, recognize_only: boolean, exact_solve_timeout_seconds?: number | null): any;

/**
 * Canonical default junction source, exported so the browser reads the exact
 * value the Rust pipeline uses. Single source of truth:
 * `oristudio_cp_detect::defaults`. The generated TS constants
 * (`cpDetectDefaults.generated.ts`) are emitted from the same source, so the
 * two cannot silently diverge.
 */
export function cp_detect_default_junction_source(): string;

/**
 * Canonical default line-evidence source (see above).
 */
export function cp_detect_default_line_evidence_source(): string;

/**
 * Rebuild an `ExactSolveInput` from a FOLD crease pattern — **the current
 * document's**, not the one detection attached at import.
 *
 * A detection publishes its input once and the region carries it from then on.
 * Every hand repair after that — a degree-2 vertex merged, two corners joined,
 * a crease recoloured from valley to auxiliary — changes the document and not
 * the attachment, so a re-solve ran on geometry the user had already moved past
 * and reported blockers they had already fixed. This is the export that lets
 * the browser hand the solver what is actually on screen.
 *
 * Takes a FOLD document as JSON — the browser gets one out of a scratch kernel
 * handle holding just the region's creases — and returns
 * `{ schema, input, transform }`. `transform` is the similarity onto the unit
 * square the solver works in; the caller inverts it to put the answer back in
 * document coordinates. That replaces guessing the frame and checking the guess
 * afterwards, and it is what makes a rotated pattern work.
 *
 * Solving is deliberately **not** part of this: `cp_detect_solve_exact` already
 * runs in two stages with a shared budget, and folding the rebuild into it
 * would either duplicate that or spend the budget twice.
 */
export function cp_detect_exact_solve_input_from_fold(fold_json: string): any;

export function cp_detect_manual_rectify_pixel_rgba(rgba: Uint8Array, width: number, height: number, image_size: number, quad_json: string): WasmRectifiedImage;

export function cp_detect_manual_rectify_rgba(rgba: Uint8Array, width: number, height: number, image_size: number, quad_json: string): WasmRectifiedImage;

export function cp_detect_measure_source_image(input_json: string, rgba: Uint8Array, width: number, height: number, quad_json: string, previous_input_json?: string | null, previous_quad_json?: string | null): string;

export function cp_detect_package_info(): any;

export function cp_detect_parse_model_manifest(text: string): any;

export function cp_detect_parse_oracle_fixture_manifest(text: string): any;

/**
 * Run the exact solver on an `ExactSolveInput`, returning the
 * `ExactSolvedGraph`.
 *
 * This is the repair seam: `oristudio_cp_compiler::solve_exact` is a pure
 * function of its input, so the browser can take the `exact_solve_input`
 * emitted in a detection's `compiler_report`, edit the candidate topology by
 * hand, and hand it back here. No dense heads, no source image, no selection
 * state is involved.
 *
 * `options_json` may be empty, `"null"`, or a partial object; any field it
 * omits keeps its `ExactSolveOptions::default()` value. An unrecognised field
 * name is an error rather than a silent no-op.
 *
 * It may additionally carry `exempt_vertex_ids` — the ids of vertices the user
 * moved by hand, which are then excluded from the `max_vertex_movement` budget.
 * Without it a repaired vertex reads as a large drift and rejects the whole
 * solve, so this is what makes hand-repair reachable at all; see
 * [`oristudio_cp_compiler::ExactSolveOptionsWithExemptions`].
 */
export function cp_detect_solve_exact(input_json: string, options_json: string): any;

/**
 * Solve, then export the result as a FOLD document at the solved coordinates —
 * the same `export_exact_solved_to_fold_document` the detector's product path
 * uses, so the browser does not re-implement it.
 *
 * Returns `{ schema, solved, fold }`: one solve serves both the FOLD geometry
 * and the `ExactSolvedGraph` status / movement report the repair UI reports
 * on. Solves run 0.36s (easy p50) to 25s (timeout cap), so this exists
 * specifically so a caller that needs both does not pay for two.
 *
 * `options_json` takes the same shape as [`cp_detect_solve_exact`], including
 * `exempt_vertex_ids`.
 */
export function cp_detect_solve_exact_to_fold(input_json: string, options_json: string): any;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_wasmrectifiedimage_free: (a: number, b: number) => void;
    readonly cp_detect_ablate_dense_outputs: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number, number];
    readonly cp_detect_auto_rectify_rgba: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly cp_detect_build_inspector_stage_bundle: (a: any, b: number, c: number) => [number, number, number];
    readonly cp_detect_build_inspector_stage_bundle_with_source_image: (a: any, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number];
    readonly cp_detect_crease_pattern_likelihood: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly cp_detect_decode_dense_output_bundle: (a: any, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number, number];
    readonly cp_detect_decode_dense_output_bundle_with_junction_source: (a: any, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => [number, number, number];
    readonly cp_detect_decode_dense_output_bundle_with_refined_vertices: (a: any, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number, number];
    readonly cp_detect_decode_dense_output_bundle_with_source_image_line_evidence: (a: any, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number, q: number) => [number, number, number];
    readonly cp_detect_decode_dense_outputs: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number, number];
    readonly cp_detect_decode_dense_outputs_with_backend: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number, o: number, p: number) => [number, number, number];
    readonly cp_detect_decode_pixel_evidence: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => [number, number, number];
    readonly cp_detect_default_junction_source: () => [number, number];
    readonly cp_detect_default_line_evidence_source: () => [number, number];
    readonly cp_detect_exact_solve_input_from_fold: (a: number, b: number) => [number, number, number];
    readonly cp_detect_manual_rectify_pixel_rgba: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number];
    readonly cp_detect_manual_rectify_rgba: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number];
    readonly cp_detect_measure_source_image: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number) => [number, number, number, number];
    readonly cp_detect_package_info: () => [number, number, number];
    readonly cp_detect_parse_model_manifest: (a: number, b: number) => [number, number, number];
    readonly cp_detect_parse_oracle_fixture_manifest: (a: number, b: number) => [number, number, number];
    readonly cp_detect_solve_exact: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly cp_detect_solve_exact_to_fold: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly wasmrectifiedimage_height: (a: number) => number;
    readonly wasmrectifiedimage_reportJson: (a: number) => [number, number];
    readonly wasmrectifiedimage_rgba: (a: number) => [number, number];
    readonly wasmrectifiedimage_width: (a: number) => number;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
