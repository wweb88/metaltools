#!/usr/bin/env python3
"""
Extracts structured, bilingual (ES/EN) game data directly from a local
Metalstorm installation (Epic Games / Windows) into public/assets/files/game-data.json.

Zero external dependencies (Python 3 stdlib only).

Usage:
    python scripts/extract-game-data.py
    python scripts/extract-game-data.py --game-dir "D:\\Program Files\\Epic Games\\Metalstorm" --out public/assets/files/game-data.json
"""

import argparse
import datetime
from decimal import Decimal, ROUND_HALF_UP
import io
import json
import os
import re
import struct
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:
    from PIL import Image
except ImportError:
    Image = None  # type: ignore[assignment]

RKEY = [0x9D, 0x1A, 0x97, 0x14, 0x91, 0x0E, 0x8B, 0x08]

ROLE_FULL = {
    "LGT": "Light Fighter",
    "MED": "Medium Fighter",
    "HVY": "Heavy Fighter",
    "INT": "Interceptor",
    "ATK": "Attack",
}

RESOURCE_MAP = {
    "AirCombatResources.AirframeUpgradeParts": "airframe",
    "AirCombatResources.EngineUpgradeParts": "engine",
    "AirCombatResources.AvionicsUpgradeParts": "avionics",
    "AirCombatResources.CannonUpgradeParts": "cannon",
    "AirCombatResources.MissileUpgradeParts": "missile",
    "AirCombatResources.RocketUpgradeParts": "rocket",
    "AirCombatResources.FusionCores": "fusionCores",
    "AirCombatResources.Soft": "silver",
}

PART_ICON_BUNDLES: Dict[str, str] = {
    "airframe": "unity-bundled-assets_icons_currency_icon-currency-upgrade-fuselage-rendered_png",
    "engine": "unity-bundled-assets_icons_currency_icon-currency-upgrade-engines-rendered_png",
    "avionics": "unity-bundled-assets_icons_currency_icon-currency-upgrade-avionics-rendered_png",
    "cannon": "unity-bundled-assets_icons_currency_icon-currency-upgrade-cannons-rendered_png",
    "missile": "unity-bundled-assets_icons_currency_icon-currency-upgrade-missiles-rendered_png",
    "rocket": "unity-bundled-assets_icons_currency_icon-currency-upgrade-rockets-rendered_png",
    "fusionCores": "unity-bundled-assets_icons_currency_icon-currency-upgrade-cpu-rendered_png",
}

TRACK_LABELS: Dict[str, Dict[str, str]] = {
    "fuselage": {"es": "Fuselaje", "en": "Fuselage"},
    "engines": {"es": "Motores", "en": "Engines"},
    "avionics": {"es": "Aviónica", "en": "Avionics"},
    "cannons-assault": {"es": "Cañones de asalto", "en": "Assault Cannons"},
    "cannons-precision": {"es": "Cañones de precisión", "en": "Precision Cannons"},
    "cannons-assault-gun-pod": {"es": "Contenedor de cañón", "en": "Gun Pod"},
    "cannons-assault-gun-pod-no-aimassist": {"es": "Contenedor de cañón", "en": "Gun Pod"},
    "cannons-precision-gun-pod": {"es": "Contenedor de cañón", "en": "Gun Pod"},
    "missile-ir": {"es": "Misiles IR", "en": "IR Missiles"},
    "missile-ar": {"es": "Misiles AR (Radar)", "en": "AR Missiles"},
    "missile-sar": {"es": "Misiles SAR", "en": "SAR Missiles"},
    "missile-br": {"es": "Misiles BR", "en": "Beam-Riding Missiles"},
    "rockets": {"es": "Cohetes", "en": "Rockets"},
}

# Explicit asset filename overrides where game slug differs from repo filename
ICON_OVERRIDES: Dict[str, str] = {
    "a6": "jet-a6e-icon-solid.png",
    "draken": "jet-saab35-draken-icon-solid.png",
    "f106": "jet-f106a-icon-solid.png",
    "f15c-v2": "jet-f15c-icon-solid.png",
    "f16-v2": "jet-f16-icon-solid.png",
    "f18-v2": "jet-f18c-icon-solid.png",
    "f4-v2": "jet-f4-icon-solid.png",
    "f5-v2": "jet-f5-icon-solid.png",
    "ja37": "jet-ja37di-viggen-icon-solid.png",
    "jas39": "jet-jas39e-gripen-icon-solid.png",
    "mig21-v2": "jet-mig21-icon-solid.png",
    "mig23-v3": "jet-mig23-icon-solid.png",
    "mig31-v2": "jet-mig31-icon-solid.png",
    "mirage-f1": "jet-mirage-f1c-icon-solid.png",
    "rafale": "jet-rafale-b-icon-solid.png",
    "su27-v2": "jet-su27-icon-solid.png",
    "typhoon-v2": "jet-typhoon-icon-solid.png",
}

IMAGE_BIG_OVERRIDES: Dict[str, str] = {
    "f18-v2": "FA-18.png",
    "f18f": "FA-18F.png",
    "jf17": "Jf-17.png",
    "mirage-2000": "MIRAGE.png",
    "mirage-f1": "F1.png",
    "mirage-iii": "M.III.png",
    "draken": "J35.png",
    "jaguar": "GR3.png",
    "rafale": "F3-R.png",
    "tornado": "TORNADO.png",
    "typhoon-v2": "FGR4.png",
}

# Explicit aircraft designation overrides where display convention differs from game strings
DESIGNATION_OVERRIDES: Dict[str, str] = {}

DEFAULT_DOWNLOAD_DIR = (
    Path(os.environ.get("USERPROFILE", str(Path.home())))
    / "AppData"
    / "LocalLow"
    / "Starform"
    / "Metalstorm"
    / "content-download"
    / "aircombat"
)


def deobf(data: bytes) -> bytes:
    """Reverse Metalstorm manifest obfuscation (byte reversal + cyclic 8-byte key)."""
    return bytes((RKEY[j % 8] - b) & 0xFF for j, b in enumerate(data[::-1]))


def unpack_msgpack(buf: bytes, pos: int = 0) -> Tuple[Any, int]:
    """Pure-Python MessagePack decoder supporting maps, arrays, ints, floats, bins, strings."""
    b = buf[pos]
    pos += 1
    if b <= 0x7F:
        return b, pos
    if b >= 0xE0:
        return b - 256, pos
    if 0x80 <= b <= 0x8F:
        n = b & 0x0F
        d = {}
        for _ in range(n):
            k, pos = unpack_msgpack(buf, pos)
            v, pos = unpack_msgpack(buf, pos)
            d[k] = v
        return d, pos
    if 0x90 <= b <= 0x9F:
        n = b & 0x0F
        a = []
        for _ in range(n):
            v, pos = unpack_msgpack(buf, pos)
            a.append(v)
        return a, pos
    if 0xA0 <= b <= 0xBF:
        n = b & 0x1F
        return buf[pos : pos + n].decode("utf-8", "replace"), pos + n
    if b == 0xC0:
        return None, pos
    if b == 0xC2:
        return False, pos
    if b == 0xC3:
        return True, pos
    if b == 0xC4:
        n = buf[pos]
        return buf[pos + 1 : pos + 1 + n], pos + 1 + n
    if b == 0xC5:
        n = struct.unpack_from(">H", buf, pos)[0]
        return buf[pos + 2 : pos + 2 + n], pos + 2 + n
    if b == 0xC6:
        n = struct.unpack_from(">I", buf, pos)[0]
        return buf[pos + 4 : pos + 4 + n], pos + 4 + n
    if b == 0xCA:
        return struct.unpack_from(">f", buf, pos)[0], pos + 4
    if b == 0xCB:
        return struct.unpack_from(">d", buf, pos)[0], pos + 8
    if b == 0xCC:
        return buf[pos], pos + 1
    if b == 0xCD:
        return struct.unpack_from(">H", buf, pos)[0], pos + 2
    if b == 0xCE:
        return struct.unpack_from(">I", buf, pos)[0], pos + 4
    if b == 0xCF:
        return struct.unpack_from(">Q", buf, pos)[0], pos + 8
    if b == 0xD0:
        return struct.unpack_from(">b", buf, pos)[0], pos + 1
    if b == 0xD1:
        return struct.unpack_from(">h", buf, pos)[0], pos + 2
    if b == 0xD2:
        return struct.unpack_from(">i", buf, pos)[0], pos + 4
    if b == 0xD3:
        return struct.unpack_from(">q", buf, pos)[0], pos + 8
    if b == 0xD9:
        n = buf[pos]
        return buf[pos + 1 : pos + 1 + n].decode("utf-8", "replace"), pos + 1 + n
    if b == 0xDA:
        n = struct.unpack_from(">H", buf, pos)[0]
        return buf[pos + 2 : pos + 2 + n].decode("utf-8", "replace"), pos + 2 + n
    if b == 0xDB:
        n = struct.unpack_from(">I", buf, pos)[0]
        return buf[pos + 4 : pos + 4 + n].decode("utf-8", "replace"), pos + 4 + n
    if b == 0xDC:
        n = struct.unpack_from(">H", buf, pos)[0]
        pos += 2
        a = []
        for _ in range(n):
            v, pos = unpack_msgpack(buf, pos)
            a.append(v)
        return a, pos
    if b == 0xDD:
        n = struct.unpack_from(">I", buf, pos)[0]
        pos += 4
        a = []
        for _ in range(n):
            v, pos = unpack_msgpack(buf, pos)
            a.append(v)
        return a, pos
    if b == 0xDE:
        n = struct.unpack_from(">H", buf, pos)[0]
        pos += 2
        d = {}
        for _ in range(n):
            k, pos = unpack_msgpack(buf, pos)
            v, pos = unpack_msgpack(buf, pos)
            d[k] = v
        return d, pos
    if b == 0xDF:
        n = struct.unpack_from(">I", buf, pos)[0]
        pos += 4
        d = {}
        for _ in range(n):
            k, pos = unpack_msgpack(buf, pos)
            v, pos = unpack_msgpack(buf, pos)
            d[k] = v
        return d, pos
    raise ValueError(f"Unknown msgpack type byte {hex(b)} at offset {pos - 1}")


TAG_RE = re.compile(r"<[^>]+>")
WS_RE = re.compile(r"\s+")


PLACEHOLDER_RE = re.compile(r"%\$[A-Za-z0-9_:.\-]+%?")
COOLDOWN_TAIL_RE = re.compile(
    r"\s*(?:Tiempo de espera|Recarga|Cooldown)\s*:\s*%\$[A-Za-z0-9_:.\-]+%?\s*\.?\s*",
    re.IGNORECASE,
)


def strip_rich_text(text: Optional[str]) -> str:
    if not text:
        return ""
    cleaned = TAG_RE.sub("", text)
    cleaned = COOLDOWN_TAIL_RE.sub(" ", cleaned)
    cleaned = PLACEHOLDER_RE.sub("—", cleaned)
    cleaned = WS_RE.sub(" ", cleaned).strip()
    return cleaned


ABILITY_TOKEN_RE = re.compile(r"%\$([A-Za-z0-9_:\-]+)(%?)")

FRACTION_FIELDS = {
    "bonusPercent",
    "burnRateDecreasePercent",
    "damageCapPercent",
    "damageIncreasePercent",
    "damageOverTime",
    "damageResistancePercent",
    "decelReduction",
    "disruptionPercent",
    "disruptionBonus",
    "efficiencyPercent",
    "fuelPercent",
    "healPercent",
    "healthAmount",
    "heatThresholdPercent",
    "lockRangeBonus",
    "lockRangeResistancePercent",
    "lockSpeedBonus",
    "maxDamageResistancePercent",
    "maxHeatOverage",
    "maxLockRangeBonus",
    "minDamageResistancePercent",
    "percentOfLastDamage",
    "turnRateBoost",
    "fuelGainPerSecond",
}


def fmt_num(val: Any) -> str:
    if isinstance(val, str):
        return val
    v = float(val)
    sign = "-" if v < 0 else ""
    av = abs(v)
    if abs(av - round(av)) < 1e-4:
        return f"{sign}{int(round(av))}"
    # Guard against float32 slightly-under representations (e.g. 5.62499985 -> 5.625 -> 5.63)
    d = Decimal(str(round(av + 1e-6, 4))).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    s = format(d, "f").rstrip("0").rstrip(".")
    return f"{sign}{s}" if s != "0" else "0"


def pick_lvl(vals: Any, idx: int) -> Any:
    if not isinstance(vals, list):
        return vals
    if not vals:
        return 0
    return vals[min(max(idx, 0), len(vals) - 1)]


def extract_values(raw: Any) -> List[Any]:
    if isinstance(raw, dict) and "values" in raw:
        v = raw["values"]
        return v if isinstance(v, list) else [v]
    if isinstance(raw, list):
        return raw
    return [raw]


def collect_srk(obj: Any, out: Optional[Dict[str, List[Dict[str, Any]]]] = None) -> Dict[str, List[Dict[str, Any]]]:
    if out is None:
        out = {}
    if isinstance(obj, dict):
        srk = obj.get("stringReplacementKey")
        if srk:
            out.setdefault(srk, []).append(obj)
        for v in obj.values():
            collect_srk(v, out)
    elif isinstance(obj, list):
        for it in obj:
            collect_srk(it, out)
    return out


def resolve_ability_token(
    cfg: Dict[str, Any],
    tok: str,
    lvl_idx: int,
    lang: str,
    srks: Optional[Dict[str, List[Dict[str, Any]]]] = None,
) -> Tuple[Optional[str], bool]:
    is_upgrade = False
    clean_tok = tok
    if clean_tok.startswith("upgrade:"):
        is_upgrade = True
        clean_tok = clean_tok[len("upgrade:") :]
    elif ":upgrade:" in clean_tok:
        is_upgrade = True
        clean_tok = clean_tok.replace(":upgrade:", ":", 1)

    use_idx = lvl_idx + 1 if is_upgrade else lvl_idx
    ab_lim = cfg.get("abilityLimit") if isinstance(cfg.get("abilityLimit"), dict) else {}

    # 1. Legacy simple tokens
    if clean_tok in ("cooldown_replacements", "cooldown_upgrade_replacements"):
        idx = lvl_idx + 1 if "upgrade" in clean_tok else lvl_idx
        vals = extract_values(ab_lim.get("maxActiveTimeBasedCooldown") or ab_lim.get("cooldown") or [0])
        unit = " s" if lang == "es" else "s"
        return fmt_num(pick_lvl(vals, idx)) + unit, False
    if clean_tok == "cooldown":
        vals = extract_values(ab_lim.get("maxActiveTimeBasedCooldown") or ab_lim.get("cooldown") or [0])
        return fmt_num(pick_lvl(vals, use_idx)), False
    if clean_tok == "effect_timer_replacements":
        vals = extract_values(cfg.get("effectTimer") or [0])
        unit = " s" if lang == "es" else "s"
        return fmt_num(pick_lvl(vals, use_idx)) + unit, False
    if clean_tok == "duration":
        vals = extract_values(cfg.get("effectTimer") or [0])
        return fmt_num(pick_lvl(vals, use_idx)), False
    if clean_tok in ("effect_duration_replacement", "effect_duration_upgrade_replacement"):
        idx = lvl_idx + 1 if "upgrade" in clean_tok else lvl_idx
        if ab_lim.get("juiceBurnRate"):
            burn = float(pick_lvl(extract_values(ab_lim["juiceBurnRate"]), idx))
            dur = 100.0 / burn if burn > 0 else 0.0
            return fmt_num(dur), False
        vals = extract_values(cfg.get("effectTimer") or [0])
        return fmt_num(pick_lvl(vals, idx)), False
    if clean_tok in ("meter_rate_replacementx", "meter_rate_upgrade_replacementx"):
        idx = lvl_idx + 1 if "upgrade" in clean_tok else lvl_idx
        vals = extract_values(ab_lim.get("meterCost") or [600])
        base = float(vals[0]) if vals else 600.0
        cur = float(pick_lvl(vals, idx))
        rate = base / cur if cur > 0 else 1.0
        return fmt_num(rate) + "x", False
    if clean_tok in ("triggered_action_window_replacements", "triggered_action_window_upgrade_replacements"):
        idx = lvl_idx + 1 if "upgrade" in clean_tok else lvl_idx
        for cera in cfg.get("conditionalEventResponseActions") or []:
            gera = (cera or {}).get("gameEventResponseAction") or {}
            for act in gera.get("actions") or []:
                if (
                    isinstance(act, dict)
                    and act.get("_t", "").endswith(".TriggerEffectTimerAction")
                    and act.get("duration")
                ):
                    vals = extract_values(act["duration"])
                    unit = " s" if lang == "es" else "s"
                    return fmt_num(pick_lvl(vals, idx)) + unit, False
        return None, False
    if clean_tok in (
        "effect1_replacement",
        "effect1_upgrade_replacement",
        "effect1b_replacement",
        "effect1b_upgrade_replacement",
    ):
        idx = lvl_idx + 1 if "upgrade" in clean_tok else lvl_idx
        is_b = "1b_" in clean_tok
        effs = cfg.get("activeEffects") or []
        if effs:
            eff = (effs[0] or {}).get("effect") or {}
            etype = eff.get("_t", "").split(".")[-1]
            fields = ("accelerationBonus",) if is_b else ("healPercent", "fuelGainPerSecond", "degreesPerSecondBonus", "topSpeedBonus")
            for fk in fields:
                if fk in eff:
                    v = float(pick_lvl(extract_values(eff[fk]), idx))
                    if fk in ("healPercent", "fuelGainPerSecond") or etype == "ThrustBonusEffect":
                        v *= 100.0
                    return fmt_num(v), False
        return None, False

    # 2. Additional double value containers (exact key match)
    addl = cfg.get("additionalStringReplacementDoubleValueContainers")
    if isinstance(addl, dict) and clean_tok in addl:
        vals = extract_values(addl[clean_tok])
        return fmt_num(pick_lvl(vals, use_idx)), False

    # 3. Structured <srk>:<kind>:<field>
    parts = clean_tok.split(":")
    if len(parts) >= 3:
        key, kind, field = parts[0], parts[1], parts[2]
        if srks is None:
            srks = collect_srk(cfg)
        for obj in srks.get(key, []):
            if kind == "effect" and isinstance(obj.get("effect"), dict):
                target = obj["effect"]
            elif kind == "condition" and isinstance(obj.get("condition"), dict):
                target = obj["condition"]
            elif kind == "event" and isinstance(obj.get("event"), dict):
                target = obj["event"]
            elif kind == "action":
                target = obj
            else:
                target = obj.get(kind) if isinstance(obj.get(kind), dict) else obj

            if not isinstance(target, dict):
                continue

            matched_field: Optional[str] = None
            glued_suffix = ""
            div_1000 = False
            if field in target:
                matched_field = field
            elif field == "disruptionPercent" and "disruptionBonus" in target:
                matched_field = "disruptionBonus"
            elif field.endswith("Km") and field[:-2] in target:
                matched_field = field[:-2]
                div_1000 = True
            else:
                for suf in ("m", "s", "x"):
                    if field.endswith(suf) and field[:-1] in target:
                        matched_field = field[:-1]
                        glued_suffix = suf
                        break

            if matched_field is None:
                continue

            vals = extract_values(target[matched_field])
            v = float(pick_lvl(vals, use_idx))
            ttype = target.get("_t", "").split(".")[-1]
            strip_bogus_pct = False

            if div_1000:
                v /= 1000.0
            elif matched_field in FRACTION_FIELDS:
                v *= 100.0
            elif matched_field in ("topSpeedBonus", "accelerationBonus"):
                if ttype == "ThrustBonusEffect":
                    v *= 100.0
                else:
                    strip_bogus_pct = True
            elif matched_field == "degreesPerSecondBonus":
                strip_bogus_pct = True
            elif matched_field == "healthValue":
                if target.get("isPercent"):
                    v *= 100.0

            return fmt_num(v) + glued_suffix, strip_bogus_pct

    return None, False


def render_ability_text(
    cfg: Dict[str, Any],
    raw_text: Optional[str],
    lvl_idx: int,
    lang: str,
    srks: Optional[Dict[str, List[Dict[str, Any]]]] = None,
) -> str:
    if not raw_text:
        return ""
    if srks is None:
        srks = collect_srk(cfg)

    def repl(m: re.Match[str]) -> str:
        tok, pct = m.group(1), m.group(2)
        val, strip_bogus = resolve_ability_token(cfg, tok, lvl_idx, lang, srks=srks)
        if val is None:
            return "—"
        if pct and not strip_bogus:
            return val + "%"
        return val

    out = ABILITY_TOKEN_RE.sub(repl, raw_text)
    out = out.replace("<sup>2</sup>", "²")
    out = TAG_RE.sub("", out)
    out = out.replace("\u00a0", " ")
    out = WS_RE.sub(" ", out).strip()
    return out


def _split_upgrade_detail(raw_text: str) -> Optional[Tuple[str, str]]:
    if not raw_text or "%$" not in raw_text:
        return None
    left = raw_text.split("<sprite")[0].strip()
    left = left.replace("<sup>2</sup>", "²")
    left = TAG_RE.sub("", left)
    left = left.replace("\u00a0", " ")
    left = WS_RE.sub(" ", left).strip()
    colon_pos = left.find(":")
    ph_pos = left.find("%$")
    if colon_pos != -1 and (ph_pos == -1 or colon_pos < ph_pos):
        label, val_tpl = left.split(":", 1)
        return label.strip(), val_tpl.strip()
    m = re.match(r"^(.*?)\s*([+-]?\s*%\$.*)$", left)
    if m:
        return m.group(1).strip(), m.group(2).strip()
    return None


def extract_ability_level_bonuses(
    cfg: Dict[str, Any],
    loc_es: Dict[str, str],
    loc_en: Dict[str, str],
    max_lv: int,
) -> List[Dict[str, Any]]:
    srks = collect_srk(cfg)
    bonuses: List[Dict[str, Any]] = []
    seen_keys = set()

    for detail_field in ("upgradeDetail1", "upgradeDetail2"):
        raw_key = cfg.get(detail_field)
        # Critical guard: loc-en-US.config maps "" -> "Alpha Brake"
        if not raw_key:
            continue
        raw_en = loc_en.get(raw_key, "") or ""
        raw_es = loc_es.get(raw_key, "") or raw_en
        if "%$" not in raw_es and "%$" not in raw_en:
            continue

        split_es = _split_upgrade_detail(raw_es)
        split_en = _split_upgrade_detail(raw_en)
        if not split_es and not split_en:
            continue
        label_es, tpl_es = split_es if split_es else split_en  # type: ignore[misc]
        label_en, tpl_en = split_en if split_en else split_es  # type: ignore[misc]

        vals_es: List[str] = []
        vals_en: List[str] = []
        for i in range(max_lv):
            v_es = render_ability_text(cfg, tpl_es, i, "es", srks=srks).rstrip(".")
            v_en = render_ability_text(cfg, tpl_en, i, "en", srks=srks).rstrip(".")
            if "effect_duration_replacement" in tpl_es and not re.search(r"(?:s|sec)$", v_es, re.IGNORECASE):
                v_es = f"{v_es} s"
            if "effect_duration_replacement" in tpl_en and not re.search(r"(?:s|sec)$", v_en, re.IGNORECASE):
                v_en = f"{v_en}s"
            vals_es.append(v_es)
            vals_en.append(v_en)

        if not vals_es and not vals_en:
            continue

        dedup_sig = (label_en.lower(), tuple(vals_en))
        if dedup_sig in seen_keys:
            continue
        seen_keys.add(dedup_sig)

        bonuses.append(
            {
                "label": {"es": label_es, "en": label_en},
                "values": {"es": vals_es, "en": vals_en},
            }
        )

    return bonuses


def resolve_trait_text(tdef: Dict[str, Any], raw_text: Optional[str]) -> str:
    if not raw_text:
        return ""
    repl_map = tdef.get("descriptionReplacementValues") or {}

    def repl(m: re.Match[str]) -> str:
        tok, pct = m.group(1), m.group(2)
        matched_key: Optional[str] = None
        glued_suffix = ""
        if tok in repl_map:
            matched_key = tok
        else:
            for suf in ("x", "m", "s"):
                if tok.endswith(suf) and tok[:-1] in repl_map:
                    matched_key = tok[:-1]
                    glued_suffix = suf
                    break
        if matched_key is None:
            return "—"
        val_str = str(repl_map[matched_key])
        if pct:
            return f"{val_str}%{glued_suffix}"
        if "percent" in matched_key.lower():
            return f"{val_str}%{glued_suffix}"
        return f"{val_str}{glued_suffix}"

    out = ABILITY_TOKEN_RE.sub(repl, raw_text)
    out = out.replace("<sup>2</sup>", "²")
    out = TAG_RE.sub("", out)
    out = out.replace("\u00a0", " ")
    out = WS_RE.sub(" ", out).strip()
    return out


DATAINFO_LEGACY_TO_SLUG: Dict[str, str] = {
    "f3r": "rafale",
    "tornado": "tornado",
    "mirage": "mirage-2000",
    "fgr4": "typhoon-v2",
    "f1": "mirage-f1",
    "miii": "mirage-iii",
    "j35": "draken",
    "gr3": "jaguar",
    "fa18": "f18-v2",
    "fa18f": "f18f",
    "f5": "f5-v2",
    "f4": "f4-v2",
    "f15": "f15c-v2",
    "f16": "f16-v2",
    "f14": "f14d",
    "f106": "f106",
    "mig21": "mig21-v2",
    "mig23": "mig23-v3",
    "mig31": "mig31-v2",
    "su27": "su27-v2",
    "su35": "su35s",
}

DATAINFO_MOD_ID_TO_KEY: Dict[int, str] = {
    1: "mod:damage-reduction",
    2: "mod:daredevil-agility",
    3: "mod:disruptive-flares",
    4: "mod:ab-fuel-consumption",
    5: "mod:flare-ammo-cdr",
    6: "mod:finishing-cannon",
    7: "mod:corner-speed-range-buff",
    8: "mod:advanced-targeting",
    9: "mod:streak-armor",
    10: "mod:thrust-booster",
}

# Fixed column X centers (at 720px normalized width) for Metalstorm Upgrades 2.0 Build Tool posters
BUILD_POSTER_COL_X_720 = [129, 205, 281, 357, 432, 508, 583, 659]


def decode_tactical_build_image(img_path: Path) -> Tuple[List[List[int]], float]:
    """
    Decode an official Upgrades 2.0 Build Tool poster (2880px wide) into per-track
    branch choices: list of [opt_nv5, opt_nv6, opt_nv7, opt_nv8] where 0=top, 1=bottom.
    Returns (tracks, min_margin).
    """
    if Image is None:
        return [], 0.0
    with Image.open(img_path) as raw:
        im = raw.convert("RGB")
        target_w = 720
        target_h = int(round(im.height * (target_w / im.width)))
        im = im.resize((target_w, target_h), Image.Resampling.BILINEAR)

    w, h = im.size
    px = im.load()
    l14_xs = BUILD_POSTER_COL_X_720[:4]

    row_hits = []
    for y in range(int(h * 0.20), max(int(h * 0.20) + 1, h - 80)):
        hits = 0
        for cx in l14_xs:
            r, g, b = px[cx - 14, y]
            if (max(r, g, b) - min(r, g, b)) > 55 and max(r, g, b) > 130:
                hits += 1
        row_hits.append((y, hits >= 3))

    y_bands: List[Tuple[int, int]] = []
    in_b = False
    st = 0
    for y, ok in row_hits:
        if ok and not in_b:
            in_b = True
            st = y
        elif not ok and in_b:
            in_b = False
            if y - st >= 18:
                y_bands.append((st, y))
    if in_b and (h - 80) - st >= 18:
        y_bands.append((st, h - 80))

    tracks: List[List[int]] = []
    min_overall_margin = 999.0
    for ya, yb in y_bands:
        yc = (ya + yb) // 2
        box_h = yb - ya
        best_dy = int(box_h * 1.15)
        best_s = -1
        for dy_t in range(int(box_h * 0.75), int(box_h * 1.65), 2):
            tot = 0
            for xc in BUILD_POSTER_COL_X_720[4:8]:
                for cy_t in (yc - dy_t, yc + dy_t):
                    if 0 <= cy_t < h:
                        r, g, b = px[xc - 14, cy_t]
                        tot += max(r, g, b) - min(r, g, b)
            if tot > best_s:
                best_s = tot
                best_dy = dy_t

        y_top = yc - best_dy
        y_bot = yc + best_dy
        choices: List[int] = []
        for xc in BUILD_POSTER_COL_X_720[4:8]:
            def box_score(cy: int) -> float:
                s = 0.0
                n = 0
                for dx in (-16, -13, 13, 16):
                    for dy in (-14, -11, 11, 14):
                        yy = max(0, min(h - 1, cy + dy))
                        xx = max(0, min(w - 1, xc + dx))
                        rr, gg, bb = px[xx, yy]
                        s += (max(rr, gg, bb) - min(rr, gg, bb)) + max(rr, gg, bb) * 0.5
                        n += 1
                return s / n

            ts = box_score(y_top)
            bs = box_score(y_bot)
            choices.append(0 if ts > bs else 1)
            margin = abs(ts - bs)
            if margin < min_overall_margin:
                min_overall_margin = margin
        tracks.append(choices)

    return tracks, (0.0 if not tracks else min_overall_margin)


def asset_path_to_bundle(rel_path: str) -> str:
    """Convert Unity asset path like 'jets/f16/icon-card-jet-f16-v2.png' to manifest bundle key."""
    return "unity-bundled-assets_" + rel_path.lower().replace("/", "_").replace(".", "_").replace(" ", "_")


def loc_pair(
    loc_es: Dict[str, str],
    loc_en: Dict[str, str],
    key: Optional[str],
    strip: bool = False,
) -> Dict[str, str]:
    if not key:
        return {"es": "", "en": ""}
    en_val = loc_en.get(key, "") or ""
    es_val = loc_es.get(key, "") or en_val
    if strip:
        es_val = strip_rich_text(es_val)
        en_val = strip_rich_text(en_val)
    return {"es": es_val, "en": en_val}


def format_display_name(designation: str, name: str, name_order: str) -> str:
    desig = (designation or "").strip()
    nm = (name or "").strip()
    if name_order == "nameThenDesignation":
        return f"{nm} {desig}".strip()
    return f"{desig} {nm}".strip()


def resolve_icon(slug: str, icons_dir: Path) -> Optional[str]:
    if not icons_dir.exists():
        return None
    available = {p.name.lower(): p.name for p in icons_dir.iterdir() if p.is_file()}
    if slug in ICON_OVERRIDES and ICON_OVERRIDES[slug].lower() in available:
        return f"/assets/planes/icons/{available[ICON_OVERRIDES[slug].lower()]}"
    candidates = [
        f"jet-{slug}-icon-solid.png",
        f"jet-{slug.replace('-v2', '').replace('-v3', '')}-icon-solid.png",
    ]
    for cand in candidates:
        if cand.lower() in available:
            return f"/assets/planes/icons/{available[cand.lower()]}"
    return None


def resolve_image_big(slug: str, designation: str, images_dir: Path) -> Optional[str]:
    if not images_dir.exists():
        return None
    available = {p.name.lower(): p.name for p in images_dir.iterdir() if p.is_file()}
    if slug in IMAGE_BIG_OVERRIDES and IMAGE_BIG_OVERRIDES[slug].lower() in available:
        return available[IMAGE_BIG_OVERRIDES[slug].lower()]
    norm_desig = designation.replace("/", "").strip()
    candidates = [
        f"{designation}.png",
        f"{norm_desig}.png",
        f"{slug}.png",
        f"{slug.replace('-v2', '').replace('-v3', '')}.png",
    ]
    for cand in candidates:
        if cand.lower() in available:
            return available[cand.lower()]
    return None


def load_json_maybe_obf(path: Path) -> Any:
    raw = path.read_bytes()
    if raw[:1] in (b"{", b"["):
        return json.loads(raw.decode("utf-8"))
    return json.loads(deobf(raw).decode("utf-8"))


def load_manifests(
    bundle_dir: Path,
    download_dir: Optional[Path] = None,
) -> Tuple[Dict[str, Any], Dict[str, Any], Dict[str, Any], str, bool]:
    bm_path = bundle_dir / "bundle-manifest.json"
    if not bm_path.exists():
        raise FileNotFoundError(f"bundle-manifest.json not found in {bundle_dir}")
    bundle_manifest = json.loads(deobf(bm_path.read_bytes()))
    cm_hash = bundle_manifest.get("contentManifestHash", "")
    cm_path = bundle_dir / f"content-manifest-{cm_hash}-v4-ob"
    if not cm_path.exists():
        matches = sorted(bundle_dir.glob("content-manifest-*-v4-ob"))
        if not matches:
            raise FileNotFoundError(f"content-manifest-*-v4-ob not found in {bundle_dir}")
        cm_path = matches[0]
    base_content_manifest = json.loads(deobf(cm_path.read_bytes()))
    active_content_manifest = base_content_manifest
    active_cm_hash = cm_hash
    ota_active = False

    if download_dir is not None:
        dm_path = download_dir / "download-manifest-v8.json"
        if dm_path.exists():
            dm = load_json_maybe_obf(dm_path)
            ota_hash = dm.get("activeContentManifestHash")
            if ota_hash and (download_dir / ota_hash).exists():
                active_content_manifest = load_json_maybe_obf(download_dir / ota_hash)
                active_cm_hash = ota_hash
                ota_active = True

    return bundle_manifest, active_content_manifest, base_content_manifest, active_cm_hash, ota_active


def resolve_entry_path(
    bundle_dir: Path,
    file_map: Dict[str, Any],
    rel_path: str,
    download_dir: Optional[Path] = None,
    base_file_map: Optional[Dict[str, Any]] = None,
) -> Optional[Path]:
    entry = file_map.get(rel_path)
    if entry:
        h = entry["hash"]
        if download_dir is not None:
            ota_path = download_dir / h
            if ota_path.exists():
                return ota_path
        base_path = bundle_dir / f"content-{h}-v4"
        if base_path.exists():
            return base_path
    if base_file_map is not None:
        base_entry = base_file_map.get(rel_path)
        if base_entry:
            base_path = bundle_dir / f"content-{base_entry['hash']}-v4"
            if base_path.exists():
                return base_path
    return None


def load_config(
    bundle_dir: Path,
    file_map: Dict[str, Any],
    name: str,
    download_dir: Optional[Path] = None,
    base_file_map: Optional[Dict[str, Any]] = None,
) -> Any:
    if name not in file_map and (base_file_map is None or name not in base_file_map):
        raise KeyError(f"Config '{name}' missing from content manifest")
    cfg_path = resolve_entry_path(
        bundle_dir,
        file_map,
        name,
        download_dir=download_dir,
        base_file_map=base_file_map,
    )
    if cfg_path is None:
        raise FileNotFoundError(f"Content file missing for '{name}'")
    val, _ = unpack_msgpack(cfg_path.read_bytes())
    return val


def lz4_decompress(src: bytes) -> bytes:
    """Pure-Python LZ4 block decompressor for UnityFS headers and blocks."""
    out = bytearray()
    i = 0
    n = len(src)
    while i < n:
        token = src[i]
        i += 1
        lit = token >> 4
        if lit == 15:
            while True:
                b = src[i]
                i += 1
                lit += b
                if b != 255:
                    break
        out.extend(src[i : i + lit])
        i += lit
        if i >= n:
            break
        off = src[i] | (src[i + 1] << 8)
        i += 2
        ml = (token & 0x0F) + 4
        if ml == 19:
            while True:
                b = src[i]
                i += 1
                ml += b
                if b != 255:
                    break
        start = len(out) - off
        for j in range(ml):
            out.append(out[start + j])
    return bytes(out)


def parse_unityfs_nodes(bundle_path: Path) -> List[Tuple[str, bytes]]:
    """Parse a UnityFS bundle and return [(node_name, node_bytes), ...]."""
    data = bundle_path.read_bytes()
    pos = 0

    def read_cstr() -> str:
        nonlocal pos
        end = data.index(b"\x00", pos)
        s = data[pos:end].decode("utf-8")
        pos = end + 1
        return s

    read_cstr()  # sig
    ver = struct.unpack_from(">I", data, pos)[0]
    pos += 4
    read_cstr()  # unity version
    read_cstr()  # unity revision
    _size, c_info_sz, _u_info_sz, flags = struct.unpack_from(">QIII", data, pos)
    pos += 20
    if ver >= 7:
        pos = (pos + 15) & ~15
    info_at_end = bool(flags & 0x80)
    c_info = data[-c_info_sz:] if info_at_end else data[pos : pos + c_info_sz]
    if not info_at_end:
        pos += c_info_sz
    if flags & 0x200:
        pos = (pos + 15) & ~15
    info = c_info if (flags & 0x3F) == 0 else lz4_decompress(c_info)

    ipos = 16
    bcnt = struct.unpack_from(">I", info, ipos)[0]
    ipos += 4
    blocks = [struct.unpack_from(">IIH", info, ipos + k * 10) for k in range(bcnt)]
    ipos += bcnt * 10
    ncnt = struct.unpack_from(">I", info, ipos)[0]
    ipos += 4
    nodes = []
    for _ in range(ncnt):
        no, ns, _nf = struct.unpack_from(">QQI", info, ipos)
        ipos += 20
        e = info.index(b"\x00", ipos)
        nn = info[ipos:e].decode("utf-8")
        ipos = e + 1
        nodes.append((nn, no, ns))

    stream = bytearray()
    bpos = pos
    for _u_sz, c_sz, bf in blocks:
        ch = data[bpos : bpos + c_sz]
        bpos += c_sz
        stream.extend(ch if (bf & 0x3F) == 0 else lz4_decompress(ch))

    return [(nn, bytes(stream[no : no + ns])) for nn, no, ns in nodes]


def decode_unity_texture(res_s: bytes, w: int, h: int, fmt: int):
    """Decode raw Unity Texture2D bytes (Alpha8, RGBA32, DXT5, BC7) into flipped RGBA PIL Image."""
    if fmt == 25:  # BC7 (DXGI_FORMAT_BC7_UNORM = 98)
        dds = b"DDS " + struct.pack("<7I44x", 124, 0x1 | 0x2 | 0x4 | 0x1000 | 0x80000, h, w, len(res_s), 0, 1)
        dds += struct.pack("<II4s5I", 32, 0x4, b"DX10", 0, 0, 0, 0, 0)
        dds += struct.pack("<5I", 0x1000, 0, 0, 0, 0)
        dds += struct.pack("<5I", 98, 3, 0, 1, 0)
        img = Image.open(io.BytesIO(dds + res_s)).transpose(Image.FLIP_TOP_BOTTOM)
    elif fmt == 4:  # RGBA32
        img = Image.frombytes("RGBA", (w, h), res_s).transpose(Image.FLIP_TOP_BOTTOM)
    elif fmt == 12:  # DXT5
        dds = b"DDS " + struct.pack("<7I44x", 124, 0x1 | 0x2 | 0x4 | 0x1000 | 0x80000, h, w, len(res_s), 0, 1)
        dds += struct.pack("<II4s5I", 32, 0x4, b"DXT5", 0, 0, 0, 0, 0)
        dds += struct.pack("<5I", 0x1000, 0, 0, 0, 0)
        img = Image.open(io.BytesIO(dds + res_s)).transpose(Image.FLIP_TOP_BOTTOM)
    elif fmt == 1:  # Alpha8 -> crisp white RGBA silhouette
        alpha = Image.frombytes("L", (w, h), res_s).transpose(Image.FLIP_TOP_BOTTOM)
        img = Image.new("RGBA", (w, h), (255, 255, 255, 255))
        img.putalpha(alpha)
    else:
        raise ValueError(f"Unsupported Texture2D format {fmt}")
    return img.convert("RGBA")


def find_texture_dims(cab: bytes, res_len: int) -> Tuple[int, int, int]:
    """Locate (width, height, format) inside a Unity serialized CAB file matching res_len."""
    target = struct.pack("<I", res_len)
    start = 0
    fallback = None
    while True:
        idx = cab.find(target, start)
        if idx == -1:
            break
        if idx >= 8 and idx + 12 <= len(cab):
            tw, th, _tcsz, mips, tfmt = struct.unpack_from("<IIIII", cab, idx - 8)
            if 16 <= tw <= 4096 and 16 <= th <= 4096 and mips < 16 and tfmt in (1, 4, 12, 25):
                expected = {
                    1: tw * th,
                    4: tw * th * 4,
                    12: max(1, (tw + 3) // 4) * max(1, (th + 3) // 4) * 16,
                    25: max(1, (tw + 3) // 4) * max(1, (th + 3) // 4) * 16,
                }[tfmt]
                if expected == res_len:
                    return tw, th, tfmt
                if fallback is None:
                    fallback = (tw, th, tfmt)
        start = idx + 1
    if fallback is not None:
        return fallback
    raise ValueError(f"Could not locate Texture2D dimensions for resS length {res_len}")


def extract_unityfs_image(bundle_path: Path):
    """Decode an Alpha8/BC7/RGBA32/DXT5 Texture2D from a UnityFS bundle into a flipped RGBA PIL Image."""
    if Image is None:
        return None
    nodes = parse_unityfs_nodes(bundle_path)
    res_s = next((d for nn, d in nodes if nn.endswith(".resS")), None)
    cab = next(d for nn, d in nodes if not nn.endswith(".resS"))
    if res_s is None:
        return None
    w, h, fmt = find_texture_dims(cab, len(res_s))
    return decode_unity_texture(res_s, w, h, fmt)


def load_hud_sprite_atlas(
    bundle_dir: Path,
    file_map: Dict[str, Any],
    download_dir: Optional[Path] = None,
    base_file_map: Optional[Dict[str, Any]] = None,
):
    """Decode unity-bundled-assets_ui-prefabs_hud_atlas-hud_spriteatlasv2 into (atlas_img, rdm)."""
    if Image is None:
        return None, {}
    atlas_path = resolve_entry_path(
        bundle_dir,
        file_map,
        "unity-bundled-assets_ui-prefabs_hud_atlas-hud_spriteatlasv2",
        download_dir=download_dir,
        base_file_map=base_file_map,
    )
    if atlas_path is None:
        return None, {}
    nodes = parse_unityfs_nodes(atlas_path)
    cab = next(d for nn, d in nodes if not nn.endswith(".resS"))
    res_s = next((d for nn, d in nodes if nn.endswith(".resS")), None)
    if res_s is None:
        return None, {}
    w, h, fmt = find_texture_dims(cab, len(res_s))
    atlas_img = decode_unity_texture(res_s, w, h, fmt)

    # Locate m_PackedSpriteNamesToIndex to jump straight to m_RenderDataMap
    rdm: Dict[bytes, Tuple[float, float, float, float]] = {}
    for idx in range(0, len(cab) - 16, 4):
        cnt = struct.unpack_from("<I", cab, idx)[0]
        if 150 <= cnt <= 1000:
            q = idx + 4
            ok = True
            seen_marker = False
            for _ in range(cnt):
                if q + 4 > len(cab):
                    ok = False
                    break
                slen = struct.unpack_from("<I", cab, q)[0]
                q += 4
                if slen == 0 or slen > 160 or q + slen > len(cab):
                    ok = False
                    break
                s = cab[q : q + slen]
                if not all(32 <= c < 127 for c in s):
                    ok = False
                    break
                if s == b"heat-seeking":
                    seen_marker = True
                q = (q + slen + 3) & ~3
            if ok and seen_marker:
                rcnt = struct.unpack_from("<I", cab, q)[0]
                pos = q + 4
                for _ in range(rcnt):
                    key = cab[pos : pos + 24]
                    rx, ry, rw, rh = struct.unpack_from("<4f", cab, pos + 48)
                    sec_cnt = struct.unpack_from("<I", cab, pos + 104)[0]
                    rdm[key] = (rx, ry, rw, rh)
                    pos += 108 + sec_cnt * 24
                break
    return atlas_img, rdm


def crop_transparent_pad(img, pad_ratio: float = 0.06):
    """Trim empty alpha margins with a small proportional padding."""
    bbox = img.getbbox()
    if not bbox:
        return img
    left, top, right, bottom = bbox
    bw, bh = right - left, bottom - top
    pad = int(round(max(bw, bh) * pad_ratio))
    left = max(0, left - pad)
    top = max(0, top - pad)
    right = min(img.width, right + pad)
    bottom = min(img.height, bottom + pad)
    return img.crop((left, top, right, bottom))


def extract_unityfs_texture(bundle_path: Path, out_png: Path, size_px: int = 128) -> bool:
    """Decode a Texture2D from a UnityFS bundle into an optimized PNG."""
    img = extract_unityfs_image(bundle_path)
    if img is None:
        return False
    if size_px and img.size != (size_px, size_px):
        img = img.resize((size_px, size_px), Image.Resampling.LANCZOS)
    out_png.parent.mkdir(parents=True, exist_ok=True)
    img.save(out_png, format="PNG", optimize=True)
    return True


def safe_float(arr: List[Any], idx: int, default: float = 0.0) -> float:
    if isinstance(arr, list) and 0 <= idx < len(arr) and arr[idx] is not None:
        return float(arr[idx])
    return default


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract Metalstorm game data to JSON.")
    parser.add_argument(
        "--game-dir",
        default=r"D:\Program Files\Epic Games\Metalstorm",
        help="Path to the Metalstorm installation directory",
    )
    parser.add_argument(
        "--out",
        default="public/assets/files/game-data.json",
        help="Output JSON path (relative to repo root or absolute)",
    )
    parser.add_argument(
        "--download-dir",
        default=str(DEFAULT_DOWNLOAD_DIR),
        help="Path to Metalstorm OTA content-download/aircombat cache directory",
    )
    parser.add_argument(
        "--no-ota",
        action="store_true",
        help="Ignore OTA content-download overlay and read base content-bundle only",
    )
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parent.parent
    bundle_dir = Path(args.game_dir) / "Metalstorm_Data" / "content-bundle"
    download_dir: Optional[Path] = None if args.no_ota else Path(args.download_dir)
    out_path = Path(args.out)
    if not out_path.is_absolute():
        out_path = repo_root / out_path

    icons_dir = repo_root / "public" / "assets" / "planes" / "icons"
    images_dir = repo_root / "public" / "assets" / "images" / "planes"
    cards_dir = repo_root / "public" / "assets" / "images" / "planes-cards"

    print(f"Reading Metalstorm bundle: {bundle_dir}")
    bundle_manifest, content_manifest, base_content_manifest, active_cm_hash, ota_active = load_manifests(
        bundle_dir, download_dir=download_dir
    )
    file_map = content_manifest["fileManifestsByRelativePath"]
    base_file_map = base_content_manifest["fileManifestsByRelativePath"]
    active_dl_dir: Optional[Path] = download_dir if ota_active else None
    if ota_active:
        print(f"  OTA overlay active: {download_dir} (manifest {active_cm_hash})")
    else:
        print(f"  Using base content-bundle only (manifest {active_cm_hash})")

    vehicles = load_config(bundle_dir, file_map, "vehicles-aircraft.config", download_dir=active_dl_dir, base_file_map=base_file_map)
    upgrade_tracks = load_config(bundle_dir, file_map, "upgrade-track.config", download_dir=active_dl_dir, base_file_map=base_file_map)
    modules_simple = load_config(bundle_dir, file_map, "modules-simple.config", download_dir=active_dl_dir, base_file_map=base_file_map)
    main_cfg = load_config(bundle_dir, file_map, "config.config", download_dir=active_dl_dir, base_file_map=base_file_map)
    hangar_levels_raw = load_config(bundle_dir, file_map, "Hangar Level.config", download_dir=active_dl_dir, base_file_map=base_file_map)
    _families = load_config(bundle_dir, file_map, "families-generated.config", download_dir=active_dl_dir, base_file_map=base_file_map)
    loc_en = load_config(bundle_dir, file_map, "loc-en-US.config", download_dir=active_dl_dir, base_file_map=base_file_map)["loc-en-US"]["localizedStrings"]
    loc_es = load_config(bundle_dir, file_map, "loc-es-ES.config", download_dir=active_dl_dir, base_file_map=base_file_map)["loc-es-ES"]["localizedStrings"]

    # 1. Resources + official rendered part icons
    parts_dir = repo_root / "public" / "assets" / "images" / "parts"
    extracted_icons = 0
    if Image is None:
        print("  [warn] Pillow not installed — skipping part icon PNG extraction.")
    else:
        for short_key, bundle_name in PART_ICON_BUNDLES.items():
            if bundle_name not in file_map and bundle_name not in base_file_map:
                print(f"  [warn] Icon bundle missing for {short_key}: {bundle_name}")
                continue
            b_path = resolve_entry_path(
                bundle_dir,
                file_map,
                bundle_name,
                download_dir=active_dl_dir,
                base_file_map=base_file_map,
            )
            if b_path is None:
                print(f"  [warn] Icon content file missing for {short_key}: {bundle_name}")
                continue
            if extract_unityfs_texture(b_path, parts_dir / f"{short_key}.png", size_px=128):
                extracted_icons += 1

    resources: Dict[str, Any] = {}
    for cfg_id, short_key in RESOURCE_MAP.items():
        name_key = f"{cfg_id}_name"
        if short_key == "silver":
            icon_url = "/assets/images/silver.png"
        elif short_key in PART_ICON_BUNDLES and (parts_dir / f"{short_key}.png").exists():
            icon_url = f"/assets/images/parts/{short_key}.png"
        else:
            icon_url = None
        resources[short_key] = {
            "configId": cfg_id,
            "name": loc_pair(loc_es, loc_en, name_key),
            "icon": icon_url,
        }
    if extracted_icons:
        print(f"  Extracted {extracted_icons} part icon PNGs -> {parts_dir}")

    # 2. Hangar levels
    hangar_levels = []
    for _, hl in sorted(hangar_levels_raw.items(), key=lambda item: item[1].get("index", 0)):
        hangar_levels.append(
            {
                "level": int(hl.get("index", 0)),
                "incrementalCost": int(hl.get("incrementalCost", 0)),
                "cumulativeCost": int(hl.get("cumulativeCost", 0)),
                "planesRequired": int(hl.get("planesRequired", 0)),
            }
        )

    # 3. Aircraft upgrade levels (L1->L20 from upgrade_v2 base track)
    base_track = upgrade_tracks.get("upgrade-track:aircraft:family:f22a")
    if not base_track:
        base_track = next(
            tr for k, tr in upgrade_tracks.items() if k.startswith("upgrade-track:aircraft:")
        )

    # Verify all aircraft base tracks share identical costs
    base_sig_ref = tuple(
        (u.get("levelZeroBased"), u.get("partCount"), u.get("silverCount"))
        for u in base_track["upgrades"]
    )
    for k, tr in upgrade_tracks.items():
        if k.startswith("upgrade-track:aircraft:"):
            sig = tuple(
                (u.get("levelZeroBased"), u.get("partCount"), u.get("silverCount"))
                for u in tr["upgrades"]
            )
            if sig != base_sig_ref:
                raise ValueError(f"Aircraft level cost mismatch detected in {k}")

    aircraft_levels = []
    for u in sorted(base_track["upgrades"], key=lambda x: x.get("levelZeroBased", 0)):
        lvl = int(u.get("levelZeroBased", 0)) + 1
        if lvl == 1:
            continue
        hp_pct = 0.0
        dmg_pct = 0.0
        for spd in u.get("statPresentationData") or []:
            loc_key = spd.get("statLocKey", "")
            pct = round(float(spd.get("percentValue", 0.0)) * 100.0, 1)
            if loc_key == "stat_max_hp":
                hp_pct += pct
            elif loc_key == "stat_damage":
                dmg_pct += pct
        aircraft_levels.append(
            {
                "from": lvl - 1,
                "to": lvl,
                "parts": int(u.get("partCount", 0)),
                "silver": int(u.get("silverCount", 0)),
                "hpPct": round(hp_pct, 1),
                "damagePct": round(dmg_pct, 1),
            }
        )

    # 4. System upgrade levels (L0->L8) & track types metadata
    sample_sub_track = upgrade_tracks.get("upgrade-track:fuselage:family:f22a")
    if not sample_sub_track:
        sample_sub_track = next(
            tr for k, tr in upgrade_tracks.items() if not k.startswith("upgrade-track:aircraft:")
        )

    system_levels = []
    seen_sys_levels = set()
    for u in sorted(
        sample_sub_track["upgrades"],
        key=lambda x: (x.get("levelZeroBased", 0), x.get("optionZeroBased", 0)),
    ):
        to_lvl = int(u.get("levelZeroBased", 0)) + 1
        if to_lvl in seen_sys_levels:
            continue
        seen_sys_levels.add(to_lvl)
        system_levels.append(
            {
                "from": to_lvl - 1,
                "to": to_lvl,
                "parts": int(u.get("partCount", 0)),
                "silver": int(u.get("silverCount", 0)),
                "cores": int(u.get("fusionCoreCount", 0)),
                "secondaryParts": int(u.get("secondaryPartCount", 0)) if to_lvl >= 5 else 0,
                "secondarySilver": int(u.get("secondarySilverCount", 0)) if to_lvl >= 5 else 0,
                "secondaryCores": int(u.get("secondaryFusionCoreCount", 0)) if to_lvl >= 5 else 0,
                "hasSecondaryBranch": to_lvl >= 5,
            }
        )

    # Verify cost consistency across all subsystem tracks
    sys_sig_ref = tuple(
        (
            s["to"],
            s["parts"],
            s["silver"],
            s["cores"],
            s["secondaryParts"],
            s["secondarySilver"],
            s["secondaryCores"],
        )
        for s in system_levels
    )
    system_track_types: Dict[str, Any] = {}
    for k, tr in upgrade_tracks.items():
        if k.startswith("upgrade-track:aircraft:"):
            continue
        t_type = k.split(":")[1]
        by_lvl: Dict[int, Dict[str, Any]] = {}
        for u in tr["upgrades"]:
            to_lvl = int(u.get("levelZeroBased", 0)) + 1
            if to_lvl not in by_lvl:
                by_lvl[to_lvl] = u
        sig = tuple(
            (
                lv,
                int(by_lvl[lv].get("partCount", 0)),
                int(by_lvl[lv].get("silverCount", 0)),
                int(by_lvl[lv].get("fusionCoreCount", 0)),
                int(by_lvl[lv].get("secondaryPartCount", 0)) if lv >= 5 else 0,
                int(by_lvl[lv].get("secondarySilverCount", 0)) if lv >= 5 else 0,
                int(by_lvl[lv].get("secondaryFusionCoreCount", 0)) if lv >= 5 else 0,
            )
            for lv in sorted(by_lvl)
        )
        if sig != sys_sig_ref:
            raise ValueError(f"Subsystem cost mismatch detected in {k}")
        if t_type not in system_track_types:
            res_id = (by_lvl[1].get("partResourceConfig") or {}).get("_r", "")
            res_key = RESOURCE_MAP.get(res_id, "airframe")
            reqs = [int(by_lvl[lv].get("requiredBaseLevelZeroBased", 0)) + 1 for lv in range(1, 9)]
            system_track_types[t_type] = {
                "resourceKey": res_key,
                "label": TRACK_LABELS.get(t_type, {"es": t_type, "en": t_type}),
                "requiredAircraftLevels": reqs,
                "branchNames": [
                    loc_pair(loc_es, loc_en, f"upg_track_{t_type}_path_a"),
                    loc_pair(loc_es, loc_en, f"upg_track_{t_type}_path_b"),
                ],
            }

    # 5. Mods & Traits
    mods_out = []
    for k, v in sorted(main_cfg.items()):
        if isinstance(v, dict) and v.get("_t", "").endswith(".ModConfig"):
            mods_out.append(
                {
                    "id": k,
                    "category": v.get("category", ""),
                    "maxLevel": int(v.get("maxLevel", 5)),
                    "name": loc_pair(loc_es, loc_en, v.get("name")),
                    "description": loc_pair(loc_es, loc_en, v.get("description"), strip=True),
                }
            )

    hud_atlas_img, hud_atlas_rdm = load_hud_sprite_atlas(
        bundle_dir,
        file_map,
        download_dir=active_dl_dir,
        base_file_map=base_file_map,
    )
    if hud_atlas_img is not None:
        print(f"  Loaded HUD SpriteAtlas ({hud_atlas_img.size[0]}x{hud_atlas_img.size[1]}, {len(hud_atlas_rdm)} sprites)")

    icon_cache: Dict[Tuple[str, str], Optional[str]] = {}
    icon_counts: Dict[str, int] = {
        "active": 0,
        "passive": 0,
        "trait": 0,
        "weapon": 0,
        "guidance": 0,
        "upgradeNode": 0,
    }

    def extract_bundle_icon(
        rel_path: Optional[str],
        subdir: str,
        category: str,
        max_dim: int = 128,
        trim: bool = False,
    ) -> Optional[str]:
        if not rel_path:
            return None
        cache_key = (subdir, rel_path.lower())
        if cache_key in icon_cache:
            return icon_cache[cache_key]
        filename = os.path.basename(rel_path.replace("\\", "/"))
        stem = os.path.splitext(filename)[0].lower()
        safe_stem = re.sub(r"[^a-z0-9_-]+", "-", stem).strip("-")
        out_file = repo_root / "public" / "assets" / "images" / subdir / f"{safe_stem}.png"
        pub_url = f"/assets/images/{subdir}/{safe_stem}.png"
        if Image is None:
            result = pub_url if out_file.exists() else None
            icon_cache[cache_key] = result
            return result
        b_name = asset_path_to_bundle(rel_path)
        b_path = resolve_entry_path(
            bundle_dir,
            file_map,
            b_name,
            download_dir=active_dl_dir,
            base_file_map=base_file_map,
        )
        if b_path is None:
            icon_cache[cache_key] = None
            return None
        try:
            img = extract_unityfs_image(b_path)
            if img is None and hud_atlas_img is not None and hud_atlas_rdm:
                ic_nodes = parse_unityfs_nodes(b_path)
                ic_cab = next((d for nn, d in ic_nodes if not nn.endswith(".resS")), b"")
                for key, (rx, ry, rw, rh) in hud_atlas_rdm.items():
                    if key in ic_cab:
                        ah = hud_atlas_img.height
                        left = int(round(rx))
                        top = int(round(ah - ry - rh))
                        right = int(round(rx + rw))
                        bottom = int(round(ah - ry))
                        img = hud_atlas_img.crop((left, top, right, bottom))
                        break
            if img is None:
                icon_cache[cache_key] = None
                return None
            if trim:
                img = crop_transparent_pad(img, pad_ratio=0.06)
            cur_max = max(img.width, img.height)
            if max_dim and cur_max > max_dim:
                scale = max_dim / cur_max
                img = img.resize(
                    (max(1, int(round(img.width * scale))), max(1, int(round(img.height * scale)))),
                    Image.Resampling.LANCZOS,
                )
            out_file.parent.mkdir(parents=True, exist_ok=True)
            img.save(out_file, format="PNG", optimize=True)
            icon_counts[category] += 1
            icon_cache[cache_key] = pub_url
            return pub_url
        except Exception as exc:
            print(f"  [warn] Failed to extract {category} icon {rel_path}: {exc}")
            icon_cache[cache_key] = None
            return None

    traits_out = []
    for k, v in sorted(main_cfg.items()):
        if isinstance(v, dict) and v.get("_t", "").endswith(".TraitConfig"):
            tdef = v.get("traitDefinition") or {}
            t_icon = extract_bundle_icon(
                tdef.get("hudIconIsolatedPath"),
                "traits",
                "trait",
                max_dim=64,
                trim=True,
            )
            desc_key = tdef.get("descriptionLocKey") or v.get("description")
            desc_en_raw = loc_en.get(desc_key, "") if desc_key else ""
            desc_es_raw = (loc_es.get(desc_key, "") or desc_en_raw) if desc_key else ""
            traits_out.append(
                {
                    "id": k,
                    "name": loc_pair(loc_es, loc_en, tdef.get("nameLocKey") or v.get("name")),
                    "description": {
                        "es": resolve_trait_text(tdef, desc_es_raw),
                        "en": resolve_trait_text(tdef, desc_en_raw),
                    },
                    "icon": t_icon,
                }
            )

    # Index active & passive abilities for exact + prefix lookup
    active_abilities = {
        k: v
        for k, v in main_cfg.items()
        if isinstance(v, dict) and v.get("_t", "").endswith(".ActiveAbilityConfig")
    }
    passive_abilities = {
        k: v
        for k, v in main_cfg.items()
        if isinstance(v, dict) and v.get("_t", "").endswith(".PassiveAbilityConfig")
    }

    def find_ability(pool: Dict[str, Any], prefix: str, family_id: str) -> Optional[Dict[str, Any]]:
        exact = f"{prefix}:{family_id}"
        if exact in pool:
            ak, av = exact, pool[exact]
        else:
            match = next((k for k in sorted(pool) if k.startswith(exact)), None)
            if not match:
                return None
            ak, av = match, pool[match]
        is_active = prefix == "active-ability"
        icon_rel = av.get("iconPath") if is_active else (av.get("blueprintIconPath") or av.get("iconPath"))
        ab_icon = extract_bundle_icon(
            icon_rel,
            "abilities/active" if is_active else "abilities/passive",
            "active" if is_active else "passive",
            max_dim=128,
            trim=False,
        )
        max_lv = int(av.get("maxLevel", 1))
        desc_key = av.get("description")
        raw_en = loc_en.get(desc_key, "") if desc_key else ""
        raw_es = (loc_es.get(desc_key, "") or raw_en) if desc_key else ""
        srks = collect_srk(av)
        desc_es_by_lvl = [render_ability_text(av, raw_es, i, "es", srks=srks) for i in range(max_lv)]
        desc_en_by_lvl = [render_ability_text(av, raw_en, i, "en", srks=srks) for i in range(max_lv)]
        level_bonuses = extract_ability_level_bonuses(av, loc_es, loc_en, max_lv)
        return {
            "id": ak,
            "maxLevel": max_lv,
            "name": loc_pair(loc_es, loc_en, av.get("name")),
            "description": {
                "es": desc_es_by_lvl[0] if desc_es_by_lvl else "",
                "en": desc_en_by_lvl[0] if desc_en_by_lvl else "",
            },
            "descriptionsByLevel": {
                "es": desc_es_by_lvl,
                "en": desc_en_by_lvl,
            },
            "levelBonuses": level_bonuses,
            "icon": ab_icon,
        }

    # 6. Playable aircraft (46 jets)
    aircraft_out = []
    playable = [
        (k, v)
        for k, v in vehicles.items()
        if isinstance(v, dict) and v.get("isForPlayers") is True
    ]
    playable.sort(key=lambda item: (item[1].get("hangarLevel", 0), item[1].get("menuSortOrder", 0)))

    extracted_cards = 0
    extracted_solid_icons = 0

    for v_id, v in playable:
        slug = v_id.split(":", 1)[1]
        family_id = (v.get("familyConfig") or {}).get("_r", "")
        st = v.get("strings") or {}
        raw_designation = loc_en.get(st.get("designation", ""), slug.upper())
        designation = DESIGNATION_OVERRIDES.get(slug, raw_designation)
        name = loc_en.get(st.get("name", ""), slug)
        display_name = format_display_name(designation, name, st.get("nameOrder", "designationThenName"))
        role = v.get("summaryRole", "LGT")
        bvs = v.get("baseVehicleStats") or []
        bvos = v.get("baseVehicleOnlyStats") or []

        # Extract official auto-trimmed aircraft card render (WebP max width 480px)
        card_image_url: Optional[str] = None
        full_icon_rel = v.get("fullIconPath") or ""
        if full_icon_rel and Image is not None:
            card_out = cards_dir / f"{slug}.webp"
            b_name = asset_path_to_bundle(full_icon_rel)
            b_path = resolve_entry_path(
                bundle_dir,
                file_map,
                b_name,
                download_dir=active_dl_dir,
                base_file_map=base_file_map,
            )
            if b_path is not None:
                try:
                    img = extract_unityfs_image(b_path)
                    if img is not None:
                        img = crop_transparent_pad(img, pad_ratio=0.06)
                        if img.width > 480:
                            new_h = max(1, int(round(img.height * (480 / img.width))))
                            img = img.resize((480, new_h), Image.Resampling.LANCZOS)
                        card_out.parent.mkdir(parents=True, exist_ok=True)
                        img.save(card_out, format="WEBP", quality=88, method=4)
                        card_image_url = f"/assets/images/planes-cards/{slug}.webp"
                        extracted_cards += 1
                except Exception as exc:
                    print(f"  [warn] Failed to extract card image for {slug}: {exc}")
        elif (cards_dir / f"{slug}.webp").exists():
            card_image_url = f"/assets/images/planes-cards/{slug}.webp"

        # Resolve local solid icon; extract from game bundle if missing (e.g. f23, lightning)
        icon_url = resolve_icon(slug, icons_dir)
        if not icon_url and Image is not None:
            solid_rel = (v.get("hudConfig") or {}).get("filledArrowIconPath") or ""
            if solid_rel:
                b_name = asset_path_to_bundle(solid_rel)
                b_path = resolve_entry_path(
                    bundle_dir,
                    file_map,
                    b_name,
                    download_dir=active_dl_dir,
                    base_file_map=base_file_map,
                )
                if b_path is not None:
                    try:
                        s_img = extract_unityfs_image(b_path)
                        if s_img is not None:
                            max_dim = max(s_img.width, s_img.height)
                            if max_dim > 128:
                                scale = 128 / max_dim
                                s_img = s_img.resize(
                                    (max(1, int(round(s_img.width * scale))), max(1, int(round(s_img.height * scale)))),
                                    Image.Resampling.LANCZOS,
                                )
                            out_icon = icons_dir / f"jet-{slug}-icon-solid.png"
                            out_icon.parent.mkdir(parents=True, exist_ok=True)
                            s_img.save(out_icon, format="PNG", optimize=True)
                            icon_url = f"/assets/planes/icons/{out_icon.name}"
                            extracted_solid_icons += 1
                    except Exception as exc:
                        print(f"  [warn] Failed to extract solid icon for {slug}: {exc}")

        # Family mod slot unlock levels
        fam_obj = _families.get(family_id) or {}
        mod_slots = sorted(int(x) for x in (fam_obj.get("modSlotUnlockLevels") or []))

        # Aircraft non-base upgrade tracks (4-7 systems)
        systems = []
        for t_ref in v.get("aircraftUpgradeTrackConfigs") or []:
            tid = t_ref.get("_r", "")
            if not tid or tid.startswith("upgrade-track:aircraft:"):
                continue
            tr = upgrade_tracks.get(tid)
            if not tr:
                continue
            t_type = tid.split(":")[1]
            meta_t = system_track_types.get(t_type)
            if not meta_t:
                continue
            nodes = []
            for u in sorted(
                tr.get("upgrades") or [],
                key=lambda x: (x.get("levelZeroBased", 0), x.get("optionZeroBased", 0)),
            ):
                node_icon = extract_bundle_icon(
                    u.get("iconPath"),
                    "upgrade-nodes",
                    "upgradeNode",
                    max_dim=64,
                    trim=True,
                )
                node_stats = []
                for spd in u.get("statPresentationData") or []:
                    pct_val = round(float(spd.get("percentValue", 0.0)) * 100.0, 1)
                    if pct_val == 0.0:
                        continue
                    node_stats.append(
                        {
                            "label": loc_pair(loc_es, loc_en, spd.get("statLocKey")),
                            "pct": pct_val,
                            "beneficial": bool(spd.get("arePositiveValuesBeneficial", True)),
                        }
                    )
                nodes.append(
                    {
                        "level": int(u.get("levelZeroBased", 0)) + 1,
                        "option": int(u.get("optionZeroBased", 0)),
                        "name": loc_pair(loc_es, loc_en, u.get("nameKey")),
                        "icon": node_icon,
                        "stats": node_stats,
                    }
                )
            sub_name = loc_pair(loc_es, loc_en, tr.get("nameLocKey"))
            if t_type == "fuselage" and slug in DESIGNATION_OVERRIDES:
                if sub_name["es"] == raw_designation:
                    sub_name["es"] = designation
                if sub_name["en"] == raw_designation:
                    sub_name["en"] = designation
            systems.append(
                {
                    "id": tid,
                    "type": t_type,
                    "resourceKey": meta_t["resourceKey"],
                    "subName": sub_name,
                    "requiredAircraftLevels": meta_t["requiredAircraftLevels"],
                    "branchNames": meta_t["branchNames"],
                    "nodes": nodes,
                }
            )

        # Default loadout weapons aggregated from stationConfigs (skip external fuel tanks)
        weapon_counts: Dict[str, int] = {}
        for station in v.get("stationConfigs") or []:
            entry = (station.get("moduleEntriesByLoadoutId") or {}).get("default")
            if not entry:
                continue
            m_id = (entry.get("moduleConfig") or {}).get("_r")
            cnt = int(entry.get("count", 1))
            if m_id:
                weapon_counts[m_id] = weapon_counts.get(m_id, 0) + cnt
        weapons = []
        type_rank = {
            "ModuleType_airToAirMissile": 0,
            "ModuleType_rocket": 1,
            "ModuleType_gun": 2,
        }
        for m_id, cnt in weapon_counts.items():
            mod = modules_simple.get(m_id)
            if not mod:
                continue
            w_type = mod.get("typeClassification", "")
            if w_type == "ModuleType_externalFuelTank":
                continue
            ms = mod.get("strings") or {}
            w_desig = loc_en.get(ms.get("designation", ""), "")
            w_name = loc_en.get(ms.get("name", ""), "")
            w_display = format_display_name(w_desig, w_name, ms.get("nameOrder", "designationThenName"))
            w_icon = extract_bundle_icon(
                mod.get("simpleIconPath") or mod.get("iconPath"),
                "weapons",
                "weapon",
                max_dim=220,
                trim=True,
            )
            guidance_rel = (
                (mod.get("cannonConfig") or {}).get("buttonIconPath")
                if w_type == "ModuleType_gun"
                else mod.get("guidanceIconPath")
            )
            g_icon = extract_bundle_icon(
                guidance_rel,
                "guidance",
                "guidance",
                max_dim=64,
                trim=True,
            )
            ammo_per_unit = round(safe_float(mod.get("baseModuleStats") or [], 4))
            is_infinite = w_type == "ModuleType_gun" and ammo_per_unit == 0
            total_ammo = 0 if is_infinite else cnt * (ammo_per_unit if ammo_per_unit > 0 else 1)
            weapons.append(
                {
                    "id": m_id,
                    "type": w_type,
                    "range": mod.get("rangeClassification", ""),
                    "count": cnt,
                    "ammo": total_ammo,
                    "infiniteAmmo": is_infinite,
                    "name": {"es": w_display or m_id, "en": w_display or m_id},
                    "icon": w_icon,
                    "guidanceIcon": g_icon,
                }
            )
        weapons.sort(key=lambda w: (type_rank.get(w["type"], 9), w["name"]["en"]))

        aircraft_out.append(
            {
                "id": v_id,
                "slug": slug,
                "familyId": family_id,
                "designation": designation,
                "name": name,
                "displayName": display_name,
                "description": loc_pair(loc_es, loc_en, v.get("summaryDescription"), strip=True),
                "role": role,
                "roleFull": ROLE_FULL.get(role, "Light Fighter"),
                "hangarLevel": int(v.get("hangarLevel", 1)),
                "sortOrder": int(v.get("menuSortOrder", 0)),
                "modSlotUnlockLevels": mod_slots,
                "icon": icon_url,
                "cardImage": card_image_url,
                "imageBig": resolve_image_big(slug, designation, images_dir),
                "baseStats": {
                    "hp": round(safe_float(bvs, 0)),
                    "abSpeedKmh": round(safe_float(bvos, 28) * 3.6),
                    "cruiseSpeedKmh": round(safe_float(bvos, 30) * 3.6),
                    "abAccel": round(safe_float(bvos, 36), 1),
                    "turnRate": round(safe_float(bvos, 21), 1),
                    "fuelSec": round(safe_float(bvos, 22), 1),
                    "fuelRegenSec": round(safe_float(bvos, 23), 1),
                    "radarRangeM": round(safe_float(bvos, 4)),
                    "durabilityRating": int(v.get("durabilityRating", 0)),
                    "speedRating": int(v.get("speedRating", 0)),
                    "maneuverabilityRating": int(v.get("maneuverabilityRating", 0)),
                    "difficulty": int(v.get("difficulty", 0)),
                },
                "traits": list(v.get("traitConfigIds") or []),
                "activeAbility": find_ability(active_abilities, "active-ability", family_id),
                "passiveAbility": find_ability(passive_abilities, "passive-ability", family_id),
                "systems": systems,
                "weapons": weapons,
            }
        )

    # 7. Decode user's curated tactical build images & mode mods from dataInfo.json
    decoded_images_count = 0
    planes_with_builds = 0
    datainfo_path = repo_root / "public" / "assets" / "files" / "dataInfo.json"
    if datainfo_path.exists():
        datainfo = json.loads(datainfo_path.read_text(encoding="utf-8"))
        mod_img_by_id = {int(m["id"]): m.get("image") for m in datainfo.get("mods") or []}
        mod_by_key = {m["id"]: m for m in mods_out}

        def _norm_key(s: str) -> str:
            return re.sub(r"[^a-z0-9]", "", (s or "").lower())

        ac_by_slug = {a["slug"]: a for a in aircraft_out}
        ac_by_desig = {_norm_key(a["designation"]): a for a in aircraft_out}
        decode_cache: Dict[str, Tuple[List[List[int]], float]] = {}

        for pl in datainfo.get("planes") or []:
            nk = _norm_key(pl.get("name", ""))
            mapped_slug = DATAINFO_LEGACY_TO_SLUG.get(nk)
            ac = (
                ac_by_slug.get(mapped_slug)
                if mapped_slug
                else ac_by_desig.get(nk) or ac_by_slug.get(nk)
            )
            if not ac:
                continue

            grouped: Dict[Tuple[Any, ...], Dict[str, Any]] = {}
            for mg in pl.get("modsGame") or []:
                mode_id = int(mg.get("idModsGame", 0))
                mod_ids = [int(x) for x in (mg.get("mods") or [])]
                ti = (mg.get("tacticalImage") or "").strip()
                if not mode_id or (not ti and not mod_ids):
                    continue
                if not ti:
                    continue

                if ti not in decode_cache:
                    img_file = repo_root / "public" / ti.lstrip("/")
                    if not img_file.exists():
                        print(f"  [warn] Tactical build image missing: {img_file}")
                        decode_cache[ti] = ([], 0.0)
                    else:
                        tracks_dec, min_margin = decode_tactical_build_image(img_file)
                        if min_margin <= 60:
                            print(f"  [warn] Low decode confidence ({min_margin:.1f}) for {ti}")
                        decode_cache[ti] = (tracks_dec, min_margin)
                        decoded_images_count += 1

                tracks_dec, min_margin = decode_cache[ti]
                if len(tracks_dec) != len(ac["systems"]) or min_margin <= 60:
                    print(
                        f"  [warn] Skipping build {ti} for {ac['slug']}: "
                        f"tracks={len(tracks_dec)}/{len(ac['systems'])}, margin={min_margin:.1f}"
                    )
                    continue

                track_choices = {
                    sys["id"]: tracks_dec[idx] for idx, sys in enumerate(ac["systems"])
                }
                sig = (
                    tuple((k, tuple(v)) for k, v in track_choices.items()),
                    tuple(mod_ids),
                )
                if sig not in grouped:
                    mods_list = []
                    for mid in mod_ids:
                        mkey = DATAINFO_MOD_ID_TO_KEY.get(mid, "")
                        mobj = mod_by_key.get(mkey)
                        mods_list.append(
                            {
                                "id": mkey or f"legacy-mod-{mid}",
                                "legacyId": mid,
                                "name": mobj["name"] if mobj else {"es": f"Mod #{mid}", "en": f"Mod #{mid}"},
                                "icon": mod_img_by_id.get(mid),
                            }
                        )
                    grouped[sig] = {
                        "modes": [],
                        "tacticalImage": ti,
                        "mods": mods_list,
                        "trackChoices": track_choices,
                    }
                if mode_id not in grouped[sig]["modes"]:
                    grouped[sig]["modes"].append(mode_id)

            if grouped:
                builds = list(grouped.values())
                for b in builds:
                    b["modes"].sort()
                builds.sort(key=lambda b: b["modes"][0])
                ac["recommendedBuilds"] = builds
                planes_with_builds += 1

    output = {
        "meta": {
            "bundleVersion": bundle_manifest.get("bundleVersion", ""),
            "clientBuildId": bundle_manifest.get("clientBuildId", ""),
            "clientPlatformVersion": bundle_manifest.get("clientPlatformVersion", 0),
            "contentManifestHash": active_cm_hash,
            "extractedAtUtc": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "aircraftCount": len(aircraft_out),
        },
        "resources": resources,
        "hangarLevels": hangar_levels,
        "upgradeCosts": {
            "aircraftLevels": aircraft_levels,
            "systemLevels": system_levels,
            "systemTrackTypes": dict(sorted(system_track_types.items())),
        },
        "mods": mods_out,
        "traits": traits_out,
        "aircraft": aircraft_out,
    }

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(output, ensure_ascii=False, indent=2), encoding="utf-8")

    # Sanity summary
    total_plane_parts = sum(s["parts"] for s in aircraft_levels)
    total_plane_silver = sum(s["silver"] for s in aircraft_levels)
    total_sys_parts = sum(s["parts"] for s in system_levels)
    total_sys_silver = sum(s["silver"] for s in system_levels)
    total_sys_cores = sum(s["cores"] for s in system_levels)
    total_sec_parts = sum(s["secondaryParts"] for s in system_levels)
    total_sec_silver = sum(s["secondarySilver"] for s in system_levels)
    missing_icons = [a["slug"] for a in aircraft_out if not a["icon"]]

    print(f"Wrote {out_path} ({out_path.stat().st_size:,} bytes)")
    print(f"  Extracted {extracted_cards} aircraft card WebPs -> {cards_dir}")
    print(
        "  Extracted icons: "
        f"active={icon_counts['active']}, passive={icon_counts['passive']}, "
        f"traits={icon_counts['trait']}, weapons={icon_counts['weapon']}, "
        f"guidance={icon_counts['guidance']}, upgradeNodes={icon_counts['upgradeNode']}"
    )
    if planes_with_builds:
        print(f"  Decoded {decoded_images_count} tactical build images -> {planes_with_builds} aircraft with recommended builds")
    if extracted_solid_icons:
        print(f"  Extracted {extracted_solid_icons} missing solid icons -> {icons_dir}")
    print(f"  Build: {output['meta']['bundleVersion']} (platform v{output['meta']['clientPlatformVersion']})")
    print(f"  Aircraft: {len(aircraft_out)} | Mods: {len(mods_out)} | Traits: {len(traits_out)}")
    print(f"  Aircraft L1->20 total: {total_plane_parts:,} parts / {total_plane_silver:,} silver")
    print(f"  System L0->8 (1st opt): {total_sys_parts:,} parts / {total_sys_silver:,} silver / {total_sys_cores} cores")
    print(f"  System L5->8 (2nd opt): {total_sec_parts:,} parts / {total_sec_silver:,} silver / 0 cores")
    if missing_icons:
        print(f"  Missing local icons ({len(missing_icons)}): {missing_icons}")


if __name__ == "__main__":
    main()
