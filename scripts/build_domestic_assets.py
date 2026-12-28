"""
《초한지 화영전》 v2.2.0 내정·시설 아트워크 4종 빌드 스크립트
순수 Python 표준 라이브러리 + Pillow(PIL)만 사용 (numpy 미사용).
"""

from __future__ import annotations

import math
import random
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "public" / "assets" / "domestic"
ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/"
    "jetski_remote_agents_3p_devbox/b88eabe7-2ead-45be-83cc-9500320ef9f7"
)

BARRACKS_SRC = ARTIFACT_DIR / "domestic_barracks_drill_1798469932371.jpg"
PLAINS_SRC = REPO_ROOT / "public" / "assets" / "map" / "pano_plains.webp"
DEBATE_SRC = REPO_ROOT / "public" / "assets" / "bg" / "debate_pavilion.webp"


def make_radial_glow(
    size: tuple[int, int],
    cx: float,
    cy: float,
    radius: float,
    color: tuple[int, int, int],
    peak_alpha: float,
    power: float = 1.9,
) -> Image.Image:
    """저해상도 방사형 광원 마스크를 생성해 부드럽게 업스케일한다."""
    w, h = size
    sw, sh = max(64, w // 4), max(36, h // 4)
    scx, scy, srad = cx / 4.0, cy / 4.0, radius / 4.0
    layer = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    px = layer.load()
    r, g, b = color
    for y in range(sh):
        dy = y - scy
        for x in range(sw):
            dx = x - scx
            dist = math.sqrt(dx * dx + dy * dy)
            if dist >= srad:
                continue
            t = 1.0 - dist / srad
            alpha = int(255 * peak_alpha * (t ** power))
            if alpha > 0:
                px[x, y] = (r, g, b, alpha)
    return layer.resize((w, h), Image.Resampling.BICUBIC)


def make_vignette(
    size: tuple[int, int],
    strength: float = 0.52,
    tint: tuple[int, int, int] = (14, 10, 8),
    inner_ratio: float = 0.34,
) -> Image.Image:
    """가장자리 암갈색/흑단 비네팅 레이어 생성."""
    w, h = size
    sw, sh = max(64, w // 4), max(36, h // 4)
    layer = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
    px = layer.load()
    r, g, b = tint
    cx, cy = sw / 2.0, sh / 2.0
    for y in range(sh):
        ny = (y - cy) / (sh * 0.58)
        for x in range(sw):
            nx = (x - cx) / (sw * 0.56)
            d = math.sqrt(nx * nx + ny * ny)
            if d <= inner_ratio:
                continue
            t = min(1.0, (d - inner_ratio) / (1.18 - inner_ratio))
            alpha = int(255 * strength * (t ** 1.55))
            px[x, y] = (r, g, b, alpha)
    return layer.resize((w, h), Image.Resampling.BICUBIC)


def make_hanji_grain(size: tuple[int, int], seed: int = 42, intensity: int = 12) -> Image.Image:
    """결정론적 한지/비단 미세 섬유 질감 패턴 생성."""
    w, h = size
    rng = random.Random(seed)
    gw, gh = 200, 120
    grain = Image.new("RGB", (gw, gh))
    px = grain.load()
    for y in range(gh):
        row_bias = rng.randint(-3, 3)
        for x in range(gw):
            v = 128 + row_bias + rng.randint(-intensity, intensity)
            v = max(0, min(255, v))
            px[x, y] = (v, max(0, v - 2), max(0, v - 6))
    # 미세한 가로 비단결 몇 가닥
    draw = ImageDraw.Draw(grain)
    for _ in range(28):
        yy = rng.randint(0, gh - 1)
        x0 = rng.randint(0, gw - 30)
        x1 = min(gw - 1, x0 + rng.randint(18, 65))
        tone = rng.randint(114, 144)
        draw.line((x0, yy, x1, yy), fill=(tone, tone - 2, tone - 5), width=1)
    return grain.resize((w, h), Image.Resampling.BILINEAR)


def build_barracks_drill() -> Path:
    """1. 대군영 열병장 (신규 원화 95% 인셋 크롭 -> 1600x900)."""
    img = Image.open(BARRACKS_SRC).convert("RGB")
    w, h = img.size
    mx, my = int(w * 0.025), int(h * 0.025)
    cropped = img.crop((mx, my, w - mx, h - my))
    out = cropped.resize((1600, 900), Image.Resampling.LANCZOS)
    out = ImageEnhance.Contrast(out).enhance(1.06)
    out = ImageEnhance.Color(out).enhance(1.04)
    out = out.filter(ImageFilter.UnsharpMask(radius=1.2, percent=110, threshold=3))

    # 은은한 황혼 비네팅으로 하단 텍스트 가독성 강화
    vig = make_vignette(out.size, strength=0.34, tint=(18, 12, 8), inner_ratio=0.45)
    out = Image.alpha_composite(out.convert("RGBA"), vig).convert("RGB")

    dest = OUT_DIR / "bg_barracks_drill.webp"
    out.save(dest, "WEBP", quality=92, method=6)
    return dest


def build_continent_map() -> Path:
    """2. 초한 천하형세도 (하늘 제외 조감 대륙 지형 -> 비단·석채 고지도 1600x960)."""
    img = Image.open(PLAINS_SRC).convert("RGB")
    cropped = img.crop((32, 182, 1568, 894))
    out = cropped.resize((1600, 960), Image.Resampling.LANCZOS)

    # 석채·비단 고지도 색보정
    out = ImageEnhance.Color(out).enhance(0.86)
    out = ImageEnhance.Contrast(out).enhance(1.08)

    # 따뜻한 한지·비단 톤 블렌딩 (알파 14%)
    silk_tint = Image.new("RGB", out.size, (236, 216, 178))
    out = Image.blend(out, silk_tint, 0.14)

    # 미세 한지 결 오버레이
    grain = make_hanji_grain(out.size, seed=42, intensity=14)
    grain_soft = ImageChops.soft_light(out, grain)
    out = Image.blend(out, grain_soft, 0.36)

    out = out.filter(ImageFilter.UnsharpMask(radius=1.4, percent=115, threshold=3))

    # 가장자리 고서적 암갈색 비네팅 + 이중 금장 테두리
    rgba = out.convert("RGBA")
    vig = make_vignette(out.size, strength=0.50, tint=(26, 18, 11), inner_ratio=0.40)
    rgba = Image.alpha_composite(rgba, vig)

    # 미약한 외곽 해무/구름 부드러운 광채
    mist = make_radial_glow(out.size, 800, 120, 620, (242, 228, 198), 0.10, power=2.2)
    rgba = Image.alpha_composite(rgba, mist)

    draw = ImageDraw.Draw(rgba)
    w, h = out.size
    draw.rectangle((10, 10, w - 11, h - 11), outline=(212, 174, 98, 155), width=2)
    draw.rectangle((18, 18, w - 19, h - 19), outline=(235, 208, 140, 82), width=1)

    dest = OUT_DIR / "chohan_continent_map.webp"
    rgba.convert("RGB").save(dest, "WEBP", quality=92, method=6)
    return dest


def build_blacksmith_forge() -> Path:
    """3. 황실 대장간·병기창 (열병장 병기 밀집 구역 크롭 + 화로 조명 + 불티)."""
    img = Image.open(BARRACKS_SRC).convert("RGB")
    cropped = img.crop((356, 244, 1316, 748))
    out = cropped.resize((1600, 900), Image.Resampling.LANCZOS)

    # 중후한 흑단 무기고 암부 톤다운
    out = ImageEnhance.Brightness(out).enhance(0.68)
    out = ImageEnhance.Contrast(out).enhance(1.18)
    out = ImageEnhance.Color(out).enhance(0.95)
    out = out.filter(ImageFilter.UnsharpMask(radius=1.3, percent=120, threshold=3))

    rgba = out.convert("RGBA")

    # 어두운 실내 흑단 톤으로 상단·외곽을 강하게 눌러 뜨거운 화로 대비 강조
    dark_tint = Image.new("RGBA", out.size, (22, 12, 8, 92))
    rgba = Image.alpha_composite(rgba, dark_tint)
    vig = make_vignette(out.size, strength=0.68, tint=(12, 6, 4), inner_ratio=0.28)
    rgba = Image.alpha_composite(rgba, vig)

    # 좌하단·우하단 용광로 주홍·호박색 방사형 글로우
    glow_left = make_radial_glow(out.size, 240, 760, 780, (238, 98, 32), 0.50, power=1.7)
    glow_left_core = make_radial_glow(out.size, 170, 820, 420, (255, 168, 72), 0.34, power=2.0)
    glow_right = make_radial_glow(out.size, 1390, 790, 620, (232, 92, 28), 0.34, power=1.9)
    rgba = Image.alpha_composite(rgba, glow_left)
    rgba = Image.alpha_composite(rgba, glow_left_core)
    rgba = Image.alpha_composite(rgba, glow_right)

    # 은은하게 피어오르는 연기 빛무리
    haze = make_radial_glow(out.size, 620, 420, 560, (195, 108, 52), 0.14, power=2.1)
    rgba = Image.alpha_composite(rgba, haze)

    # 가우시안 블러 광채가 포함된 불티(ember sparks) 42개
    rng = random.Random(206)
    ember_glow_layer = Image.new("RGBA", out.size, (0, 0, 0, 0))
    ember_core_layer = Image.new("RGBA", out.size, (0, 0, 0, 0))
    dg = ImageDraw.Draw(ember_glow_layer)
    dc = ImageDraw.Draw(ember_core_layer)
    for i in range(42):
        # 좌하단~중앙 상단, 우하단 분포
        if i < 28:
            ex = rng.randint(40, 1080)
            ey = rng.randint(120, 870)
        else:
            ex = rng.randint(1080, 1560)
            ey = rng.randint(240, 870)
        rad = rng.uniform(1.6, 4.4)
        glow_r = rad * rng.uniform(2.6, 4.0)
        alpha = rng.randint(125, 225)
        dg.ellipse(
            (ex - glow_r, ey - glow_r, ex + glow_r, ey + glow_r),
            fill=(255, 118, 34, int(alpha * 0.65)),
        )
        dc.ellipse(
            (ex - rad * 0.7, ey - rad * 0.7, ex + rad * 0.7, ey + rad * 0.7),
            fill=(255, 222, 138, alpha),
        )
    ember_glow_layer = ember_glow_layer.filter(ImageFilter.GaussianBlur(radius=4.5))
    ember_core_layer = ember_core_layer.filter(ImageFilter.GaussianBlur(radius=0.8))
    rgba = Image.alpha_composite(rgba, ember_glow_layer)
    rgba = Image.alpha_composite(rgba, ember_core_layer)

    dest = OUT_DIR / "bg_blacksmith_forge.webp"
    rgba.convert("RGB").save(dest, "WEBP", quality=92, method=6)
    return dest


def build_prison_pavilion() -> Path:
    """4. 야간 군옥 회유청 (비대칭 정청 크롭 + 심야 청람 냉각 + 달빛 창살 + 등잔 대비)."""
    img = Image.open(DEBATE_SRC).convert("RGB")
    cropped = img.crop((36, 108, 1380, 864))
    out = cropped.resize((1600, 900), Image.Resampling.LANCZOS)

    # 심야 청람 톤 냉각
    out = ImageEnhance.Brightness(out).enhance(0.76)
    out = ImageEnhance.Color(out).enhance(0.72)
    out = ImageEnhance.Contrast(out).enhance(1.14)
    cool_tint = Image.new("RGB", out.size, (22, 34, 52))
    out = Image.blend(out, cool_tint, 0.34)
    out = out.filter(ImageFilter.UnsharpMask(radius=1.1, percent=108, threshold=3))

    rgba = out.convert("RGBA")

    # 우상단 창살 너머 은은한 달빛 광원 + 수직 격자 음영 (불투명도 18%)
    moon_glow = make_radial_glow(out.size, 1180, 260, 740, (148, 194, 232), 0.24, power=1.8)
    rgba = Image.alpha_composite(rgba, moon_glow)

    lattice = Image.new("RGBA", out.size, (0, 0, 0, 0))
    dl = ImageDraw.Draw(lattice)
    for x in range(860, 1590, 68):
        dl.rectangle((x, 0, x + 22, 900), fill=(8, 12, 20, 48))
    for y in (190, 380, 570):
        dl.rectangle((820, y, 1600, y + 14), fill=(8, 12, 20, 36))
    lattice = lattice.filter(ImageFilter.GaussianBlur(radius=9))
    rgba = Image.alpha_composite(rgba, lattice)

    # 전면 좌측 칠기 탁자 위 따뜻한 등잔불 하이라이트 대비
    lamp_left = make_radial_glow(out.size, 430, 660, 460, (240, 164, 72), 0.30, power=2.0)
    lamp_mid = make_radial_glow(out.size, 360, 540, 260, (255, 202, 112), 0.16, power=2.2)
    rgba = Image.alpha_composite(rgba, lamp_left)
    rgba = Image.alpha_composite(rgba, lamp_mid)

    vig = make_vignette(out.size, strength=0.60, tint=(8, 12, 18), inner_ratio=0.33)
    rgba = Image.alpha_composite(rgba, vig)

    dest = OUT_DIR / "bg_prison_pavilion.webp"
    rgba.convert("RGB").save(dest, "WEBP", quality=92, method=6)
    return dest


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    outputs = [
        build_barracks_drill(),
        build_continent_map(),
        build_blacksmith_forge(),
        build_prison_pavilion(),
    ]
    for p in outputs:
        im = Image.open(p)
        print(f"OK {p.name}: {im.size} {im.mode} ({p.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
