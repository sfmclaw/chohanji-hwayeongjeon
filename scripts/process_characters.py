#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
첨부된 24종의 여걸 전신·반전신 일러스트를 무손실로 가공하여
public/assets/characters/<id>_full.webp (투명 전신) 및
public/assets/characters/<id>_bust.webp (384x384 상반신 초상)로 생성하고,
어두운 옻칠 배경(#13100d) 위의 검수 시트 2장을 출력하는 스크립트.
"""

import io
import os
import glob
import zipfile
import unicodedata
from collections import deque
from PIL import Image, ImageDraw, ImageFont, ImageFilter

UPLOAD_ROOT = "/home/antigravity/upload"
OUT_DIR = "/home/antigravity/sfmclaw/chohanji-hwayeongjeon/public/assets/characters"
QA_DIR = "/tmp/chohanji_qa"

# 24인 정확한 NFC 파일명 ↔ 캐릭터 ID 매핑
CHARACTER_MAP = [
    ("yuji", "우희", "초선.jpg", None),
    ("xiangxue", "항설", "[패도]_관은병(속옷차림).jpg", None),
    ("fanling", "범령", "[패도]_왕이(속옷차림).jpg", None),
    ("yulian", "우연", "[패도]_대교(속옷차림).jpg", None),
    ("chuyue", "초월", "[패도]_소교(속옷차림).jpg", None),
    ("xiangying", "항영", "[패도]_장씨(속옷차림).jpg", None),
    ("jilan", "계란", "[패도]_추씨(속옷차림).jpg", None),
    ("huanchuji", "환초희", "[12대전판]_이병아(속옷차림).jpg", None),
    ("lvzhi", "여치", "IMG_0434.jpg", None),
    ("xufu", "허부", "17.zip", "17.png"),
    ("qiji", "척희", "1795666502765.jpg", None),
    ("lvxu", "여수", "[패도]_손상향(비키니아머).jpg", None),
    ("boji", "박희", "[패도]_채염(속옷차림).jpg", None),
    ("huangsulian", "황소연", "[패도]_황월영(속옷차림).jpg", None),
    ("luyuan", "노원공주", "[패도]_신헌영(속옷차림).jpg", None),
    ("yinji", "인희", "[패도]_보연사(속옷차림).jpg", None),
    ("zhaoji", "조희", "[12대전판]_방춘매(속옷차림).png", None),
    ("guanfuren", "관부인", "[12대전판]_반금련(속옷차림).png", None),
    ("yingyinman", "영음만", "1795666504999.jpg", None),
    ("ziyingfei", "자영비조씨", "[패도]_조절(속옷차림).png", None),
    ("baqinger", "파청아", "[패도]_하후씨(속옷차림).jpg", None),
    ("moduyanji", "모돈연지", "[패도]_손노반(속옷차림).jpg", None),
    ("tianliuer", "전류아", "[패도]_견희(속옷차림).jpg", None),
    ("weitai", "위태부인", "[패도]_오국태(속옷차림).png", None),
]

# 흰 모피·흰 비단 의상이 있는 캐릭터는 외곽 플러드필 허용치를 보수적으로 설정
SENSITIVE_IDS = {"lvzhi", "qiji", "boji", "yingyinman"}


def build_upload_index():
    index = {}
    for path in glob.glob(os.path.join(UPLOAD_ROOT, "*", "*")):
        nfc = unicodedata.normalize("NFC", os.path.basename(path))
        index[nfc] = path
    return index


def remove_white_bg_floodfill(im: Image.Image, cid: str) -> Image.Image:
    """외곽 4변 시드 8방향 플러드필 + 순백 폐쇄 배경 정밀 투명화 + 프린지 감산."""
    rgb = im.convert("RGB")
    w, h = rgb.size
    px = rgb.load()

    # 외곽 배경 판정 임계값 (흰 모피·흰 비단 캐릭터는 보수적)
    bg_min = 236 if cid not in SENSITIVE_IDS else 244
    bg_sat = 16 if cid not in SENSITIVE_IDS else 10

    def is_outer_bg(r, g, b):
        mn = min(r, g, b)
        mx = max(r, g, b)
        return mn >= bg_min and (mx - mn) <= bg_sat

    bg_mask = bytearray(w * h)
    q = deque()

    # 4변 경계 시드 등록
    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if not bg_mask[idx]:
                r, g, b = px[x, y]
                if is_outer_bg(r, g, b):
                    bg_mask[idx] = 1
                    q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            idx = y * w + x
            if not bg_mask[idx]:
                r, g, b = px[x, y]
                if is_outer_bg(r, g, b):
                    bg_mask[idx] = 1
                    q.append((x, y))

    # 8방향 연결 BFS 플러드필
    dirs = ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, -1), (-1, 1), (1, 1))
    while q:
        cx, cy = q.popleft()
        for dx, dy in dirs:
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if not bg_mask[nidx]:
                    r, g, b = px[nx, ny]
                    if is_outer_bg(r, g, b):
                        bg_mask[nidx] = 1
                        q.append((nx, ny))

    # 닫힌 순백 구멍 선별 투명화 (피부 하이라이트는 제외, 어두운 머리카락/의상/끈 사이의 순백 틈 제거)
    hole_min = 240 if cid != "lvzhi" else 249
    hole_sat = 14 if cid != "lvzhi" else 5
    min_hole_area = 35 if cid != "lvzhi" else 180

    visited_hole = bytearray(w * h)
    for y in range(1, h - 1):
        row = y * w
        for x in range(1, w - 1):
            idx = row + x
            if bg_mask[idx] or visited_hole[idx]:
                continue
            r, g, b = px[x, y]
            if min(r, g, b) >= hole_min and (max(r, g, b) - min(r, g, b)) <= hole_sat:
                comp = []
                border_dark = 0
                border_skin = 0
                border_total = 0
                hq = deque([(x, y)])
                visited_hole[idx] = 1
                while hq:
                    cx, cy = hq.popleft()
                    comp.append((cx, cy))
                    for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < w and 0 <= ny < h:
                            nidx = ny * w + nx
                            if not bg_mask[nidx] and not visited_hole[nidx]:
                                nr, ng, nb = px[nx, ny]
                                if min(nr, ng, nb) >= hole_min and (max(nr, ng, nb) - min(nr, ng, nb)) <= hole_sat:
                                    visited_hole[nidx] = 1
                                    hq.append((nx, ny))
                                else:
                                    border_total += 1
                                    lum = (nr + ng + nb) / 3.0
                                    if lum < 135:
                                        border_dark += 1
                                    elif nr > ng + 10 and ng > nb + 4 and lum > 170:
                                        border_skin += 1
                if len(comp) >= min_hole_area:
                    dark_ratio = border_dark / max(1, border_total)
                    skin_ratio = border_skin / max(1, border_total)
                    is_hair_gap = (cid != "lvzhi" and dark_ratio >= 0.45 and skin_ratio < 0.25)
                    is_big_bg_gap = (cid not in SENSITIVE_IDS and skin_ratio < 0.65 and len(comp) >= 450)
                    is_med_dark_gap = (cid != "lvzhi" and len(comp) >= 120 and dark_ratio >= 0.20 and skin_ratio < 0.50)
                    if is_hair_gap or is_big_bg_gap or is_med_dark_gap:
                        for cx, cy in comp:
                            bg_mask[cy * w + cx] = 1

    # 배경으로 판정된 영역 주변의 1px 순백 안티에일리어싱 테두리 추가 정리
    grow_candidates = []
    edge_min = 228 if cid not in SENSITIVE_IDS else 238
    edge_sat = 18 if cid not in SENSITIVE_IDS else 10
    for y in range(1, h - 1):
        row = y * w
        for x in range(1, w - 1):
            idx = row + x
            if bg_mask[idx]:
                continue
            r, g, b = px[x, y]
            if min(r, g, b) >= edge_min and (max(r, g, b) - min(r, g, b)) <= edge_sat:
                if (bg_mask[idx - 1] or bg_mask[idx + 1] or bg_mask[idx - w] or bg_mask[idx + w]):
                    grow_candidates.append(idx)
    for idx in grow_candidates:
        bg_mask[idx] = 1

    # RGBA 생성 및 경계 소프트 알파 + 흰색 프린지 감산(Color Decontamination)
    rgba = rgb.convert("RGBA")
    out_px = rgba.load()

    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            if bg_mask[idx]:
                r, g, b = px[x, y]
                out_px[x, y] = (r, g, b, 0)
            else:
                adj_bg = 0
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and bg_mask[ny * w + nx]:
                        adj_bg += 1
                if adj_bg > 0:
                    r, g, b = px[x, y]
                    lum = (r + g + b) / 3.0
                    sat = max(r, g, b) - min(r, g, b)
                    if lum >= 205 and sat <= 28:
                        alpha_f = max(0.18, min(1.0, (252.0 - lum) / 62.0 + (0.20 if sat > 14 else 0.0)))
                        nr = max(0, min(255, int((r - (1.0 - alpha_f) * 255.0) / alpha_f)))
                        ng = max(0, min(255, int((g - (1.0 - alpha_f) * 255.0) / alpha_f)))
                        nb = max(0, min(255, int((b - (1.0 - alpha_f) * 255.0) / alpha_f)))
                        out_px[x, y] = (nr, ng, nb, int(alpha_f * 255))
                    elif lum >= 180 and sat <= 20:
                        out_px[x, y] = (r, g, b, 200)

    # 알파 경계 미세 스무딩
    alpha = rgba.getchannel("A")
    soft = alpha.filter(ImageFilter.GaussianBlur(radius=0.7))
    a_px = alpha.load()
    s_px = soft.load()
    for y in range(h):
        for x in range(w):
            orig = a_px[x, y]
            if 0 < orig < 255:
                a_px[x, y] = min(orig, s_px[x, y])
    rgba.putalpha(alpha)
    return rgba


def make_bust_crop(rgba: Image.Image, size: int = 384, cid: str = "") -> Image.Image:
    """불투명 바운딩 박스 기준 상단(머리장식 포함 얼굴~가슴 상단)을 정방형으로 정밀 크롭."""
    alpha = rgba.getchannel("A")
    bbox = alpha.getbbox()
    if not bbox:
        return rgba.resize((size, size), Image.Resampling.LANCZOS)
    bx0, by0, bx1, by1 = bbox
    bw = bx1 - bx0
    bh = by1 - by0
    w, h = rgba.size

    # 기본 크롭 높이: 전체 높이의 48% (얼굴과 화려한 머리장식, 어깨가 모두 자연스럽게 들어오도록)
    # 완전 전신(영음만)은 비율이 작으므로 34%, 앉은 자세(환초희)는 56% 조정
    if cid == "yingyinman":
        crop_side = int(bh * 0.34)
        top_offset = max(0, by0 - int(crop_side * 0.04))
    elif cid == "huanchuji":
        crop_side = int(bh * 0.56)
        top_offset = max(0, by0 - int(crop_side * 0.03))
    else:
        crop_side = int(bh * 0.46)
        top_offset = max(0, by0 - int(crop_side * 0.04))

    crop_side = max(240, min(crop_side, max(w, h)))
    # 얼굴 중심 가로 오프셋 (상단 35% 영역의 무게중심으로 보정)
    head_y1 = min(h, by0 + max(10, int(bh * 0.36)))
    head_alpha = alpha.crop((0, by0, w, head_y1))
    hw, hh = head_alpha.size
    hpx = head_alpha.load()
    sum_x = 0.0
    sum_w = 0.0
    for yy in range(0, hh, 3):
        for xx in range(0, hw, 3):
            av = hpx[xx, yy]
            if av > 40:
                sum_x += xx * av
                sum_w += av
    cx = int(sum_x / sum_w) if sum_w > 0 else (bx0 + bx1) // 2

    x0 = cx - crop_side // 2
    y0 = top_offset
    x1 = x0 + crop_side
    y1 = y0 + crop_side

    # 캔버스 밖은 투명 패딩으로 처리해 잘림이나 비율 왜곡 방지
    canvas = Image.new("RGBA", (crop_side, crop_side), (0, 0, 0, 0))
    sx0 = max(0, x0)
    sy0 = max(0, y0)
    sx1 = min(w, x1)
    sy1 = min(h, y1)
    if sx1 > sx0 and sy1 > sy0:
        piece = rgba.crop((sx0, sy0, sx1, sy1))
        canvas.paste(piece, (sx0 - x0, sy0 - y0))

    # 코에이 초상 액자 어울림용 어두운 칠기 그라데이션 배경에 합성
    bg = Image.new("RGBA", (size, size), (24, 19, 15, 255))
    bdraw = ImageDraw.Draw(bg)
    for yy in range(size):
        t = yy / max(1, size - 1)
        r = int(46 - 24 * t)
        g = int(34 - 18 * t)
        b = int(26 - 14 * t)
        bdraw.line([(0, yy), (size, yy)], fill=(r, g, b, 255))
    fg = canvas.resize((size, size), Image.Resampling.LANCZOS)
    bg.alpha_composite(fg)
    return bg.convert("RGB")


def save_qa_sheets(results):
    os.makedirs(QA_DIR, exist_ok=True)
    cols, rows = 4, 3
    cell_w, cell_h = 300, 420
    pad = 16
    for sheet_idx in range(2):
        chunk = results[sheet_idx * 12 : (sheet_idx + 1) * 12]
        sw = cols * cell_w + (cols + 1) * pad
        sh = rows * cell_h + (rows + 1) * pad
        sheet = Image.new("RGBA", (sw, sh), (19, 16, 13, 255))
        draw = ImageDraw.Draw(sheet)
        for i, (cid, kor, full_im) in enumerate(chunk):
            c = i % cols
            r = i // cols
            x = pad + c * (cell_w + pad)
            y = pad + r * (cell_h + pad)
            # 셀 테두리(금박) 및 은은한 배경
            draw.rectangle([x, y, x + cell_w, y + cell_h], fill=(32, 26, 21, 255), outline=(145, 114, 58, 255), width=2)
            # 전신 하단 접지 배치
            fit = full_im.copy()
            fit.thumbnail((cell_w - 16, cell_h - 46), Image.Resampling.LANCZOS)
            fx = x + (cell_w - fit.width) // 2
            fy = y + (cell_h - 34) - fit.height
            sheet.alpha_composite(fit, (fx, fy))
            draw.rectangle([x, y + cell_h - 34, x + cell_w, y + cell_h], fill=(16, 12, 9, 235))
            draw.text((x + 12, y + cell_h - 24), f"{cid} ({len(cid)})", fill=(239, 229, 209, 255))
        out_path = os.path.join(QA_DIR, f"qa_sheet_{sheet_idx + 1}.png")
        sheet.convert("RGB").save(out_path, "PNG")
        print(f"QA sheet saved: {out_path}")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    index = build_upload_index()
    print(f"Indexed {len(index)} uploaded files.")
    results = []

    for cid, kor, filename, zip_inner in CHARACTER_MAP:
        if filename not in index:
            raise FileNotFoundError(f"Missing uploaded file for {cid} ({kor}): {filename}")
        src_path = index[filename]

        if zip_inner:
            with zipfile.ZipFile(src_path) as z:
                raw_png = z.read(zip_inner)
                rgba = Image.open(io.BytesIO(raw_png)).convert("RGBA")
                # 허부 원본 배경본(17.jpg)도 원본 해상도 최고 화질로 별도 저장
                if "17.jpg" in z.namelist():
                    alt_im = Image.open(io.BytesIO(z.read("17.jpg"))).convert("RGB")
                    alt_path = os.path.join(OUT_DIR, f"{cid}_alt_bg.webp")
                    alt_im.save(alt_path, "WEBP", quality=95, method=6)
                    print(f"  saved alt bg: {alt_path} ({alt_im.size})")
                mode_tag = "ZIP-RGBA"
        else:
            raw_im = Image.open(src_path)
            if raw_im.mode == "RGBA":
                rgba = raw_im.convert("RGBA")
                mode_tag = "ORIG-RGBA"
            else:
                rgba = remove_white_bg_floodfill(raw_im, cid)
                mode_tag = "FLOODFILL-RGBA"

        # 전신 크기: 원본 최대 해상도 그대로 보존 (1024px 제한 해제), WebP quality 96
        full_out = rgba.copy()
        full_path = os.path.join(OUT_DIR, f"{cid}_full.webp")
        full_out.save(full_path, "WEBP", quality=96, method=6)

        # 상반신 초상 512x512 고해상도
        bust_out = make_bust_crop(rgba, 512, cid)
        bust_path = os.path.join(OUT_DIR, f"{cid}_bust.webp")
        bust_out.save(bust_path, "WEBP", quality=95, method=6)

        alpha = full_out.getchannel("A")
        hist = alpha.histogram()
        total = full_out.width * full_out.height
        trans_pct = sum(hist[:10]) / total * 100
        print(f"[{mode_tag:14s}] {cid:12s} ({kor}) -> full={full_out.size}, trans={trans_pct:.1f}%")
        results.append((cid, kor, full_out))

    save_qa_sheets(results)
    print(f"Done! Total processed: {len(results)} heroines.")


if __name__ == "__main__":
    main()
