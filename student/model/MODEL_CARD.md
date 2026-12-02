---
license: mit
tags: [image-dehazing, knowledge-distillation, onnx, edge, int8, image-to-image]
pipeline_tag: image-to-image
---
# Dehaze-AGGAN Edge (small)

A small dehazing network distilled from [`your-hf-username/dehaze-aggan-teacher`](https://huggingface.co/your-hf-username/dehaze-aggan-teacher) for edge devices.
`EdgeDehazeGenerator(ngf=32, n_blocks=6, n_masks=4)`: BatchNorm folded into convs, zero padding,
nearest-upsample decoder, 4-D tensors only.

## Teacher vs student (held-out I-HAZE / O-HAZE test split, and 60 held-out clear roads with synthetic fog)
| model | params_M | GMACs | cuda_ms@360x640 | test_PSNR | test_SSIM | synth_road_PSNR | synth_road_SSIM | PSNR_vs_teacher_IDD |
|---|---|---|---|---|---|---|---|---|
| teacher | 11.854 | 207.26 | 47.9 | 19.57 | 0.8463 | 23.36 | 0.7541 |  |
| student | 1.964 | 37.51 | 11.0 | 18.35 | 0.7408 | 19.61 | 0.6949 | 40.8 |

## Exported files (CPU, ONNX Runtime, 4 threads, on Kaggle; measure on your own device)
| file | MB | cpu_ms@360x640(4 threads) | test_PSNR | test_SSIM | PSNR_vs_pytorch |
|---|---|---|---|---|---|
| dehaze_edge_fp32.onnx | 7.86 | 377.4 | 18.47 | 0.7565 | 136.3 |
| dehaze_edge_fp16.onnx | 3.95 | 351.6 | 18.47 | 0.7565 | 72.4 |
| dehaze_edge_int8.onnx | 2.05 | 353.0 | 15.49 | 0.5766 | 19.3 |

## Usage (ONNX Runtime)
```python
import numpy as np, onnxruntime as ort
from PIL import Image
sess = ort.InferenceSession("dehaze_edge_int8.onnx")      # int8 file expects exactly 360x640
img = Image.open("foggy.png").convert("RGB").resize((640, 360))
x = (np.asarray(img, np.float32) / 255).transpose(2, 0, 1)[None]
y = sess.run(None, {"input": x})[0][0].transpose(1, 2, 0)
Image.fromarray((y * 255).round().astype(np.uint8)).save("dehazed.png")
```
`dehaze_edge_fp32.onnx` / `dehaze_edge_fp16.onnx` accept any H, W that are multiples of 4.
Jetson: `trtexec --onnx=dehaze_edge_fp32.onnx --fp16`. Android / Coral: convert with `onnx2tf`.
