#!/usr/bin/env python3
"""Genera il modello 3D dell'El Clasico (GLB) per la homepage del Corner Pub.

Ogni ingrediente è una superficie definita da una funzione matematica: la stessa
funzione produce la mesh leggera (solo forme grandi) e le texture ad alta
risoluzione (colore, normali, ruvidità) con tutto il dettaglio fine.

Uso: python3 build_model.py <cartella_output>     (poi: npm run model)
"""
import io, json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter
from scipy.spatial import cKDTree

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "build")
OUT.mkdir(parents=True, exist_ok=True)
TAU = 2 * np.pi


# ---------- rumore ----------
class Noise:
    def __init__(self, seed, n=32):
        self.g = np.random.default_rng(seed).uniform(-1, 1, (n, n, n))

    def __call__(self, p, f=1.0, off=0.0):
        c = (np.moveaxis(p, -1, 0) * f + off + 100.0)
        return 1.6 * map_coordinates(self.g, c, order=3, mode="grid-wrap")

    def fbm(self, p, f=1.0, octaves=4, gain=0.5):
        out, a = 0, 1.0
        for i in range(octaves):
            out = out + a * self(p, f * 2 ** i, 7.3 * i)
            a *= gain
        return out


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t)[..., None]
    return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0


def xyz(r, y, th):
    return np.stack([r * np.cos(th), y * np.ones_like(th), r * np.sin(th)], -1)


def grains(p, density, seed, box, warp=None):
    """Granuli tondeggianti (macinato, pepe): 0 nei solchi, 1 in cima al granulo."""
    lo, hi = np.array(box[0]), np.array(box[1])
    n = int(np.prod(hi - lo) * density)
    pts = np.random.default_rng(seed).uniform(lo, hi, (n, 3))
    q = p if warp is None else p + warp
    d, i = cKDTree(pts).query(q.reshape(-1, 3), k=2, workers=-1)
    return (d[:, 0].reshape(p.shape[:-1]), (d[:, 1] - d[:, 0]).reshape(p.shape[:-1]),
            i[:, 0].reshape(p.shape[:-1]))


def profile(points, n=400):
    """Curva (r, y) ricampionata a passo costante: s in [0, 1]."""
    pts = np.array(points, float)
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
    d /= d[-1]
    return lambda s: (np.interp(s, d, pts[:, 0]), np.interp(s, d, pts[:, 1]))


# ---------- superfici: f(s, th, fine) -> (posizione, colore, ruvidità) ----------
N = Noise(11)
N2 = Noise(29)


def dome(R, H, tuck, e=2.35):
    a = np.linspace(0, np.pi / 2, 160)
    pts = [(R * np.sin(t) ** (2 / e), tuck[1] + (H - tuck[1]) * np.cos(t) ** (2 / e)) for t in a]
    b = np.linspace(0, 1, 30)[1:]
    pts += [(R - (R - tuck[0]) * t ** 2.2, tuck[1] * (1 - t)) for t in b]
    return profile(pts)


CROWN = dome(1.02, 0.77, (0.95, 0.14), 2.2)
HEEL = dome(1.0, 0.42, (0.965, 0.12), 3.2)


def rim(th, seed, amp=0.012):
    c = np.stack([np.cos(th), np.sin(th), np.full_like(th, seed * 3.1)], -1)
    return 1 + amp * N(c, 1.4) + amp * 0.35 * N(c, 4.0)


def bun_shell(prof, flip, seed):
    def f(s, th, fine):
        r, y = prof(np.clip(s, 0, 1))
        H = prof(0.0)[1]
        k = rim(th, seed)
        # il bordo torna regolare verso il centro
        p = xyz(r * (1 + (k - 1) * smooth(0.1, 0.8, s)), y, th)
        p[..., 1] += 0.010 * N(p, 1.5, seed) * smooth(1.0, 0.6, s)
        c = np.array([0, 0.1, 0])
        d = p - c
        d /= np.linalg.norm(d, axis=-1, keepdims=True) + 1e-9
        q = p * [1, 0.45, 1]  # grinze allungate in verticale, come la crosta di una brioche
        side = smooth(0.42, 0.8, s)
        if fine:
            wr = np.abs(N2.fbm(q, 9, 3)) * side
            dim = grains(p, 260, 5 + seed, ((-1.2, -0.1, -1.2), (1.2, 0.9, 1.2)))[0]
            h = (0.0021 * N2.fbm(q, 13, 4) + 0.0004 * N(p, 60) - 0.0016 * (1 - smooth(0, 0.5, wr)) * side
                 - 0.0022 * (1 - smooth(0.008, 0.03, dim)))
            p = p + d * h[..., None]
        t = s if not flip else s
        blot = N.fbm(p, 2.2, 4) * 0.5
        fine_blot = N2.fbm(p, 12, 3) * 0.5
        bake = np.clip(1.0 - 0.42 * smooth(0.3, 0.8, t + 0.05 * blot) - 0.55 * smooth(0.78, 1.0, t + 0.04 * blot) + 0.13 * blot, 0, 1)
        if flip:
            bake = np.clip(0.60 + 0.3 * smooth(0.55, 0.2, t) - 0.42 * smooth(0.72, 1.0, t) + 0.16 * blot, 0, 1)
        col = mix(rgb("#edc889"), rgb("#d99a4b"), smooth(0.0, 0.4, bake))
        col = mix(col, rgb("#bd6f26"), smooth(0.32, 0.72, bake))
        col = mix(col, rgb("#93481a"), smooth(0.72, 1.1, bake + 0.12 * fine_blot))
        freckle = 1 - smooth(0.004, 0.022, grains(p, 700, 9 + seed, ((-1.2, -0.1, -1.2), (1.2, 0.9, 1.2)))[0])
        col = mix(col, rgb("#8a4316"), 0.35 * freckle)
        col = col * (1 + 0.11 * fine_blot + 0.03 * N(p, 60))[..., None]
        rough = 0.44 + 0.22 * smooth(0.55, 1.0, t) + 0.13 * fine_blot
        if flip:
            p = p * [1, -1, 1] + [0, H, 0]
            rough = rough + 0.12
        return p, col, rough
    return f


def bun_cut(prof, flip, seed):
    """Faccia tagliata e tostata."""
    H = prof(0.0)[1]

    def f(s, th, fine):
        r1 = prof(1.0)[0]
        k = rim(th, seed)
        r = r1 * s
        p = xyz(r * (1 + (k - 1) * smooth(0.1, 0.8, s)), np.zeros_like(s) + 0.012 * smooth(1, 0.9, s), th)
        if fine:
            d, e, _ = grains(p, 2600, 40 + seed, ((-1.1, -0.06, -1.1), (1.1, 0.06, 1.1)))
            p[..., 1] -= 0.02 * (1 - smooth(0.0, 0.05, e)) * -1 + 0.012 * N2.fbm(p, 16, 3)
        toast = np.clip(0.36 + 0.5 * N.fbm(p, 3.0, 4) + 0.25 * N2.fbm(p, 18, 2), 0, 1)
        col = mix(rgb("#f0d9a8"), rgb("#c98a42"), smooth(0.35, 0.95, toast))
        col = mix(col, rgb("#8f5423"), smooth(0.85, 1.15, toast + 0.25 * smooth(0.8, 1, s)))
        p = p * ([1, -1, 1] if not flip else [1, 1, 1]) + [0, H if flip else 0, 0]
        return p, col, np.full(s.shape, 0.86)
    return f


PATTY_R, PATTY_H = 1.03, 0.40


def patty_edge(th):
    c = np.stack([np.cos(th), np.sin(th), np.full_like(th, 0.37)], -1)
    return 1 + 0.03 * N(c, 1.6) + 0.022 * N2(c, 4.5) + 0.012 * N(c, 11.0)


def patty_side(sign):
    def f(s, th, fine):
        s1 = np.clip(s, 0, 1)
        k = patty_edge(th)
        # sezione: piatta al centro, fianco tondo
        a = np.clip((s1 - 0.66) / 0.34, 0, 1)
        r = PATTY_R * k * np.where(s1 < 0.66, s1 / 0.66 * 0.84, 0.84 + 0.16 * np.sin(a * np.pi / 2) ** 0.9)
        y = 0.5 * PATTY_H * np.where(s1 < 0.66, 1, np.cos(a * np.pi / 2) ** 0.8)
        p = xyz(r, sign * y, th)
        d = xyz(np.cos(np.pi / 2 * (1 - a)), sign * np.sin(np.pi / 2 * (1 - a)), th)
        lump = 0.030 * N.fbm(p, 4.2, 2) * (0.45 + 0.55 * a)
        p = p + d * lump[..., None]
        w = 0.03 * np.stack([N2(p, 9, i * 5.0) for i in range(3)], -1)
        box = ((-1.3, -0.35, -1.3), (1.3, 0.35, 1.3))
        d1, e1, i1 = grains(p, 1500, 77, box, w)
        big = 1 - smooth(0.0, 0.085, d1)
        gap = smooth(0.0, 0.035, e1)
        p = p + d * (0.026 * (big - 0.4) * (0.5 + 0.5 * a))[..., None] * (1.0 if fine else 0.8)
        d2, e2, _ = grains(p, 16000, 78, box, w * 0.6)
        fb = N2.fbm(p, 17, 4, 0.6)
        if fine:
            p = p + d * (0.014 * (gap - 1) + 0.007 * (1 - smooth(0, 0.035, d2)) + 0.0045 * fb)[..., None]
        tone = np.random.default_rng(3).uniform(-1, 1, 200000)[i1 % 200000]
        crust = np.clip(0.52 + 0.30 * N.fbm(p, 3.4, 3) + 0.17 * tone + 0.16 * fb, 0, 1)
        col = mix(rgb("#c98f6b"), rgb("#a0684a"), smooth(0.05, 0.45, crust))
        col = mix(col, rgb("#74432d"), smooth(0.4, 0.8, crust))
        col = mix(col, rgb("#3a1d12"), smooth(0.8, 1.1, crust))
        col = mix(col, rgb("#371a10"), 0.7 * (1 - gap))
        juicy = smooth(0.1, 0.8, N.fbm(p, 6.0, 2) + 0.2)
        rough = 0.62 - 0.30 * juicy * gap + 0.12 * fb
        return p + [0, PATTY_H / 2, 0], col, rough
    return f


def drape(p2, r0, bend, thick, sign, th, ground=0.0):
    """Appoggia un foglio su un disco di raggio r0: la parte in eccesso scende sul bordo."""
    over = np.maximum(p2 - r0, 0)
    ang = np.minimum(over / bend, 1.42)
    rest = np.maximum(over - bend * 1.42, 0)
    r = np.minimum(p2, r0) + bend * np.sin(ang) + rest * np.cos(1.42)
    y = -(bend * (1 - np.cos(ang)) + rest * np.sin(1.42))
    nr, ny = np.sin(ang), np.cos(ang)
    return r, y, nr, ny


def sheet(seed, shape, r0, thick, color, melted=True, bump=0.006):
    """Foglio morbido (cheddar, maionese): sotto e sopra condividono il bordo."""
    def side(sign):
        def f(s, th, fine):
            s1 = np.clip(s, 0, 1)
            L = shape(th)
            c = np.stack([np.cos(th), np.sin(th), np.full_like(th, seed * 1.7)], -1)
            hug = r0 * (1 + 0.025 * N(c, 2.3) + 0.012 * N2(c, 6.0))
            d = L * s1
            if melted:
                r, y, nr, ny = drape(d, hug, 0.085, thick, sign, th)
            else:
                r, y, nr, ny = d, np.zeros_like(d), np.zeros_like(d), np.ones_like(d)
            # bordo arrotondato, con la goccia più spessa in fondo alle colature
            e = np.sqrt(np.clip(1 - np.clip((d - (L - 0.045)) / 0.045, 0, 1) ** 2, 0, 1))
            bead = 1 + 0.75 * smooth(0.12, 0.4, L - hug) * smooth(L - 0.22, L - 0.05, d) if melted else 1.0
            t = 0.5 * thick * e * bead * sign
            p = xyz(r + nr * t, y + ny * t, th)
            nrm = xyz(nr, ny, th) * sign
            wob = 0.012 * N.fbm(p + seed, 3.2, 2) * (1 if melted else 0.3)
            p = p + [0, 1, 0] * wob[..., None] * np.clip(ny, 0, 1)[..., None]
            if fine:
                p = p + nrm * (bump * 0.35 * N2.fbm(p + seed, 9, 3))[..., None]
            col, rough, extra = color(p, s1, th, fine)
            if fine and extra is not None:
                p = p + nrm * extra[..., None]
            return p + [0, thick / 2, 0], col, rough
        return f
    return side


def square(a, n, seed, drip, rot=0.0):
    """Fetta quadrata con gli angoli sciolti."""
    rng = np.random.default_rng(seed)
    lobes = [(rng.uniform(0, TAU), rng.uniform(0.13, 0.30), rng.uniform(0.45, 1) * drip) for _ in range(6)]

    def f(th):
        t = th + rot
        L = a / (np.abs(np.cos(t)) ** n + np.abs(np.sin(t)) ** n) ** (1 / n)
        for c, w, h in lobes:
            dd = np.angle(np.exp(1j * (th - c)))
            L = L + h * np.exp(-np.abs(dd / w) ** 5)
        c = np.stack([np.cos(th), np.sin(th), np.full_like(th, seed)], -1)
        return L + 0.03 * N(c, 2.5)
    return f


def blob(a, seed, drip, count=6):
    rng = np.random.default_rng(seed)
    lobes = [((i + rng.uniform(-0.3, 0.3)) * TAU / count, rng.uniform(0.11, 0.27), rng.uniform(0.3, 1) * drip)
             for i in range(count)]

    def f(th):
        c = np.stack([np.cos(th), np.sin(th), np.full_like(th, seed)], -1)
        L = a * (1 + 0.06 * N(c, 1.5) + 0.03 * N(c, 4))
        for c0, w, h in lobes:
            dd = np.angle(np.exp(1j * (th - c0)))
            L = L + h * np.exp(-np.abs(dd / w) ** 5)
        return L
    return f


def cheddar(p, s, th, fine):
    v = N.fbm(p, 2.5, 3)
    col = mix(rgb("#f2a221"), rgb("#f7b63a"), np.clip(0.5 + 0.5 * v, 0, 1))
    col = mix(col, rgb("#e58a12"), 0.5 * smooth(0.75, 1, s))
    return col, 0.30 + 0.08 * N2.fbm(p, 7, 2), None


def mayo(p, s, th, fine):
    v = N.fbm(p, 4, 3)
    return mix(rgb("#f3e8c9"), rgb("#e6d6ab"), np.clip(0.5 + 0.5 * v, 0, 1)), 0.30 + 0.05 * v, None


def ketchup(p, s, th, fine):
    v = N.fbm(p, 4, 3)
    col = mix(rgb("#a81508"), rgb("#7d0c05"), np.clip(0.5 + 0.6 * v, 0, 1))
    return col, 0.20 + 0.06 * N2.fbm(p, 9, 2), 0.004 * N2.fbm(p, 16, 2)


# ---------- insalata ----------
def lettuce(sign):
    """Foglia riccia: piatta al centro, sempre più arricciata verso il bordo."""
    def f(s, th, fine):
        s1 = np.clip(s, 0, 1)
        c = np.stack([np.cos(th), np.sin(th), np.full_like(th, 0.61)], -1)
        R = 1.17 + 0.06 * N(c, 1.5) + 0.035 * N2(c, 4.0)
        r = R * s1
        k = smooth(0.66, 1.0, s1)
        q = np.stack([np.cos(th), np.sin(th), 0.55 * s1], -1)
        big = np.sin(7 * th + 2.6 * N(c, 1.7) + 1.2 * s1)
        fine_w = np.sin(18 * th + 4.0 * N2(c, 2.3) - 2.0 * s1)
        y = k * (0.045 * big + 0.062 * fine_w * k * (0.75 + 0.5 * N2(c, 3.1)) + 0.035 * N2(q, 8.0)) - 0.035 * smooth(0.8, 1.0, s1)
        r = r + k * 0.055 * np.cos(18 * th + 4.0 * N2(c, 2.3) - 2.0 * s1 + 0.6)
        p = xyz(r, y, th)
        e = np.sqrt(np.clip(1 - np.clip((s1 - 0.97) / 0.03, 0, 1) ** 2, 0, 1))
        # nervature a ventaglio, che si dividono verso il bordo
        warp = 0.35 * N2(p, 3.0)
        rib = np.abs(np.sin(6.5 * th + warp + 0.6 * N(p, 1.6)))
        rib2 = np.abs(np.sin(19 * th + 2.2 * warp + 1.5 * N(p, 2.6)))
        vein = (1 - smooth(0.0, 0.13, rib)) * (1 - 0.6 * s1) + 0.45 * (1 - smooth(0.0, 0.22, rib2)) * smooth(0.35, 0.7, s1)
        fb = N2.fbm(p, 9, 4)
        p = p + np.array([0, 1, 0]) * (sign * 0.011 * e)[..., None]
        if fine:
            p = p + np.array([0, 1, 0]) * (0.010 * fb + 0.009 * N(p, 26) - 0.010 * sign * vein)[..., None]
        pale = np.clip(1.15 - 1.25 * s1 + 0.5 * vein + 0.12 * fb, 0, 1)
        col = mix(rgb("#5f8f25"), rgb("#bdd06a"), smooth(0.1, 0.85, pale))
        col = mix(col, rgb("#3f6e14"), 0.55 * smooth(0.86, 1.0, s1) * np.clip(0.7 + 0.6 * fb, 0, 1))
        col = mix(col, rgb("#d9e59a"), 0.35 * np.clip(vein, 0, 1))
        return p + [0, 0.02, 0], col * (1 + 0.10 * fb)[..., None], 0.42 + 0.12 * fb
    return f


# ---------- bacon ----------
def bacon(seed):
    rng = np.random.default_rng(seed)
    ph = rng.uniform(0, TAU, 6)

    def f(u, v, fine, side):
        """u in [0,1] lungo la fetta, v in [-1,1] di traverso."""
        L, W = 1.16 + 0.05 * (seed % 2), 0.215
        x = (u - 0.5) * 2 * L
        c = np.stack([x, np.full_like(x, seed * 2.0), v * W], -1)
        width = W * (1 + 0.16 * N(np.stack([x, 0 * x + seed, 0 * x], -1), 1.7))
        tip = np.sqrt(np.clip(1 - np.clip((np.abs(u - 0.5) * 2 - 0.86) / 0.14, 0, 1) ** 2.6, 0, 1))
        width = width * (0.35 + 0.65 * tip)
        z = v * width + 0.05 * np.sin(x * 2.1 + ph[0])
        ripple = 0.055 * np.sin(x * 6.3 + ph[1] + 0.8 * v) + 0.034 * np.sin(x * 11 + ph[2] - 1.1 * v)
        r = np.hypot(x, z)
        droop = -0.75 * np.maximum(r - 0.95, 0) ** 1.25
        curl = 0.045 * v ** 2 * np.sin(x * 4 + ph[3])
        y = ripple * (0.5 + 0.7 * np.abs(v)) + droop + curl
        endcap = np.sqrt(np.clip(1 - np.clip((np.abs(u - 0.5) * 2 - 0.985) / 0.015, 0, 1) ** 2, 0, 1))
        t = 0.024 * np.sqrt(np.clip(1 - np.abs(v) ** 6, 0, 1)) * endcap
        q = np.stack([x * 0.55, np.full_like(x, seed * 3.0), z * 5.5], -1)
        wv = v * 2.3 + 0.55 * N.fbm(q, 0.9, 3)
        fat = smooth(0.05, 0.75, np.sin(wv * 3.0 + ph[4]) + 0.35 * N2.fbm(q, 2.0, 3))
        cr = N2.fbm(np.stack([x, z, 0 * x + seed], -1), 9, 4)
        if fine:
            t = t + 0.005 * fat + 0.0035 * cr + 0.003 * N2(np.stack([x * 3, 0 * x + seed, z], -1), 22)
        p = np.stack([x, y + side * t, z], -1)
        lean = mix(rgb("#96442a"), rgb("#5e2415"), np.clip(0.5 + 0.55 * cr, 0, 1))
        fatc = mix(rgb("#dda066"), rgb("#b96f38"), np.clip(0.5 + 0.6 * cr, 0, 1))
        col = lean * (1 - fat[..., None]) + fatc * fat[..., None]
        col = mix(col, rgb("#4a140b"), 0.7 * smooth(0.8, 1.0, np.abs(v)) + 0.5 * smooth(0.93, 1.0, np.abs(u - 0.5) * 2))
        return p, col, 0.36 - 0.1 * fat + 0.1 * cr
    return f


# ---------- mesh e texture ----------
def disc_mesh(f, nu, nv, rect, outward, morph=None, bias=1.0):
    x0, y0, w = rect
    s = np.linspace(0, 1, nv + 1) ** bias
    th = np.linspace(0, TAU, nu + 1)
    S, T = np.meshgrid(s, th, indexing="ij")
    p = f(S, T, False)[0]
    uv = np.stack([x0 + w * (0.5 + 0.485 * S * np.cos(T)), y0 + w * (0.5 + 0.485 * S * np.sin(T))], -1)
    i = np.arange(nv)[:, None] * (nu + 1) + np.arange(nu)[None]
    a, b, c, d = i, i + 1, i + nu + 1, i + nu + 2
    tri = np.concatenate([np.stack([a, d, c], -1).reshape(-1, 3), np.stack([a, b, d], -1)[1:].reshape(-1, 3)])
    P = p.reshape(-1, 3)
    n = normals(P, tri)
    # salda la cucitura e il polo
    n = n.reshape(nv + 1, nu + 1, 3)
    n[:, 0] = n[:, -1] = n[:, 0] + n[:, -1]
    n[0] = n[0].sum(0)
    n = n.reshape(-1, 3)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    probe = n.reshape(nv + 1, nu + 1, 3)[0].mean(0)[1]
    if probe * outward < 0:
        tri, n = tri[:, ::-1], -n
    out = dict(p=P, n=n, uv=uv.reshape(-1, 2), tri=tri)
    if morph is not None:
        out["m"] = morph(S, T, False)[0].reshape(-1, 3) - P
    return out


def normals(P, tri):
    fn = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
    n = np.zeros_like(P)
    for k in range(3):
        np.add.at(n, tri[:, k], fn)
    return n


def bake(hi, lo, dx_shape):
    """Normali di dettaglio nello spazio tangente della mesh leggera."""
    def grad(p):
        return np.gradient(p, axis=1), np.gradient(p, axis=0)
    tx, ty = grad(lo)
    hx, hy = grad(hi)
    nl = np.cross(tx, ty)
    nh = np.cross(hx, hy)
    unit = lambda a: a / (np.linalg.norm(a, axis=-1, keepdims=True) + 1e-12)
    nl, nh = unit(nl), unit(nh)
    t = unit(tx - nl * (tx * nl).sum(-1, keepdims=True))
    b = np.cross(nl, t)
    v = np.stack([(nh * t).sum(-1), -(nh * b).sum(-1), np.abs((nh * nl).sum(-1))], -1)
    return unit(v)


def disc_tex(f, size, facing):
    g = (np.arange(size) + 0.5) / size * 2 - 1
    X, Y = np.meshgrid(g / 0.97, g / 0.97)
    S, T = np.hypot(X, Y), np.arctan2(Y, X)
    # oltre il bordo prolungo il colore, così il filtro non sporca la cucitura
    S1 = np.minimum(S, 0.9995)
    hi, col, rough = f(S1, T, True)
    lo = f(S1, T, False)[0]
    nm = bake(hi, lo, None)
    nm[S > 0.985] = [0, 0, 1]
    disp = np.linalg.norm(hi - lo, axis=-1) * np.sign((hi - lo).sum(-1))
    cav = np.clip(1 + 26 * (disp - gaussian_filter(disp, size / 90)), 0.35, 1)
    return col, nm, rough, cav


def strip_tex(f, w, h):
    u = (np.arange(w) + 0.5) / w
    v = (np.arange(h) + 0.5) / h * 2 - 1
    U, V = np.meshgrid(u, v)
    hi, col, rough = f(U, V * 0.999, True, 1)
    lo = f(U, V * 0.999, False, 1)[0]
    return col, bake(hi, lo, None), rough, np.ones(U.shape)


def strip_mesh(f, nu, nv, rect):
    x0, y0, w, h = rect
    parts = []
    # fitto sul bordo, dove si vede lo spessore
    v = np.sin(np.linspace(-np.pi / 2, np.pi / 2, nv + 1))
    u = np.linspace(0, 1, nu + 1)
    for side in (1, -1):
        U, V = np.meshgrid(u, v, indexing="ij")
        P = f(U, V, False, side)[0].reshape(-1, 3)
        uv = np.stack([x0 + w * (0.004 + 0.992 * U), y0 + h * (0.5 + 0.49 * V)], -1).reshape(-1, 2)
        i = np.arange(nu)[:, None] * (nv + 1) + np.arange(nv)[None]
        a, b, c, d = i, i + 1, i + nv + 1, i + nv + 2
        tri = np.concatenate([np.stack([a, c, d], -1).reshape(-1, 3), np.stack([a, d, b], -1).reshape(-1, 3)])
        n = normals(P, tri)
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
        if n[:, 1].mean() * side < 0:
            tri, n = tri[:, ::-1], -n
        parts.append(dict(p=P, n=n, uv=uv, tri=tri))
    return parts


def join(parts):
    out, base = {}, 0
    tri = []
    for m in parts:
        tri.append(m["tri"] + base)
        base += len(m["p"])
    out["tri"] = np.concatenate(tri)
    for k in ("p", "n", "uv", "m"):
        if k in parts[0]:
            out[k] = np.concatenate([m[k] for m in parts])
    return out


def atlas(tiles, W, H):
    c = np.zeros((H, W, 3)); n = np.zeros((H, W, 3)); n[..., 2] = 1
    r = np.full((H, W), 0.6); a = np.ones((H, W))
    for (x, y), (col, nm, ro, ao) in tiles:
        h, w = ro.shape
        c[y:y + h, x:x + w] = col; n[y:y + h, x:x + w] = nm; r[y:y + h, x:x + w] = ro; a[y:y + h, x:x + w] = ao
    # la cavità scurisce anche il colore: tiene il dettaglio con la luce diffusa
    c = c * (0.45 + 0.55 * a[..., None])
    orm = np.stack([a, np.clip(r, 0.12, 1), np.zeros_like(r)], -1)
    to = lambda im: Image.fromarray((np.clip(im, 0, 1) * 255 + 0.5).astype(np.uint8))
    return to(c), to(n * 0.5 + 0.5), to(orm)


# ---------- GLB ----------
class Glb:
    def __init__(self):
        self.bin = bytearray()
        self.j = dict(asset=dict(version="2.0", generator="Corner Pub build_model.py"), scene=0,
                      scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], textures=[], images=[],
                      samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)],
                      accessors=[], bufferViews=[])

    def view(self, data, target=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        v = dict(buffer=0, byteOffset=len(self.bin), byteLength=len(data))
        if target:
            v["target"] = target
        self.bin += data
        self.j["bufferViews"].append(v)
        return len(self.j["bufferViews"]) - 1

    def acc(self, a, typ, ct, target, mm=False):
        d = dict(bufferView=self.view(a.tobytes(), target), componentType=ct, count=len(a.reshape(len(a), -1)) if typ != "SCALAR" else a.size, type=typ)
        if mm:
            d.update(min=a.min(0).tolist(), max=a.max(0).tolist())
        self.j["accessors"].append(d)
        return len(self.j["accessors"]) - 1

    def material(self, name, images):
        idx = []
        for k, im in enumerate(images):
            b = io.BytesIO(); im.save(b, "PNG")
            self.j["images"].append(dict(bufferView=self.view(b.getvalue()), mimeType="image/png", name=f"{name}_{'cno'[k]}"))
            self.j["textures"].append(dict(sampler=0, source=len(self.j["images"]) - 1))
            idx.append(len(self.j["textures"]) - 1)
        self.j["materials"].append(dict(name=name, normalTexture=dict(index=idx[1]), occlusionTexture=dict(index=idx[2]),
            pbrMetallicRoughness=dict(baseColorTexture=dict(index=idx[0]), metallicRoughnessTexture=dict(index=idx[2]),
                                      metallicFactor=0)))
        return len(self.j["materials"]) - 1

    def mesh(self, name, m, mat):
        f = lambda a: a.astype(np.float32)
        prim = dict(material=mat, indices=self.acc(m["tri"].astype(np.uint32).ravel(), "SCALAR", 5125, 34963),
                    attributes=dict(POSITION=self.acc(f(m["p"]), "VEC3", 5126, 34962, True),
                                    NORMAL=self.acc(f(m["n"]), "VEC3", 5126, 34962),
                                    TEXCOORD_0=self.acc(f(m["uv"]), "VEC2", 5126, 34962)))
        mesh = dict(name=name, primitives=[prim])
        if "m" in m:
            prim["targets"] = [dict(POSITION=self.acc(f(m["m"]), "VEC3", 5126, 34962, True))]
            mesh["weights"] = [0]
        self.j["meshes"].append(mesh)
        self.j["nodes"].append(dict(name=name, mesh=len(self.j["meshes"]) - 1))
        self.j["scenes"][0]["nodes"].append(len(self.j["nodes"]) - 1)

    def save(self, path):
        while len(self.bin) % 4:
            self.bin.append(0)
        self.j["buffers"] = [dict(byteLength=len(self.bin))]
        js = json.dumps(self.j).encode()
        js += b" " * (-len(js) % 4)
        path.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(js) + len(self.bin))
                         + struct.pack("<I4s", len(js), b"JSON") + js
                         + struct.pack("<I4s", len(self.bin), b"BIN\0") + bytes(self.bin))


def build(path, q, tex):
    """q: densità della mesh; tex: lato di riferimento delle texture."""
    g = Glb()
    n = lambda v: max(6, int(v * q))
    big, small = tex, tex // 2

    def bun(name, prof, flip, seed):
        shell, cut = bun_shell(prof, flip, seed), bun_cut(prof, flip, seed)
        W, H = big + small, big
        im = atlas([((0, 0), disc_tex(shell, big, 1)), ((big, 0), disc_tex(cut, small, 1))], W, H)
        up = -1 if flip else 1
        ms = [disc_mesh(shell, n(112), n(44), (0, 0, 1), up), disc_mesh(cut, n(112), n(10), (0, 0, 1), -up)]
        ms[0]["uv"] *= [big / W, 1]
        ms[1]["uv"] = ms[1]["uv"] * [small / W, small / H] + [big / W, 0]
        g.mesh(name, join(ms), g.material(name, im))

    def two_sided(name, top, bot, size, nu, nv, morph=None, mat=None, bias=1.0):
        if mat is None:
            mat = g.material(name, atlas([((0, 0), disc_tex(top, size, 1)), ((size, 0), disc_tex(bot, size, 1))], 2 * size, size))
        ms = [disc_mesh(top, nu, nv, (0, 0, 1), 1, morph and morph(1), bias),
              disc_mesh(bot, nu, nv, (0, 0, 1), -1, morph and morph(-1), bias)]
        for k, m in enumerate(ms):
            m["uv"] = m["uv"] * [0.5, 1] + [0.5 * k, 0]
        g.mesh(name, join(ms), mat)
        return mat

    bun("corona", CROWN, False, 1)
    bun("base", HEEL, True, 2)
    two_sided("hamburger", patty_side(1), patty_side(-1), big, n(220), n(56), bias=0.7)
    two_sided("insalata", lettuce(1), lettuce(-1), big, n(330), n(40), bias=0.6)
    flat = sheet(3, square(0.98, 9, 21, 0.0), 1.0, 0.05, cheddar, melted=False)
    m = sheet(3, square(1.0, 5, 21, 0.30), 0.985, 0.05, cheddar)
    two_sided("cheddar", m(1), m(-1), small, n(220), n(44), flat, bias=0.8)
    m = sheet(8, blob(0.68, 8, 0.44, 7), 0.95, 0.065, ketchup)
    two_sided("ketchup", m(1), m(-1), small, n(180), n(34), bias=0.8)
    m = sheet(9, blob(0.90, 17, 0.12, 7), 0.96, 0.05, mayo)
    two_sided("maionese", m(1), m(-1), small, n(180), n(38), bias=0.8)

    # quattro fette, due texture
    fs = [bacon(1), bacon(2)]
    bw, bh = int(tex * 1.0), tex // 4
    mat = g.material("bacon", atlas([((0, k * bh), strip_tex(f, bw, bh)) for k, f in enumerate(fs)], bw, 2 * bh))
    parts = []
    for k, (rot, dz, dy) in enumerate([(0.18, -0.52, 0.0), (0.05, -0.02, 0.02), (0.22, 0.50, 0.0), (1.35, 0.1, 0.065)]):
        f = fs[k % 2]
        for part in strip_mesh(f, n(110), n(12), (0, 0.5 * (k % 2), 1, 0.5)):
            c, s_ = np.cos(rot), np.sin(rot)
            flip = -1 if k in (1, 2) else 1
            R = np.array([[c, 0, s_], [0, 1, 0], [-s_, 0, c]]) @ np.diag([flip, 1, flip])
            part["p"] = part["p"] @ R.T + [0, 0.06 + dy, 0] + (R @ np.array([0, 0, 0])) + np.array([dz * -s_, 0, dz * c])
            part["n"] = part["n"] @ R.T
            parts.append(part)
    g.mesh("bacon", join(parts), mat)
    g.save(path)
    tris = sum(a["count"] for i, a in enumerate(g.j["accessors"]) if a["type"] == "SCALAR") // 3
    print(path, f"{path.stat().st_size / 1e6:.1f} MB grezzi, {tris} triangoli")


if __name__ == "__main__":
    from multiprocessing import Process
    jobs = [("burger-raw.glb", 0.8, 1024), ("burger-lite-raw.glb", 0.45, 512)]
    if "--lite" in sys.argv:
        jobs = jobs[1:]
    ps = [Process(target=build, args=(OUT / name, q, tex)) for name, q, tex in jobs]
    [p.start() for p in ps]
    [p.join() for p in ps]
    sys.exit(any(p.exitcode for p in ps))
