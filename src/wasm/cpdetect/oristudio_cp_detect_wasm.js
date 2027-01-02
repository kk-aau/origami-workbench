/* @ts-self-types="./oristudio_cp_detect_wasm.d.ts" */

export class WasmRectifiedImage {
    static __wrap(ptr) {
        const obj = Object.create(WasmRectifiedImage.prototype);
        obj.__wbg_ptr = ptr;
        WasmRectifiedImageFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WasmRectifiedImageFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wasmrectifiedimage_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    get height() {
        const ret = wasm.wasmrectifiedimage_height(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {string}
     */
    reportJson() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.wasmrectifiedimage_reportJson(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * @returns {Uint8Array}
     */
    rgba() {
        const ret = wasm.wasmrectifiedimage_rgba(this.__wbg_ptr);
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * @returns {number}
     */
    get width() {
        const ret = wasm.wasmrectifiedimage_width(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) WasmRectifiedImage.prototype[Symbol.dispose] = WasmRectifiedImage.prototype.free;

/**
 * @param {Float32Array} line_logits
 * @param {Float32Array} junction_logits
 * @param {Float32Array} assignment_logits
 * @param {Float32Array} non_crease_logits
 * @param {Float32Array} line_style_logits
 * @param {Float32Array} boundary_contact_logits
 * @param {number} image_size
 * @param {number} threshold
 * @returns {any}
 */
export function cp_detect_ablate_dense_outputs(line_logits, junction_logits, assignment_logits, non_crease_logits, line_style_logits, boundary_contact_logits, image_size, threshold) {
    const ptr0 = passArrayF32ToWasm0(line_logits, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(junction_logits, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(assignment_logits, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF32ToWasm0(non_crease_logits, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArrayF32ToWasm0(line_style_logits, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ptr5 = passArrayF32ToWasm0(boundary_contact_logits, wasm.__wbindgen_malloc);
    const len5 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_ablate_dense_outputs(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, image_size, threshold);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * @param {Uint8Array} rgba
 * @param {number} width
 * @param {number} height
 * @param {number} image_size
 * @returns {WasmRectifiedImage}
 */
export function cp_detect_auto_rectify_rgba(rgba, width, height, image_size) {
    const ptr0 = passArray8ToWasm0(rgba, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_auto_rectify_rgba(ptr0, len0, width, height, image_size);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return WasmRectifiedImage.__wrap(ret[0]);
}

/**
 * @param {any} outputs
 * @param {string} options_json
 * @returns {any}
 */
export function cp_detect_build_inspector_stage_bundle(outputs, options_json) {
    const ptr0 = passStringToWasm0(options_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_build_inspector_stage_bundle(outputs, ptr0, len0);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * @param {any} outputs
 * @param {string} options_json
 * @param {Uint8Array} rgba
 * @param {number} width
 * @param {number} height
 * @returns {any}
 */
export function cp_detect_build_inspector_stage_bundle_with_source_image(outputs, options_json, rgba, width, height) {
    const ptr0 = passStringToWasm0(options_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArray8ToWasm0(rgba, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_build_inspector_stage_bundle_with_source_image(outputs, ptr0, len0, ptr1, len1, width, height);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Does this image look like a crease pattern? The gate behind the offer on a
 * reference image dropped onto the Edit canvas. Any size; a copy no larger
 * than `likelihood::LIKELIHOOD_MAX_SIDE` on its longer side skips the
 * resample. Returns `{ score, likely, threshold, features }`.
 * @param {Uint8Array} rgba
 * @param {number} width
 * @param {number} height
 * @returns {any}
 */
export function cp_detect_crease_pattern_likelihood(rgba, width, height) {
    const ptr0 = passArray8ToWasm0(rgba, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_crease_pattern_likelihood(ptr0, len0, width, height);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * @param {any} outputs
 * @param {number} image_size
 * @param {number} threshold
 * @param {string} decoder_backend
 * @param {number | null} [junction_offset_radius_px]
 * @param {number | null} [exact_solve_timeout_seconds]
 * @returns {any}
 */
export function cp_detect_decode_dense_output_bundle(outputs, image_size, threshold, decoder_backend, junction_offset_radius_px, exact_solve_timeout_seconds) {
    const ptr0 = passStringToWasm0(decoder_backend, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_decode_dense_output_bundle(outputs, image_size, threshold, ptr0, len0, isLikeNone(junction_offset_radius_px) ? Number.MAX_SAFE_INTEGER : Math.fround(junction_offset_radius_px), !isLikeNone(exact_solve_timeout_seconds), isLikeNone(exact_solve_timeout_seconds) ? 0 : exact_solve_timeout_seconds);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * @param {any} outputs
 * @param {number} image_size
 * @param {number} threshold
 * @param {string} decoder_backend
 * @param {number | null | undefined} junction_offset_radius_px
 * @param {number | null | undefined} exact_solve_timeout_seconds
 * @param {string} junction_source
 * @param {string} refined_vertices_json
 * @returns {any}
 */
export function cp_detect_decode_dense_output_bundle_with_junction_source(outputs, image_size, threshold, decoder_backend, junction_offset_radius_px, exact_solve_timeout_seconds, junction_source, refined_vertices_json) {
    const ptr0 = passStringToWasm0(decoder_backend, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(junction_source, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passStringToWasm0(refined_vertices_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len2 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_decode_dense_output_bundle_with_junction_source(outputs, image_size, threshold, ptr0, len0, isLikeNone(junction_offset_radius_px) ? Number.MAX_SAFE_INTEGER : Math.fround(junction_offset_radius_px), !isLikeNone(exact_solve_timeout_seconds), isLikeNone(exact_solve_timeout_seconds) ? 0 : exact_solve_timeout_seconds, ptr1, len1, ptr2, len2);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * @param {any} outputs
 * @param {number} image_size
 * @param {number} threshold
 * @param {string} decoder_backend
 * @param {number | null | undefined} junction_offset_radius_px
 * @param {number | null | undefined} exact_solve_timeout_seconds
 * @param {string} refined_vertices_json
 * @returns {any}
 */
export function cp_detect_decode_dense_output_bundle_with_refined_vertices(outputs, image_size, threshold, decoder_backend, junction_offset_radius_px, exact_solve_timeout_seconds, refined_vertices_json) {
    const ptr0 = passStringToWasm0(decoder_backend, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(refined_vertices_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_decode_dense_output_bundle_with_refined_vertices(outputs, image_size, threshold, ptr0, len0, isLikeNone(junction_offset_radius_px) ? Number.MAX_SAFE_INTEGER : Math.fround(junction_offset_radius_px), !isLikeNone(exact_solve_timeout_seconds), isLikeNone(exact_solve_timeout_seconds) ? 0 : exact_solve_timeout_seconds, ptr1, len1);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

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
 * @param {any} outputs
 * @param {number} image_size
 * @param {number} threshold
 * @param {string} decoder_backend
 * @param {number | null | undefined} junction_offset_radius_px
 * @param {number | null | undefined} exact_solve_timeout_seconds
 * @param {string} junction_source
 * @param {string} refined_vertices_json
 * @param {Uint8Array} rgba
 * @param {number} width
 * @param {number} height
 * @param {boolean | null} [recognize_only]
 * @returns {any}
 */
export function cp_detect_decode_dense_output_bundle_with_source_image_line_evidence(outputs, image_size, threshold, decoder_backend, junction_offset_radius_px, exact_solve_timeout_seconds, junction_source, refined_vertices_json, rgba, width, height, recognize_only) {
    const ptr0 = passStringToWasm0(decoder_backend, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(junction_source, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passStringToWasm0(refined_vertices_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArray8ToWasm0(rgba, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_decode_dense_output_bundle_with_source_image_line_evidence(outputs, image_size, threshold, ptr0, len0, isLikeNone(junction_offset_radius_px) ? Number.MAX_SAFE_INTEGER : Math.fround(junction_offset_radius_px), !isLikeNone(exact_solve_timeout_seconds), isLikeNone(exact_solve_timeout_seconds) ? 0 : exact_solve_timeout_seconds, ptr1, len1, ptr2, len2, ptr3, len3, width, height, isLikeNone(recognize_only) ? 0xFFFFFF : recognize_only ? 1 : 0);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * @param {Float32Array} line_logits
 * @param {Float32Array} junction_logits
 * @param {Float32Array} assignment_logits
 * @param {Float32Array} non_crease_logits
 * @param {Float32Array} line_style_logits
 * @param {Float32Array} boundary_contact_logits
 * @param {number} image_size
 * @param {number} threshold
 * @returns {any}
 */
export function cp_detect_decode_dense_outputs(line_logits, junction_logits, assignment_logits, non_crease_logits, line_style_logits, boundary_contact_logits, image_size, threshold) {
    const ptr0 = passArrayF32ToWasm0(line_logits, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(junction_logits, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(assignment_logits, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF32ToWasm0(non_crease_logits, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArrayF32ToWasm0(line_style_logits, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ptr5 = passArrayF32ToWasm0(boundary_contact_logits, wasm.__wbindgen_malloc);
    const len5 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_decode_dense_outputs(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, image_size, threshold);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * @param {Float32Array} line_logits
 * @param {Float32Array} junction_logits
 * @param {Float32Array} assignment_logits
 * @param {Float32Array} non_crease_logits
 * @param {Float32Array} line_style_logits
 * @param {Float32Array} boundary_contact_logits
 * @param {number} image_size
 * @param {number} threshold
 * @param {string} decoder_backend
 * @returns {any}
 */
export function cp_detect_decode_dense_outputs_with_backend(line_logits, junction_logits, assignment_logits, non_crease_logits, line_style_logits, boundary_contact_logits, image_size, threshold, decoder_backend) {
    const ptr0 = passArrayF32ToWasm0(line_logits, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(junction_logits, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(assignment_logits, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passArrayF32ToWasm0(non_crease_logits, wasm.__wbindgen_malloc);
    const len3 = WASM_VECTOR_LEN;
    const ptr4 = passArrayF32ToWasm0(line_style_logits, wasm.__wbindgen_malloc);
    const len4 = WASM_VECTOR_LEN;
    const ptr5 = passArrayF32ToWasm0(boundary_contact_logits, wasm.__wbindgen_malloc);
    const len5 = WASM_VECTOR_LEN;
    const ptr6 = passStringToWasm0(decoder_backend, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len6 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_decode_dense_outputs_with_backend(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5, image_size, threshold, ptr6, len6);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * @param {Uint8Array} rgba
 * @param {Float32Array} crease_probability
 * @param {Float32Array} auxiliary_probability
 * @param {number} image_size
 * @param {string} vertices_json
 * @param {boolean} recognize_only
 * @param {number | null} [exact_solve_timeout_seconds]
 * @returns {any}
 */
export function cp_detect_decode_pixel_evidence(rgba, crease_probability, auxiliary_probability, image_size, vertices_json, recognize_only, exact_solve_timeout_seconds) {
    const ptr0 = passArray8ToWasm0(rgba, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passArrayF32ToWasm0(crease_probability, wasm.__wbindgen_malloc);
    const len1 = WASM_VECTOR_LEN;
    const ptr2 = passArrayF32ToWasm0(auxiliary_probability, wasm.__wbindgen_malloc);
    const len2 = WASM_VECTOR_LEN;
    const ptr3 = passStringToWasm0(vertices_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len3 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_decode_pixel_evidence(ptr0, len0, ptr1, len1, ptr2, len2, image_size, ptr3, len3, recognize_only, !isLikeNone(exact_solve_timeout_seconds), isLikeNone(exact_solve_timeout_seconds) ? 0 : exact_solve_timeout_seconds);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Canonical default junction source, exported so the browser reads the exact
 * value the Rust pipeline uses. Single source of truth:
 * `oristudio_cp_detect::defaults`. The generated TS constants
 * (`cpDetectDefaults.generated.ts`) are emitted from the same source, so the
 * two cannot silently diverge.
 * @returns {string}
 */
export function cp_detect_default_junction_source() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.cp_detect_default_junction_source();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

/**
 * Canonical default line-evidence source (see above).
 * @returns {string}
 */
export function cp_detect_default_line_evidence_source() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.cp_detect_default_line_evidence_source();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
    }
}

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
 * @param {string} fold_json
 * @returns {any}
 */
export function cp_detect_exact_solve_input_from_fold(fold_json) {
    const ptr0 = passStringToWasm0(fold_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_exact_solve_input_from_fold(ptr0, len0);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * @param {Uint8Array} rgba
 * @param {number} width
 * @param {number} height
 * @param {number} image_size
 * @param {string} quad_json
 * @returns {WasmRectifiedImage}
 */
export function cp_detect_manual_rectify_pixel_rgba(rgba, width, height, image_size, quad_json) {
    const ptr0 = passArray8ToWasm0(rgba, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(quad_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_manual_rectify_pixel_rgba(ptr0, len0, width, height, image_size, ptr1, len1);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return WasmRectifiedImage.__wrap(ret[0]);
}

/**
 * @param {Uint8Array} rgba
 * @param {number} width
 * @param {number} height
 * @param {number} image_size
 * @param {string} quad_json
 * @returns {WasmRectifiedImage}
 */
export function cp_detect_manual_rectify_rgba(rgba, width, height, image_size, quad_json) {
    const ptr0 = passArray8ToWasm0(rgba, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(quad_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_manual_rectify_rgba(ptr0, len0, width, height, image_size, ptr1, len1);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return WasmRectifiedImage.__wrap(ret[0]);
}

/**
 * @param {string} input_json
 * @param {Uint8Array} rgba
 * @param {number} width
 * @param {number} height
 * @param {string} quad_json
 * @param {string | null} [previous_input_json]
 * @param {string | null} [previous_quad_json]
 * @returns {string}
 */
export function cp_detect_measure_source_image(input_json, rgba, width, height, quad_json, previous_input_json, previous_quad_json) {
    let deferred7_0;
    let deferred7_1;
    try {
        const ptr0 = passStringToWasm0(input_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ptr1 = passArray8ToWasm0(rgba, wasm.__wbindgen_malloc);
        const len1 = WASM_VECTOR_LEN;
        const ptr2 = passStringToWasm0(quad_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len2 = WASM_VECTOR_LEN;
        var ptr3 = isLikeNone(previous_input_json) ? 0 : passStringToWasm0(previous_input_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        var len3 = WASM_VECTOR_LEN;
        var ptr4 = isLikeNone(previous_quad_json) ? 0 : passStringToWasm0(previous_quad_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        var len4 = WASM_VECTOR_LEN;
        const ret = wasm.cp_detect_measure_source_image(ptr0, len0, ptr1, len1, width, height, ptr2, len2, ptr3, len3, ptr4, len4);
        var ptr6 = ret[0];
        var len6 = ret[1];
        if (ret[3]) {
            ptr6 = 0; len6 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred7_0 = ptr6;
        deferred7_1 = len6;
        return getStringFromWasm0(ptr6, len6);
    } finally {
        wasm.__wbindgen_free(deferred7_0, deferred7_1, 1);
    }
}

/**
 * @returns {any}
 */
export function cp_detect_package_info() {
    const ret = wasm.cp_detect_package_info();
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * @param {string} text
 * @returns {any}
 */
export function cp_detect_parse_model_manifest(text) {
    const ptr0 = passStringToWasm0(text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_parse_model_manifest(ptr0, len0);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * @param {string} text
 * @returns {any}
 */
export function cp_detect_parse_oracle_fixture_manifest(text) {
    const ptr0 = passStringToWasm0(text, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_parse_oracle_fixture_manifest(ptr0, len0);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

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
 * @param {string} input_json
 * @param {string} options_json
 * @returns {any}
 */
export function cp_detect_solve_exact(input_json, options_json) {
    const ptr0 = passStringToWasm0(input_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(options_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_solve_exact(ptr0, len0, ptr1, len1);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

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
 * @param {string} input_json
 * @param {string} options_json
 * @returns {any}
 */
export function cp_detect_solve_exact_to_fold(input_json, options_json) {
    const ptr0 = passStringToWasm0(input_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ptr1 = passStringToWasm0(options_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len1 = WASM_VECTOR_LEN;
    const ret = wasm.cp_detect_solve_exact_to_fold(ptr0, len0, ptr1, len1);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg_Error_bce6d499ff0a4aff: function(arg0, arg1) {
            const ret = Error(getStringFromWasm0(arg0, arg1));
            return ret;
        },
        __wbg_String_8564e559799eccda: function(arg0, arg1) {
            const ret = String(arg1);
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_debug_string_edece8177ad01481: function(arg0, arg1) {
            const ret = debugString(arg1);
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_is_null_2042690d351e14f0: function(arg0) {
            const ret = arg0 === null;
            return ret;
        },
        __wbg___wbindgen_is_string_dde0fd9020db4434: function(arg0) {
            const ret = typeof(arg0) === 'string';
            return ret;
        },
        __wbg___wbindgen_is_undefined_35bb9f4c7fd651d5: function(arg0) {
            const ret = arg0 === undefined;
            return ret;
        },
        __wbg___wbindgen_throw_9c31b086c2b26051: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_error_a6fa202b58aa1cd3: function(arg0, arg1) {
            let deferred0_0;
            let deferred0_1;
            try {
                deferred0_0 = arg0;
                deferred0_1 = arg1;
                console.error(getStringFromWasm0(arg0, arg1));
            } finally {
                wasm.__wbindgen_free(deferred0_0, deferred0_1, 1);
            }
        },
        __wbg_get_dcf82ab8aad1a593: function() { return handleError(function (arg0, arg1) {
            const ret = Reflect.get(arg0, arg1);
            return ret;
        }, arguments); },
        __wbg_instanceof_Float32Array_3cc6d04a6a12262f: function(arg0) {
            let result;
            try {
                result = arg0 instanceof Float32Array;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_length_13e61aa81636ec86: function(arg0) {
            const ret = arg0.length;
            return ret;
        },
        __wbg_new_02d162bc6cf02f60: function() {
            const ret = new Object();
            return ret;
        },
        __wbg_new_070df68d66325372: function() {
            const ret = new Map();
            return ret;
        },
        __wbg_new_227d7c05414eb861: function() {
            const ret = new Error();
            return ret;
        },
        __wbg_new_310879b66b6e95e1: function() {
            const ret = new Array();
            return ret;
        },
        __wbg_new_825ec75a18f83aff: function(arg0) {
            const ret = new Float32Array(arg0);
            return ret;
        },
        __wbg_now_81363d44c96dd239: function() {
            const ret = Date.now();
            return ret;
        },
        __wbg_parse_2c1cad6215e84999: function() { return handleError(function (arg0, arg1) {
            const ret = JSON.parse(getStringFromWasm0(arg0, arg1));
            return ret;
        }, arguments); },
        __wbg_prototypesetcall_fe9d129a614489fa: function(arg0, arg1, arg2) {
            Float32Array.prototype.set.call(getArrayF32FromWasm0(arg0, arg1), arg2);
        },
        __wbg_set_6be42768c690e380: function(arg0, arg1, arg2) {
            arg0[arg1] = arg2;
        },
        __wbg_set_78ea6a19f4818587: function(arg0, arg1, arg2) {
            arg0[arg1 >>> 0] = arg2;
        },
        __wbg_set_facb7a5914e0fa39: function(arg0, arg1, arg2) {
            const ret = arg0.set(arg1, arg2);
            return ret;
        },
        __wbg_stack_3b0d974bbf31e44f: function(arg0, arg1) {
            const ret = arg1.stack;
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbindgen_cast_0000000000000001: function(arg0) {
            // Cast intrinsic for `F64 -> Externref`.
            const ret = arg0;
            return ret;
        },
        __wbindgen_cast_0000000000000002: function(arg0) {
            // Cast intrinsic for `I64 -> Externref`.
            const ret = arg0;
            return ret;
        },
        __wbindgen_cast_0000000000000003: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
            return ret;
        },
        __wbindgen_cast_0000000000000004: function(arg0) {
            // Cast intrinsic for `U64 -> Externref`.
            const ret = BigInt.asUintN(64, arg0);
            return ret;
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            const offset = table.grow(4);
            table.set(0, undefined);
            table.set(offset + 0, undefined);
            table.set(offset + 1, null);
            table.set(offset + 2, true);
            table.set(offset + 3, false);
        },
    };
    return {
        __proto__: null,
        "./oristudio_cp_detect_wasm_bg.js": import0,
    };
}

const WasmRectifiedImageFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wasmrectifiedimage_free(ptr, 1));

function addToExternrefTable0(obj) {
    const idx = wasm.__externref_table_alloc();
    wasm.__wbindgen_externrefs.set(idx, obj);
    return idx;
}

function debugString(val) {
    // primitive types
    const type = typeof val;
    if (type == 'number' || type == 'boolean' || val == null) {
        return  `${val}`;
    }
    if (type == 'string') {
        return `"${val}"`;
    }
    if (type == 'symbol') {
        const description = val.description;
        if (description == null) {
            return 'Symbol';
        } else {
            return `Symbol(${description})`;
        }
    }
    if (type == 'function') {
        const name = val.name;
        if (typeof name == 'string' && name.length > 0) {
            return `Function(${name})`;
        } else {
            return 'Function';
        }
    }
    // objects
    if (Array.isArray(val)) {
        const length = val.length;
        let debug = '[';
        if (length > 0) {
            debug += debugString(val[0]);
        }
        for(let i = 1; i < length; i++) {
            debug += ', ' + debugString(val[i]);
        }
        debug += ']';
        return debug;
    }
    // Test for built-in
    const builtInMatches = /\[object ([^\]]+)\]/.exec(toString.call(val));
    let className;
    if (builtInMatches && builtInMatches.length > 1) {
        className = builtInMatches[1];
    } else {
        // Failed to match the standard '[object ClassName]'
        return toString.call(val);
    }
    if (className == 'Object') {
        // we're a user defined class or Object
        // JSON.stringify avoids problems with cycles, and is generally much
        // easier than looping through ownProperties of `val`.
        try {
            return 'Object(' + JSON.stringify(val) + ')';
        } catch (_) {
            return 'Object';
        }
    }
    // errors
    if (val instanceof Error) {
        return `${val.name}: ${val.message}\n${val.stack}`;
    }
    // TODO we could test for more things here, like `Set`s and `Map`s.
    return className;
}

function getArrayF32FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat32ArrayMemory0().subarray(ptr / 4, ptr / 4 + len);
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

let cachedFloat32ArrayMemory0 = null;
function getFloat32ArrayMemory0() {
    if (cachedFloat32ArrayMemory0 === null || cachedFloat32ArrayMemory0.byteLength === 0) {
        cachedFloat32ArrayMemory0 = new Float32Array(wasm.memory.buffer);
    }
    return cachedFloat32ArrayMemory0;
}

function getStringFromWasm0(ptr, len) {
    return decodeText(ptr >>> 0, len);
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function handleError(f, args) {
    try {
        return f.apply(this, args);
    } catch (e) {
        const idx = addToExternrefTable0(e);
        wasm.__wbindgen_exn_store(idx);
    }
}

function isLikeNone(x) {
    return x === undefined || x === null;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArrayF32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getFloat32ArrayMemory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__externref_table_dealloc(idx);
    return value;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(ptr, len) {
    numBytesDecoded += len;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
        cachedTextDecoder.decode();
        numBytesDecoded = len;
    }
    return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedFloat32ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = module.ok && expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;


    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('oristudio_cp_detect_wasm_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
