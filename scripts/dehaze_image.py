"""Dehaze one image with the edge model (ONNX) or the teacher (PyTorch).

    python scripts/dehaze_image.py foggy.jpg out.png                      # edge model, fp16 ONNX (default)
    python scripts/dehaze_image.py foggy.jpg out.png --onnx student/model/dehaze_edge_fp32.onnx
    python scripts/dehaze_image.py foggy.jpg out.png --teacher            # full teacher, needs torch

The image is resized to 360x640 (the int8 file only accepts that size; fp32/fp16 accept any H, W that are
multiples of 4, use --size H W to change it).
"""
import argparse
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]


def load(path, h, w):
    img = Image.open(path).convert("RGB").resize((w, h), Image.BICUBIC)
    return (np.asarray(img, np.float32) / 255).transpose(2, 0, 1)[None]          # (1, 3, H, W) in [0, 1]


def run_onnx(x, model_path):
    import onnxruntime as ort
    sess = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
    inp = sess.get_inputs()[0]
    if inp.type == "tensor(float16)":
        x = x.astype(np.float16)
    return sess.run(None, {inp.name: x})[0].astype(np.float32)


def run_teacher(x, ckpt):
    import torch
    sys.path.insert(0, str(ROOT))
    from dehaze_model import DehazeTeacher
    net = DehazeTeacher()
    net.load_state_dict(torch.load(ckpt, map_location="cpu", weights_only=False)["G"])
    net.eval()
    with torch.no_grad():
        y = net(torch.from_numpy(x) * 2 - 1)[0] * 0.5 + 0.5                       # model works in [-1, 1]
    return y.clamp(0, 1).numpy()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("input")
    ap.add_argument("output")
    ap.add_argument("--onnx", default=str(ROOT / "student" / "model" / "dehaze_edge_fp16.onnx"))
    ap.add_argument("--teacher", action="store_true", help="use teacher/model/G_best.pt instead of ONNX")
    ap.add_argument("--size", nargs=2, type=int, default=(360, 640), metavar=("H", "W"))
    a = ap.parse_args()
    x = load(a.input, *a.size)
    y = run_teacher(x, ROOT / "teacher" / "model" / "G_best.pt") if a.teacher else run_onnx(x, a.onnx)
    Image.fromarray((np.clip(y[0], 0, 1).transpose(1, 2, 0) * 255).round().astype(np.uint8)).save(a.output)
    print("saved", a.output)


if __name__ == "__main__":
    main()
