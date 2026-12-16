"""Dehaze a video (or a folder of frames, e.g. a nuScenes CAM_FRONT sequence) with the edge model, frame by frame.

    python scripts/dehaze_video.py foggy_drive.mp4 out.mp4
    python scripts/dehaze_video.py path/to/nuscenes/samples/CAM_FRONT out.mp4 --fps 12      # folder of images
    python scripts/dehaze_video.py foggy_drive.mp4 out.mp4 --provider coreml --max-frames 300

Writes a side-by-side video (input | dehazed) with the model's speed on it, and prints / saves a summary:
  - speed: model ms per frame and fps (model only, and end to end with reading and writing)
  - how much the model changes each frame (mean |output - input|)
  - temporal consistency: the model runs on every frame independently, so it can make things shimmer that are
    steady in the input. Measured with optical flow (computed on the INPUT frames): frame t-1 is warped onto frame t,
    and the leftover difference is the warping error (Lai et al., ECCV 2018), for the input and for the output.
      warp_err_in / warp_err_out   mean |frame[t] - warp(frame[t-1])|, 0-255 units
      flicker_index = (warp_err_out / contrast_out) / (warp_err_in / contrast_in)
                      contrast = std of the frame; dividing by it removes the part that is only "more contrast".
                      ~1.0 = as steady as the input, >1.5 = visible shimmer
      brightness_jitter = std over t of (change in mean brightness of the output - same for the input), 0-255 units
Install: pip install onnxruntime opencv-python numpy
"""
import argparse
import json
import shutil
import subprocess
import time
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
IMG_EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def frame_source(src, fps_arg):
    """Yields BGR uint8 frames; returns (iterator, fps, count or None)."""
    p = Path(src)
    if p.is_dir():
        files = sorted(f for f in p.iterdir() if f.suffix.lower() in IMG_EXT)
        if not files:
            raise SystemExit(f"no images in {p}")
        return (cv2.imread(str(f)) for f in files), fps_arg or 12.0, len(files)
    cap = cv2.VideoCapture(str(p))
    if not cap.isOpened():
        raise SystemExit(f"cannot open video {p}")
    fps = fps_arg or cap.get(cv2.CAP_PROP_FPS) or 30.0
    n = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or None

    def gen():
        while True:
            ok, f = cap.read()
            if not ok:
                break
            yield f
        cap.release()
    return gen(), fps, n


def make_session(model_path, provider):
    import onnxruntime as ort
    providers = {"cpu": ["CPUExecutionProvider"],
                 "coreml": ["CoreMLExecutionProvider", "CPUExecutionProvider"],
                 "cuda": ["CUDAExecutionProvider", "CPUExecutionProvider"]}[provider]
    sess = ort.InferenceSession(str(model_path), providers=providers)
    inp = sess.get_inputs()[0]
    return sess, inp.name, (np.float16 if inp.type == "tensor(float16)" else np.float32)


def label(img, text, y=28):
    cv2.putText(img, text, (10, y), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 0), 4, cv2.LINE_AA)
    cv2.putText(img, text, (10, y), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 1, cv2.LINE_AA)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("input", help="video file or folder of frames")
    ap.add_argument("output", help="side-by-side .mp4 to write")
    ap.add_argument("--onnx", default=str(ROOT / "student" / "model" / "dehaze_edge_fp16.onnx"))
    ap.add_argument("--provider", choices=["cpu", "coreml", "cuda"], default="cpu")
    ap.add_argument("--size", nargs=2, type=int, default=(360, 640), metavar=("H", "W"),
                    help="model input size, multiples of 4 (int8 file: exactly 360 640)")
    ap.add_argument("--fps", type=float, default=None, help="output fps (default: the video's; 12 for image folders)")
    ap.add_argument("--max-frames", type=int, default=None)
    ap.add_argument("--no-side-by-side", action="store_true", help="write only the dehazed frames")
    ap.add_argument("--summary", default=None, help="JSON summary path (default: next to the output)")
    a = ap.parse_args()

    h, w = a.size
    assert h % 4 == 0 and w % 4 == 0, "--size must be multiples of 4"
    frames, fps, n = frame_source(a.input, a.fps)
    sess, in_name, in_dtype = make_session(a.onnx, a.provider)

    # warm-up so the first frame's timing is not the session start-up
    sess.run(None, {in_name: np.zeros((1, 3, h, w), in_dtype)})

    out_path = Path(a.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = out_path.with_suffix(".tmp.mp4")
    writer = cv2.VideoWriter(str(tmp_path), cv2.VideoWriter_fourcc(*"mp4v"), fps,
                             (w if a.no_side_by_side else 2 * w, h))

    model_ms, change, w_in, w_out, c_in, c_out, dlum = [], [], [], [], [], [], []
    prev_in = prev_out = prev_gray = None
    grid = np.stack(np.meshgrid(np.arange(w), np.arange(h)), -1).astype(np.float32)
    t_start = time.perf_counter()
    for i, bgr in enumerate(frames):
        if a.max_frames and i >= a.max_frames:
            break
        if bgr is None:
            continue
        bgr = cv2.resize(bgr, (w, h), interpolation=cv2.INTER_AREA)
        x = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB).astype(np.float32) / 255
        t0 = time.perf_counter()
        y = sess.run(None, {in_name: x.transpose(2, 0, 1)[None].astype(in_dtype)})[0][0]
        model_ms.append((time.perf_counter() - t0) * 1000)
        y = np.clip(y.astype(np.float32).transpose(1, 2, 0), 0, 1)

        change.append(float(np.abs(y - x).mean()))
        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        if prev_in is not None:
            # flow from frame t to t-1 on the input, then pull t-1 onto t (same warp for input and output)
            flow = cv2.calcOpticalFlowFarneback(gray, prev_gray, None, 0.5, 3, 21, 3, 5, 1.1, 0)
            m = grid + flow
            valid = ((m[..., 0] >= 0) & (m[..., 0] <= w - 1) & (m[..., 1] >= 0) & (m[..., 1] <= h - 1))[..., None]
            wi = cv2.remap(prev_in, m[..., 0], m[..., 1], cv2.INTER_LINEAR)
            wo = cv2.remap(prev_out, m[..., 0], m[..., 1], cv2.INTER_LINEAR)
            nv = max(valid.sum() * 3, 1)
            w_in.append(float((np.abs(x - wi) * valid).sum() / nv))
            w_out.append(float((np.abs(y - wo) * valid).sum() / nv))
            c_in.append(float(x.std())); c_out.append(float(y.std()))
            dlum.append(float((y.mean() - prev_out.mean()) - (x.mean() - prev_in.mean())) * 255)
        prev_in, prev_out, prev_gray = x, y, gray

        out_bgr = cv2.cvtColor((y * 255).round().astype(np.uint8), cv2.COLOR_RGB2BGR)
        if a.no_side_by_side:
            frame = out_bgr
        else:
            left = bgr.copy()
            label(left, "input")
            label(out_bgr, f"dehazed  {model_ms[-1]:.0f} ms  ({1000 / model_ms[-1]:.1f} fps, {a.provider})")
            frame = np.concatenate([left, out_bgr], axis=1)
        writer.write(frame)
        if (i + 1) % 50 == 0:
            print(f"  {i + 1}{'/' + str(n) if n else ''} frames, {np.mean(model_ms[-50:]):.0f} ms/frame")
    writer.release()
    total_s = time.perf_counter() - t_start
    if not model_ms:
        raise SystemExit("no frames read")

    # re-encode to H.264 so it plays everywhere (WhatsApp, browsers); keep mp4v if ffmpeg is missing
    if shutil.which("ffmpeg"):
        r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp_path), "-c:v", "libx264",
                            "-pix_fmt", "yuv420p", "-crf", "20", str(out_path)])
        if r.returncode == 0:
            tmp_path.unlink()
        else:
            tmp_path.replace(out_path)
    else:
        tmp_path.replace(out_path)

    ms = np.array(model_ms[1:] if len(model_ms) > 1 else model_ms)
    s = {
        "input": str(a.input), "model": Path(a.onnx).name, "provider": a.provider, "size_hw": [h, w],
        "frames": len(model_ms), "video_fps": round(fps, 2),
        "model_ms_mean": round(float(ms.mean()), 1), "model_ms_p95": round(float(np.percentile(ms, 95)), 1),
        "model_fps": round(1000 / float(ms.mean()), 1),
        "end_to_end_fps": round(len(model_ms) / total_s, 1),
        "real_time": bool(1000 / float(ms.mean()) >= fps),
        "mean_change_0_255": round(float(np.mean(change)) * 255, 2),
        "warp_err_in_0_255": round(float(np.mean(w_in)) * 255, 2) if w_in else None,
        "warp_err_out_0_255": round(float(np.mean(w_out)) * 255, 2) if w_out else None,
        "flicker_index": round(float((np.mean(w_out) / np.mean(c_out)) / max(np.mean(w_in) / np.mean(c_in), 1e-8)), 2)
                         if w_in else None,
        "brightness_jitter_0_255": round(float(np.std(dlum)), 3) if dlum else None,
    }
    summary_path = Path(a.summary) if a.summary else out_path.with_suffix(".json")
    summary_path.write_text(json.dumps(s, indent=1))
    print(json.dumps(s, indent=1))
    print("wrote", out_path, "and", summary_path)


if __name__ == "__main__":
    main()
