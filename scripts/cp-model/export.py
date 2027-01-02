"""Export one local training checkpoint. Never fetch pretrained parameters."""
import argparse
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
import torch

from train import network, RUN, SEED

MODEL_ID = "workbench-synthetic-v1"


def export(step, threshold, destination):
    model = network()
    model.load_state_dict(torch.load(RUN / f"step-{step}.pt", map_location="cpu",
                                     weights_only=True))
    model.eval()
    destination.mkdir(parents=True, exist_ok=True)
    path = destination / "model.onnx"
    torch.manual_seed(SEED + 1)
    sample = torch.rand(1, 3, 512, 512)
    torch.onnx.export(model, sample, path, dynamo=False, opset_version=17,
                      input_names=["image"], output_names=["vertices"])
    onnx.checker.check_model(str(path), full_check=True)
    session = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    output, = session.run(["vertices"], {"image": sample.numpy()})
    assert output.shape == (1, 5, 512, 512) and np.isfinite(output).all()
    with torch.no_grad():
        error = np.abs(model(sample).numpy() - output).max()
    print("PyTorch / ONNX max absolute error", float(error))
    assert error < .001
    manifest = {
        "schema": "oristudio/cp-detect-model-manifest/v1",
        "id": MODEL_ID,
        "created_at": "2027-01-01",
        "model": {"url": path.name, "sha256": sha256(path.read_bytes()).hexdigest(),
                  "size_bytes": path.stat().st_size, "format": "onnx"},
        "inference": {"image_size": 1024, "threshold": threshold,
                      "preprocessing": "rgb_chw_float32_0_1_pixel_v1"},
        "outputs": {"pixel_evidence": "vertices"},
        "source": {"project": "Zhezhi Workbench", "training_script": "scripts/cp-model/train.py",
                   "data": "Procedural synthetic strokes only. Random initialization.",
                   "seed": SEED, "steps": step},
        "license": "GPL-3.0-only",
    }
    print(manifest)
    (destination / "manifest.json").write_text(
        json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--step", type=int, default=21000)
    parser.add_argument("--threshold", type=float, default=.55)
    parser.add_argument("--destination", type=Path, default=RUN / "candidate")
    args = parser.parse_args()
    export(args.step, args.threshold, args.destination)
