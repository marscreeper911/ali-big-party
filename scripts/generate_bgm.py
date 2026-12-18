"""Generate a warm, studio-quality seamless-looping acoustic storybook waltz BGM
for 《阿狸大聚会》 (Ali's Dream City) using physical-modeled Karplus-Strong harp,
warm wooden celesta / music-box harmonics, soft acoustic bass, and stereo room reverb.
"""
from pathlib import Path
import subprocess
import wave
import numpy as np

SR = 44100
BPM = 104.0
BEAT_SEC = 60.0 / BPM
BAR_SEC = BEAT_SEC * 3.0  # Gentle 3/4 fairy-tale waltz
NUM_BARS = 32  # 32 bars (~55.4 seconds seamless loop)
TOTAL_SAMPLES = int(round(NUM_BARS * BAR_SEC * SR))

NOTE_FREQ = {}
NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
for octave in range(1, 8):
    for i, name in enumerate(NAMES):
        midi = (octave + 1) * 12 + i
        NOTE_FREQ[f"{name}{octave}"] = 440.0 * (2.0 ** ((midi - 69) / 12.0))
        if name == 'A#':
            NOTE_FREQ[f"Bb{octave}"] = NOTE_FREQ[f"{name}{octave}"]
        if name == 'D#':
            NOTE_FREQ[f"Eb{octave}"] = NOTE_FREQ[f"{name}{octave}"]


def karplus_strong(freq: float, dur: float, decay: float = 0.9965, brightness: float = 0.45) -> np.ndarray:
    """Physical-modeled plucked nylon harp / acoustic lute string."""
    n = int(dur * SR)
    period = max(2, int(round(SR / freq)))
    rng = np.random.default_rng(int(freq * 100) % 100000)
    # Softly filtered noise burst for warm finger pluck (no harsh metallic click)
    exc = rng.uniform(-1.0, 1.0, period)
    exc = np.convolve(exc, np.hanning(max(3, min(11, period // 3))) / max(1, np.hanning(max(3, min(11, period // 3))).sum()), mode='same')
    buf = np.zeros(n + period, dtype=np.float64)
    buf[:period] = exc
    # Vectorized block feedback approximation via simple fast loop over blocks of period
    alpha = brightness
    for start in range(period, n + period, period):
        end = min(start + period, n + period)
        prev = buf[start - period:end - period]
        prev_shift = np.roll(prev, 1)
        prev_shift[0] = buf[start - period - 1]
        buf[start:end] = decay * ((1.0 - alpha) * prev + alpha * prev_shift)
    out = buf[period:period + n]
    # Soft attack + tail fade
    atk = min(int(0.008 * SR), n)
    out[:atk] *= np.linspace(0.0, 1.0, atk)
    rel = min(int(0.08 * SR), n)
    out[-rel:] *= np.linspace(1.0, 0.0, rel)
    return out


def celesta_note(freq: float, dur: float) -> np.ndarray:
    """Warm wooden music-box / celesta tone with soft hammer transient and pure overtones."""
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR
    env1 = np.exp(-t * 2.4) * (1.0 - np.exp(-t * 160.0))
    env2 = np.exp(-t * 4.8) * (1.0 - np.exp(-t * 220.0))
    env3 = np.exp(-t * 8.5) * (1.0 - np.exp(-t * 260.0))
    sig = (
        0.72 * env1 * np.sin(2.0 * np.pi * freq * t)
        + 0.21 * env2 * np.sin(2.0 * np.pi * freq * 2.0 * t + 0.2)
        + 0.07 * env3 * np.sin(2.0 * np.pi * freq * 3.004 * t + 0.5)
    )
    rel = min(int(0.05 * SR), n)
    sig[-rel:] *= np.linspace(1.0, 0.0, rel)
    return sig


def warm_cello_note(freq: float, dur: float) -> np.ndarray:
    """Soft bowed acoustic cello/wooden bass pad with subtle natural vibrato."""
    n = int(dur * SR)
    t = np.arange(n, dtype=np.float64) / SR
    vib = 1.0 + 0.0025 * np.sin(2.0 * np.pi * 4.6 * t) * np.minimum(1.0, t / 0.35)
    phase = 2.0 * np.pi * np.cumsum(freq * vib) / SR
    sig = (
        0.68 * np.sin(phase)
        + 0.22 * np.sin(2.0 * phase)
        + 0.08 * np.sin(3.0 * phase)
        + 0.02 * np.sin(4.0 * phase)
    )
    atk = min(int(0.14 * SR), n)
    rel = min(int(0.22 * SR), n)
    env = np.ones(n, dtype=np.float64)
    env[:atk] = np.sin(np.linspace(0, np.pi / 2, atk))
    env[-rel:] = np.cos(np.linspace(0, np.pi / 2, rel))
    return sig * env


def add_circular(stereo: np.ndarray, sig: np.ndarray, start_sample: int, amp: float, pan: float = 0.0):
    """Add mono sound into stereo buffer with wrap-around for 100% seamless loop."""
    left_gain = amp * np.sqrt(0.5 * (1.0 - pan))
    right_gain = amp * np.sqrt(0.5 * (1.0 + pan))
    idx = (start_sample + np.arange(len(sig))) % TOTAL_SAMPLES
    stereo[idx, 0] += sig * left_gain
    stereo[idx, 1] += sig * right_gain


def apply_warm_reverb(stereo: np.ndarray) -> np.ndarray:
    """Simple stereo Schroeder-like tapped wooden room reverb (circularly wrapped!)."""
    out = stereo.copy()
    taps = [
        (int(0.037 * SR), 0.19, 0.14),
        (int(0.071 * SR), 0.14, 0.19),
        (int(0.113 * SR), 0.12, 0.09),
        (int(0.173 * SR), 0.08, 0.11),
        (int(0.241 * SR), 0.06, 0.05),
        (int(0.337 * SR), 0.04, 0.045),
    ]
    for delay, g_l, g_r in taps:
        shifted_l = np.roll(stereo[:, 0], delay)
        shifted_r = np.roll(stereo[:, 1], delay)
        # Gentle cross-channel warmth
        out[:, 0] += shifted_l * g_l + shifted_r * (g_r * 0.45)
        out[:, 1] += shifted_r * g_r + shifted_l * (g_l * 0.45)
    return out


def main():
    stereo = np.zeros((TOTAL_SAMPLES, 2), dtype=np.float64)

    # 32-bar warm F-Major fairy-tale waltz progression (A - A' - B - A'')
    chords = [
        # Section A (bars 0-7): Cozy sunlit Dream City arrival
        ('F2', ['F3', 'A3', 'C4', 'F4']),
        ('C3', ['E3', 'G3', 'C4', 'E4']),
        ('D2', ['D3', 'F3', 'A3', 'D4']),
        ('A2', ['C3', 'E3', 'A3', 'C4']),
        ('Bb2', ['D3', 'F3', 'Bb3', 'D4']),
        ('F2', ['C3', 'F3', 'A3', 'C4']),
        ('G2', ['D3', 'G3', 'Bb3', 'D4']),
        ('C3', ['E3', 'G3', 'Bb3', 'C4']),
        # Section A' (bars 8-15): Playful fox steps
        ('F2', ['F3', 'A3', 'C4', 'F4']),
        ('A2', ['E3', 'A3', 'C4', 'E4']),
        ('Bb2', ['D3', 'F3', 'Bb3', 'D4']),
        ('F2', ['C3', 'F3', 'A3', 'C4']),
        ('G2', ['D3', 'G3', 'Bb3', 'D4']),
        ('C3', ['E3', 'G3', 'C4', 'E4']),
        ('F2', ['F3', 'A3', 'C4', 'F4']),
        ('F2', ['C3', 'F3', 'A3', 'C4']),
        # Section B (bars 16-23): Starry sky & carousel dream
        ('Bb2', ['D3', 'F3', 'Bb3', 'D4']),
        ('C3', ['E3', 'G3', 'C4', 'E4']),
        ('A2', ['E3', 'A3', 'C4', 'E4']),
        ('D2', ['D3', 'F3', 'A3', 'D4']),
        ('G2', ['D3', 'G3', 'Bb3', 'D4']),
        ('Bb2', ['D3', 'F3', 'Bb3', 'D4']),
        ('G2', ['D3', 'G3', 'B3', 'D4']),
        ('C3', ['E3', 'G3', 'Bb3', 'C4']),
        # Section A'' (bars 24-31): Warm storybook return to home
        ('F2', ['F3', 'A3', 'C4', 'F4']),
        ('C3', ['E3', 'G3', 'C4', 'E4']),
        ('D2', ['D3', 'F3', 'A3', 'D4']),
        ('Bb2', ['D3', 'F3', 'Bb3', 'D4']),
        ('F2', ['C3', 'F3', 'A3', 'C4']),
        ('G2', ['D3', 'G3', 'Bb3', 'D4']),
        ('C3', ['E3', 'G3', 'Bb3', 'C4']),
        ('F2', ['F3', 'A3', 'C4', 'F4']),
    ]

    # 1. Lay down warm cello bass + waltz harp arpeggios
    harp_cache = {}
    for bar_idx, (bass_name, arp) in enumerate(chords):
        bar_start = bar_idx * BAR_SEC
        # Soft cello root on beat 1
        cello = warm_cello_note(NOTE_FREQ[bass_name], BAR_SEC * 0.96)
        add_circular(stereo, cello, int(bar_start * SR), amp=0.19, pan=-0.12)

        # Gentle 6-eighth-note harp waltz pattern (1 & 2 & 3 &)
        pattern = [arp[0], arp[1], arp[2], arp[3], arp[2], arp[1]]
        for step, nname in enumerate(pattern):
            t_sec = bar_start + step * (BEAT_SEC * 0.5)
            key = (nname, 1.25)
            if key not in harp_cache:
                harp_cache[key] = karplus_strong(NOTE_FREQ[nname], 1.25, decay=0.9968, brightness=0.48)
            vel = 0.16 if step == 0 else (0.12 if step in (2, 4) else 0.085)
            pan = -0.25 + (step / 5.0) * 0.5
            add_circular(stereo, harp_cache[key], int(t_sec * SR), amp=vel, pan=pan)

    # 2. Storybook Celesta / Music-Box Melody (bar_idx, beat_offset, note_name, dur_beats, amp)
    melody = [
        # Section A
        (0, 0.0, 'C5', 1.5, 0.22), (0, 1.5, 'D5', 0.5, 0.18), (0, 2.0, 'F5', 1.0, 0.23),
        (1, 0.0, 'E5', 2.0, 0.21), (1, 2.0, 'C5', 1.0, 0.18),
        (2, 0.0, 'D5', 1.5, 0.22), (2, 1.5, 'C5', 0.5, 0.17), (2, 2.0, 'A4', 1.0, 0.19),
        (3, 0.0, 'C5', 2.5, 0.20),
        (4, 0.0, 'Bb4', 1.0, 0.21), (4, 1.0, 'D5', 1.0, 0.22), (4, 2.0, 'F5', 1.0, 0.23),
        (5, 0.0, 'A5', 1.5, 0.22), (5, 1.5, 'G5', 0.5, 0.18), (5, 2.0, 'F5', 1.0, 0.20),
        (6, 0.0, 'G5', 2.0, 0.21), (6, 2.0, 'F5', 1.0, 0.18),
        (7, 0.0, 'E5', 2.0, 0.20), (7, 2.0, 'C5', 1.0, 0.17),
        # Section A'
        (8, 0.0, 'C5', 1.0, 0.22), (8, 1.0, 'F5', 1.0, 0.23), (8, 2.0, 'A5', 1.0, 0.24),
        (9, 0.0, 'G5', 1.5, 0.22), (9, 1.5, 'F5', 0.5, 0.18), (9, 2.0, 'E5', 1.0, 0.20),
        (10, 0.0, 'F5', 1.5, 0.22), (10, 1.5, 'E5', 0.5, 0.18), (10, 2.0, 'D5', 1.0, 0.20),
        (11, 0.0, 'C5', 2.0, 0.21), (11, 2.0, 'A4', 1.0, 0.18),
        (12, 0.0, 'Bb4', 1.0, 0.20), (12, 1.0, 'C5', 1.0, 0.21), (12, 2.0, 'D5', 1.0, 0.22),
        (13, 0.0, 'E5', 1.5, 0.22), (13, 1.5, 'F5', 0.5, 0.19), (13, 2.0, 'G5', 1.0, 0.22),
        (14, 0.0, 'F5', 3.0, 0.24),
        (15, 0.0, 'C5', 1.5, 0.16), (15, 2.0, 'F5', 1.0, 0.18),
        # Section B (lifted dreamy bridge)
        (16, 0.0, 'D5', 1.5, 0.23), (16, 1.5, 'F5', 0.5, 0.19), (16, 2.0, 'Bb5', 1.0, 0.24),
        (17, 0.0, 'A5', 1.5, 0.23), (17, 1.5, 'G5', 0.5, 0.19), (17, 2.0, 'E5', 1.0, 0.20),
        (18, 0.0, 'E5', 1.5, 0.22), (18, 1.5, 'G5', 0.5, 0.19), (18, 2.0, 'C6', 1.0, 0.22),
        (19, 0.0, 'A5', 2.0, 0.22), (19, 2.0, 'F5', 1.0, 0.19),
        (20, 0.0, 'G5', 1.0, 0.22), (20, 1.0, 'F5', 1.0, 0.20), (20, 2.0, 'D5', 1.0, 0.20),
        (21, 0.0, 'F5', 2.0, 0.22), (21, 2.0, 'D5', 1.0, 0.18),
        (22, 0.0, 'D5', 1.0, 0.21), (22, 1.0, 'F5', 1.0, 0.21), (22, 2.0, 'G5', 1.0, 0.22),
        (23, 0.0, 'G5', 1.5, 0.22), (23, 1.5, 'F5', 0.5, 0.18), (23, 2.0, 'E5', 1.0, 0.20),
        # Section A'' (warm gentle home resolution)
        (24, 0.0, 'C5', 1.5, 0.23), (24, 1.5, 'D5', 0.5, 0.19), (24, 2.0, 'F5', 1.0, 0.24),
        (25, 0.0, 'E5', 1.5, 0.22), (25, 1.5, 'D5', 0.5, 0.18), (25, 2.0, 'C5', 1.0, 0.20),
        (26, 0.0, 'D5', 1.5, 0.22), (26, 1.5, 'F5', 0.5, 0.19), (26, 2.0, 'A5', 1.0, 0.24),
        (27, 0.0, 'Bb5', 1.5, 0.22), (27, 1.5, 'A5', 0.5, 0.19), (27, 2.0, 'F5', 1.0, 0.21),
        (28, 0.0, 'A5', 1.5, 0.23), (28, 1.5, 'G5', 0.5, 0.19), (28, 2.0, 'F5', 1.0, 0.21),
        (29, 0.0, 'G5', 1.5, 0.22), (29, 1.5, 'F5', 0.5, 0.18), (29, 2.0, 'D5', 1.0, 0.20),
        (30, 0.0, 'E5', 1.5, 0.22), (30, 1.5, 'D5', 0.5, 0.18), (30, 2.0, 'C5', 1.0, 0.19),
        (31, 0.0, 'F5', 3.0, 0.24),
    ]

    for bar_idx, beat_off, nname, dur_beats, amp in melody:
        t_sec = bar_idx * BAR_SEC + beat_off * BEAT_SEC
        dur = max(0.45, dur_beats * BEAT_SEC * 1.15)
        sig = celesta_note(NOTE_FREQ[nname], dur)
        add_circular(stereo, sig, int(t_sec * SR), amp=amp, pan=0.14)

    # Apply cozy wooden room reverb & gentle soft mastering limiter
    stereo = apply_warm_reverb(stereo)
    peak = np.max(np.abs(stereo))
    if peak > 0:
        stereo = stereo / peak * 0.82
    stereo = np.tanh(stereo * 1.08) * 0.88

    out_dir = Path("assets/audio")
    out_dir.mkdir(parents=True, exist_ok=True)
    wav_path = out_dir / "ali_dream_city_bgm.wav"
    mp3_path = out_dir / "ali_dream_city_bgm.mp3"

    pcm = (np.clip(stereo, -1.0, 1.0) * 32767.0).astype(np.int16)
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())

    subprocess.run(
        ["ffmpeg", "-y", "-i", str(wav_path), "-codec:a", "libmp3lame", "-b:a", "128k", str(mp3_path)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    wav_path.unlink(missing_ok=True)
    print(f"Generated seamless BGM: {mp3_path} ({mp3_path.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
