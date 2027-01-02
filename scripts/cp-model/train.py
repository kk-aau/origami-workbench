"""Train a small fully convolutional pixel detector from procedural line art."""
import argparse
import math
import time
from pathlib import Path

import torch
from torch import nn
from torch.nn import functional as F

RUN = Path(".runtime/wio-integrate-0101/training")
SEED = 471223


def network():
    # Interleave four subpixels at the output. All tile origins are even.
    layers = []
    for i, (cin, cout) in enumerate([(3, 24)] + [(24, 24)] * 9):
        rate = (1, 1, 1, 1, 2, 3, 4, 3, 1, 1)[i]
        layers.extend([nn.Conv2d(cin, cout, 4 if not i else 3, 1 if i else 2,
                                 rate, dilation=rate, bias=False), nn.BatchNorm2d(cout), nn.ReLU()])
    layers.extend([nn.Conv2d(24, 20, 1), nn.PixelShuffle(2)])
    return nn.Sequential(*layers)


def cross(x, y):
    return x[..., 0] * y[..., 1] - x[..., 1] * y[..., 0]


@torch.no_grad()
def draw(batch, device, refine=False, side=64, k=6):
    """Rasterize closed segments. Pixel centers have integer coordinates."""
    def rand(*dims):
        return torch.rand(batch, *dims, device=device)

    idx = torch.arange(k, device=device)[None]
    # A shared pivot covers T, X, Y and fan junctions. Independent strokes
    # also create accidental crossings, which are labeled by intersection.
    pivot = (side - 1) * .5 + (rand(1, 2) - .5) * side * .38
    active = idx < (rand(1).square() * k + 1).floor()
    shared = idx < (rand(1) * 4 + 1).floor()
    origin = torch.where(shared[..., None], pivot, rand(k, 2) * side)
    angle = rand(k) * math.tau
    rotation = torch.where(rand(1) < .5, 0, rand(1) * math.pi)
    aligned = torch.round(angle * (8 / math.pi)) * (math.pi / 8)
    # Favor common angles and collinear rays at junctions.
    grid = rotation + idx * torch.where(rand(1) < .45, math.pi / 4, math.pi / 2)
    angle = torch.where(rand(1) < .45, grid, torch.where(rand(1) < .3, aligned, angle))
    # Additional acute crossings, both continuous and ending at a branch.
    acute = rand(1) < .2
    shared |= acute & (idx < 2)
    active |= acute & (idx < 2)
    origin = torch.where(shared[..., None], pivot, origin)
    angle[:, 1:2] = torch.where(acute, angle[:, :1] + .105 + .35 * rand(1).square(), angle[:, 1:2])
    # Random half-plane with several incoming creases. The projected
    # paper edge is a full carrier shared by these incoming rays.
    edge = (rand(1) < .25) & ~acute
    count = (1. + rand(1)*4).floor()
    fan = edge & (idx <= count)
    active = torch.where(edge, fan, active)
    origin = torch.where(fan[..., None], pivot, origin)
    theta = torch.where(rand(1) < .55, torch.round(rotation * 2 / math.pi) * math.pi / 2, rotation)
    ray = theta + idx * (math.pi / (count + 1))
    jitter = torch.where((idx == 0) | (rand(1) < .55), 0., (rand(k) - .5) * .46)
    angle = torch.where(fan, ray + jitter, angle)
    if refine:
        # Include families of nearby lines at random spacings in stage two.
        lattice = rand(1) < .105
        spacing = 5.5 + rand(1)*10.
        regular = rotation + (idx // 3) * (math.pi * .5 + (rand(1) - .5) * .65)
        normal = torch.stack((-regular.sin(), regular.cos()), dim=-1)
        layout = pivot + normal * (spacing * ((idx % 3) - 1))[..., None]
        origin = torch.where(lattice[..., None], layout, origin)
        angle = torch.where(lattice, regular, angle)
        active |= lattice
    direction = torch.stack((angle.cos(), angle.sin()), dim=-1)
    starts = torch.where(rand(k) < .57, 0., -side * 2.)
    starts[:, 0] = torch.where(rand() < .55, -side * 2., 0.)
    starts[:, :2] = torch.where(acute & (rand(1) < .85), -side * 2., starts[:, :2])
    starts = torch.where(fan, torch.where(idx == 0, -side*2., 0.), starts)
    ends = torch.where(rand(k) < .23, rand(k) * 16 + 7, side * 2.)
    ends = torch.where(fan | acute, side * 2., ends)
    if refine:
        reach = spacing + 4. + rand(1)*12.
        starts = torch.where(lattice, -reach, starts)
        ends = torch.where(lattice, reach, ends)
    a = origin + direction * starts[..., None]
    b = origin + direction * ends[..., None]
    # First stroke occasionally represents the black edge of a sheet.
    boundary = ((rand(1) < .12) | edge) & (idx == 0)
    palette = torch.tensor([[.94, .02, .04], [.05, .12, .98], [.06, .06, .06],
                            [.10, .82, .87], [.74, .74, .74]], device=device)
    pick = rand(k)
    color = (pick > .34).long() + (pick > .68) + (pick > .86) + (pick > .93)
    color = torch.where(fan | acute, (pick * 2.25).long(), color)
    color = torch.where(boundary, 2, color)
    if refine:
        color = torch.where(lattice, (pick*2.4).long(), color)
    aux = color >= 3
    physical = active & ~aux
    ink = palette[color] + (rand(k, 3) - .5) * .13
    ink = (ink + (rand(k, 1) - .4) * .23).clamp(0., 1.)
    w = .7 + 3.9 * rand(1).square() + .45 * rand(k)
    bold = rand(1) < .21
    w = torch.where(bold, 4. + rand(1) * 6.5 + rand(k) * .5, w)
    w = torch.where(boundary, 1. + rand(k) * 7.5, w)
    if refine:
        w = torch.where(fan & ~boundary, .8 + rand(1) * 5., w)
    w = torch.where(aux, .55 + 1.5 * rand(k), w)
    if refine:
        w = torch.where(lattice, torch.minimum(w, spacing * .45), w)
    axis = torch.arange(side, device=device, dtype=torch.float32)
    y, x = torch.meshgrid(axis, axis, indexing="ij")
    xy = torch.stack((x, y), dim=-1).reshape(1, 1, -1, 2)
    rel = xy - origin[:, :, None]
    along = (rel * direction[:, :, None]).sum(-1)
    normal = cross(rel, direction[:, :, None])
    outside = torch.maximum(starts[..., None] - along, along - ends[..., None]).relu()
    distance = (normal.square() + outside.square()).sqrt()
    # A few straight butt caps alongside the dominant rounded caps.
    cap = (rand(k, 1) < .15) & (outside > 0.)
    distance = torch.where(cap, torch.maximum(normal.abs(), outside + .5*w[..., None]), distance)
    distance.masked_fill_(~active[..., None], 1e3)
    # Vary the antialiasing ramp, exposure, local paper tint and scanner noise.
    ramp = .68 + 1.95 * rand(1, 1).square()
    alpha = (.5 + (.5 * w[..., None] - distance) / ramp).clamp(0., 1.)
    dash = (rand(k, 1) < .14) & ~boundary[..., None] & ~acute[..., None]
    if refine:
        dash &= ~lattice[..., None]
    period = 7. + 13. * rand(k, 1)
    phase = (along + rand(k, 1) * period).remainder(period)
    blank = (period * (.15 + .22 * rand(k, 1))).clamp_max(5.)
    alpha *= torch.where(dash, (phase - blank + .5).clamp(0., 1.), 1.)
    # Alpha composite back to front, including overlaps.
    behind = (1. - alpha).cumprod(1)
    layers = alpha * F.pad(behind[:, :-1], (0, 0, 1, 0), value=1.)
    paper = 1. - rand(1, 1).pow(4) * .18 - rand(3, 1) * .035
    image = ink.transpose(1, 2) @ layers + paper * behind[:, -1:]
    image += torch.randn_like(image) * (.055 * rand(1, 1).pow(4))
    image = image.clamp(0., 1.).reshape(batch, 3, side, side)

    # Label crease support on the whole stroke, including short dash gaps.
    support = (1.65 - distance).clamp(0., 1.)
    lines = torch.stack([(support * mask[..., None]).amax(1)
                         for mask in (physical, aux)], 1)
    i, j = torch.triu_indices(k, k, 1, device=device)
    delta = origin[:, j] - origin[:, i]
    det = cross(direction[:, i], direction[:, j])
    t = cross(delta, direction[:, j]) / det
    u = cross(delta, direction[:, i]) / det
    valid = ((det.abs() > .10) & physical[:, i] & physical[:, j]
             & (t >= starts[:, i] - .001) & (t <= ends[:, i] + .001)
             & (u >= starts[:, j] - .001) & (u <= ends[:, j] + .001))
    intersects = origin[:, i] + t[..., None] * direction[:, i]
    points = torch.cat((a, b, intersects), 1)
    points.masked_fill_(~torch.cat((physical, physical, valid), 1)[..., None], -1000.)
    d2 = ((points[:, :, None] - xy).square()).sum(-1)
    nearest, which = d2.min(1)
    offsets = (points.gather(1, which[..., None].expand(-1, -1, 2)) - xy[:, 0]) / 3
    heat = (-nearest / (2 * .95 ** 2)).exp()
    target = torch.cat((heat[:, None], offsets.transpose(1, 2), lines), 1)
    return image, target.reshape(batch, 5, side, side)


def objective(predicted, truth, refine=False):
    # Ignore borders where training crops have less context than inference.
    margin = 12 if refine else 16
    p = predicted[:, :, margin:-margin, margin:-margin].float()
    y = truth[:, :, margin:-margin, margin:-margin]
    weight = y[:, :1]
    center = F.binary_cross_entropy_with_logits(p[:, :1], weight, reduction="none")
    off = F.smooth_l1_loss(p[:, 1:3], y[:, 1:3], reduction="none", beta=.13)
    line = F.binary_cross_entropy_with_logits(p[:, 3:], y[:, 3:], reduction="none")
    return (center * (1 + 4 * weight)).mean() + 8 * (off * weight).mean() + .25 * line.mean()


def train(args, refine=False):
    RUN.mkdir(parents=True, exist_ok=True)
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(torch.__version__, torch.cuda.get_device_name() if device == "cuda" else device)
    torch.manual_seed(SEED + int(refine))
    model = network().to(device=device, memory_format=torch.channels_last)
    if refine:
        checkpoint = RUN / f"step-{args.steps}.pt"
        model.load_state_dict(torch.load(checkpoint, map_location=device, weights_only=True))
    rate = .00038 if refine else .003
    steps = args.refinement_steps if refine else args.steps
    opt = torch.optim.AdamW(model.parameters(), lr=rate, fused=device == "cuda")
    lr = torch.optim.lr_scheduler.OneCycleLR(opt, rate, steps, pct_start=.08)
    since = time.monotonic()
    for step in range(1, steps + 1):
        x, y = draw(args.batch, device, refine)
        opt.zero_grad(set_to_none=True)
        with torch.autocast(device, dtype=torch.bfloat16, enabled=device == "cuda"):
            loss = objective(model(x.contiguous(memory_format=torch.channels_last)), y, refine)
        loss.backward()
        opt.step()
        lr.step()
        if step in (1, 20, 100, steps) or step % 250 == 0:
            print(step, round(loss.item(), 6), round(time.monotonic() - since, 2),
                  torch.cuda.max_memory_allocated() // 2**20, "MiB", flush=True)
            if step >= 250 or step == steps:
                index = step + (args.steps if refine else 0)
                torch.save(model.state_dict(), RUN / f"step-{index}.pt")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--steps", type=int, default=16000)
    parser.add_argument("--batch", type=int, default=48)
    parser.add_argument("--refinement-steps", type=int, default=5000)
    parser.add_argument("--resume-refinement", action="store_true")
    args = parser.parse_args()
    if not args.resume_refinement:
        train(args)
    train(args, refine=True)
