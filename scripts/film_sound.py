# python scripts/film_sound.py film.json music.mp3 out.wav: felt, cloth and keys at the moments film.mjs wrote down, over a piece of music.
import json, subprocess, sys
import numpy as np
from scipy import signal

SR = 48000; film = json.load(open(sys.argv[1])); N = int(film["length"] * SR); rng = np.random.default_rng(4)
t_ = lambda s: np.arange(int(s * SR)) / SR
def band(x, lo, hi): return signal.sosfiltfilt(signal.butter(2, [lo, hi], "band", fs=SR, output="sos"), x)
def fade(x, a=.002): k = int(a * SR); x[:k] *= np.linspace(0, 1, k); x[-k:] *= np.linspace(1, 0, k); return x
def land():      # felt on cloth: a small soft pat
    t = t_(.13); f = rng.uniform(120, 175); return fade(np.sin(2 * np.pi * f * t * (1 - t)) * np.exp(-t * 45) * .8 + band(rng.standard_normal(len(t)), 300, 1500) * np.exp(-t * 70) * .5)
def shirt():     # cloth falls into place
    t = t_(.5); return fade(np.sin(2 * np.pi * (62 + 40 * np.exp(-t * 18)) * t) * np.exp(-t * 11) + band(rng.standard_normal(len(t)), 250, 2600) * np.exp(-((t - .035) / .06) ** 2) * .5)
def peel():      # a letter comes off
    t = t_(.09); return fade(band(rng.standard_normal(len(t)), 1200, 5200) * np.sin(np.pi * t / t[-1]) ** 2 * .5)
def key():
    t = t_(.03); return fade(band(rng.standard_normal(len(t)), 900, 3200) * np.exp(-t * 190))
def click():
    t = t_(.05); return fade(np.sin(2 * np.pi * 1150 * t) * np.exp(-t * 150) * .5 + band(rng.standard_normal(len(t)), 700, 2600) * np.exp(-t * 200))
def sweep(s, lo, hi):
    t = t_(s); x = rng.standard_normal(len(t)); k = np.linspace(0, 1, len(t)); return fade((band(x, lo, lo * 3) * (1 - k) + band(x, hi / 3, hi) * k) * np.sin(np.pi * k) ** 2)
def peg():       # a wooden peg
    t = t_(.06); return fade(np.sin(2 * np.pi * rng.uniform(780, 1050) * t) * np.exp(-t * 95) * .6 + band(rng.standard_normal(len(t)), 1500, 5000) * np.exp(-t * 160) * .5)
def lift():      # some hundred marks leave the cloth
    x = np.zeros(int(1.2 * SR))
    for _ in range(90): p = peel() * rng.uniform(.3, 1); i = int(rng.beta(2, 3) * (len(x) - len(p))); x[i:i + len(p)] += p
    return x
make = {"land": (land, .34), "hem": (shirt, .62), "lift": (lift, .16), "peg": (peg, .16), "snap": (shirt, .42), "rustle": (lambda: sweep(.5, 400, 3000), .10), "peel": (peel, .10), "key": (key, .13), "click": (click, .22), "ink": (lambda: sweep(.8, 260, 2600), .20), "scroll": (lambda: sweep(1.2, 160, 900), .16)}

fx = np.zeros((N + 2 * SR, 2)); last = {}
for at, what, *force in film["heard"]:
    # Four people get the same letter: one pat for all of them. Peeled letters, pegs and folds come in crowds.
    if at - last.get(what, -9) < {"land": .02, "peel": .05, "peg": .07, "rustle": .45, "snap": .3}.get(what, 0): continue
    last[what] = at; f, g = make[what]; x = f() * g * rng.uniform(.8, 1.1) * min(1, *force, 1); i = int(at * SR); side = rng.uniform(-.35, .35) if what in ("land", "peel", "key", "peg") else 0
    fx[i:i + len(x), 0] += x * (1 - max(0, side)); fx[i:i + len(x), 1] += x * (1 + min(0, side))
raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", sys.argv[2], "-t", str(film["length"] + 5), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
music = np.frombuffer(raw, np.float32).reshape(-1, 2).copy(); first = .3; loud = np.argmax(np.abs(music).max(1) > .02); music = music[loud:]; start = int(first * SR)
bed = np.zeros((N, 2)); n = min(N - start, len(music)); bed[start:start + n] = music[:n]; bed *= .10 / np.sqrt((bed[start:] ** 2).mean()); k = int(1.8 * SR); bed[-k:] *= np.linspace(1, 0, k)[:, None] ** 1.5
# The music makes a little room whenever something lands.
env = np.abs(fx[:N]).max(1); env = signal.sosfilt(signal.butter(1, 6, fs=SR, output="sos"), env); bed *= (1 - .45 * np.clip(env / .08, 0, 1))[:, None]
mix = bed + fx[:N]; mix = np.tanh(mix * 1.15) / np.tanh(1.15); mix *= .89 / max(.89, np.abs(mix).max())
from scipy.io import wavfile; wavfile.write(sys.argv[3], SR, (mix * 32767).astype(np.int16)); print("sound", film["length"], "s, peak", round(float(np.abs(mix).max()), 2))
