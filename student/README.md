# Student: edge dehazing model (distilled from the teacher)

`EdgeDehazeGenerator(ngf=32, n_blocks=6, n_masks=4)` in [`../dehaze_model.py`](../dehaze_model.py).
It has 1.96 M parameters (6× fewer than the teacher) and runs at 37.5 GMACs and 11 ms per frame on a T4 at 360×640 (4× faster than the teacher).
It uses only BatchNorm, zero padding, nearest upsampling and plain convolutions, so it converts cleanly to ONNX / TensorRT / TFLite.

## Contents
| Path | What |
|---|---|
| `model/dehaze_edge_fp16.onnx` | **recommended**, 3.9 MB. Input `(1,3,H,W)` RGB in [0, 1], any H and W that are multiples of 4 |
| `model/dehaze_edge_fp32.onnx` | same model in fp32, 7.9 MB |
| `model/dehaze_edge_int8.onnx` | int8, 2.1 MB. **Currently broken** (black blotches, −3 dB), do not use |
| `model/model.safetensors` | PyTorch weights (BatchNorm not folded) |
| `model/config.json`, `model/MODEL_CARD.md` | architecture config and the Hugging Face model card |
| `notebook/dehaze_distill_edge.ipynb` | Kaggle distillation and export notebook |
| `notebook/changes/` | diffs of each notebook revision (v2 → v3) |
| `results/teacher_vs_student.csv` | size, speed and quality of teacher vs student |
| `results/edge_benchmark.csv` | ONNX files: size, CPU time, PSNR |
| `results/distill_log.csv` | per-1000-step training log |
| `results/hazy_teacher_student.png` | hazy / teacher / student comparison |

## Results
| Model | Params | GMACs | GPU ms | I/O-HAZE PSNR / SSIM | Synthetic-road PSNR / SSIM | PSNR vs teacher on IDD-AW |
|---|---|---|---|---|---|---|
| Teacher | 11.85 M | 207.3 | 47.9 | 19.57 / 0.846 | 23.36 / 0.754 | – |
| **Student** | **1.96 M** | **37.5** | **11.0** | 18.35 / 0.741 | 19.61 / 0.695 | 40.8 dB |

ONNX exports (Kaggle CPU, 4 threads, 360×640):

| File | MB | CPU ms | PSNR |
|---|---|---|---|
| fp32 | 7.86 | 377 | 18.47 |
| fp16 | 3.95 | 352 | 18.47 |
| int8 | 2.05 | 353 | 15.49 |

That is about 3 fps on a CPU; real-time use needs a GPU or NPU, or the smaller `tiny` preset.

## How it was trained
- **Loss:** L1 + 0.1·VGG-perceptual to the teacher's output, plus L1 to the ground truth on I/O-HAZE pairs and on synthetic foggy roads.
- **Stage 1:** 30 000 steps at lr 2e-4 with cosine decay.
- **Stage 2 (BatchNorm fix):** BatchNorm running statistics are recalibrated on 200 mixed batches and frozen, followed by 6 000 fine-tuning steps at lr 2e-5.
  - Without this stage the exported model had a red cast: in eval mode it matched the teacher at only 16 dB.
  - After it, the match is 40.8 dB.

## Use
```bash
pip install onnxruntime pillow numpy
python scripts/dehaze_image.py foggy.jpg out.png          # from the repo root; uses the fp16 ONNX
```
