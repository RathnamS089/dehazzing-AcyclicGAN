# Video evaluation (professor's suggestion: "did you try on videos, like nuScenes?")

The edge model processes each frame **independently**. On video, two things matter that single-image PSNR does not show:
1. **Speed:** can it keep up with the camera? nuScenes cameras run at 12 fps; dashcams at 25–30 fps.
2. **Temporal consistency:** does the output shimmer or flicker where the input is steady?

## Tool
[`scripts/dehaze_video.py`](../scripts/dehaze_video.py) takes a video file or a folder of frames and writes a side-by-side video (input | dehazed, with the speed shown on each frame). It also writes a JSON summary:

| Field | Meaning |
|---|---|
| `model_ms_mean`, `model_fps` | model time per frame (first frame excluded) |
| `end_to_end_fps` | including reading, resizing and writing the video |
| `real_time` | `model_fps` ≥ the video's fps |
| `mean_change_0_255` | how much the model changes a frame on average (0 = passes the input through) |
| `warp_err_in` / `warp_err_out` | **warping error** (Lai et al., ECCV 2018): optical flow is computed on the input, frame t−1 is warped onto frame t, and the leftover difference is measured, for the input and for the output |
| `flicker_index` | warping error divided by frame contrast, output ÷ input. Dividing by contrast removes the part that only comes from the output having more contrast. **~1.0 = as steady as the input**, >1.5 = visible shimmer |
| `brightness_jitter_0_255` | frame-to-frame jumps in overall brightness that are not in the input |

```bash
pip install onnxruntime opencv-python numpy        # ffmpeg (optional) re-encodes the output to H.264
python scripts/dehaze_video.py foggy_drive.mp4 out.mp4
python scripts/dehaze_video.py foggy_drive.mp4 out.mp4 --onnx student/model/dehaze_edge_fp32.onnx --provider coreml   # Apple Silicon, 2x faster
python scripts/dehaze_video.py /data/nuscenes/sweeps/CAM_FRONT out.mp4 --fps 12 --max-frames 400                     # folder of frames
```

## First results (MacBook, 640×360)
These clips are **not real driving video**. Each is a slow zoom and pan over one frame, 72 frames at 12 fps, so the numbers check the pipeline and show the behaviour, but real footage is still needed.

| Clip | Model / provider | ms / frame | fps | Mean change | Warp err in → out | Flicker index |
|---|---|---|---|---|---|---|
| Dense fog (rickshaw road) | fp16, CPU | 288 | 3.5 | 103.6 | – | – |
| Dense fog | fp32, **CoreML** | 134 | **7.5** | 103.5 | 0.79 → 5.57 | **6.6** |
| Light haze (IDD-AW) | fp32, CoreML | 123 | 8.1 | **0.16** | 1.66 → 1.66 | 1.0 |

What this shows:
- **Light haze:** the model leaves the frames essentially unchanged (0.16 out of 255). Temporally that is perfectly stable, but it does no dehazing. This is the same limitation as on IDD-AW single images.
- **Dense fog:** the model removes the fog, but it invents fine texture in low-information areas (trees, sky), and that texture **changes every frame**. Below, the first two columns are consecutive frames and the third is their difference ×4, input on top and output underneath. The input barely changes, while the output's trees shimmer.

  ![consecutive frames and their difference](../student/results/video/flicker_check.jpg)
- **Speed:** about 3.5 fps on a laptop CPU, and about 7.5 fps with CoreML (fp32; the fp16 file gets no CoreML speed-up). That is below nuScenes' 12 fps, so real time needs a GPU (11 ms on a T4, ~90 fps) or the smaller `tiny` student.

## Running on nuScenes
nuScenes needs a free account and acceptance of its terms at nuscenes.org. Download **v1.0-mini** (10 scenes, ~4 GB) from the Downloads page and extract it.

- **Frames:** `samples/CAM_FRONT/` holds keyframes (2 Hz). `sweeps/CAM_FRONT/` holds the full 12 Hz camera stream. Filenames start with the scene's log name and a timestamp, so sorting them puts each log in time order.
- **Content:** nuScenes (Boston and Singapore) has **rain and night scenes but essentially no fog**. On it we can test:
  1. whether the model leaves clear, rainy and night frames alone (mean change ≈ 0, flicker index ≈ 1);
  2. real speed and flicker on real motion.

  It cannot test dehazing quality.
- **Example:**
  ```bash
  python scripts/dehaze_video.py v1.0-mini/sweeps/CAM_FRONT out_nuscenes.mp4 --fps 12 --max-frames 600
  ```

## Datasets that also test real haze
- **REVIDE** (Zhang et al., CVPR 2021): **real** hazy / clear **video pairs** (indoor, captured with a robot arm). It gives PSNR/SSIM on real haze *and* temporal consistency, which addresses both points from the review.
- **ACDC** (Sakaridis et al., ICCV 2021): driving images in fog, night, rain and snow, each with a reference image of the same place in normal conditions (GPS-matched, not pixel-aligned).
- **Foggy Driving / Foggy Zurich:** real foggy road images (no clear pairs).

## Next steps
1. Run on real footage: a nuScenes mini scene and one real foggy road video.
2. Fix the shimmer if it shows on real video. Options, cheapest first:
   - **Temporal smoothing of the attention / airlight**, not of the image: no ghosting, no retraining.
   - **Temporal consistency loss during distillation:** warp the student's output for frame t−1 onto frame t using synthetic motion (shifted crops), then penalise the difference.
   - **Fewer invented details:** a stronger L1-to-teacher weight in low-texture regions, or a 2-frame input.
3. Speed: the `tiny` student (0.4 M params) for ≥12 fps on CPU.
