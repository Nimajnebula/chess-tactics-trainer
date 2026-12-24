"""Draws the surfaces of the wood, marble and stone boards: img/boards/<board>-light.webp and -dark.webp.

    python3 tools/board-textures.py [board ...]     # needs numpy and Pillow

Everything is made here from noise, so there is no license to keep. One file holds the 32 squares
of one color, 4 across and 8 down, each its own piece of wood or stone, the way a real board is
inlaid. css/app.css gives every square of a board its own piece, so the edges between squares are
drawn by the browser and stay sharp at any size.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'img' / 'boards'
CELL = 200
N = CELL


def noise(rng, h, w, fy, fx):
    """Smooth noise from about -1 to 1, with fy by fx bumps in a piece of h by w pixels."""
    grid = rng.standard_normal((int(np.ceil(fy)) + 3, int(np.ceil(fx)) + 3)).astype(np.float32)
    sy, sx = grid.shape[0] - 3, grid.shape[1] - 3
    big = Image.fromarray(grid).resize((int(w * grid.shape[1] / max(fx, .01)) if fx >= 1 else w * grid.shape[1], int(h * grid.shape[0] / max(fy, .01)) if fy >= 1 else h * grid.shape[0]), Image.BICUBIC)
    a = np.asarray(big)
    y, x = (a.shape[0] - h) // 2, (a.shape[1] - w) // 2
    return a[y:y + h, x:x + w] * .6


def rgb(hexes):
    return np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in hexes], np.float32)


def ramp(t, colors):
    """Colors along t, from 0 (first) to 1 (last)."""
    c = rgb(colors)
    at = np.linspace(0, 1, len(c))
    t = np.clip(t, 0, 1)
    return np.stack([np.interp(t, at, c[:, i]) for i in range(3)], -1)


def wood(rng, colors, rings=5., figure=.5, fiber=.1, pores=.0, streaks=0.):
    """One square of wood, the grain running up the board: growth rings, fibers and pores."""
    y, x = np.mgrid[0:N, 0:N].astype(np.float32) / N
    drift = noise(rng, N, N, 1, 1) * .16 + noise(rng, N, N, 2, 4) * .035
    lean = rng.uniform(-.12, .12)
    u = (x + lean * y + drift + rng.uniform(0, 9)) * rings * rng.uniform(.75, 1.3)
    u = u + noise(rng, N, N, .6, 5) * .3  # rings are never evenly spaced
    saw = u % 1
    ring = np.where(saw < .82, (saw / .82) ** 2.4, 1 - (saw - .82) / .18)  # slow rise, quick fall
    t = .34 + (ring - .33) * figure
    t += noise(rng, N, N, 2, 70) * fiber + noise(rng, N, N, 5, 150) * fiber * .8
    t += noise(rng, N, N, 1, 2) * .07 + rng.uniform(-.08, .08)
    if streaks:  # the dark ribbons of rosewood
        s = noise(rng, N, N, .7, 7) + noise(rng, N, N, 1.5, 22) * .5
        t += np.clip(s - .35, 0, 1) * streaks
    out = ramp(t, colors)
    if pores:
        p = noise(rng, N, N, 16, 170)
        out *= 1 - np.clip(p - .75, 0, .5)[..., None] * pores
    return out


def stone(rng, colors, cleft=.12, speck=.06):
    """One square of honed slate: soft clouds, faint layers, a fine tooth."""
    t = .5 + rng.uniform(-.07, .07) + noise(rng, N, N, 2, 2) * .12 + noise(rng, N, N, 5, 4) * .07
    layer = noise(rng, N, N, 14, 3) + noise(rng, N, N, 34, 7) * .7
    t += layer * cleft + noise(rng, N, N, 100, 100) * speck + noise(rng, N, N, 45, 45) * speck * .7
    return ramp(t, colors)


def marble(rng, colors, vein, strength=.5):
    """One square of polished marble: clouds, and a few soft veins across it."""
    y, x = np.mgrid[0:N, 0:N].astype(np.float32) / N
    t = .5 + rng.uniform(-.08, .08) + noise(rng, N, N, 2, 2) * .2 + noise(rng, N, N, 6, 6) * .08 + noise(rng, N, N, 15, 15) * .035
    out = ramp(t, colors)
    a = rng.uniform(.5, 1.1)
    warp = noise(rng, N, N, 2, 2) * .28 + noise(rng, N, N, 6, 6) * .07 + noise(rng, N, N, 18, 18) * .016
    f = (x * np.sin(a) + y * np.cos(a) + warp) * 1.5 + rng.uniform(0, 5)
    d = np.abs((f % 1) - .5) * 2
    v = np.exp(-(d / .035) ** 2) * .75 + np.exp(-(d / .2) ** 2) * .3
    v *= np.clip(.55 + noise(rng, N, N, 3, 3) * .7, 0, 1) * strength
    return out * (1 - v[..., None]) + rgb([vein])[0] * v[..., None]


def stained(colors, **k):
    return lambda r: wood(r, colors, **{'rings': 5, 'figure': .42, 'fiber': .1, 'pores': .22, **k})


MAPLE = dict(rings=3.5, figure=.4, fiber=.08, pores=.1)
BOARDS = {
    'wood-walnut': (stained(['#f1dcb6', '#e6c897', '#d3ab75'], **MAPLE),
               stained(['#b28560', '#976846', '#6f462c'], rings=5.5, figure=.6, fiber=.14, pores=.5)),
    'wood-rosewood': (stained(['#f4e0c9', '#e9ceb0', '#d9b591'], **MAPLE),
                 stained(['#b46a50', '#98503c', '#5f2a21'], rings=5, figure=.45, fiber=.13, pores=.5, streaks=.55)),
    'wood-green': (stained(['#f2ecd6', '#e8dfc1', '#d6caa3'], **MAPLE),
              stained(['#7f9f7a', '#64875f', '#466544'])),
    'wood-blue': (stained(['#eef0ec', '#dfe5e6', '#c6d0d5'], **MAPLE),
             stained(['#7f9fba', '#6285a4', '#446481'])),
    'stone': (lambda r: stone(r, ['#d3d8e3', '#e2e6ee', '#eff1f6'], .08, .05),
              lambda r: stone(r, ['#75829f', '#8b98b4', '#a2aec7'], .12, .06)),
    'marble': (lambda r: marble(r, ['#dfdfe0', '#ebebeb', '#f6f6f5'], '#a9abb0', .62),
             lambda r: marble(r, ['#75777b', '#87898d', '#999b9f'], '#d2d4d8', .5)),
}


def draw(name):
    for side, paint in zip(('light', 'dark'), BOARDS[name]):
        rng = np.random.default_rng([ord(c) for c in name + side])
        sheet = np.vstack([np.hstack([paint(rng) for _ in range(4)]) for _ in range(8)])
        file = OUT / f'{name}-{side}.webp'
        Image.fromarray(np.clip(sheet, 0, 255).astype(np.uint8)).save(file, quality=72, method=6)
        mean = sheet.mean((0, 1)).round().astype(int)
        print(f'{file.name}: {file.stat().st_size // 1024} KB, average #{"".join(f"{v:02x}" for v in mean)}')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for board in sys.argv[1:] or BOARDS:
        draw(board)
