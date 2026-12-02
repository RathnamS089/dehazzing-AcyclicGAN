import torch
import torch.nn as nn


class ResnetBlock(nn.Module):
    def __init__(self, dim):
        super().__init__()
        self.block = nn.Sequential(
            nn.ReflectionPad2d(1), nn.Conv2d(dim, dim, 3), nn.InstanceNorm2d(dim), nn.ReLU(True),
            nn.ReflectionPad2d(1), nn.Conv2d(dim, dim, 3), nn.InstanceNorm2d(dim))

    def forward(self, x):
        return x + self.block(x)


def _decoder(ngf, out_ch):
    return [nn.ConvTranspose2d(ngf * 4, ngf * 2, 3, 2, 1, output_padding=1), nn.InstanceNorm2d(ngf * 2), nn.ReLU(True),
            nn.ConvTranspose2d(ngf * 2, ngf, 3, 2, 1, output_padding=1), nn.InstanceNorm2d(ngf), nn.ReLU(True),
            nn.ReflectionPad2d(3), nn.Conv2d(ngf, out_ch, 7)]


class DehazeTeacher(nn.Module):
    # Attention-guided CycleGAN generator (hazy -> clear). Input/output in [-1, 1]; H, W multiples of 4.

    def __init__(self, ngf=64, n_blocks=9, n_masks=10):
        super().__init__()
        self.n_masks = n_masks
        enc = [nn.ReflectionPad2d(3), nn.Conv2d(3, ngf, 7), nn.InstanceNorm2d(ngf), nn.ReLU(True),
               nn.Conv2d(ngf, ngf * 2, 3, 2, 1), nn.InstanceNorm2d(ngf * 2), nn.ReLU(True),
               nn.Conv2d(ngf * 2, ngf * 4, 3, 2, 1), nn.InstanceNorm2d(ngf * 4), nn.ReLU(True)]
        enc += [ResnetBlock(ngf * 4) for _ in range(n_blocks)]
        self.encoder = nn.Sequential(*enc)
        self.content = nn.Sequential(*_decoder(ngf, 3 * (n_masks - 1)), nn.Tanh())
        self.attention = nn.Sequential(*_decoder(ngf, n_masks))

    def forward(self, x):
        b, _, h, w = x.shape
        f = self.encoder(x)
        content = self.content(f).view(b, self.n_masks - 1, 3, h, w)
        content = torch.cat([content, x.unsqueeze(1)], dim=1)
        attn = torch.softmax(self.attention(f).float(), dim=1).to(content.dtype).unsqueeze(2)
        return (content * attn).sum(dim=1), content, attn


def conv_bn_relu(cin, cout, k=3, s=1):
    return [nn.Conv2d(cin, cout, k, s, k // 2, bias=False), nn.BatchNorm2d(cout), nn.ReLU(inplace=True)]


class EdgeBlock(nn.Module):
    def __init__(self, dim):
        super().__init__()
        self.block = nn.Sequential(*conv_bn_relu(dim, dim),
                                   nn.Conv2d(dim, dim, 3, 1, 1, bias=False), nn.BatchNorm2d(dim))

    def forward(self, x):
        return torch.relu(x + self.block(x))


class EdgeDehazeGenerator(nn.Module):
    # Edge student. Input/output in [-1, 1]; H, W multiples of 4.

    def __init__(self, ngf=32, n_blocks=6, n_masks=4):
        super().__init__()
        self.n_masks = n_masks
        self.encoder = nn.Sequential(*conv_bn_relu(3, ngf, 5), *conv_bn_relu(ngf, ngf * 2, 3, 2),
                                     *conv_bn_relu(ngf * 2, ngf * 4, 3, 2),
                                     *[EdgeBlock(ngf * 4) for _ in range(n_blocks)])
        self.decoder = nn.Sequential(nn.Upsample(scale_factor=2, mode="nearest"), *conv_bn_relu(ngf * 4, ngf * 2),
                                     nn.Upsample(scale_factor=2, mode="nearest"), *conv_bn_relu(ngf * 2, ngf))
        self.content = nn.Conv2d(ngf, 3 * (n_masks - 1), 3, 1, 1)
        self.attention = nn.Conv2d(ngf, n_masks, 3, 1, 1)

    def forward(self, x):
        f = self.decoder(self.encoder(x))
        content = torch.tanh(self.content(f))
        attn = torch.softmax(self.attention(f), dim=1)
        out = attn[:, -1:] * x                       # last slot keeps the input
        for i in range(self.n_masks - 1):
            out = out + attn[:, i:i + 1] * content[:, 3 * i:3 * i + 3]
        return out, content, attn


class EdgeExportWrapper(nn.Module):
    # What gets exported: RGB float input in [0, 1] (N,3,H,W) -> dehazed RGB in [0, 1].

    def __init__(self, net):
        super().__init__()
        self.net = net

    def forward(self, x):
        return (self.net(x * 2 - 1)[0] * 0.5 + 0.5).clamp(0, 1)
