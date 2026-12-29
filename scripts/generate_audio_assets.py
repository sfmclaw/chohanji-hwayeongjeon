#!/usr/bin/env python3
"""
《초한지 화영전》 v2.5.0 실음원 MP3 생성기
- 순수 Python 물리 모델링 합성기:
  1) Karplus-Strong 고쟁/가야금 탄현 (plucked string)
  2) 배음 대금/옥적 관악 (breath vibrato bamboo flute)
  3) 비조화 편종/옥령 금속 벨 (chime/bell)
  4) 대고/전북 저역 타악 + 노이즈 림샷 (taiko/war drum)
  5) 스테레오 콤 필터 리버브 + 소프트 리미터 + ffmpeg 44.1kHz 128kbps MP3 인코딩
- 생성 산출물: public/assets/audio/ 내 BGM 5곡 + SFX 14종 (총 19종)
"""

import math
import os
import random
import struct
import subprocess
import tempfile
import wave

SR = 44100
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "assets", "audio")

# 동양 5음계 (궁·상·각·치·우 — C/D/E/G/A 계열 및 D/F/G/A/C 단조 계열)
NOTE_FREQ = {
    "A2": 110.00, "B2": 123.47, "C3": 130.81, "D3": 146.83, "E3": 164.81, "F3": 174.61, "G3": 196.00,
    "A3": 220.00, "B3": 246.94, "C4": 261.63, "D4": 293.66, "E4": 329.63, "F4": 349.23, "G4": 392.00,
    "A4": 440.00, "B4": 493.88, "C5": 523.25, "D5": 587.33, "E5": 659.25, "F5": 698.46, "G5": 783.99,
    "A5": 880.00, "C6": 1046.50, "D6": 1174.66, "E6": 1318.51, "G6": 1567.98, "A6": 1760.00,
}


def make_stereo(length: int):
    return [0.0] * length, [0.0] * length


def mix_mono(left, right, sig, start_idx: int, gain: float = 1.0, pan: float = 0.0):
    """pan: -1.0 (좌) ~ +1.0 (우)"""
    n = len(left)
    p = max(-1.0, min(1.0, pan))
    lg = gain * math.sqrt(0.5 * (1.0 - p))
    rg = gain * math.sqrt(0.5 * (1.0 + p))
    end = min(n, start_idx + len(sig))
    if start_idx >= n or end <= 0:
        return
    s0 = max(0, -start_idx)
    for i in range(s0, end - start_idx):
        v = sig[i]
        idx = start_idx + i
        left[idx] += v * lg
        right[idx] += v * rg


def karplus_strong(freq: float, dur: float, decay: float = 0.9965, brightness: float = 0.55, seed: int = 1):
    """고쟁/가야금 탄현 모델 (Karplus-Strong)"""
    rng = random.Random(seed)
    length = int(SR * dur)
    delay = max(2, int(SR / max(40.0, freq)))
    # 초기 노이즈 + 약한 삼각파 혼합으로 맑고 따뜻한 탄현 어택 구현
    buf = [
        (rng.uniform(-1.0, 1.0) * 0.65 + (1.0 - 2.0 * abs(i / delay - 0.5)) * 0.35)
        for i in range(delay)
    ]
    out = [0.0] * length
    prev = 0.0
    for i in range(length):
        idx = i % delay
        cur = buf[idx]
        nxt = buf[(idx + 1) % delay]
        val = decay * (brightness * cur + (1.0 - brightness) * nxt)
        # 가벼운 저역 완화
        buf[idx] = val * 0.92 + prev * 0.08
        prev = cur
        # 미세한 끝부분 페이드
        if i > length - 400:
            env = (length - i) / 400.0
        elif i < 24:
            env = i / 24.0
        else:
            env = 1.0
        out[i] = cur * env
    return out


def bamboo_flute(freq: float, dur: float, vibrato_hz: float = 5.2, vibrato_depth: float = 0.011, seed: int = 7):
    """대금/옥적 관악 모델 (배음 + 숨결 노이즈 + 지연 비브라토)"""
    rng = random.Random(seed)
    length = int(SR * dur)
    out = [0.0] * length
    phase = 0.0
    two_pi = 2.0 * math.pi
    attack = min(int(SR * 0.09), length // 3)
    release = min(int(SR * 0.14), length // 2)
    lp_noise = 0.0
    for i in range(length):
        t = i / SR
        vib_env = min(1.0, max(0.0, (t - 0.12) * 3.0))
        f = freq * (1.0 + math.sin(two_pi * vibrato_hz * t) * vibrato_depth * vib_env)
        phase += two_pi * f / SR
        tone = (
            math.sin(phase) * 0.72
            + math.sin(2.0 * phase) * 0.19
            + math.sin(3.0 * phase) * 0.09
            + math.sin(4.0 * phase) * 0.03
        )
        # 대금 특유의 청아한 숨결 바람 소리
        n = rng.uniform(-1.0, 1.0)
        lp_noise = lp_noise * 0.86 + n * 0.14
        breath = lp_noise * 0.11
        if i < attack:
            env = (i / max(1, attack)) ** 1.1
        elif i > length - release:
            env = ((length - i) / max(1, release)) ** 1.3
        else:
            env = 0.92 + 0.08 * math.sin(two_pi * 2.1 * t)
        out[i] = (tone + breath) * env
    return out


def bell_chime(freq: float, dur: float, shimmer: float = 2.756, decay_rate: float = 2.6):
    """편종 / 옥령 금속 종소리"""
    length = int(SR * dur)
    out = [0.0] * length
    two_pi = 2.0 * math.pi
    for i in range(length):
        t = i / SR
        env1 = math.exp(-t * decay_rate)
        env2 = math.exp(-t * decay_rate * 1.9)
        env3 = math.exp(-t * decay_rate * 3.1)
        attack = min(1.0, i / 120.0)
        val = (
            math.sin(two_pi * freq * t) * 0.60 * env1
            + math.sin(two_pi * freq * 2.0 * t) * 0.22 * env2
            + math.sin(two_pi * freq * shimmer * t) * 0.18 * env2
            + math.sin(two_pi * freq * 4.07 * t) * 0.08 * env3
        )
        out[i] = val * attack
    return out


def war_drum(base_freq: float = 68.0, punch_freq: float = 190.0, dur: float = 0.55, noise_mix: float = 0.22, seed: int = 11):
    """대고 / 전북 저역 타악"""
    rng = random.Random(seed)
    length = int(SR * dur)
    out = [0.0] * length
    phase = 0.0
    two_pi = 2.0 * math.pi
    for i in range(length):
        t = i / SR
        f = base_freq + (punch_freq - base_freq) * math.exp(-t * 28.0)
        phase += two_pi * f / SR
        body = math.sin(phase) * math.exp(-t * 6.2)
        sub = math.sin(phase * 0.5) * 0.35 * math.exp(-t * 4.8)
        hit = rng.uniform(-1.0, 1.0) * math.exp(-t * 42.0) * noise_mix
        attack = min(1.0, i / 45.0)
        out[i] = math.tanh((body + sub + hit) * 1.35) * attack
    return out


def rim_clack(dur: float = 0.09, seed: int = 19):
    """박/전북 테두리 타격 (목탁/나무 울림)"""
    rng = random.Random(seed)
    length = int(SR * dur)
    out = [0.0] * length
    two_pi = 2.0 * math.pi
    for i in range(length):
        t = i / SR
        env = math.exp(-t * 48.0)
        click = (math.sin(two_pi * 880.0 * t) * 0.5 + math.sin(two_pi * 1540.0 * t) * 0.3 + rng.uniform(-1, 1) * 0.35)
        out[i] = click * env * min(1.0, i / 16.0)
    return out


def string_pad(freqs, dur: float):
    """배경 저역 현악·호른 지속 화음 (5도 병진)"""
    length = int(SR * dur)
    out = [0.0] * length
    two_pi = 2.0 * math.pi
    atk = min(int(SR * 0.45), length // 3)
    rel = min(int(SR * 0.65), length // 2)
    for i in range(length):
        t = i / SR
        if i < atk:
            env = (i / max(1, atk)) ** 1.3
        elif i > length - rel:
            env = ((length - i) / max(1, rel)) ** 1.3
        else:
            env = 1.0
        s = 0.0
        for fi, f in enumerate(freqs):
            det = 1.0 + 0.0028 * math.sin(two_pi * (0.4 + fi * 0.13) * t)
            ph = two_pi * f * det * t
            s += math.sin(ph) * 0.65 + math.sin(2.0 * ph) * 0.22 + math.sin(3.0 * ph) * 0.08
        out[i] = (s / max(1, len(freqs))) * env
    return out


def noise_sweep(dur: float, start_lp: float = 0.05, end_lp: float = 0.45, seed: int = 33, env_pow: float = 1.6):
    """바람/불꽃/비단 스치는 필터링 노이즈 스윕"""
    rng = random.Random(seed)
    length = int(SR * dur)
    out = [0.0] * length
    lp = 0.0
    for i in range(length):
        r = i / max(1, length - 1)
        alpha = start_lp + (end_lp - start_lp) * r
        lp += alpha * (rng.uniform(-1.0, 1.0) - lp)
        env = math.sin(math.pi * r) ** env_pow
        out[i] = lp * env * 1.8
    return out


def apply_stereo_reverb(left, right, wet: float = 0.22, feedback: float = 0.36):
    """가벼운 스테레오 멀티탭 에코·리버브"""
    n = len(left)
    taps_l = [(int(SR * 0.11), 0.45), (int(SR * 0.23), 0.32), (int(SR * 0.37), 0.20)]
    taps_r = [(int(SR * 0.13), 0.44), (int(SR * 0.27), 0.30), (int(SR * 0.41), 0.19)]
    ol = left[:]
    or_ = right[:]
    for d, g in taps_l:
        for i in range(d, n):
            ol[i] += right[i - d] * g * wet * (1.0 + feedback * 0.3)
    for d, g in taps_r:
        for i in range(d, n):
            or_[i] += left[i - d] * g * wet * (1.0 + feedback * 0.3)
    return ol, or_


def make_seamless_loop(left, right, fade_sec: float = 1.2):
    """루프 끝부분을 앞부분에 크로스페이드하여 자연스러운 무한 반복 생성"""
    fade = min(int(SR * fade_sec), len(left) // 4)
    body = len(left) - fade
    out_l = left[:body][:]
    out_r = right[:body][:]
    for i in range(fade):
        w = i / max(1, fade)
        # Equal-power fade
        tail_w = math.cos(w * math.pi * 0.5)
        head_w = math.sin(w * math.pi * 0.5)
        out_l[i] = left[i] * head_w + left[body + i] * tail_w
        out_r[i] = right[i] * head_w + right[body + i] * tail_w
    return out_l, out_r


def normalize_and_write_mp3(left, right, out_path: str, peak_db: float = -1.5, bitrate: str = "128k"):
    peak = max(
        max((abs(v) for v in left), default=0.0),
        max((abs(v) for v in right), default=0.0),
        1e-6,
    )
    target = 10.0 ** (peak_db / 20.0)
    scale = target / peak

    # 소프트 클립 + 16bit PCM
    pcm = bytearray(len(left) * 4)
    idx = 0
    for lv, rv in zip(left, right):
        s_l = math.tanh(lv * scale * 1.12) / math.tanh(1.12)
        s_r = math.tanh(rv * scale * 1.12) / math.tanh(1.12)
        il = max(-32767, min(32767, int(s_l * 32767.0)))
        ir = max(-32767, min(32767, int(s_r * 32767.0)))
        struct.pack_into("<hh", pcm, idx, il, ir)
        idx += 4

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        wav_path = tf.name
    try:
        with wave.open(wav_path, "wb") as wf:
            wf.setnchannels(2)
            wf.setsampwidth(2)
            wf.setframerate(SR)
            wf.writeframes(pcm)
        cmd = [
            "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
            "-i", wav_path,
            "-codec:a", "libmp3lame", "-b:a", bitrate, "-ar", str(SR), "-ac", "2",
            out_path,
        ]
        subprocess.run(cmd, check=True)
    finally:
        if os.path.exists(wav_path):
            os.remove(wav_path)
    kb = os.path.getsize(out_path) / 1024.0
    print(f"  ✓ {os.path.basename(out_path):24s} ({kb:6.1f} KB)")


def build_bgm_title():
    """타이틀 《화영천하》 — 장중한 편종·대고 + 고쟁 아르페지오 + 대금 주제 (18초 루프)"""
    dur = 19.2  # 1.2초 크로스페이드 후 18.0초
    L, R = make_stereo(int(SR * dur))
    beat = 0.60  # 100 BPM
    # 저역 현악 5도 패드
    chords = [
        (["D3", "A3", "D4"], 0.0, 4.8),
        (["C3", "G3", "C4"], 4.8, 4.8),
        (["A2", "E3", "A3"], 9.6, 4.8),
        (["D3", "A3", "E4"], 14.4, 4.8),
    ]
    for notes, t0, d in chords:
        mix_mono(L, R, string_pad([NOTE_FREQ[n] for n in notes], d), int(t0 * SR), 0.24, 0.0)
        mix_mono(L, R, bell_chime(NOTE_FREQ[notes[0]] * 4.0, 3.0, decay_rate=1.6), int(t0 * SR), 0.20, -0.35 if t0 % 9.6 == 0 else 0.35)

    # 대고 박동 (장중한 도입·전개)
    for b in range(32):
        t = b * beat
        if b % 4 == 0:
            mix_mono(L, R, war_drum(62, 175, 0.65, 0.25, seed=b), int(t * SR), 0.56, -0.1)
        elif b % 4 == 2:
            mix_mono(L, R, war_drum(74, 155, 0.42, 0.18, seed=b + 9), int(t * SR), 0.34, 0.15)
        if b % 8 == 7:
            mix_mono(L, R, war_drum(88, 190, 0.25, 0.25, seed=b + 3), int((t + beat * 0.5) * SR), 0.32, 0.25)

    # 고쟁 분산 화음
    arp = ["D4", "A4", "E5", "A4", "G4", "D5", "A4", "E4", "C4", "G4", "D5", "G4", "A3", "E4", "A4", "C5"]
    for i in range(64):
        n = arp[i % len(arp)]
        t = i * (beat * 0.5)
        if t + 1.1 >= dur:
            break
        mix_mono(L, R, karplus_strong(NOTE_FREQ[n], 1.1, 0.9968, 0.58, seed=100 + i), int(t * SR), 0.26, -0.45 + (i % 4) * 0.3)

    # 대금 주제 선율
    mel = [
        ("A4", 0.0, 1.8), ("C5", 1.8, 0.6), ("D5", 2.4, 2.1),
        ("E5", 4.8, 1.2), ("D5", 6.0, 0.6), ("C5", 6.6, 1.2), ("A4", 7.8, 1.6),
        ("G4", 9.6, 1.2), ("A4", 10.8, 1.2), ("C5", 12.0, 1.8), ("A4", 13.8, 0.6),
        ("D5", 14.4, 1.8), ("C5", 16.2, 0.9), ("A4", 17.1, 1.9),
    ]
    for idx, (n, t, d) in enumerate(mel):
        mix_mono(L, R, bamboo_flute(NOTE_FREQ[n], d, seed=200 + idx), int(t * SR), 0.34, 0.12)

    L, R = apply_stereo_reverb(L, R, wet=0.30, feedback=0.4)
    L, R = make_seamless_loop(L, R, 1.2)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "bgm_title.mp3"))


def build_bgm_council():
    """어전 군막 《장안월야》 — 우아하고 차분한 고금·옥적 정악 (17.6초 루프)"""
    dur = 18.8
    L, R = make_stereo(int(SR * dur))
    beat = 0.72  # 83 BPM
    chords = [
        (["C3", "G3", "D4"], 0.0, 4.7),
        (["A2", "E3", "C4"], 4.7, 4.7),
        (["F3", "C4", "G4"], 9.4, 4.7),
        (["G3", "D4", "A4"], 14.1, 4.7),
    ]
    for notes, t0, d in chords:
        mix_mono(L, R, string_pad([NOTE_FREQ[n] for n in notes], d), int(t0 * SR), 0.20, 0.0)

    # 고금 잔잔한 선율
    pluck = [
        ("C4", 0.0), ("G4", 0.72), ("A4", 1.44), ("E4", 2.16), ("D4", 2.88), ("G4", 3.6),
        ("A3", 4.7), ("E4", 5.42), ("G4", 6.14), ("C5", 6.86), ("A4", 7.58), ("E4", 8.3),
        ("F3", 9.4), ("C4", 10.12), ("G4", 10.84), ("A4", 11.56), ("E4", 12.28), ("C4", 13.0),
        ("G3", 14.1), ("D4", 14.82), ("E4", 15.54), ("A4", 16.26), ("G4", 16.98), ("D4", 17.7),
    ]
    for i, (n, t) in enumerate(pluck):
        mix_mono(L, R, karplus_strong(NOTE_FREQ[n], 1.7, 0.9974, 0.50, seed=300 + i), int(t * SR), 0.30, -0.35 + (i % 3) * 0.35)

    # 옥적 주제
    mel = [
        ("E5", 0.6, 1.8), ("G5", 2.5, 1.6), ("E5", 4.8, 1.9), ("C5", 6.8, 1.9),
        ("D5", 9.6, 1.8), ("E5", 11.5, 1.7), ("G5", 14.3, 1.6), ("D5", 16.0, 2.0),
    ]
    for i, (n, t, d) in enumerate(mel):
        mix_mono(L, R, bamboo_flute(NOTE_FREQ[n], d, vibrato_hz=4.8, seed=340 + i), int(t * SR), 0.28, 0.22)

    # 은은한 편종 포인트
    for i, (n, t) in enumerate([("G5", 0.0), ("E5", 4.7), ("A5", 9.4), ("D6", 14.1)]):
        mix_mono(L, R, bell_chime(NOTE_FREQ[n], 2.6, decay_rate=1.8), int(t * SR), 0.14, -0.5 if i % 2 == 0 else 0.5)

    L, R = apply_stereo_reverb(L, R, wet=0.34, feedback=0.4)
    L, R = make_seamless_loop(L, R, 1.2)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "bgm_council.mp3"))


def build_bgm_battle():
    """2.5D 전장 《초한쟁패》 — 132 BPM 전북 질주 리듬 + 비장한 5도 현악·대금 전투곡"""
    dur = 17.6
    L, R = make_stereo(int(SR * dur))
    beat = 60.0 / 132.0  # 0.4545s
    total_beats = int(dur / beat)

    chords = [
        (["A2", "E3", "A3"], 0.0, 4.4),
        (["G2" if False else "G3", "D3", "G3"], 4.4, 4.4),
        (["F3", "C3", "F3"], 8.8, 4.4),
        (["E3", "B2", "E3"], 13.2, 4.4),
    ]
    for notes, t0, d in chords:
        mix_mono(L, R, string_pad([NOTE_FREQ[n] for n in notes], d), int(t0 * SR), 0.26, 0.0)

    # 박진감 넘치는 전북(Taiko) + 목탁 패턴
    for b in range(total_beats):
        t = b * beat
        m = b % 8
        if m in (0, 3, 4):
            mix_mono(L, R, war_drum(58, 195, 0.38, 0.28, seed=400 + b), int(t * SR), 0.62 if m == 0 else 0.48, -0.15)
        if m in (2, 6):
            mix_mono(L, R, war_drum(92, 220, 0.22, 0.30, seed=450 + b), int(t * SR), 0.40, 0.25)
        if m in (1, 5, 7):
            mix_mono(L, R, rim_clack(0.08, seed=480 + b), int(t * SR), 0.22, 0.42)
        if m == 7:
            mix_mono(L, R, war_drum(86, 200, 0.16, 0.26, seed=490 + b), int((t + beat * 0.5) * SR), 0.34, 0.15)

    # 빠른 고쟁 질주 오스티나토
    bass_riff = ["A3", "E4", "A3", "C4", "D4", "E4", "G3", "D4", "F3", "C4", "G3", "C4", "E3", "B3", "E4", "G4"]
    for i in range(int(dur / (beat * 0.5))):
        n = bass_riff[i % len(bass_riff)]
        t = i * (beat * 0.5)
        if t + 0.45 >= dur:
            break
        mix_mono(L, R, karplus_strong(NOTE_FREQ[n], 0.45, 0.994, 0.66, seed=520 + i), int(t * SR), 0.28, -0.5 + (i % 2) * 1.0)

    # 호쾌한 전장 대금 선율
    mel = [
        ("A4", 0.0, 0.9), ("C5", 0.9, 0.45), ("D5", 1.35, 0.9), ("E5", 2.25, 1.35),
        ("G5", 3.6, 0.8), ("E5", 4.4, 0.9), ("D5", 5.3, 0.9), ("C5", 6.2, 0.9), ("D5", 7.1, 1.6),
        ("A4", 8.8, 0.9), ("C5", 9.7, 0.9), ("A4", 10.6, 0.9), ("G4", 11.5, 1.6),
        ("B4", 13.2, 0.9), ("D5", 14.1, 0.9), ("E5", 15.0, 1.35), ("C5", 16.35, 1.1),
    ]
    for i, (n, t, d) in enumerate(mel):
        mix_mono(L, R, bamboo_flute(NOTE_FREQ[n], d, vibrato_hz=5.8, seed=600 + i), int(t * SR), 0.34, 0.08)

    L, R = apply_stereo_reverb(L, R, wet=0.20, feedback=0.35)
    L, R = make_seamless_loop(L, R, 1.0)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "bgm_battle.mp3"))


def build_bgm_duel():
    """일기토·설전 《단기풍운》 — 152 BPM 고속 타악 + 긴박한 탄현·비기 대결곡"""
    dur = 14.0
    L, R = make_stereo(int(SR * dur))
    beat = 60.0 / 152.0
    steps = int(dur / (beat * 0.5))

    riff = ["D4", "A4", "F4", "A4", "D4", "G4", "E4", "C4", "A3", "E4", "G4", "E4", "C4", "D4", "F4", "E4"]
    for i in range(steps):
        t = i * beat * 0.5
        if t + 0.35 >= dur:
            break
        mix_mono(L, R, karplus_strong(NOTE_FREQ[riff[i % len(riff)]], 0.35, 0.992, 0.72, seed=700 + i), int(t * SR), 0.30, -0.4 + (i % 3) * 0.4)
        if i % 4 == 0:
            mix_mono(L, R, war_drum(66, 230, 0.28, 0.34, seed=760 + i), int(t * SR), 0.62, -0.1)
        elif i % 4 == 2:
            mix_mono(L, R, war_drum(110, 240, 0.18, 0.30, seed=790 + i), int(t * SR), 0.42, 0.2)
        if i % 2 == 1:
            mix_mono(L, R, rim_clack(0.06, seed=820 + i), int(t * SR), 0.22, 0.35)

    mel = [
        ("D5", 0.0, 0.6), ("F5", 0.6, 0.6), ("E5", 1.2, 0.8), ("A4", 2.0, 0.9),
        ("C5", 3.1, 0.8), ("D5", 4.0, 1.2), ("G5", 5.5, 0.7), ("F5", 6.3, 0.9),
        ("E5", 7.3, 1.1), ("D5", 8.6, 0.8), ("C5", 9.6, 0.9), ("A4", 10.7, 0.9),
        ("D5", 11.8, 1.8),
    ]
    for i, (n, t, d) in enumerate(mel):
        mix_mono(L, R, bamboo_flute(NOTE_FREQ[n], d, vibrato_hz=6.4, vibrato_depth=0.014, seed=860 + i), int(t * SR), 0.30, 0.0)

    L, R = apply_stereo_reverb(L, R, wet=0.18, feedback=0.3)
    L, R = make_seamless_loop(L, R, 0.9)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "bgm_duel.mp3"))


def build_bgm_bond():
    """화원 담소·엔딩 《월하가인》 — 감미롭고 매혹적인 고쟁·옥적·옥령 야상곡"""
    dur = 19.2
    L, R = make_stereo(int(SR * dur))
    chords = [
        (["C3", "G3", "E4"], 0.0, 4.8),
        (["F3", "C4", "A4"], 4.8, 4.8),
        (["A2", "E3", "C4"], 9.6, 4.8),
        (["G3", "D4", "B3"], 14.4, 4.8),
    ]
    for notes, t0, d in chords:
        mix_mono(L, R, string_pad([NOTE_FREQ[n] for n in notes], d), int(t0 * SR), 0.22, 0.0)

    arp = ["E4", "G4", "C5", "E5", "C5", "G4", "A4", "C5", "F5", "C5", "A4", "F4",
           "E4", "A4", "C5", "E5", "C5", "A4", "D4", "G4", "B3", "D5", "G4", "D4"]
    for i, n in enumerate(arp):
        t = i * 0.78
        if t + 1.8 >= dur:
            break
        mix_mono(L, R, karplus_strong(NOTE_FREQ[n], 1.85, 0.9976, 0.48, seed=900 + i), int(t * SR), 0.30, -0.4 + (i % 5) * 0.2)

    mel = [
        ("G5", 0.5, 2.0), ("E5", 2.7, 1.8), ("A5", 5.0, 2.0), ("G5", 7.2, 2.0),
        ("E5", 9.8, 1.8), ("C5", 11.8, 2.2), ("D5", 14.6, 1.8), ("E5", 16.6, 2.2),
    ]
    for i, (n, t, d) in enumerate(mel):
        mix_mono(L, R, bamboo_flute(NOTE_FREQ[n], d, vibrato_hz=5.0, seed=950 + i), int(t * SR), 0.30, 0.18)

    for i, (n, t) in enumerate([("C6", 0.2), ("A5", 5.0), ("E6", 9.8), ("G5", 14.6)]):
        mix_mono(L, R, bell_chime(NOTE_FREQ[n], 2.8, decay_rate=1.6), int(t * SR), 0.16, 0.45 if i % 2 == 0 else -0.45)

    L, R = apply_stereo_reverb(L, R, wet=0.38, feedback=0.42)
    L, R = make_seamless_loop(L, R, 1.2)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "bgm_bond.mp3"))


def build_sfx_all():
    """효과음 14종 MP3 생성"""
    # 1. click (옥패 클릭)
    L, R = make_stereo(int(SR * 0.20))
    mix_mono(L, R, bell_chime(1046.5, 0.16, shimmer=2.1, decay_rate=22.0), 0, 0.65, 0.0)
    mix_mono(L, R, rim_clack(0.05, seed=1), 0, 0.35, 0.0)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "sfx_click.mp3"), peak_db=-3.0, bitrate="96k")

    # 2. tab (죽간/비단 펼침)
    L, R = make_stereo(int(SR * 0.28))
    mix_mono(L, R, noise_sweep(0.22, 0.06, 0.35, seed=2, env_pow=1.2), 0, 0.55, -0.2)
    mix_mono(L, R, karplus_strong(NOTE_FREQ["E5"], 0.22, 0.99, 0.6, seed=3), int(0.04 * SR), 0.45, 0.2)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "sfx_tab.mp3"), peak_db=-3.0, bitrate="96k")

    # 3. coin (군자금 엽전 짤랑)
    L, R = make_stereo(int(SR * 0.46))
    for idx, (f, t, p) in enumerate([(1318.5, 0.0, -0.25), (1760.0, 0.06, 0.25), (2093.0, 0.13, 0.0)]):
        mix_mono(L, R, bell_chime(f, 0.28, shimmer=2.42, decay_rate=10.0), int(t * SR), 0.48, p)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "sfx_coin.mp3"), peak_db=-2.5, bitrate="96k")

    # 4. anvil (대장간 담금질 망치)
    L, R = make_stereo(int(SR * 0.72))
    mix_mono(L, R, bell_chime(620.0, 0.58, shimmer=2.92, decay_rate=5.8), 0, 0.68, -0.1)
    mix_mono(L, R, war_drum(130, 380, 0.14, 0.65, seed=4), 0, 0.55, 0.1)
    mix_mono(L, R, noise_sweep(0.32, 0.28, 0.08, seed=5, env_pow=1.4), int(0.08 * SR), 0.30, 0.25)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "sfx_anvil.mp3"), peak_db=-1.8, bitrate="96k")

    # 5. fanfare (승진·전직·등용·승전 5음계 팡파르)
    L, R = make_stereo(int(SR * 1.35))
    for i, (n, t, p) in enumerate([("C5", 0.0, -0.35), ("E5", 0.12, -0.15), ("G5", 0.24, 0.15), ("C6", 0.38, 0.0)]):
        mix_mono(L, R, bell_chime(NOTE_FREQ[n], 0.85, shimmer=2.0, decay_rate=2.4), int(t * SR), 0.42, p)
        mix_mono(L, R, karplus_strong(NOTE_FREQ[n] * 0.5, 0.85, 0.996, 0.55, seed=20 + i), int(t * SR), 0.36, -p)
    mix_mono(L, R, war_drum(72, 185, 0.55, 0.22, seed=25), int(0.38 * SR), 0.50, 0.0)
    L, R = apply_stereo_reverb(L, R, wet=0.28, feedback=0.35)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "sfx_fanfare.mp3"), peak_db=-1.5, bitrate="128k")

    # 6. drum (출진 대고·동징)
    L, R = make_stereo(int(SR * 0.92))
    mix_mono(L, R, war_drum(54, 175, 0.72, 0.30, seed=30), 0, 0.85, -0.1)
    mix_mono(L, R, war_drum(62, 185, 0.68, 0.28, seed=31), int(0.18 * SR), 0.75, 0.1)
    mix_mono(L, R, bell_chime(210.0, 0.75, shimmer=3.14, decay_rate=3.4), 0, 0.24, 0.0)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "sfx_drum.mp3"), peak_db=-1.5, bitrate="128k")

    # 7. cutin_female (여걸 컷인 전용 — 고쟁 상행 글리산도 + 옥령 + 심장박동 서브)
    L, R = make_stereo(int(SR * 1.25))
    gliss = ["C5", "D5", "E5", "G5", "A5", "C6", "D6", "E6", "G6"]
    for i, n in enumerate(gliss):
        mix_mono(L, R, karplus_strong(NOTE_FREQ[n], 0.72, 0.9965, 0.62, seed=40 + i), int(i * 0.048 * SR), 0.34, -0.55 + i * 0.13)
        mix_mono(L, R, bell_chime(NOTE_FREQ[n], 0.75, shimmer=2.65, decay_rate=3.8), int(i * 0.055 * SR), 0.16, 0.5 - i * 0.12)
    mix_mono(L, R, war_drum(52, 150, 0.55, 0.16, seed=55), 0, 0.62, 0.0)
    mix_mono(L, R, noise_sweep(0.60, 0.08, 0.42, seed=56, env_pow=1.3), 0, 0.32, 0.0)
    L, R = apply_stereo_reverb(L, R, wet=0.35, feedback=0.4)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "sfx_cutin_female.mp3"), peak_db=-1.4, bitrate="128k")

    # 8. cutin_hero (영웅 컷인 전용 — 발도 + 청동 징 + 대고)
    L, R = make_stereo(int(SR * 1.15))
    mix_mono(L, R, war_drum(50, 190, 0.75, 0.32, seed=60), 0, 0.85, 0.0)
    mix_mono(L, R, bell_chime(185.0, 0.95, shimmer=2.95, decay_rate=2.4), 0, 0.44, -0.2)
    mix_mono(L, R, noise_sweep(0.32, 0.25, 0.72, seed=61, env_pow=1.1), 0, 0.45, 0.3)
    mix_mono(L, R, bell_chime(1174.66, 0.48, shimmer=3.4, decay_rate=7.0), int(0.05 * SR), 0.24, 0.3)
    L, R = apply_stereo_reverb(L, R, wet=0.28, feedback=0.35)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "sfx_cutin_hero.mp3"), peak_db=-1.4, bitrate="128k")

    # 9. sword (검창 격돌)
    L, R = make_stereo(int(SR * 0.45))
    mix_mono(L, R, noise_sweep(0.20, 0.45, 0.14, seed=70, env_pow=0.9), 0, 0.60, -0.2)
    mix_mono(L, R, bell_chime(1480.0, 0.36, shimmer=2.81, decay_rate=9.5), 0, 0.38, 0.25)
    mix_mono(L, R, war_drum(95, 290, 0.22, 0.45, seed=71), 0, 0.55, 0.0)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "sfx_sword.mp3"), peak_db=-1.6, bitrate="96k")

    # 10. crit (치명타·배후 파열 일격)
    L, R = make_stereo(int(SR * 0.72))
    mix_mono(L, R, war_drum(48, 280, 0.52, 0.55, seed=80), 0, 0.90, 0.0)
    mix_mono(L, R, bell_chime(1660.0, 0.55, shimmer=3.11, decay_rate=6.5), 0, 0.42, -0.3)
    mix_mono(L, R, noise_sweep(0.40, 0.55, 0.08, seed=81, env_pow=1.2), 0, 0.52, 0.3)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "sfx_crit.mp3"), peak_db=-1.2, bitrate="128k")

    # 11. fire (홍련 화계 폭발)
    L, R = make_stereo(int(SR * 0.96))
    mix_mono(L, R, noise_sweep(0.88, 0.34, 0.04, seed=90, env_pow=1.3), 0, 0.85, -0.15)
    mix_mono(L, R, noise_sweep(0.75, 0.22, 0.09, seed=91, env_pow=1.5), int(0.06 * SR), 0.72, 0.2)
    mix_mono(L, R, war_drum(46, 150, 0.65, 0.42, seed=92), 0, 0.72, 0.0)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "sfx_fire.mp3"), peak_db=-1.4, bitrate="128k")

    # 12. ice (청옥 빙결 결정 파열)
    L, R = make_stereo(int(SR * 0.82))
    for i, f in enumerate([1568.0, 2093.0, 2637.0, 1760.0, 3136.0]):
        mix_mono(L, R, bell_chime(f, 0.55, shimmer=2.76, decay_rate=7.0), int(i * 0.045 * SR), 0.30, -0.45 + i * 0.22)
    mix_mono(L, R, noise_sweep(0.45, 0.60, 0.25, seed=95, env_pow=1.6), 0, 0.35, 0.0)
    L, R = apply_stereo_reverb(L, R, wet=0.32, feedback=0.35)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "sfx_ice.mp3"), peak_db=-1.8, bitrate="96k")

    # 13. heal (청음 치유 상행 하프)
    L, R = make_stereo(int(SR * 0.95))
    for i, n in enumerate(["C5", "E5", "G5", "C6", "E6"]):
        mix_mono(L, R, karplus_strong(NOTE_FREQ[n], 0.72, 0.997, 0.5, seed=101 + i), int(i * 0.075 * SR), 0.40, -0.35 + i * 0.17)
        mix_mono(L, R, bell_chime(NOTE_FREQ[n], 0.70, shimmer=2.0, decay_rate=3.2), int(i * 0.075 * SR), 0.18, 0.35 - i * 0.17)
    L, R = apply_stereo_reverb(L, R, wet=0.36, feedback=0.4)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "sfx_heal.mp3"), peak_db=-2.0, bitrate="96k")

    # 14. charm (경국매혹·격려무 환상 벨)
    L, R = make_stereo(int(SR * 0.92))
    for i, n in enumerate(["E5", "G5", "A5", "C6", "E6", "D6"]):
        mix_mono(L, R, bell_chime(NOTE_FREQ[n], 0.68, shimmer=2.5, decay_rate=3.8), int(i * 0.055 * SR), 0.32, -0.4 + i * 0.16)
    mix_mono(L, R, bamboo_flute(NOTE_FREQ["A5"], 0.65, vibrato_hz=6.0, seed=115), int(0.08 * SR), 0.28, 0.0)
    L, R = apply_stereo_reverb(L, R, wet=0.36, feedback=0.42)
    normalize_and_write_mp3(L, R, os.path.join(OUT_DIR, "sfx_charm.mp3"), peak_db=-2.0, bitrate="96k")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    print("▶ 《초한지 화영전》 v2.5.0 실음원 MP3 생성 시작...")
    build_bgm_title()
    build_bgm_council()
    build_bgm_battle()
    build_bgm_duel()
    build_bgm_bond()
    build_sfx_all()
    print("✓ 총 19종 MP3 음원 생성 완료:", OUT_DIR)


if __name__ == "__main__":
    main()
