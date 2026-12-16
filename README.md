# Dehaze-AGGAN: attention-guided CycleGAN dehazing for Indian roads, with an edge model

An attention-guided CycleGAN generator (hazy → clear), trained on Kaggle with:
- I-HAZE / O-HAZE pairs;
- IDD-AW fog images;
- clear Indian road images with physically based synthetic fog.

It was then distilled into a small model (2 M parameters) and exported to ONNX for edge devices.

![hazy | teacher | edge student](student/results/hazy_teacher_student.png)
*Columns: hazy input, teacher, edge student. Rows 1–2: I-HAZE / O-HAZE test. Rows 3–4: dense road fog. Rows 5–7: real IDD-AW fog.*

## Results

### Teacher (attention-guided CycleGAN, epoch 39 of phase 3)
Measured on held-out test splits. Nothing here was used for training or for model selection.

| Test set | n | PSNR hazy → dehazed | SSIM hazy → dehazed |
|---|---|---|---|
| I-HAZE | 5 | 16.58 → 18.43 | 0.777 → 0.862 |
| O-HAZE | 5 | 14.30 → 20.71 | 0.622 → 0.831 |
| **I-HAZE + O-HAZE** | 10 | → **19.57** | → **0.846** |
| Synthetic fog on held-out Indian roads | 60 | 8.53 → **23.36** | 0.464 → **0.754** |

Details: [teacher/README.md](teacher/README.md).

### Edge student (knowledge distillation)

| Model | Params | GMACs | GPU ms @ 360×640 (T4) | I/O-HAZE PSNR / SSIM | Synthetic-road PSNR / SSIM | PSNR vs teacher on IDD-AW |
|---|---|---|---|---|---|---|
| Teacher | 11.85 M | 207.3 | 47.9 | 19.57 / 0.846 | 23.36 / 0.754 | – |
| **Student** | **1.96 M** | **37.5** | **11.0** | 18.35 / 0.741 | 19.61 / 0.695 | 40.8 dB |

The student is about 6× smaller and 4× faster on GPU. It loses 1.2 dB to the teacher on I/O-HAZE. On real IDD-AW fog its output is almost identical to the teacher's (40.8 dB).

### Exported files
Timings are on Kaggle's CPU with ONNX Runtime, 4 threads.

| File | MB | CPU ms @ 360×640 | I/O-HAZE PSNR | Status |
|---|---|---|---|---|
| `dehaze_edge_fp16.onnx` | 3.9 | 352 | 18.47 | **recommended** |
| `dehaze_edge_fp32.onnx` | 7.9 | 377 | 18.47 | OK |
| `dehaze_edge_int8.onnx` | 2.1 | 353 | 15.49 | **broken, do not use** (black blotches; no faster on CPU) |

## Known limitation (important)

**On real haze the model works much less well than on paired data.** The model learns dehazing from scenes where it has seen the same view both with and without haze: I-HAZE / O-HAZE, and our synthetic fog.

- **IDD-AW:** there is no clear ground truth. Its "fog" images are mostly light, warm haze, and on them the model changes very little. The mean pixel change is 0.006, and the dark-channel haze score drops by only 0.1% ([metrics_summary.csv](teacher/results/metrics_summary.csv)).
- **Unpaired training alone (runs 1–5):** the model either copied the input or cheated the losses, adding dots, colour casts and invented skylines.
- **This is a known problem in the field.** Most dehazing datasets and papers rely on paired or synthetic data and share the same gap to real haze.
- **Possible directions:**
  - calibrate the synthetic fog to look like real IDD-AW haze (lighter, warmer);
  - test-time adaptation;
  - collect a small set of real before/after road pairs.

## Repository layout

```
teacher/                 full attention-guided CycleGAN (11.9 M params)          -> teacher/README.md
  model/                 G_best.pt (epoch 39, phase "synthfog-v1"), best.json
  notebook/              Kaggle training notebook + diffs of each revision
  results/               test metrics, training log/curves, comparisons, synthetic fog examples, YOLO check
student/                 distilled edge model (2.0 M params)                     -> student/README.md
  model/                 ONNX fp16 (recommended) / fp32 / int8, model.safetensors, config, model card
  notebook/              Kaggle distillation + export notebook + diffs of each revision
  results/               teacher vs student, ONNX benchmark, distillation log, comparison image
dehaze_model.py          PyTorch definitions of both models
scripts/dehaze_image.py  run the student (ONNX) or the teacher on one image
scripts/dehaze_video.py  run the student on a video / frame folder: side-by-side video, fps, flicker
docs/video_eval.md       video evaluation: method, first results, nuScenes steps
```

## Quick start

```bash
pip install onnxruntime pillow numpy
python scripts/dehaze_image.py foggy.jpg dehazed.png                 # edge model (fp16 ONNX), CPU
pip install torch && python scripts/dehaze_image.py foggy.jpg dehazed.png --teacher   # full teacher
```

All models take RGB input. The ONNX files take values in [0, 1]. The PyTorch modules in `dehaze_model.py` work in [-1, 1], and H and W must be multiples of 4.

**Video** (a file or a folder of frames, e.g. nuScenes): `python scripts/dehaze_video.py foggy_drive.mp4 out.mp4` writes a side-by-side video plus speed and flicker numbers. See [docs/video_eval.md](docs/video_eval.md): on dense fog the model shimmers from frame to frame (flicker index 6.6), on light haze it changes nothing, and it runs at about 7.5 fps on a MacBook with CoreML.

## How it was built

### Data (Kaggle)
- `asmitchatterjee/idd-aw-raw`: IDD-AW, using the FOG condition. These are real hazy roads with no ground truth.
- `rathnams/i-hazeando-hazemerged`: I-HAZE + O-HAZE pairs, split into train/val/test.
- `mitanshuchakrawarty/new-idd-dataset` (`image_archive`): clear Indian road images. The dataset squashes them to 512×512; we stretch them back to 16:9.

### Teacher: attention-guided CycleGAN
- **Architecture:** ResNet generator (64 filters, 9 blocks) with 10 attention masks. The last mask passes the input through unchanged, so the model can leave clear regions alone.
- **Losses:**
  - PatchGAN discriminators;
  - cycle and identity losses;
  - supervised L1 on I/O-HAZE pairs;
  - guard losses against colour casts and isolated dark specks ("speck" loss).
- **Phases 1–2 (runs 1–5):** unpaired + I/O-HAZE training. Several unpaired losses were gamed:
  - the dark-channel loss was beaten by planting dark/magenta pixels;
  - the copy-input mask saturated, so nothing changed.

  Each fix is documented in the notebook config and in `docs/changes/`.
- **Phase 3 (synthetic road fog):**
  - **Depth:** each clear road gets a depth map from Depth-Anything-V2-Small.
  - **Fog model:** fog is added with the atmospheric scattering model `I = J·t + A·(1−t)`, `t = exp(−β·depth^γ)`, computed in linear light with β ∈ (0.6, 3.0).
  - **Fog colour:** `A` is measured on real IDD-AW fog.
  - **Augmentation:** blur and noise.
  - **Training:** the generator is trained with L1 on these pairs, starting from run 5's epoch-103 model, for 40 epochs × 300 steps.
  - **Held out:** 100 roads (40 val / 60 test).

### Edge student: distillation
- **Architecture:** `EdgeDehazeGenerator(32, 6, 4)`, with BatchNorm, zero padding and a nearest-upsample decoder. It uses only ops that ONNX/TensorRT/TFLite support.
- **Loss:** L1 + 0.1·VGG-perceptual to the teacher, plus L1 to the ground truth on I/O-HAZE and on synthetic road pairs.
- **Stage 1:** 30 000 steps.
- **Stage 2 (BatchNorm fix):** BatchNorm statistics are recalibrated on mixed batches and frozen, followed by 6 000 fine-tuning steps.
  - Before this fix the exported model had a red cast and matched the teacher at only 16 dB.
  - After it, the match is 40.8 dB.
- **Export:** ONNX fp32, fp16 and int8. The int8 file uses static QDQ, per-channel, calibrated on half IDD-AW and half synthetic-fog images.

## Next steps
- Fix int8 by keeping sensitive layers in fp32, or by quantisation-aware training.
- Train a `tiny` student (0.4 M params) for real-time CPU use; it is about 3 fps now.
- Close the gap to real haze (see the known limitation above).
- Upload the teacher and student to Hugging Face. The distillation notebook does this when `HF_USER` and the `HF_TOKEN` Kaggle secret are set.
