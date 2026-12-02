# Teacher: attention-guided CycleGAN (phase 3, epoch 39)

The full-size dehazing model: `DehazeTeacher(ngf=64, n_blocks=9, n_masks=10)` in [`../dehaze_model.py`](../dehaze_model.py).
It has 11.85 M parameters and runs at 207 GMACs and 47.9 ms per frame on a T4 at 360×640.

## Contents
| Path | What |
|---|---|
| `model/G_best.pt` | weights. A dict: `{"arch", "epoch": 39, "phase": "synthfog-v1", "G": state_dict}` |
| `model/best.json` | best epoch and its validation score |
| `notebook/dehazing_cyclegan_kaggle.ipynb` | the Kaggle training and evaluation notebook |
| `notebook/changes/` | diffs of each notebook revision (v5 → v7) |
| `results/metrics_summary.csv` | test metrics (below), and no-reference metrics on IDD-AW fog |
| `results/test_comparison.png` | hazy / dehazed / ground truth on the test split |
| `results/synthetic_fog_examples.png` | what the synthetic road fog looks like |
| `results/training_curves.png`, `results/training_log.csv` | per-epoch losses, val PSNR, guard metrics |
| `results/yolo_comparison.csv` | YOLOv8 detections on hazy vs dehazed IDD-AW images |

## Results (held-out test splits)
| Test set | n | PSNR hazy → dehazed | SSIM hazy → dehazed |
|---|---|---|---|
| I-HAZE | 5 | 16.58 → 18.43 | 0.777 → 0.862 |
| O-HAZE | 5 | 14.30 → 20.71 | 0.622 → 0.831 |
| **I-HAZE + O-HAZE** | 10 | → **19.57** | → **0.846** |
| Synthetic fog on held-out Indian roads | 60 | 8.53 → **23.36** | 0.464 → **0.754** |

On real IDD-AW fog (154 val images, no ground truth) the model changes very little: the mean pixel change is 0.006 and haze drops by 0.1%. IDD-AW's "fog" is mostly light haze, and the model only learned to remove haze from paired or synthetic data. See *Known limitation* in the [main README](../README.md).

## Training summary
- **Data:**
  - IDD-AW FOG (unpaired hazy);
  - I-HAZE/O-HAZE pairs;
  - clear Indian roads from `new-idd-dataset`, plus synthetic fog made with Depth-Anything-V2 depth and `I = J·t + A·(1−t)`.
- **Runs 1–5:** unpaired CycleGAN with the I/O-HAZE pairs.
- **Phase 3:** starts from run 5's epoch 103. It runs 40 epochs × 300 steps at lr 1e-4, with L1 on synthetic road pairs (λ = 10) and a weak GAN term (λ = 0.2). The best epoch is chosen on the average of the I/O-HAZE and synthetic-road val PSNR. Training took about 7 h on a T4.

## Use
```python
import torch, sys; sys.path.insert(0, "..")
from dehaze_model import DehazeTeacher
net = DehazeTeacher(); net.load_state_dict(torch.load("model/G_best.pt", map_location="cpu")["G"]); net.eval()
# input: (1, 3, H, W) RGB in [-1, 1], H and W multiples of 4  ->  net(x)[0] is the dehazed image in [-1, 1]
```
Or, from the repo root: `python scripts/dehaze_image.py foggy.jpg out.png --teacher`.
