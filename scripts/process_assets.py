import json
import os
import shutil
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

WORKSPACE = r"C:\Users\TNT\Desktop\阿狸大聚会"
ARTIFACT_DIR = r"C:\Users\TNT\.gemini\antigravity\brain\fe3867ec-6bd5-4eb5-8100-02e00fe24baf"
RAW_GEN_DIR = os.path.join(WORKSPACE, "assets", "generated_raw")
OUT_CARDS_DIR = os.path.join(WORKSPACE, "assets", "processed", "cards")
OUT_RULE_DIR = os.path.join(WORKSPACE, "assets", "processed", "rulebook")

CARD_W, CARD_H = 600, 840
MARGIN_X, MARGIN_Y = 20, 20  # uniform crisp white card border around printed inner frame
RULE_W, RULE_H = 1100, 1450

os.makedirs(RAW_GEN_DIR, exist_ok=True)
for sub in ["characters", "game", "roles", "hp", "backs"]:
    os.makedirs(os.path.join(OUT_CARDS_DIR, sub), exist_ok=True)
os.makedirs(OUT_RULE_DIR, exist_ok=True)

# 1. Copy verified Nano Banana 3 outputs into assets/generated_raw/
NANO_BANANA_MAP = {
    "hp_2": "hp_2_1797332863820.jpg",
    "hp_1": "hp_1_1797332853331.jpg",
    "hp_0": "hp_0_1797332861170.jpg",
    "skill_haopai_wanjian": "skill_haopai_wanjian_1797332795617.jpg",
    "equip_jinfutou": "equip_jinfutou_fixed_1797332882424.jpg",
    "equip_shizizuo": "equip_shizizuo_fixed_1797332977094.jpg",
    "equip_jia": "equip_jia_fixed_1797332866580.jpg",
    "skill_mimi": "skill_mimi_fixed_1797333227263.jpg",
    "skill_shiguanglvxing": "skill_shiguanglvxing_fixed_1797333307475.jpg",
    "skill_nvshen": "skill_nvshen_fixed_1797333395788.jpg",
    "char_chuipaopao": "char_chuipaopao_fixed_1797333250106.jpg",
    "equip_yuji": "yuji_fixed_1797333642332.jpg",
    "char_feixiang": "feixiang_fixed_1797333655589.jpg",
    "char_aishangni": "aishangni_fixed_1797333710931.jpg",
}

overrides = {}
for key, fname in NANO_BANANA_MAP.items():
    src = os.path.join(ARTIFACT_DIR, fname)
    dst = os.path.join(RAW_GEN_DIR, f"{key}.jpg")
    if os.path.exists(src):
        shutil.copy2(src, dst)
        overrides[key] = dst
    elif os.path.exists(dst):
        overrides[key] = dst
    else:
        raise FileNotFoundError(f"Missing Nano Banana 3 output: {src}")


def load_cv2_unicode(path):
    data = np.fromfile(path, dtype=np.uint8)
    img = cv2.imdecode(data, cv2.IMREAD_COLOR)
    if img is None:
        raise RuntimeError(f"Failed to read image: {path}")
    return img


def save_webp_pil(pil_img, out_path, quality=92):
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    pil_img.save(out_path, format="WEBP", quality=quality, method=6)


def detect_inner_artwork_bbox(bgr):
    """Detect the printed card area inside the outer white scanner margin."""
    h, w = bgr.shape[:2]
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    # Non-white pixels (card print has colored borders/yellow bars/art)
    # Use a gentle threshold + saturation check so light-colored illustrations still count
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    mask = ((gray < 242) | (hsv[:, :, 1] > 18)).astype(np.uint8) * 255
    # Remove tiny dust speckles
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (7, 7))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (15, 15)))

    # Project rows and columns: require at least 15% non-white pixels along the card span
    row_frac = mask.mean(axis=1) / 255.0
    col_frac = mask.mean(axis=0) / 255.0

    ys = np.where(row_frac > 0.15)[0]
    xs = np.where(col_frac > 0.15)[0]
    if len(ys) < h * 0.5 or len(xs) < w * 0.5:
        return 0, 0, w, h

    y0, y1 = int(ys[0]), int(ys[-1]) + 1
    x0, x1 = int(xs[0]), int(xs[-1]) + 1
    return x0, y0, x1, y1


def deskew_if_needed(bgr):
    """Deskew subtle scan tilt (0.2 deg to 3.5 deg) based on the printed card contour."""
    h, w = bgr.shape[:2]
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    mask = ((gray < 240) | (hsv[:, :, 1] > 20)).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (25, 25)))
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not contours:
        return bgr
    largest = max(contours, key=cv2.contourArea)
    if cv2.contourArea(largest) < h * w * 0.45:
        return bgr
    rect = cv2.minAreaRect(largest)
    angle = rect[2]
    # Normalize angle to [-45, 45]
    if angle < -45:
        angle += 90
    elif angle > 45:
        angle -= 90
    if 0.2 <= abs(angle) <= 3.5:
        center = (w / 2.0, h / 2.0)
        M = cv2.getRotationMatrix2D(center, angle, 1.0)
        rotated = cv2.warpAffine(
            bgr, M, (w, h),
            flags=cv2.INTER_CUBIC,
            borderMode=cv2.BORDER_CONSTANT,
            borderValue=(255, 255, 255),
        )
        return rotated
    return bgr


def patch_parchment_text_card(src_path, out_path, lines, is_skill_card=False):
    """Cleanly restore parchment text box and re-typeset corrected text for the 6 minor typo cards."""
    bgr = load_cv2_unicode(src_path)
    bgr = deskew_if_needed(bgr)
    x0, y0, x1, y1 = detect_inner_artwork_bbox(bgr)
    inner = bgr[y0:y1, x0:x1].copy()
    ih, iw = inner.shape[:2]

    # Locate the parchment text region: between ~69% and ~92.5% of printed height
    # Find exact dark ink pixels inside [0.71*ih : 0.915*ih, 0.05*iw : 0.95*iw]
    # Note: for skill cards (#19 礼物), preserve bottom-right red "技能" label (x > 0.78*iw, y > 0.855*ih)
    ty0, ty1 = int(ih * 0.705), int(ih * 0.918)
    tx0, tx1 = int(iw * 0.055), int(iw * 0.945)
    roi = inner[ty0:ty1, tx0:tx1]
    rh, rw = roi.shape[:2]

    # Detect dark black text pixels (low brightness & low saturation)
    hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
    gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)
    text_mask = ((gray < 145) & (hsv[:, :, 1] < 110)).astype(np.uint8) * 255
    if is_skill_card:
        # Exclude only the red "技能" label in bottom-right corner
        text_mask[int(rh * 0.77):, int(rw * 0.77):] = 0

    # Dilate text mask generously so anti-aliased edges are completely removed
    k = max(9, int(iw * 0.008) | 1)
    text_mask = cv2.dilate(text_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)), iterations=2)

    # Inpaint using Telea to preserve the authentic warm watercolor parchment gradient & grain!
    cleaned_roi = cv2.inpaint(roi, text_mask, inpaintRadius=max(11, k), flags=cv2.INPAINT_TELEA)
    # Slight bilateral smoothing only where text was inpainted to blend grain seamlessly
    smooth_roi = cv2.GaussianBlur(cleaned_roi, (0, 0), sigmaX=2.2)
    alpha = cv2.GaussianBlur(text_mask.astype(np.float32) / 255.0, (0, 0), sigmaX=2.0)[..., None]
    blended_roi = (cleaned_roi * (1 - alpha * 0.45) + smooth_roi * (alpha * 0.45)).astype(np.uint8)
    inner[ty0:ty1, tx0:tx1] = blended_roi

    # Convert to PIL and draw crisp bold Chinese text matching original card style
    pil_inner = Image.fromarray(cv2.cvtColor(inner, cv2.COLOR_BGR2RGB))
    draw = ImageDraw.Draw(pil_inner)

    font_path = r"C:\Windows\Fonts\msyhbd.ttc"
    if not os.path.exists(font_path):
        font_path = r"C:\Windows\Fonts\simhei.ttf"

    # Match font size based on number of lines and max line length
    n_lines = len(lines)
    max_chars = max(len(l) for l in lines)
    max_text_w = int(iw * 0.825)
    base_size = int(iw * (0.043 if n_lines <= 3 else (0.040 if n_lines == 4 else 0.036)))
    font_size = min(base_size, int(max_text_w / max(max_chars, 1) * 1.04))
    line_gap = int(font_size * (1.46 if n_lines <= 3 else (1.36 if n_lines == 4 else 1.28)))

    font = ImageFont.truetype(font_path, font_size)

    # Center text block vertically inside the parchment box
    box_top = int(ih * 0.725)
    box_bottom = int(ih * 0.905)
    total_text_h = (n_lines - 1) * line_gap + font_size
    start_y = box_top + max(0, (box_bottom - box_top - total_text_h) // 2)
    start_x = int(iw * 0.088)

    ink_color = (22, 18, 14)
    for idx, line in enumerate(lines):
        y = start_y + idx * line_gap
        draw.text((start_x, y), line, fill=ink_color, font=font)

    # Paste patched inner back onto original canvas and save
    out_bgr = bgr.copy()
    out_bgr[y0:y1, x0:x1] = cv2.cvtColor(np.array(pil_inner), cv2.COLOR_RGB2BGR)
    ok, buf = cv2.imencode(".jpg", out_bgr, [cv2.IMWRITE_JPEG_QUALITY, 95])
    if not ok:
        raise RuntimeError(f"Failed to encode {out_path}")
    buf.tofile(out_path)
    return out_path


# 2. Apply parchment-clean typographic patches for the 6 remaining single-char typo cards
TYPO_PATCHES = [
    ("skill_liwu", 19, True, [
        "出牌阶段，对除你外，装备区里有武器牌",
        "的一名角色使用，该角色需对其攻击范围内",
        "你指定的另一名角色使用一张[杀]，否则",
        "将武器交给你。",
    ]),
    ("char_yutian", 52, False, [
        "摸牌阶段，你可额外摸一张牌。",
        "出牌阶段你可以指定另一名角色选择一种花色，",
        "抽取你的一张手牌并亮出，若此牌与所选花色",
        "不吻合，则你对该角色造成1点伤害。然后不论",
        "结果，该角色都获得此牌。每回合限用一次。",
    ]),
    ("char_dengdai", 57, False, [
        "你每受到1点伤害，可摸两张牌，将其中一张交",
        "给任意一名角色，然后将另一张交给任意一名",
        "角色。",
    ]),
    ("char_gudanzhan", 59, False, [
        "在轮到你摸牌时，可以选择放弃摸牌，",
        "从两名（最多就是两名）其他玩家手里，",
        "每名角色抽一张牌。",
    ]),
    ("char_riguang", 61, False, [
        "出牌时，你可以把自己的手牌发给任意角色，",
        "发两张或者以上就自己恢复1点体力，但是最",
        "多只能恢复1点。",
    ]),
    ("char_yaowang", 68, False, [
        "出牌阶段，你可以弃掉任意数量的牌，然后摸",
        "取等量的牌，每回合限用一次。",
        "锁定技：其他角色在你濒死状态下对你[球]时，",
        "你额外回复1点体力。",
    ]),
]

for key, scan_num, is_skill, lines in TYPO_PATCHES:
    src = os.path.join(WORKSPACE, "卡牌图片", "游戏规则卡及卡牌卡面", f"CamScanner 12-14-2026 17.12_{scan_num}.jpg")
    dst = os.path.join(RAW_GEN_DIR, f"{key}_patched.jpg")
    patch_parchment_text_card(src, dst, lines, is_skill_card=is_skill)
    overrides[key] = dst
    print(f"Patched typo card: {key} -> {dst}")


def standardize_card_front(src_path, out_path):
    """Crop white scanner margin, deskew, fit into uniform 600x840 rounded white-border card."""
    bgr = load_cv2_unicode(src_path)
    bgr = deskew_if_needed(bgr)
    x0, y0, x1, y1 = detect_inner_artwork_bbox(bgr)
    inner = bgr[y0:y1, x0:x1]

    target_iw = CARD_W - 2 * MARGIN_X
    target_ih = CARD_H - 2 * MARGIN_Y

    pil_inner = Image.fromarray(cv2.cvtColor(inner, cv2.COLOR_BGR2RGB))
    pil_inner = pil_inner.resize((target_iw, target_ih), Image.Resampling.LANCZOS)

    # Create uniform rounded mask for inner printed area (smooth clean corners)
    inner_mask = Image.new("L", (target_iw, target_ih), 0)
    ImageDraw.Draw(inner_mask).rounded_rectangle(
        [0, 0, target_iw - 1, target_ih - 1], radius=14, fill=255
    )

    canvas = Image.new("RGB", (CARD_W, CARD_H), (252, 250, 245))
    canvas.paste(pil_inner, (MARGIN_X, MARGIN_Y), inner_mask)
    save_webp_pil(canvas, out_path, quality=92)


def standardize_card_back(src_path, out_path):
    """Standardize full-bleed card backs to exact 600x840."""
    bgr = load_cv2_unicode(src_path)
    bgr = deskew_if_needed(bgr)
    # Trim any tiny edge scan artifact (1.5% trim on each side)
    h, w = bgr.shape[:2]
    tx, ty = int(w * 0.015), int(h * 0.015)
    cropped = bgr[ty:h - ty, tx:w - tx]
    pil_img = Image.fromarray(cv2.cvtColor(cropped, cv2.COLOR_BGR2RGB))
    # Center-crop to exact 5:7 ratio before resizing
    cw, ch = pil_img.size
    target_ratio = CARD_W / CARD_H
    cur_ratio = cw / ch
    if cur_ratio > target_ratio:
        new_w = int(ch * target_ratio)
        left = (cw - new_w) // 2
        pil_img = pil_img.crop((left, 0, left + new_w, ch))
    else:
        new_h = int(cw / target_ratio)
        top = (ch - new_h) // 2
        pil_img = pil_img.crop((0, top, cw, top + new_h))
    pil_img = pil_img.resize((CARD_W, CARD_H), Image.Resampling.LANCZOS)
    save_webp_pil(pil_img, out_path, quality=92)


def split_rulebook_spreads(spreads):
    """Detect center gutter on each double-page spread and export 12 single pages in Flipbook reading order."""
    pages_out = []
    for sp in spreads:
        src = os.path.join(WORKSPACE, sp["source_image"].replace("/", os.sep))
        bgr = load_cv2_unicode(src)
        h, w = bgr.shape[:2]

        # Find center gutter X near [0.475*w, 0.525*w] using vertical gradient / minimum brightness (staple/crease)
        gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)
        search_l = int(w * 0.475)
        search_r = int(w * 0.525)
        band = gray[int(h * 0.08):int(h * 0.92), search_l:search_r]
        # Spine crease is darker or has stronger vertical edge
        col_score = band.mean(axis=0)
        gutter_x = search_l + int(np.argmin(col_score))

        # Slight trim of bottom shadow bar if present (for spreads 4,5,6 that have dark gray table strip at bottom)
        # Detect bottom dark shadow strip
        bottom_band = gray[int(h * 0.88):, :].mean(axis=1)
        y_end = h
        for dy in range(len(bottom_band)):
            if bottom_band[dy] < 185 and sp["spread_id"] in ("rule_spread_4", "rule_spread_5", "rule_spread_6"):
                y_end = int(h * 0.88) + dy
                break
        # Keep at least 92% of height so page numbers at bottom corners are NEVER cut off!
        y_end = max(y_end, int(h * 0.945))

        for side, meta in [("left", sp["left_page"]), ("right", sp["right_page"])]:
            if side == "left":
                crop = bgr[0:y_end, 0:gutter_x]
            else:
                crop = bgr[0:y_end, gutter_x:w]

            pil_page = Image.fromarray(cv2.cvtColor(crop, cv2.COLOR_BGR2RGB))
            # Resize cleanly to uniform Flipbook single-page dimensions (1100 x 1450)
            # Use slight contain-fit with warm parchment fill if aspect differs slightly
            pw, ph = pil_page.size
            scale = min(RULE_W / pw, RULE_H / ph)
            nw, nh = int(pw * scale), int(ph * scale)
            resized = pil_page.resize((nw, nh), Image.Resampling.LANCZOS)

            # Sample corner color for seamless background fill
            corner_rgb = tuple(int(v) for v in np.median(np.array(pil_page)[:20, :20].reshape(-1, 3), axis=0))
            page_canvas = Image.new("RGB", (RULE_W, RULE_H), corner_rgb)
            page_canvas.paste(resized, ((RULE_W - nw) // 2, (RULE_H - nh) // 2))

            pnum = meta["page_num"]
            fname = f"page_{pnum:02d}.webp"
            out_path = os.path.join(OUT_RULE_DIR, fname)
            save_webp_pil(page_canvas, out_path, quality=90)
            pages_out.append({
                "page_num": pnum,
                "label": meta["label"],
                "content": meta["content"],
                "image": f"assets/processed/rulebook/{fname}",
                "source_spread": sp["source_image"],
                "side": side,
                "gutter_x": gutter_x,
            })

    pages_out.sort(key=lambda x: x["page_num"])
    return pages_out


# 3. Process all assets from cards_manifest.json
manifest_path = os.path.join(WORKSPACE, "cards_manifest.json")
with open(manifest_path, "r", encoding="utf-8") as f:
    manifest = json.load(f)

# Card backs
back_map = {
    "role": (manifest["card_backs"]["role"], "assets/processed/cards/backs/back_role.webp"),
    "game": (manifest["card_backs"]["game"], "assets/processed/cards/backs/back_game.webp"),
    "character": (manifest["card_backs"]["character"], "assets/processed/cards/backs/back_character.webp"),
}
for k, (rel_src, rel_dst) in back_map.items():
    standardize_card_back(
        os.path.join(WORKSPACE, rel_src.replace("/", os.sep)),
        os.path.join(WORKSPACE, rel_dst.replace("/", os.sep)),
    )
manifest["processed_card_backs"] = {k: v[1] for k, v in back_map.items()}
print("Standardized 3 card backs.")

# Roles (4)
for r in manifest["roles"]:
    rel_dst = f"assets/processed/cards/roles/{r['id']}.webp"
    src = os.path.join(WORKSPACE, r["front_image"].replace("/", os.sep))
    standardize_card_front(src, os.path.join(WORKSPACE, rel_dst.replace("/", os.sep)))
    r["processed_front_image"] = rel_dst
    r["processed_back_image"] = back_map["role"][1]
print(f"Standardized {len(manifest['roles'])} role cards.")

# Characters (34)
for ch in manifest["characters"]:
    cid = ch["id"]
    rel_dst = f"assets/processed/cards/characters/{cid}.webp"
    src = overrides.get(cid, os.path.join(WORKSPACE, ch["front_image"].replace("/", os.sep)))
    standardize_card_front(src, os.path.join(WORKSPACE, rel_dst.replace("/", os.sep)))
    ch["processed_front_image"] = rel_dst
    ch["processed_back_image"] = back_map["character"][1]
    if cid in overrides:
        ch["face_corrected"] = True
print(f"Standardized {len(manifest['characters'])} character cards.")

# Game card designs (32 + 1 好牌万箭齐发 variant)
design_to_proc = {}
for g in manifest["game_card_designs"]:
    gid = g["id"]
    rel_dst = f"assets/processed/cards/game/{gid}.webp"
    src = overrides.get(gid, os.path.join(WORKSPACE, g["front_image"].replace("/", os.sep)))
    standardize_card_front(src, os.path.join(WORKSPACE, rel_dst.replace("/", os.sep)))
    g["processed_front_image"] = rel_dst
    g["processed_back_image"] = back_map["game"][1]
    design_to_proc[gid] = rel_dst
    if gid in overrides:
        g["face_corrected"] = True
    if gid == "skill_haopai":
        alt_dst = "assets/processed/cards/game/skill_haopai_wanjian.webp"
        standardize_card_front(
            overrides["skill_haopai_wanjian"],
            os.path.join(WORKSPACE, alt_dst.replace("/", os.sep)),
        )
        g["alt_variant_wanjian"] = {
            "processed_front_image": alt_dst,
            "description": "出牌阶段，对除你以外的所有角色使用。目标角色需依次打出一张[闪]，否则该角色受到1点伤害。",
        }

for inst in manifest["game_card_instances"]:
    inst["processed_front_image"] = design_to_proc[inst["design_id"]]
    inst["processed_back_image"] = back_map["game"][1]
    if inst["design_id"] == "skill_haopai":
        inst["alt_wanjian_front_image"] = "assets/processed/cards/game/skill_haopai_wanjian.webp"
print(f"Standardized {len(manifest['game_card_designs'])} game card designs + 1 万箭齐发 variant.")

# HP card faces (0..5)
hp_sources = {
    5: os.path.join(WORKSPACE, "卡牌图片/游戏规则卡及卡牌卡面/CamScanner 12-14-2026 17.12_77.jpg".replace("/", os.sep)),
    4: os.path.join(WORKSPACE, "卡牌图片/游戏规则卡及卡牌卡面/CamScanner 12-14-2026 17.12_74.jpg".replace("/", os.sep)),
    3: os.path.join(WORKSPACE, "卡牌图片/游戏规则卡及卡牌卡面/CamScanner 12-14-2026 17.12_75.jpg".replace("/", os.sep)),
    2: overrides["hp_2"],
    1: overrides["hp_1"],
    0: overrides["hp_0"],
}
processed_hp = {}
for hp_val, src in hp_sources.items():
    rel_dst = f"assets/processed/cards/hp/hp_{hp_val}.webp"
    standardize_card_front(src, os.path.join(WORKSPACE, rel_dst.replace("/", os.sep)))
    processed_hp[str(hp_val)] = rel_dst
manifest["processed_hp_faces"] = processed_hp
for item in manifest["hp_faces_inventory"]:
    hv = str(item["hp"])
    item["processed_image"] = processed_hp[hv]
    if item["hp"] in (0, 1, 2):
        item["status"] = "generated_nano_banana_3"
print("Standardized 6 HP faces (0..5).")

# Rulebook spreads -> 12 single pages
rule_pages = split_rulebook_spreads(manifest["rulebook_spreads"])
manifest["processed_rulebook_pages"] = rule_pages
print(f"Split and standardized {len(rule_pages)} rulebook single pages.")

manifest["version"] = "2.0.0-stage2-processed"
manifest["processed_specs"] = {
    "card_dimensions": [CARD_W, CARD_H],
    "card_format": "webp",
    "rulebook_page_dimensions": [RULE_W, RULE_H],
    "rulebook_format": "webp",
}

with open(manifest_path, "w", encoding="utf-8") as f:
    json.dump(manifest, f, ensure_ascii=False, indent=2)

print("ALL STAGE 2 ASSETS PROCESSED & MANIFEST UPDATED!")
