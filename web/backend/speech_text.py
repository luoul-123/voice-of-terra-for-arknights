"""Prepare Mandarin story audio without changing the script or its line IDs."""
import io
import re
import wave

PAUSE_MS = 350
_DIGITS = "零一二三四五六七八九"
_CLOCK = re.compile(
    r"(?<![\d:：])(?:(?P<period>凌晨|早上|上午|中午|下午|傍晚|晚上|午夜)\s*)?"
    r"(?P<h>[01]?\d|2[0-3])\s*[:：]\s*(?P<m>[0-5]\d)"
    r"(?![\d:：])(?:\s*(?P<ampm>[ap])\.?m\.?(?![a-z]))?", re.I | re.ASCII)
_NOTE = re.compile(r"[（(]([^（）()]+)[）)]")
_ACTION = re.compile(
    r"小声|低声|轻声|高声|悄悄|耳语|叹气|叹息|咳嗽|咀嚼|呵欠|哈欠|点头|摇头|深呼吸|"
    r"沉默|停顿|停下|笑|哭泣|咽口水|吸溜|终端|跺脚|耳朵|羽毛|嘶吼|喘息|喘气|"
    r"张望|张牙舞爪|动作|积蓄能量|逼近|张开爪子|[声吼语鸣叫啸]$")
_DASH = re.compile(r"[—―⸺]+|－{2,}|-{2,}")
_MON3TR = re.compile(r"(?<![a-z0-9_])mon3tr(?![a-z0-9_])", re.I | re.ASCII)


def spoken_names(text):
    """Pronunciation aliases for synthesis only. Leave script and speaker IDs intact."""
    return _MON3TR.sub("monster", text)


def display_spacing(text):
    return re.sub(r"(?:\t|[\\/]t(?![a-zA-Z]))+", " ", text)


def _number(n):
    if n < 10:
        return _DIGITS[n]
    return ("" if n < 20 else _DIGITS[n // 10]) + "十" + (_DIGITS[n % 10] if n % 10 else "")


def _clock(match):
    hour, minute = int(match["h"]), int(match["m"])
    period = match["period"] or ""
    suffix = (match["ampm"] or "").lower()
    if suffix and not 1 <= hour <= 12:
        return match[0]
    if suffix and not period:
        if suffix == "a":
            period = "凌晨" if hour == 12 or hour < 6 else "上午"
        else:
            period = "中午" if hour == 12 else "晚上" if hour >= 6 else "下午"
    minutes = (("零" if minute < 10 else "") + _number(minute) + "分") if minute else ""
    return period + ("两" if hour == 2 else _number(hour)) + "点" + minutes


def speech_plan(text):
    """Each None represents one timed pause. Preserve bracketed inner monologues."""
    text = display_spacing(text).strip()
    text = re.sub(r"(?<![a-z])dr[.．]\s*博士", "博士", text, flags=re.I)
    text = _CLOCK.sub(_clock, text)
    has_dialogue = any(c.isalnum() for c in _NOTE.sub("", text))

    def note(match):
        inside = match[1].strip()
        if re.search(r"[。？！…?!]", inside) or re.fullmatch(r"[上中下]|\S*\d+\S*", inside):
            return inside
        if has_dialogue or (len(inside) <= 14 and _ACTION.search(inside)):
            return ""
        return inside

    text = spoken_names(_NOTE.sub(note, text))
    parts = []
    for i, fragment in enumerate(_DASH.split(text)):
        if i and (not parts or parts[-1] is not None):
            parts.append(None)
        if any(c.isalnum() for c in fragment):
            parts.append(fragment.strip())
    return tuple(parts)


def speech_preview(text):
    parts = speech_plan(text)
    return "".join(p if p is not None else "〔停顿〕" for p in parts) or "〔静音〕"


def render_story(text, synthesize):
    if not text.strip() or len(text) > 600:
        raise ValueError("朗读文本须为 1–600 字")
    parts = speech_plan(text)
    if not any(parts):
        return synthesize("……")  # server's punctuation-only silent WAV
    if len(parts) == 1:
        return synthesize(parts[0])

    # Use the actual model's PCM format. No cross-line concatenation or new MP3 IDs.
    fmt = None
    chunks = []
    for part in parts:
        if part is None:
            chunks.append(None)
            continue
        with wave.open(io.BytesIO(synthesize(part)), "rb") as src:
            current = src.getnchannels(), src.getsampwidth(), src.getframerate()
            if fmt and current != fmt:
                raise ValueError("同一句的语音格式不一致，请重新生成")
            fmt = current
            chunks.append(src.readframes(src.getnframes()))
    channels, width, rate = fmt
    silence = (b"\x80" if width == 1 else bytes(width)) * channels * round(rate * PAUSE_MS / 1000)
    output = io.BytesIO()
    with wave.open(output, "wb") as dst:
        dst.setparams((*fmt, 0, "NONE", "not compressed"))
        dst.writeframes(b"".join(silence if c is None else c for c in chunks))
    return output.getvalue()
