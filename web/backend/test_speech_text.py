import io
import unittest
import wave

from speech_text import PAUSE_MS, render_story, speech_plan, speech_preview


class StorySpeechTests(unittest.TestCase):
    def test_mon3tr_is_spoken_as_a_word_only(self):
        self.assertEqual(speech_preview("我是Mon3tr，MON3TR小姐！"), "我是monster，monster小姐！")
        self.assertEqual(speech_preview("Dr.博士，mon3tr——（小声）Mon3tr！"), "博士，monster〔停顿〕monster！")
        self.assertEqual(speech_preview("XMon3tr Mon3tr2 foo_Mon3tr Monster"), "XMon3tr Mon3tr2 foo_Mon3tr Monster")
        self.assertEqual(render_story("Mon3tr正在观察。", lambda text: text), "monster正在观察。")

    def test_clock(self):
        for text, expected in [
            ("Dr.博士，11：00am集合", "博士，上午十一点集合"),
            ("Dr. 博士，下午 2:05 P.M.", "博士，下午两点零五分"),
            ("12:40 a.m.", "凌晨十二点四十分"),
            ("12:00 PM", "中午十二点"),
            ("7:25 A.M. 天气/阴", "上午七点二十五分 天气/阴"),
            ("时间 23:59", "时间 二十三点五十九分"),
            ("Dr.凯尔希 99:70 12:10:15", "Dr.凯尔希 99:70 12:10:15"),
        ]:
            with self.subTest(text=text):
                self.assertEqual(speech_preview(text), expected)

    def test_notes_and_spacing(self):
        self.assertEqual(speech_preview("（悄悄地说）你好"), "你好")
        self.assertEqual(speech_preview("(叹气)你/t好\\t啊\t博士 /test"), "你 好 啊 博士 /test")
        self.assertEqual(speech_preview("（怎么办……他还在等我。）"), "怎么办……他还在等我。")
        self.assertEqual(speech_preview("（叹气）"), "〔静音〕")
        self.assertEqual(speech_plan("（未闭合"), ("（未闭合",))
        self.assertEqual(render_story("（叹气）", lambda part: part), "……")

    def test_dash_joins_pcm_at_source_rate_and_preserves_trailing_pause(self):
        calls = []

        def synthesize(text):
            calls.append(text)
            buf = io.BytesIO()
            with wave.open(buf, "wb") as out:
                out.setparams((1, 2, 24000, 0, "NONE", ""))
                out.writeframes(b"\x01\x00" * 120)
            return buf.getvalue()

        audio = render_story("你——你——！", synthesize)
        self.assertEqual(calls, ["你", "你"])
        with wave.open(io.BytesIO(audio), "rb") as src:
            self.assertEqual(src.getframerate(), 24000)
            self.assertEqual(src.readframes(src.getnframes()),
                             (b"\x01\x00" * 120 + bytes(24 * PAUSE_MS * 2)) * 2)
        self.assertEqual(speech_preview("——欢迎回来"), "〔停顿〕欢迎回来")
        self.assertEqual(speech_preview("再见——！"), "再见〔停顿〕")
