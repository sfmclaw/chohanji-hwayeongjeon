#!/usr/bin/env python3
"""
《초한지 화영전》 v2.5.0 시네마틱 특수 행동 컷신 MP4 생성기
- PIL 프레임 렌더링 -> ffmpeg H.264 (yuv420p, main profile, +faststart) 파이프 인코딩
- iOS Safari / 모바일 크롬 playsInline 하드웨어 디코딩 100% 호환 (960x540, 24fps, 54프레임 = 2.25초)
- 산출물: public/assets/cutscenes/*.mp4 (6종)
"""

import math
import os
import random
import subprocess
from PIL import Image, ImageDraw, ImageFilter

W, H = 960, 540
FPS = 24
FRAMES = 54  # 2.25초 심리스 루프
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "assets", "cutscenes")


def lerp(a, b, t):
    return a + (b - a) * t


def clamp(v, lo=0, hi=255):
    return max(lo, min(hi, int(v)))


def draw_gradient_bg(top_rgb, bot_rgb, glow_rgb, phase):
    img = Image.new("RGB", (W, H))
    px = img.load()
    # 저해상도 그라디언트 후 리사이즈로 초고속 고품질 렌더링
    gw, gh = 120, 68
    g = Image.new("RGB", (gw, gh))
    gpx = g.load()
    cx = gw * (0.5 + 0.14 * math.sin(phase * 2 * math.pi))
    cy = gh * (0.48 + 0.08 * math.cos(phase * 2 * math.pi))
    for y in range(gh):
        ry = y / (gh - 1)
        br = lerp(top_rgb[0], bot_rgb[0], ry)
        bg = lerp(top_rgb[1], bot_rgb[1], ry)
        bb = lerp(top_rgb[2], bot_rgb[2], ry)
        for x in range(gw):
            dist = math.hypot((x - cx) / (gw * 0.52), (y - cy) / (gh * 0.65))
            glow = max(0.0, 1.0 - dist) ** 2.2 * 0.68
            gpx[x, y] = (
                clamp(br + glow_rgb[0] * glow),
                clamp(bg + glow_rgb[1] * glow),
                clamp(bb + glow_rgb[2] * glow),
            )
    return g.resize((W, H), Image.Resampling.BICUBIC)


def draw_petal(draw, x, y, r, angle, color, alpha=200):
    pts = []
    for k in range(6):
        a = angle + k * (math.pi / 3.0)
        rad = r * (1.25 if k % 2 == 0 else 0.58)
        pts.append((x + math.cos(a) * rad, y + math.sin(a) * rad))
    draw.polygon(pts, fill=(color[0], color[1], color[2], clamp(alpha)))


def draw_silk_ribbon(draw, phase, color, amp, y_base, width, freq, dir_mul=1.0):
    pts = []
    for sx in range(-40, W + 60, 24):
        u = sx / W
        y = y_base + math.sin(u * math.pi * freq + phase * 2 * math.pi * dir_mul) * amp
        pts.append((sx, y))
    draw.line(pts, fill=color, width=width, joint="curve")


def encode_video(name: str, cfg: dict):
    out_path = os.path.join(OUT_DIR, name)
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
        "-i", "-",
        "-c:v", "libx264", "-profile:v", "main", "-pix_fmt", "yuv420p",
        "-preset", "fast", "-crf", "23", "-movflags", "+faststart",
        out_path,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None

    rng = random.Random(cfg["seed"])
    particles = [
        {
            "x": rng.uniform(0, W),
            "y": rng.uniform(0, H),
            "r": rng.uniform(cfg["p_min"], cfg["p_max"]),
            "spd_x": rng.uniform(cfg["vx"][0], cfg["vx"][1]),
            "spd_y": rng.uniform(cfg["vy"][0], cfg["vy"][1]),
            "ang": rng.uniform(0, math.pi * 2),
            "spin": rng.uniform(-3.0, 3.0),
            "hue": rng.randrange(len(cfg["p_colors"])),
            "alpha": rng.uniform(110, 240),
        }
        for _ in range(cfg["count"])
    ]

    for f in range(FRAMES):
        t = f / FRAMES
        base = draw_gradient_bg(cfg["top"], cfg["bot"], cfg["glow"], t).convert("RGBA")
        fx = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(fx)

        # 중앙 에너지 충격파 링 (주기적 확산)
        for ring_i in range(3):
            rp = (t + ring_i / 3.0) % 1.0
            rx = int(80 + rp * 540)
            ry = int(42 + rp * 270)
            a = int((1.0 - rp) ** 1.6 * 135)
            rc = cfg["ring_color"]
            d.ellipse(
                (W // 2 - rx, H // 2 - ry, W // 2 + rx, H // 2 + ry),
                outline=(rc[0], rc[1], rc[2], a),
                width=max(2, int(6 * (1.0 - rp))),
            )

        # 대각선 광선 / 실크 리본
        mode = cfg["mode"]
        if mode in ("plum", "dual"):
            draw_silk_ribbon(d, t, (*cfg["ribbon1"], 115), 54, H * 0.36, 18, 2.2, 1.0)
            draw_silk_ribbon(d, t + 0.33, (*cfg["ribbon2"], 105), 48, H * 0.64, 15, 2.6, -1.0)
        elif mode == "fire":
            for si in range(7):
                u = (t * 2.0 + si / 7.0) % 1.0
                sx = W * 0.5 + math.sin(u * math.pi * 2.0 + si) * (180 + si * 28)
                sy = H - u * (H + 140)
                rad = int(40 + (1.0 - u) * 75)
                col = cfg["p_colors"][si % len(cfg["p_colors"])]
                d.ellipse((sx - rad, sy - rad, sx + rad, sy + rad), fill=(col[0], col[1], col[2], int((1.0 - u) * 85)))
        elif mode == "frost":
            # 6각 빙화 만다라 회전
            cx, cy = W // 2, H // 2
            rot = t * math.pi * 2.0 / 3.0
            for k in range(12):
                a = rot + k * (math.pi / 6.0)
                length = 175 + 95 * math.sin(t * math.pi * 2.0 + k)
                ex = cx + math.cos(a) * length
                ey = cy + math.sin(a) * length * 0.72
                d.line((cx, cy, ex, ey), fill=(170, 240, 255, 115), width=3)
            draw_silk_ribbon(d, t, (*cfg["ribbon1"], 90), 38, H * 0.45, 12, 3.0, 1.0)
        elif mode in ("blade", "gold"):
            # 초고속 대각선 검기/황금 천명 슬래시
            for si in range(8):
                sp = (t * 2.0 + si * 0.14) % 1.0
                x0 = -160 + sp * (W + 320)
                y0 = H * (0.12 + (si % 4) * 0.22) + (1.0 - sp) * 80
                x1 = x0 + 290
                y1 = y0 - 115
                c = cfg["ribbon1"] if si % 2 == 0 else cfg["ribbon2"]
                al = int(math.sin(sp * math.pi) * 200)
                d.line((x0, y0, x1, y1), fill=(c[0], c[1], c[2], al), width=5 + (si % 3) * 3)

        # 전경 파티클 (꽃잎 / 불티 / 결정 / 금박)
        for p in particles:
            px = (p["x"] + p["spd_x"] * f) % (W + 80) - 40
            py = (p["y"] + p["spd_y"] * f) % (H + 80) - 40
            ang = p["ang"] + p["spin"] * t * math.pi * 2.0
            col = cfg["p_colors"][p["hue"]]
            al = p["alpha"] * (0.7 + 0.3 * math.sin(t * math.pi * 2.0 + p["ang"]))
            if mode in ("plum", "frost", "dual"):
                draw_petal(d, px, py, p["r"], ang, col, al)
            else:
                r = p["r"]
                d.ellipse((px - r, py - r, px + r, py + r), fill=(col[0], col[1], col[2], clamp(al)))

        # 가벼운 블룸 글로우 합성
        glow_layer = fx.filter(ImageFilter.GaussianBlur(radius=6))
        merged = Image.alpha_composite(base, glow_layer)
        merged = Image.alpha_composite(merged, fx).convert("RGB")
        proc.stdin.write(merged.tobytes())

    proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        raise RuntimeError(f"ffmpeg 실패 ({name}): exit {rc}")
    kb = os.path.getsize(out_path) / 1024.0
    print(f"  ✓ {name:26s} ({kb:6.1f} KB)")


CONFIGS = {
    "cutscene_plum.mp4": {
        "seed": 11, "mode": "plum",
        "top": (62, 16, 38), "bot": (18, 9, 20), "glow": (225, 108, 152),
        "ring_color": (255, 198, 224), "ribbon1": (245, 138, 184), "ribbon2": (246, 208, 128),
        "p_colors": [(255, 188, 214), (242, 120, 166), (255, 232, 178), (255, 244, 248)],
        "count": 56, "p_min": 5.0, "p_max": 13.0, "vx": (2.2, 6.0), "vy": (-1.5, 3.2),
    },
    "cutscene_crimson_fire.mp4": {
        "seed": 22, "mode": "fire",
        "top": (78, 16, 10), "bot": (20, 7, 6), "glow": (255, 118, 42),
        "ring_color": (255, 174, 88), "ribbon1": (255, 120, 40), "ribbon2": (255, 220, 120),
        "p_colors": [(255, 110, 40), (255, 176, 62), (255, 234, 150), (226, 60, 32)],
        "count": 64, "p_min": 2.5, "p_max": 8.0, "vx": (-2.5, 3.5), "vy": (-7.5, -2.5),
    },
    "cutscene_frost_jade.mp4": {
        "seed": 33, "mode": "frost",
        "top": (12, 42, 62), "bot": (8, 16, 28), "glow": (96, 212, 238),
        "ring_color": (166, 240, 255), "ribbon1": (122, 224, 246), "ribbon2": (220, 248, 255),
        "p_colors": [(160, 238, 255), (96, 200, 235), (235, 252, 255), (140, 236, 212)],
        "count": 52, "p_min": 4.0, "p_max": 11.5, "vx": (1.8, 4.8), "vy": (-1.2, 2.8),
    },
    "cutscene_azure_blade.mp4": {
        "seed": 44, "mode": "blade",
        "top": (12, 34, 58), "bot": (8, 14, 24), "glow": (84, 172, 232),
        "ring_color": (172, 224, 255), "ribbon1": (120, 212, 255), "ribbon2": (236, 248, 255),
        "p_colors": [(168, 228, 255), (255, 255, 255), (90, 184, 240)],
        "count": 58, "p_min": 2.0, "p_max": 6.5, "vx": (6.5, 13.5), "vy": (-4.5, -1.5),
    },
    "cutscene_hegemon_gold.mp4": {
        "seed": 55, "mode": "gold",
        "top": (64, 42, 12), "bot": (20, 12, 6), "glow": (246, 198, 86),
        "ring_color": (255, 228, 132), "ribbon1": (255, 214, 96), "ribbon2": (255, 244, 204),
        "p_colors": [(255, 224, 120), (242, 180, 68), (255, 248, 214), (218, 108, 48)],
        "count": 62, "p_min": 2.5, "p_max": 7.5, "vx": (-4.0, 8.5), "vy": (-4.5, 1.5),
    },
    "cutscene_dual_bond.mp4": {
        "seed": 66, "mode": "dual",
        "top": (56, 18, 36), "bot": (12, 24, 42), "glow": (244, 196, 120),
        "ring_color": (255, 228, 148), "ribbon1": (248, 128, 174), "ribbon2": (108, 218, 248),
        "p_colors": [(255, 184, 214), (132, 228, 255), (255, 232, 152), (255, 250, 240)],
        "count": 68, "p_min": 4.5, "p_max": 12.0, "vx": (3.2, 8.2), "vy": (-3.0, 2.5),
    },
}


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    print("▶ 《초한지 화영전》 v2.5.0 시네마틱 컷신 MP4 6종 생성 시작...")
    for name, cfg in CONFIGS.items():
        encode_video(name, cfg)
    print("✓ 총 6종 MP4 컷신 생성 완료:", OUT_DIR)


if __name__ == "__main__":
    main()
