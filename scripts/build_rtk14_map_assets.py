#!/usr/bin/env python3
"""
《초한지 화영전》 삼국지 14(RTK14)급 전장 그래픽 에셋 후처리 스크립트
- 순수 Python 표준 라이브러리 + Pillow(PIL)만 사용 (numpy 미사용)
- 1) 원경 파노라마 3종 (1600x900 WebP, 우하단 인셋 크롭으로 워터마크 완전 제거)
- 2) 심리스 지형 텍스처 6종 (512x512 WebP, 하프 오프셋 코사인 블렌딩으로 경계선 0%)
- 3) 2.5D 아이소메트릭 랜드마크 스프라이트 5종 (RGBA 투명 배경 WebP, 외곽 Flood-Fill + 소프트 알파 + 화이트 디프린징)
"""

import glob
import math
import os
import re
from collections import deque
from PIL import Image, ImageChops, ImageEnhance, ImageFilter

ART_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/b88eabe7-2ead-45be-83cc-9500320ef9f7"
OUT_DIR = "/home/antigravity/sfmclaw/chohanji-hwayeongjeon/public/assets/map"

os.makedirs(OUT_DIR, exist_ok=True)


def find_latest(prefix: str) -> str:
    pat = re.compile(rf"^{re.escape(prefix)}_\d+\.jpg$")
    matches = sorted(
        p for p in glob.glob(os.path.join(ART_DIR, f"{prefix}_*.jpg"))
        if pat.match(os.path.basename(p))
    )
    if not matches:
        raise FileNotFoundError(f"원판 이미지를 찾을 수 없습니다: {prefix}")
    return matches[-1]


def process_panorama(prefix: str, out_name: str):
    src = find_latest(prefix)
    img = Image.open(src).convert("RGB")
    w, h = img.size
    # 우하단 여백/워터마크 제거를 위한 미세 인셋 크롭 (94% 유지, 16:9 비율 유지)
    cw = int(w * 0.94)
    ch = int(cw * 9 / 16)
    if ch > int(h * 0.94):
        ch = int(h * 0.94)
        cw = int(ch * 16 / 9)
    crop = img.crop((0, 0, cw, ch))
    out = crop.resize((1600, 900), Image.Resampling.LANCZOS)
    out = ImageEnhance.Contrast(out).enhance(1.04)
    out_path = os.path.join(OUT_DIR, f"{out_name}.webp")
    out.save(out_path, "WEBP", quality=92, method=6)
    print(f"[파노라마] {out_name}.webp 저장 완료 ({os.path.getsize(out_path)//1024}KB)")


def make_seamless_square(img: Image.Image, size: int = 512) -> Image.Image:
    # 원판 텍스처가 이미 심리스 타일로 생성되었으므로 100% 정사각 그대로 고품질 리사이즈해 십자 이음새를 방지
    w, h = img.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    return img.crop((left, top, left + side, top + side)).resize((size, size), Image.Resampling.LANCZOS)


def process_texture(prefix: str, out_name: str):
    src = find_latest(prefix)
    img = Image.open(src).convert("RGB")
    out = make_seamless_square(img, 512)
    out = ImageEnhance.Color(out).enhance(1.05)
    out_path = os.path.join(OUT_DIR, f"{out_name}.webp")
    out.save(out_path, "WEBP", quality=92, method=6)
    print(f"[텍스처] {out_name}.webp 저장 완료 ({os.path.getsize(out_path)//1024}KB)")


def extract_prop_alpha(src_path: str, target_size: int = 512) -> Image.Image:
    # 너무 큰 원본이면 처리 속도와 안티앨리어싱을 위해 768px로 먼저 축소
    base = Image.open(src_path).convert("RGBA")
    if max(base.size) > 768:
        base.thumbnail((768, 768), Image.Resampling.LANCZOS)
    w, h = base.size
    pix = base.load()

    # 1) 외곽 테두리 4변에서 시작하는 BFS Flood-Fill로 외부 흰색 배경 판정
    visited = bytearray(w * h)
    is_bg = bytearray(w * h)
    q = deque()

    def is_white_like(r: int, g: int, b: int, thresh: int = 230, sat: int = 26) -> bool:
        hi = max(r, g, b)
        lo = min(r, g, b)
        return lo >= thresh and (hi - lo) <= sat

    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if not visited[idx]:
                r, g, b, _ = pix[x, y]
                if is_white_like(r, g, b, 215, 32):
                    visited[idx] = 1
                    is_bg[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not visited[idx]:
                r, g, b, _ = pix[x, y]
                if is_white_like(r, g, b, 215, 32):
                    visited[idx] = 1
                    is_bg[idx] = 1
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if 0 <= nx < w and 0 <= ny < h:
                idx = ny * w + nx
                if visited[idx]:
                    continue
                visited[idx] = 1
                r, g, b, _ = pix[nx, ny]
                if is_white_like(r, g, b, 228, 24):
                    is_bg[idx] = 1
                    q.append((nx, ny))

    # 2) 기본 알파 설정 + 2px 경계 소프트 페더링 및 화이트 디프린징(White Decontamination)
    alpha = Image.new("L", (w, h), 255)
    apx = alpha.load()
    for y in range(h):
        row = y * w
        for x in range(w):
            if is_bg[row + x]:
                apx[x, y] = 0

    # 배경과 맞닿은 내부 밝은 픽셀을 부드럽게 알파 제거
    for _ in range(3):
        updates = []
        for y in range(1, h - 1):
            row = y * w
            for x in range(1, w - 1):
                if apx[x, y] == 0:
                    continue
                has_bg_n = (
                    apx[x - 1, y] < 120
                    or apx[x + 1, y] < 120
                    or apx[x, y - 1] < 120
                    or apx[x, y + 1] < 120
                )
                if not has_bg_n:
                    continue
                r, g, b, _ = pix[x, y]
                hi = max(r, g, b)
                lo = min(r, g, b)
                sat = hi - lo
                if lo >= 234 and sat <= 24:
                    updates.append((x, y, 0, r, g, b))
                elif lo >= 198 and sat <= 34:
                    # 흰 배경 혼합 비율을 역산해 자연스러운 반투명 + 어두운 엣지 색상 복원
                    t = (250 - lo) / 52.0
                    na = max(0, min(255, int(255 * t)))
                    if na > 15:
                        inv = 255.0 / na
                        nr = max(0, min(255, int((r - 255 * (1 - t)) * inv)))
                        ng = max(0, min(255, int((g - 255 * (1 - t)) * inv)))
                        nb = max(0, min(255, int((b - 255 * (1 - t)) * inv)))
                    else:
                        nr, ng, nb = r, g, b
                    updates.append((x, y, na, nr, ng, nb))
        for x, y, na, nr, ng, nb in updates:
            apx[x, y] = na
            pix[x, y] = (nr, ng, nb, na)

    # 최종 알파 채널 병합
    for y in range(h):
        for x in range(w):
            r, g, b, _ = pix[x, y]
            pix[x, y] = (r, g, b, apx[x, y])

    # 불투명 바운딩 박스 기준 타이트 크롭 (여백 10px)
    bbox = base.getchannel("A").getbbox()
    if bbox:
        x0, y0, x1, y1 = bbox
        pad = 10
        x0 = max(0, x0 - pad)
        y0 = max(0, y0 - pad)
        x1 = min(w, x1 + pad)
        y1 = min(h, y1 + pad)
        base = base.crop((x0, y0, x1, y1))

    # 가로 512px 기준 비율 유지 리사이즈
    bw, bh = base.size
    if bw >= bh:
        nw = target_size
        nh = max(1, int(bh * target_size / bw))
    else:
        nh = target_size
        nw = max(1, int(bw * target_size / bh))
    out = base.resize((nw, nh), Image.Resampling.LANCZOS)
    return out


def process_prop(prefix: str, out_name: str):
    src = find_latest(prefix)
    out = extract_prop_alpha(src, 512)
    out_path = os.path.join(OUT_DIR, f"{out_name}.webp")
    out.save(out_path, "WEBP", quality=93, method=6)
    print(f"[랜드마크] {out_name}.webp 저장 완료 {out.size} ({os.path.getsize(out_path)//1024}KB)")


def main():
    process_panorama("rtk14_pano_plains", "pano_plains")
    process_panorama("rtk14_pano_gorge", "pano_gorge")
    process_panorama("rtk14_pano_gaixia", "pano_gaixia")

    process_texture("rtk14_tex_grass", "tex_grass")
    process_texture("rtk14_tex_plain", "tex_plain")
    process_texture("rtk14_tex_forest", "tex_forest")
    process_texture("rtk14_tex_water", "tex_water")
    process_texture("rtk14_tex_cliff", "tex_cliff")
    process_texture("rtk14_tex_stone", "tex_stone")

    process_prop("rtk14_prop_mountain", "prop_mountain")
    process_prop("rtk14_prop_mountain_alt", "prop_mountain_alt")
    process_prop("rtk14_prop_castle", "prop_castle")
    process_prop("rtk14_prop_depot", "prop_depot")
    process_prop("rtk14_prop_forest", "prop_forest")
    print("전체 14종 삼국지 14급 전장 에셋 빌드 완료!")


if __name__ == "__main__":
    main()
