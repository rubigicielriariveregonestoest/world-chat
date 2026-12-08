/*
 * World Chat — Client Application Bootstrap & Tactile Sound Synthesizer
 * Initializes the self-contained Web Audio API synthesizer providing zero-latency
 * tactile feedback (clicks, menu opens, color swatch chimes, swipe & toast tones)
 * without relying on external audio files.
 */
// World Chat — Client Application
(() => {
  // --- Defensive Cross-Frame Safe Storage ---
  const memoryStorageFallback = new Map();
  function safeStorageGet(key) {
    try {
      if (window.localStorage) {
        return window.localStorage.getItem(key);
      }
    } catch (_) {}
    try {
      if (window.sessionStorage) {
        return window.sessionStorage.getItem(key);
      }
    } catch (_) {}
    return memoryStorageFallback.has(key) ? memoryStorageFallback.get(key) : null;
  }

  function safeStorageSet(key, value) {
    const strVal = String(value);
    memoryStorageFallback.set(key, strVal);
    try {
      if (window.localStorage) {
        window.localStorage.setItem(key, strVal);
      }
    } catch (_) {}
    try {
      if (window.sessionStorage) {
        window.sessionStorage.setItem(key, strVal);
      }
    } catch (_) {}
  }

  // --- Audio Synthesizer (Web Audio API) ---
  const SOUND_MASTER_GAIN = 1.35;
  let audioCtx = null;
  let audioBus = null;
  let soundVolumeScale = 1.0;

  function ensureAudioBus(ctx) {
    if (audioBus && audioBus.ctx === ctx) return audioBus;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(SOUND_MASTER_GAIN * soundVolumeScale, ctx.currentTime);

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-12, ctx.currentTime);
    compressor.knee.setValueAtTime(10, ctx.currentTime);
    compressor.ratio.setValueAtTime(4, ctx.currentTime);
    compressor.attack.setValueAtTime(0.002, ctx.currentTime);
    compressor.release.setValueAtTime(0.12, ctx.currentTime);

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;

    masterGain.connect(compressor);
    compressor.connect(analyser);
    analyser.connect(ctx.destination);

    audioBus = { ctx, masterGain, compressor, analyser };
    return audioBus;
  }

  function getAudioContext() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  // Unlock Web Audio hardware cleanly on earliest user gesture
  ['pointerdown', 'keydown', 'touchstart'].forEach((evt) => {
    window.addEventListener(evt, () => {
      if (typeof state !== 'undefined' && state && state.soundEnabled) {
        try { getAudioContext(); } catch (_) {}
      }
    }, { capture: true, passive: true });
  });

  function withAudioOutput(forcePlay, fn) {
    if (!state.soundEnabled && !forcePlay) return;
    try {
      const ctx = getAudioContext();
      const bus = ensureAudioBus(ctx);
      if (ctx.state === 'suspended') {
        ctx.resume().then(() => {
          try { fn(ctx, bus.masterGain, ctx.currentTime); } catch (_) {}
        }).catch(() => {});
      } else {
        fn(ctx, bus.masterGain, ctx.currentTime);
      }
    } catch (_) {}
  }

  function playTone(ctx, dest, {
    type = 'sine',
    f0,
    f1 = f0,
    fMid = null,
    tMid = null,
    start = ctx.currentTime,
    dur = 0.08,
    gain = 0.24,
    endGain = 0.002,
    attack = 0.003,
    lowpassHz = 0
  }) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, start);
    if (tMid && fMid) {
      osc.frequency.exponentialRampToValueAtTime(fMid, start + tMid);
      osc.frequency.exponentialRampToValueAtTime(f1, start + dur);
    } else if (f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(f1, start + dur);
    }

    const atkEnd = start + Math.min(attack, dur * 0.35);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(gain, atkEnd);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, endGain), start + dur);

    if (lowpassHz > 0) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(lowpassHz, start);
      osc.connect(lp);
      lp.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.005);
    return osc;
  }

  const SoundFX = {
    setVolumeScale(scale = 1.0) {
      const clamped = Math.max(0, Math.min(1, Number.isFinite(Number(scale)) ? Number(scale) : 1.0));
      soundVolumeScale = clamped;
      if (audioBus && audioBus.ctx && audioBus.masterGain) {
        audioBus.masterGain.gain.setValueAtTime(SOUND_MASTER_GAIN * soundVolumeScale, audioBus.ctx.currentTime);
      }
      return soundVolumeScale;
    },

    getAudioDebugState() {
      return {
        volumeScale: soundVolumeScale,
        masterGain: SOUND_MASTER_GAIN,
        ctxState: audioCtx ? audioCtx.state : 'uninitialized',
        analyser: audioBus ? audioBus.analyser : null
      };
    },

    // 1. Tactile neomorphic click (bright presence overtone so micro-clicks carry at half volume)
    click() {
      withAudioOutput(false, (ctx, dest, now) => {
        playTone(ctx, dest, { type: 'triangle', f0: 1250, f1: 520, start: now, dur: 0.062, gain: 0.32, attack: 0.002 });
        playTone(ctx, dest, { type: 'sine', f0: 2400, f1: 980, start: now, dur: 0.050, gain: 0.16, attack: 0.002 });
      });
    },

    // 2. Dropdown / Menu Open (Crisp ascending two-note bloom)
    menuOpen() {
      withAudioOutput(false, (ctx, dest, now) => {
        playTone(ctx, dest, { type: 'sine', f0: 523.25, f1: 659.25, start: now, dur: 0.085, gain: 0.28 });
        playTone(ctx, dest, { type: 'triangle', f0: 783.99, f1: 880, start: now + 0.028, dur: 0.090, gain: 0.21 });
      });
    },

    // 3. Dropdown / Menu Close (Descending harmonic tuck)
    menuClose() {
      withAudioOutput(false, (ctx, dest, now) => {
        playTone(ctx, dest, { type: 'triangle', f0: 783.99, f1: 523.25, start: now, dur: 0.085, gain: 0.25 });
        playTone(ctx, dest, { type: 'sine', f0: 523.25, f1: 392, start: now + 0.022, dur: 0.075, gain: 0.23 });
      });
    },

    // 4. Swipe Drag Start (Audible magnetic pickup flick)
    swipeStart() {
      withAudioOutput(false, (ctx, dest, now) => {
        playTone(ctx, dest, { type: 'triangle', f0: 920, fMid: 460, tMid: 0.025, f1: 680, start: now, dur: 0.064, gain: 0.31, attack: 0.002 });
        playTone(ctx, dest, { type: 'sine', f0: 1760, f1: 1180, start: now, dur: 0.045, gain: 0.15, attack: 0.002 });
      });
    },

    // 5. Swipe Hint / Warning bounce (Harmonic nudge)
    swipeHint() {
      withAudioOutput(false, (ctx, dest, now) => {
        playTone(ctx, dest, { type: 'sine', f0: 415, fMid: 554.37, tMid: 0.055, f1: 415, start: now, dur: 0.130, gain: 0.28 });
        playTone(ctx, dest, { type: 'triangle', f0: 830, fMid: 1108.73, tMid: 0.055, f1: 830, start: now, dur: 0.100, gain: 0.12 });
      });
    },

    // 6. Message Sent (Ascending celestial tri-tone chord)
    sendSuccess() {
      withAudioOutput(false, (ctx, dest, now) => {
        [
          { freq: 587.33, dur: 0.150, gain: 0.20 },
          { freq: 739.99, dur: 0.150, gain: 0.20 },
          { freq: 880.00, dur: 0.160, gain: 0.22 }
        ].forEach((n, idx) => {
          playTone(ctx, dest, { type: 'sine', f0: n.freq, start: now + idx * 0.035, dur: n.dur, gain: n.gain });
        });
      });
    },

    // 7. Message Received (Dual starlight chime D5 -> A5 + shimmer)
    receiveMessage() {
      withAudioOutput(false, (ctx, dest, now) => {
        playTone(ctx, dest, { type: 'sine', f0: 587.33, f1: 880, start: now, dur: 0.135, gain: 0.28 });
        playTone(ctx, dest, { type: 'sine', f0: 1174.66, f1: 1318.51, start: now + 0.025, dur: 0.105, gain: 0.12 });
      });
    },

    // 8. Toggle Switch ON (Crisp bright octave switch)
    toggleOn(forcePlay = false) {
      withAudioOutput(forcePlay, (ctx, dest, now) => {
        playTone(ctx, dest, { type: 'sine', f0: 740, f1: 1245, start: now, dur: 0.082, gain: 0.28 });
        playTone(ctx, dest, { type: 'triangle', f0: 1480, f1: 2490, start: now, dur: 0.062, gain: 0.13 });
      });
    },

    // 9. Toggle Switch OFF (Clean tactile mechanical step-down)
    toggleOff(forcePlay = false) {
      withAudioOutput(forcePlay, (ctx, dest, now) => {
        playTone(ctx, dest, { type: 'triangle', f0: 920, f1: 460, start: now, dur: 0.082, gain: 0.28 });
        playTone(ctx, dest, { type: 'sine', f0: 460, f1: 320, start: now, dur: 0.082, gain: 0.19 });
      });
    },

    // 10. Theme Switch (Resonant harmonic fifth bell E5 + B5)
    themeSwitch() {
      withAudioOutput(false, (ctx, dest, now) => {
        playTone(ctx, dest, { type: 'sine', f0: 659.25, start: now, dur: 0.240, gain: 0.19 });
        playTone(ctx, dest, { type: 'sine', f0: 987.77, start: now, dur: 0.240, gain: 0.17 });
      });
    },

    // 11. Profile Color Palette Swatch Click (Pentatonic marimba pop)
    colorSelect(index = 0) {
      withAudioOutput(false, (ctx, dest, now) => {
        const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1567.98];
        const freq = scale[Math.abs(index) % scale.length];
        playTone(ctx, dest, { type: 'sine', f0: freq * 0.9, f1: freq, start: now, dur: 0.105, gain: 0.25 });
        playTone(ctx, dest, { type: 'sine', f0: freq * 1.8, f1: freq * 2, start: now, dur: 0.075, gain: 0.11 });
      });
    },

    // 12. Modal Open (Warm neomorphic triad swell C5 + G5 + C6)
    modalOpen() {
      withAudioOutput(false, (ctx, dest, now) => {
        playTone(ctx, dest, { type: 'sine', f0: 523.25, start: now, dur: 0.170, gain: 0.18, attack: 0.010 });
        playTone(ctx, dest, { type: 'sine', f0: 783.99, start: now, dur: 0.170, gain: 0.16, attack: 0.010 });
        playTone(ctx, dest, { type: 'sine', f0: 1046.5, start: now + 0.02, dur: 0.150, gain: 0.11, attack: 0.010 });
      });
    },

    // 13. Modal Close (Audible mid-band damped ceramic settle)
    modalClose() {
      withAudioOutput(false, (ctx, dest, now) => {
        playTone(ctx, dest, { type: 'triangle', f0: 540, f1: 310, start: now, dur: 0.095, gain: 0.30 });
        playTone(ctx, dest, { type: 'sine', f0: 810, f1: 440, start: now, dur: 0.075, gain: 0.17 });
      });
    },

    // 14. File Attachment Staged (Bright magnetic paperclip latch)
    attach() {
      withAudioOutput(false, (ctx, dest, now) => {
        playTone(ctx, dest, { type: 'triangle', f0: 880, f1: 1320, start: now, dur: 0.090, gain: 0.29 });
        playTone(ctx, dest, { type: 'sine', f0: 1760, f1: 1760, start: now + 0.02, dur: 0.068, gain: 0.16 });
      });
    },

    // 15. File Attachment / Reply Canceled (Clear unlatch sweep)
    detach() {
      withAudioOutput(false, (ctx, dest, now) => {
        playTone(ctx, dest, { type: 'triangle', f0: 880, f1: 440, start: now, dur: 0.088, gain: 0.30 });
        playTone(ctx, dest, { type: 'sine', f0: 1320, f1: 660, start: now, dur: 0.064, gain: 0.15 });
      });
    },

    // 16. Chat Photo Expanded in Lightbox (Optical zoom shimmer)
    imageExpand() {
      withAudioOutput(false, (ctx, dest, now) => {
        playTone(ctx, dest, { type: 'sine', f0: 440, f1: 880, start: now, dur: 0.115, gain: 0.25 });
        playTone(ctx, dest, { type: 'sine', f0: 880, f1: 1320, start: now, dur: 0.105, gain: 0.13 });
      });
    },

    // 17. Scroll to Bottom Clicked (Crisp downward air glide)
    scroll() {
      withAudioOutput(false, (ctx, dest, now) => {
        playTone(ctx, dest, { type: 'triangle', f0: 660, f1: 392, start: now, dur: 0.115, gain: 0.29 });
        playTone(ctx, dest, { type: 'sine', f0: 990, f1: 523.25, start: now, dur: 0.095, gain: 0.16 });
      });
    },

    // 18. Toast Alert (Informational or Error)
    toast(type = 'info') {
      withAudioOutput(false, (ctx, dest, now) => {
        if (type === 'error') {
          // Clear dual alert chime filtered cleanly in the speaker mid-band
          [
            { f0: 440, f1: 349.23, offset: 0, dur: 0.090 },
            { f0: 370, f1: 293.66, offset: 0.10, dur: 0.110 }
          ].forEach((step) => {
            playTone(ctx, dest, {
              type: 'sawtooth',
              f0: step.f0,
              f1: step.f1,
              start: now + step.offset,
              dur: step.dur,
              gain: 0.28,
              lowpassHz: 1900
            });
            playTone(ctx, dest, {
              type: 'triangle',
              f0: step.f0,
              f1: step.f1,
              start: now + step.offset,
              dur: step.dur,
              gain: 0.15
            });
          });
        } else {
          // Crisp glassy bell notification (A5 + E6 harmonic)
          playTone(ctx, dest, { type: 'sine', f0: 880, start: now, dur: 0.145, gain: 0.24 });
          playTone(ctx, dest, { type: 'sine', f0: 1318.51, start: now, dur: 0.125, gain: 0.12 });
        }
      });
    },

    // 19. Slowmode Cooldown / Rate Limit Error
    errorAlert() {
      this.toast('error');
    },

    /*
     * 20. Message Card Mood Soundscapes (Exact 3.0s Envelope, dB-Matched Across Moods & UI FX)
     * Synthesizes bespoke 3-second audio tracks per mood (audible breeze + resonant
     * mid-band thunder & raindrop chimes for Calm Note, stage sweep shimmer for
     * Spotlight, celebratory fanfare + sparkles for Greeting).
     */
    moodEffect(mood) {
      if (!mood || mood === 'default') return;
      withAudioOutput(false, (ctx, dest, now) => {
        const masterGain = ctx.createGain();
        const peakGain = mood === 'greeting' ? 0.36 : (mood === 'spotlight' ? 0.32 : 0.28);
        masterGain.gain.setValueAtTime(0.0001, now);
        masterGain.gain.linearRampToValueAtTime(peakGain, now + 0.14);
        masterGain.gain.setValueAtTime(peakGain * 0.92, now + 2.15);
        masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.0);
        masterGain.connect(dest);

        if (mood === 'calm') {
          // 3.0s normalized wind gusts & rain breeze + audible warm thunder + misty chimes
          const bufferSize = Math.floor(ctx.sampleRate * 3.0);
          const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
          const output = noiseBuffer.getChannelData(0);
          let b0 = 0;
          for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            b0 = 0.94 * b0 + white * 0.06;
            output[i] = b0 * 4.5;
          }

          const noise = ctx.createBufferSource();
          noise.buffer = noiseBuffer;

          const windFilter = ctx.createBiquadFilter();
          windFilter.type = 'bandpass';
          windFilter.Q.setValueAtTime(1.35, now);
          windFilter.frequency.setValueAtTime(420, now);
          windFilter.frequency.linearRampToValueAtTime(980, now + 1.1);
          windFilter.frequency.linearRampToValueAtTime(520, now + 2.8);

          const windGain = ctx.createGain();
          windGain.gain.setValueAtTime(0.62, now);
          noise.connect(windFilter);
          windFilter.connect(windGain);
          windGain.connect(masterGain);

          const airFilter = ctx.createBiquadFilter();
          airFilter.type = 'lowpass';
          airFilter.frequency.setValueAtTime(1400, now);
          const airGain = ctx.createGain();
          airGain.gain.setValueAtTime(0.24, now);
          noise.connect(airFilter);
          airFilter.connect(airGain);
          airGain.connect(masterGain);

          noise.start(now);
          noise.stop(now + 3.0);

          // Audible mid-band warm thunder rumble (185Hz -> 95Hz) so small speakers carry it clearly
          const thunderOsc = ctx.createOscillator();
          const thunderLp = ctx.createBiquadFilter();
          const thunderGain = ctx.createGain();
          thunderOsc.type = 'triangle';
          thunderOsc.frequency.setValueAtTime(185, now + 0.35);
          thunderOsc.frequency.exponentialRampToValueAtTime(95, now + 2.75);
          thunderLp.type = 'lowpass';
          thunderLp.frequency.setValueAtTime(520, now);
          thunderGain.gain.setValueAtTime(0.0001, now + 0.3);
          thunderGain.gain.linearRampToValueAtTime(0.30, now + 0.65);
          thunderGain.gain.exponentialRampToValueAtTime(0.01, now + 2.9);
          thunderOsc.connect(thunderLp);
          thunderLp.connect(thunderGain);
          thunderGain.connect(masterGain);
          thunderOsc.start(now + 0.3);
          thunderOsc.stop(now + 2.95);

          // Three delicate misty raindrop chimes woven gently across the 3s breeze
          [587.33, 783.99, 659.25].forEach((freq, idx) => {
            playTone(ctx, dest, {
              type: 'sine',
              f0: freq,
              start: now + 0.25 + idx * 0.72,
              dur: 0.85,
              gain: 0.11,
              endGain: 0.001,
              attack: 0.015
            });
          });
        } else if (mood === 'spotlight') {
          // 3.0s stage spotlight warm chord + LED sweep chimes
          [293.66, 440, 659.25].forEach((freq) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now);
            g.gain.setValueAtTime(0.16, now);
            osc.connect(g);
            g.connect(masterGain);
            osc.start(now);
            osc.stop(now + 3.0);
          });

          [739.99, 880, 1174.66, 880].forEach((freq, idx) => {
            const start = now + idx * 0.42;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, start);
            g.gain.setValueAtTime(0.24, start);
            g.gain.exponentialRampToValueAtTime(0.001, Math.min(now + 2.95, start + 0.80));
            osc.connect(g);
            g.connect(masterGain);
            osc.start(start);
            osc.stop(Math.min(now + 3.0, start + 0.82));
          });
        } else if (mood === 'greeting') {
          // 3.0s celebratory greeting fanfare + confetti sparkles
          [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
            const start = now + idx * 0.11;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, start);
            g.gain.setValueAtTime(0.26, start);
            g.gain.exponentialRampToValueAtTime(0.035, Math.min(now + 2.95, start + 2.1));
            osc.connect(g);
            g.connect(masterGain);
            osc.start(start);
            osc.stop(Math.min(now + 3.0, start + 2.15));
          });

          [1318.51, 1567.98, 1760, 2093, 1567.98, 1975.53].forEach((freq, idx) => {
            const start = now + 0.42 + idx * 0.34;
            if (start >= now + 2.8) return;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, start);
            g.gain.setValueAtTime(0.18, start);
            g.gain.exponentialRampToValueAtTime(0.001, Math.min(now + 2.98, start + 0.45));
            osc.connect(g);
            g.connect(masterGain);
            osc.start(start);
            osc.stop(Math.min(now + 3.0, start + 0.50));
          });
        }
      });
    }
  };

  window.WorldChatSoundFX = SoundFX;

  function playPopSound() {
    SoundFX.receiveMessage();
  }

  // --- Palettes & Generators (Trust & Calm Color Psychology) ---
  const COLOR_PALETTE = [
    '#38bdf8', // Aurora Cerulean
    '#2563eb', // Trust Sapphire
    '#0d9488', // Balanced Sage Teal
    '#2dd4bf', // Serene Seafoam
    '#6366f1', // Calm Indigo
    '#0284c7', // Clear Sky Blue
    '#10b981', // Tranquil Emerald
    '#8b5cf6', // Twilight Lavender
    '#64748b'  // Structured Slate
  ];

  const WIDGET_SWATCHES = {
    accent: ['#38bdf8', '#2563eb', '#0d9488', '#6366f1', '#14b8a6', '#0284c7'],
    incomingDark: ['#253042', '#1f2937', '#263340', '#2b3245', '#1d2d35'],
    incomingLight: ['#f4f7fb', '#edf2f7', '#eef6f5', '#f1f0fb', '#f8fafc'],
    outgoingDark: ['#1e3b5a', '#164e63', '#1e3a8a', '#134e4a', '#2e2a5e'],
    outgoingLight: ['#dbe8f8', '#d5f0ec', '#e0e7ff', '#d1fae5', '#e0f2fe'],
    surfaceDark: ['#212b3c', '#1c2536', '#1e2f38', '#23283d', '#1f2937'],
    surfaceLight: ['#eef3fa', '#e6eef8', '#eaf4f4', '#edeff8', '#f1f5f9'],
    backdropDark: ['#1a2230', '#18202c', '#17252a', '#1e1f30', '#1c2329'],
    backdropLight: ['#e7edf5', '#e3ecf5', '#e3f0ee', '#eae8f4', '#edf2f7']
  };

  const EMPTY_WIDGET_COLORS = { accent: '', incoming: '', outgoing: '', surface: '', backdrop: '' };

  function normalizeWidgetSet(raw) {
    if (!raw || typeof raw !== 'object') return { ...EMPTY_WIDGET_COLORS };
    return {
      accent: raw.accent || '',
      incoming: raw.incoming || '',
      outgoing: raw.outgoing || '',
      surface: raw.surface || '',
      backdrop: raw.backdrop || ''
    };
  }

  function cloneWidgetMap(map) {
    return {
      'neomorphism-dark': normalizeWidgetSet(map && map['neomorphism-dark']),
      'neomorphism-light': normalizeWidgetSet(map && map['neomorphism-light'])
    };
  }

  function getThemeKey(theme) {
    return (theme === 'neomorphism-light' || theme === 'neomorphism' || theme === 'light')
      ? 'neomorphism-light'
      : 'neomorphism-dark';
  }

  function loadSavedWidgetColors(initialTheme = 'neomorphism-dark') {
    const emptyMap = {
      'neomorphism-dark': { ...EMPTY_WIDGET_COLORS },
      'neomorphism-light': { ...EMPTY_WIDGET_COLORS }
    };
    try {
      const raw = safeStorageGet('wc_widget_colors');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (parsed['neomorphism-dark'] || parsed['neomorphism-light']) {
            return cloneWidgetMap(parsed);
          }
          // Migrate legacy flat config exclusively to the initial theme so the opposite stays default
          const key = getThemeKey(initialTheme);
          emptyMap[key] = normalizeWidgetSet(parsed);
          return emptyMap;
        }
      }
    } catch (_) {}
    return emptyMap;
  }

  const ADJECTIVES = ['Cosmic', 'Starlight', 'Astro', 'Nova', 'Nebula', 'Eclipse', 'Quantum', 'Solar', 'Zenith', 'Celestial', 'Lunar', 'Astral'];
  const NOUNS = ['Pulsar', 'Voyager', 'Comet', 'Falcon', 'Orion', 'Nomad', 'Spark', 'Phoenix', 'Star', 'Specter', 'Drifter', 'Echo'];

  const DISTINGUISHED_USER_ICONS = ['🌟', '🚀', '🌙', '☀️', '🪐', '🔥', '⚡', '🧭', '🦋', '🦊', '🐬', '💎'];
  const CLIENT_APP_VERSION = '1.9.13';

  function formatUpdateLabel(version) {
    const clean = String(version || '').trim().replace(/^v/i, '');
    return /^\d+\.\d+\.\d+$/.test(clean) ? `Update ${clean}` : `Update ${CLIENT_APP_VERSION}`;
  }

  const DEFAULT_RELEASE_HISTORY = [
    {
      version: '1.9.13',
      label: formatUpdateLabel('1.9.13'),
      updateNumber: 22,
      commit: 'latest',
      title: 'Geometric Isometric Grid, Perceptual OKLCH Contrast & Constellation Canvas',
      highlights: [
        'Rebuilt the celestial starfield on a deterministic staggered hexagonal/triangular lattice with subtle 60°/120° constellation edges, harmonic wave twinkling, isometric meteor lanes, and full OKLCH/sRGB canvas color parity',
        'Recalibrated Midnight Obsidian Dark and Crisp Alabaster Light OKLCH tokens with wider luminance separation, a subtle 60°/120° isometric backdrop grid, and stronger Color Widget figure-ground stepping',
        'Unified 44px header pills, framed the Hero Stage with a 3-column grid and orbital globe rings, and elevated the unified composer dock and Send CTA'
      ]
    },
    {
      version: '1.9.12',
      label: formatUpdateLabel('1.9.12'),
      updateNumber: 21,
      commit: 'latest',
      title: 'Cache-Busted Asset Delivery, Render PR Previews & OKLCH Fallbacks',
      highlights: [
        'Added ?v=1.9.12 asset cache-busting, Cache-Control: no-cache HTML/CSS/JS revalidation, and _v version-queried update reloads so returning visitors always receive the latest build',
        'Enabled automatic Render Pull Request previews in render.yaml so feature branches test cleanly in isolation without affecting main',
        'Added @supports not (color: oklch(...)) CSS theme fallbacks and JS oklchToSrgb255 rgb/rgba conversion for older browsers and WebViews'
      ]
    },
    {
      version: '1.9.11',
      label: formatUpdateLabel('1.9.11'),
      updateNumber: 20,
      commit: 'latest',
      title: 'Perceptual OKLCH Color System & Contrast Engine',
      highlights: [
        'Migrated Midnight Dark, Serene Light, Message Card Moods, and Streak hierarchies on feat/oklch-colors to perceptually uniform OKLCH color tokens',
        'Added a pure sRGB <-> OKLCH color & luminance engine for Color Widgets, neomorphic bubble domes, contrast text, and hue-locked 15m+ name flames while preserving hex picker and Socket.IO compatibility'
      ]
    },
    {
      version: '1.9.10',
      label: formatUpdateLabel('1.9.10'),
      updateNumber: 19,
      commit: 'latest',
      title: 'Serene Light Concave Profile Pill Dent & Hover Preservation',
      highlights: [
        'Matched Serene Light clicked/active #profile-btn and .glass-pill concave neomorphic dent styling with Midnight Dark theme',
        'Preserved active concave dent when hovering over an open profile pill across themes and customized Color Widgets'
      ]
    },
    {
      version: '1.9.9',
      label: formatUpdateLabel('1.9.9'),
      updateNumber: 18,
      commit: 'latest',
      title: 'Compact 10% Flame Streak Proportions',
      highlights: [
        'Reduced Streak Style: Flame sizes uniformly by 10% across all tiers (1m to 15m+) for cleaner framing behind circular avatars',
        'Preserved identical avatar-to-flame ratios across chat bubbles, the top-right header pill, profile dropdown, and Profile Settings previews'
      ]
    },
    {
      version: '1.9.8',
      label: formatUpdateLabel('1.9.8'),
      updateNumber: 17,
      commit: 'latest',
      title: 'Unified Chat-Bubble Streak Ratios & Seamless Behind-Circle Anchoring',
      highlights: [
        'Standardized avatar-to-streak proportions across chat bubbles, the top-right header pill, profile dropdown, and Profile Settings previews on both desktop and mobile',
        'Anchored Orbit Rays with an avatar-hugging perimeter rim and deeper ray roots so crowns stay cleanly seated behind the circle at every tier from 1m to 15m+',
        'Widened and centered the Flame cradle contour behind circular photos and monogram avatars so lower edges never detach or peek through unevenly'
      ]
    },
    {
      version: '1.9.7',
      label: formatUpdateLabel('1.9.7'),
      updateNumber: 16,
      commit: 'latest',
      title: 'WYSIWYG Composer Formatting, Toggle-to-Undo & Polish Removal',
      highlights: [
        'Upgraded the message composer to a live WYSIWYG rich-text field so Bold, Italic, Highlight, and Code display with true visual styling as you type—with zero raw asterisks, ==, or backtick tokens',
        'Added second-click toggle-to-undo across all four formatting buttons (including caret enter/exit and single-layer unwrapping on combined styles) with active toolbar highlights',
        'Improved rich-text bubble rendering for combined highlight + bold/italic formatting and removed the legacy Polish button from the beautifier popover'
      ]
    },
    {
      version: '1.9.6',
      label: formatUpdateLabel('1.9.6'),
      updateNumber: 15,
      commit: 'latest',
      title: 'Loudness-Matched SoundFX & Half-Volume Audibility',
      highlights: [
        'Redesigned quiet UI and sub-bass SoundFX (click, swipe start, menu transitions, toggles, modal settle, attach/detach, scroll, error toast, and Calm mood thunder/breeze) into crisp speaker-friendly harmonics that match the dB level of core chat sounds',
        'Routed all 20 SoundFX synthesizers through a unified master gain bus and gentle anti-clipping compressor with reliable gesture unlock so every effect stays clear and audible even at 50% volume',
        'Synced Enter-to-send success chimes with swipe-to-send and prevented silent attachment-cancel clicks during plain text sends'
      ]
    },
    {
      version: '1.9.5',
      label: formatUpdateLabel('1.9.5'),
      updateNumber: 14,
      commit: 'latest',
      title: 'Unified Grouped Bubble & Author Left-Edge Alignment',
      highlights: [
        'Moved behind-avatar streak gutter clearance onto the message list container so the first bubble, consecutive follow-up bubbles, and author names align along one exact vertical column across Orbit Rays and Flame styles on both desktop and mobile',
        'Synced author header left padding flush with the bubble left rail cleanly across standard and Message Card Mood messages'
      ]
    },
    {
      version: '1.9.4',
      label: formatUpdateLabel('1.9.4'),
      updateNumber: 13,
      commit: 'dd807aa',
      title: 'High-Contrast Message Card Moods Across All Themes & Custom Widgets',
      highlights: [
        'Added independent luminance & surface-tone adaptation for incoming, outgoing, and backdrop Color Widgets so message text and quote cards never show mismatched glow halos',
        'Upgraded Calm, Spotlight, and Greeting mood cards with atmospheric stage scrims, crisp unblurred Spotlight cones & LED pods, sharp Calm lightning/wind/leaves contrast, and unfaded Greeting confetti & sun rays across Light, Dark, and all customized Color Widgets'
      ]
    },
    {
      version: '1.9.3',
      label: formatUpdateLabel('1.9.3'),
      updateNumber: 12,
      commit: 'df785c5',
      title: 'Balanced Orbit Rays (-25%) & Early Flame (+5%) Proportions',
      highlights: [
        'Reduced all Streak Style: Orbit Rays phases by 25% so crowns frame circular avatars crisply without feeling oversized or overly wide',
        'Increased the first, second, and third early stages of Streak Style: Flame by 5% for clearer visibility while keeping progressive growth smooth'
      ]
    },
    {
      version: '1.9.2',
      label: formatUpdateLabel('1.9.2'),
      updateNumber: 11,
      commit: 'c38dfc2',
      title: 'Expanded Orbit Rays & Restored Behind-Avatar Flame Style',
      highlights: [
        'Fixed Orbit Rays streak visibility by expanding its size and span by 40% around circular profile pictures',
        'Removed flames beside usernames and renamed "Beside Name" to "Flame", restoring the volumetric 3D neomorphic fire behind avatars scaled down 10% for balanced framing',
        'Aligned all Orbit Rays, Flame, counter, and ignited name styles cleanly across both Light and Dark themes'
      ]
    },
    {
      version: '1.9.1',
      label: formatUpdateLabel('1.9.1'),
      updateNumber: 10,
      commit: 'df908ad',
      title: 'Fix Missing Chat Bubbles on Send',
      highlights: [
        'Fixed a client rendering error where missing HTML attribute escaping blocked newly sent messages and chat history bubbles from appearing in the live feed'
      ]
    },
    {
      version: '1.9.0',
      label: formatUpdateLabel('1.9.0'),
      updateNumber: 9,
      commit: '5acd38c',
      title: 'Solar Crown Returns: Switchable Streak Forms',
      highlights: [
        'The original orbiting solar crown around profile circles returns by default, sculpted cleanly for both Light and Dark skies',
        'Shift between the classic solar crown and sculpted embers beside your name anytime through Settings → Streak Style',
        'Whichever flame path you walk, reaching the pinnacle ignites the very name you wear in your chosen hue'
      ]
    },
    {
      version: '1.8.0',
      label: formatUpdateLabel('1.8.0'),
      updateNumber: 8,
      commit: 'da9fbaa',
      title: 'Embers Beside the Name: Rekindled Hierarchy of Flames',
      highlights: [
        'A hidden Streak returns—this time kindling sculpted embers right beside your user name across the room while keeping profile circles pristine',
        'Ascend the secret hierarchy of flames as your presence deepens, each tier flaring larger with tactile Light and Dark depth',
        'Reach the pinnacle and the ember ignites the very name you wear in your chosen hue'
      ]
    },
    {
      version: '1.7.4',
      label: formatUpdateLabel('1.7.4'),
      updateNumber: 7,
      commit: '12c6b2c',
      title: 'Theme Depth Parity, Strict Safe Mode & Streamlined UI',
      highlights: [
        'Matched Light-theme Profile Settings dropdown depth and hover elevation cleanly with Dark mode',
        'Tightened Safe Mode so blurred photos remain hidden on hover and reveal only when Click to View is clicked, styled with your Color Widget accent',
        'Streamlined profile and chat surfaces by removing experimental Discord iframe embeds and decorative overlays'
      ]
    },
    {
      version: '1.6.0',
      label: formatUpdateLabel('1.6.0'),
      updateNumber: 6,
      commit: '4d9ea09',
      title: 'Idle Pop Notifications & Popup History Split',
      highlights: [
        'Added PC and mobile idle pop notifications (floating jump-to-chat card, tab badge, and browser alerts) whenever someone chats while you are idle or away',
        'Update popups now showcase only Latest Highlights while Settings -> App Updates holds the complete traced History of Changes'
      ]
    },
    {
      version: '1.5.0',
      label: formatUpdateLabel('1.5.0'),
      updateNumber: 5,
      commit: 'da52813',
      title: 'Light Mood Readability, Dark Hover Parity & Reaction Users List',
      highlights: [
        'Refined Light-theme Message Card Mood effects with airy pastel tones so message text stays bright and readable',
        'Matched Dark-theme chat bubble hover rim transitions cleanly with Light mode across normal and Mood bubbles',
        'Click any reacted emoji pill beneath a chat bubble to see who reacted with Heart, Haha, Wow, Sad, or Angry'
      ]
    },
    {
      version: '1.4.0',
      label: formatUpdateLabel('1.4.0'),
      updateNumber: 4,
      commit: '73d1de9',
      title: 'Animated Message Card Moods, 3s Soundscapes & Light Theme Visibility',
      highlights: [
        'Upgraded Calm Note (wind, swirling leaves, storm & lightning), Spotlight (LED uplights, waving beams & inner glow), and Greeting (confetti, top-left party hat & proportionate sun rays) into endless behind-text bubble animations',
        'Made all Message Card Mood effects clearly visible across both Serene Light and Midnight Dark themes',
        'Added bespoke 3-second fading audio effects per mood plus a dedicated 5-second Message Card Mood cooldown'
      ]
    },
    {
      version: '1.3.0',
      label: formatUpdateLabel('1.3.0'),
      updateNumber: 3,
      commit: 'be3aaea',
      title: 'App Updates History & Semantic Versioning',
      highlights: [
        'Synchronized App Updates with strict "Update x.y.z" semantic versioning across Settings and live notifications',
        'Added the scrollable History of Changes timeline inside Settings -> App Updates'
      ]
    },
    {
      version: '1.2.0',
      label: formatUpdateLabel('1.2.0'),
      updateNumber: 2,
      commit: '50695b6',
      title: 'Theme Widget Isolation, Owner Delete, Reminders & Resilient Avatars',
      highlights: [
        'Isolated customized Color Widgets per theme (Midnight Dark vs. Serene Light) so neither overrides the other',
        'Added owner-only message deletion with accidental-tap confirmation and clean consecutive group promotion',
        'Added caring upload reminders plus >5 MB auto-resize, flexible image formats, and ephemeral-proof avatars'
      ]
    },
    {
      version: '1.1.2',
      label: formatUpdateLabel('1.1.2'),
      updateNumber: 1,
      commit: 'be99c11',
      title: 'Left Bubble Avatars, Distinguished User Icons & Update Notice Popup',
      highlights: [
        'Moved user profile photos onto the left side of chat bubbles paired with each user\'s distinguished icon',
        'Added selectable distinguished icons in Customize Profile & Widgets and live Update Notice prompts'
      ]
    },
    {
      version: '1.1.1',
      label: formatUpdateLabel('1.1.1'),
      updateNumber: 1,
      commit: '11fcb50',
      title: 'Noto Color Emojis, Globe Favicon, Profile Photos & Bubble Depth',
      highlights: [
        'Enabled Noto Color Emoji across reaction pills and chat drafting plus static globe sphere favicon',
        'Added saved-file custom profile photo cropping, mobile theme-switch speedups, and unclipped 3D convex bubble shadows'
      ]
    },
    {
      version: '1.1.0',
      label: formatUpdateLabel('1.1.0'),
      updateNumber: 1,
      commit: '44f7969',
      title: 'Trust & Calm Rebrand, Color Widgets, Beautifier & Reactions',
      highlights: [
        'Introduced Midnight Harbor Dark & Serene Alabaster Light neomorphic themes and customizable Color Widgets',
        'Launched pre-send message beautifier formatting, mood tags, and animated emoji reactions'
      ]
    },
    {
      version: '1.0.3',
      label: formatUpdateLabel('1.0.3'),
      updateNumber: 0,
      commit: '31be698',
      title: 'Mobile Header Alignment & Single-Row Presence Pill',
      highlights: [
        'Aligned header pills with safe-area padding and kept the live online counter compact on small mobile viewports'
      ]
    },
    {
      version: '1.0.2',
      label: formatUpdateLabel('1.0.2'),
      updateNumber: 0,
      commit: 'd984559',
      title: 'Tactile Dark & Harmonized Neomorphism Refinement',
      highlights: [
        'Unified convex 3D extrusion and concave sunken cavities across cards, composer tracks, and modals'
      ]
    },
    {
      version: '1.0.1',
      label: formatUpdateLabel('1.0.1'),
      updateNumber: 0,
      commit: '4566396',
      title: 'Adaptive SVG Icon System & Celestial Idle Engine',
      highlights: [
        'Introduced recessed neomorphic vector icon pods and 25-second celestial idle optimization for battery savings'
      ]
    },
    {
      version: '1.0.0',
      label: formatUpdateLabel('1.0.0'),
      updateNumber: 0,
      commit: 'de9f1ff',
      title: 'World Chat Initial Launch',
      highlights: [
        'Launched anonymous global live chatroom with swipe-to-send, 350-char limit, EXIF-stripped photo sharing, reply quotes, and Web Audio SoundFX'
      ]
    }
  ];

  const DEFAULT_RELEASE_INFO = {
    version: CLIENT_APP_VERSION,
    label: formatUpdateLabel(CLIENT_APP_VERSION),
    buildId: '',
    title: `World Chat ${formatUpdateLabel(CLIENT_APP_VERSION)} Available`,
    highlights: DEFAULT_RELEASE_HISTORY[0].highlights,
    history: DEFAULT_RELEASE_HISTORY
  };

  function pickDefaultUserIcon(seed) {
    const str = String(seed || 'guest');
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
    }
    return DISTINGUISHED_USER_ICONS[Math.abs(hash) % DISTINGUISHED_USER_ICONS.length];
  }

  function resolveUserIcon(rawIcon, seed) {
    if (typeof rawIcon === 'string' && DISTINGUISHED_USER_ICONS.includes(rawIcon.trim())) {
      return rawIcon.trim();
    }
    return pickDefaultUserIcon(seed);
  }

  function generateRandomIdentity() {
    const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
    const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
    const num = Math.floor(1000 + Math.random() * 9000);
    const color = COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)];
    const token = 'guest_' + Math.random().toString(36).substring(2, 10);
    const userId = 'usr_' + token.substring(0, 8);
    return {
      username: `${adj}${noun}#${num}`,
      color,
      userIcon: pickDefaultUserIcon(userId),
      clientToken: token,
      userId
    };
  }

  /*
   * Identity State, Noto Emoji Registries & Neomorphic Icon Assets
   * Manages persisted guest profile credentials (saved avatar photo URL and
   * distinguished icon), widget color state, structural UI SVG icons, Noto
   * Color Emoji reactions, and the curated Noto Emoji tray for chat drafting.
   */
  // --- Application State ---
  const state = {
    username: safeStorageGet('wc_username') || '',
    color: safeStorageGet('wc_color') || '',
    avatarUrl: safeStorageGet('wc_avatar_url') || '',
    userIcon: safeStorageGet('wc_user_icon') || '',
    clientToken: safeStorageGet('wc_token') || '',
    userId: safeStorageGet('wc_userId') || '',
    soundEnabled: safeStorageGet('wc_sound') !== 'false',
    idleNotifEnabled: safeStorageGet('wc_idle_notif') !== 'false',
    safeMode: safeStorageGet('wc_safemode') === 'true',
    theme: (function() {
      const saved = safeStorageGet('worldchat_theme');
      if (saved === 'neomorphism-light' || saved === 'neomorphism' || saved === 'light') {
        return 'neomorphism-light';
      }
      return 'neomorphism-dark';
    })(),
    widgetColorsByTheme: null,
    streakMinutes: 0,
    streakStyle: (safeStorageGet('worldchat_streak_style') === 'flame' || safeStorageGet('worldchat_streak_style') === 'side-flame') ? 'flame' : 'orbit-rays',
    messageMood: 'default',
    stagedFile: null,
    stagedFileUrl: null,
    stagedAvatarFile: null,
    stagedAvatarPreviewUrl: null,
    replyTo: null,
    isUploading: false,
    isNearBottom: true,
    lastTypingSent: 0
  };
  state.widgetColorsByTheme = loadSavedWidgetColors(state.theme);

  function getActiveWidgetColors(theme = state.theme) {
    const key = getThemeKey(theme);
    return state.widgetColorsByTheme[key] || { ...EMPTY_WIDGET_COLORS };
  }

  // Initialize guest profile if not stored
  if (!state.clientToken || !state.username) {
    const generated = generateRandomIdentity();
    state.username = generated.username;
    state.color = generated.color;
    state.userIcon = generated.userIcon;
    state.clientToken = generated.clientToken;
    state.userId = generated.userId;
    safeStorageSet('wc_username', state.username);
    safeStorageSet('wc_color', state.color);
    safeStorageSet('wc_user_icon', state.userIcon);
    safeStorageSet('wc_token', state.clientToken);
    safeStorageSet('wc_userId', state.userId);
  } else if (!DISTINGUISHED_USER_ICONS.includes(state.userIcon)) {
    state.userIcon = pickDefaultUserIcon(state.userId || state.username);
    safeStorageSet('wc_user_icon', state.userIcon);
  }

  // --- Neomorphic Volumetric Icons Registry ---
  const Icons = {
    eye: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" class="neo-icon"><path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/></svg>`,
    eyeOff: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" class="neo-icon"><path d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.44-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z"/></svg>`,
    volumeOn: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" class="neo-icon"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>`,
    volumeOff: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" class="neo-icon"><path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>`,
    moon: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" class="neo-icon"><path d="M12.3 2a10 10 0 0 0-1.9 19.8 10 10 0 0 0 11.5-11.5 10 10 0 0 1-9.6-8.3z"/></svg>`,
    sun: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" class="neo-icon"><path d="M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58a.996.996 0 0 0-1.41 0 .996.996 0 0 0 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37a.996.996 0 0 0-1.41 0 .996.996 0 0 0 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41l-1.06-1.06zm1.06-10.96a.996.996 0 0 0 0-1.41.996.996 0 0 0-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06zM7.05 18.36a.996.996 0 0 0 0-1.41.996.996 0 0 0-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06z"/></svg>`,
    reply: `<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" class="neo-icon"><path d="M10 9V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11z"/></svg>`,
    camera: `<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" class="neo-icon"><path d="M9 3L7.17 5H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2h-3.17L15 3H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.65 0-3 1.35-3 3s1.35 3 3 3 3-1.35 3-3-1.35-3-3-3z"/></svg>`,
    close: `<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" class="neo-icon"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12 19 6.41z"/></svg>`,
    arrowRight: `<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" class="neo-icon"><path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6-1.41-1.41z"/></svg>`,
    timer: `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" class="neo-icon"><path d="M15 1H9v2h6V1zm-4 13h2V8h-2v6zm8.03-6.61l1.42-1.42c-.43-.51-.9-.99-1.41-1.41l-1.42 1.42C16.07 4.74 14.12 4 12 4c-4.97 0-9 4.03-9 9s4.02 9 9 9 9-4.03 9-9c0-2.12-.74-4.07-1.97-5.61zM12 20c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z"/></svg>`,
    upload: `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" class="neo-icon"><path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM14 13v4h-4v-4H7l5-5 5 5h-3z"/></svg>`,
    alertTriangle: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" class="neo-icon"><path d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/></svg>`,
    info: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" class="neo-icon"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>`,
    react: `<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" class="neo-icon"><path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm3.5-9c.83 0 1.5-.67 1.5-1.5S16.33 8 15.5 8 14 8.67 14 9.5s.67 1.5 1.5 1.5zm-7 0c.83 0 1.5-.67 1.5-1.5S9.33 8 8.5 8 7 8.67 7 9.5 7.67 11 8.5 11zm3.5 6.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5z"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" class="neo-icon"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>`
  };

  /*
   * Animated Noto Color Emoji Reactions & Chat Picker Registry
   * Replaces custom SVG emoji illustrations with cross-platform Noto Color Emoji
   * characters styled via CSS keyframe animations for both reactions and chat drafts.
   */
  // --- Animated Noto Color Emoji Reactions Registry ---
  const REACTION_TYPES = ['heart', 'haha', 'wow', 'sad', 'angry'];
  const REACTION_LABELS = {
    heart: 'Heart',
    haha: 'Haha',
    wow: 'Wow',
    sad: 'Sad',
    angry: 'Angry'
  };
  const ReactionIcons = {
    heart: `<span class="noto-emoji react-heart" aria-hidden="true">❤️</span>`,
    haha: `<span class="noto-emoji react-haha" aria-hidden="true">😂</span>`,
    wow: `<span class="noto-emoji react-wow" aria-hidden="true">😮</span>`,
    sad: `<span class="noto-emoji react-sad" aria-hidden="true">😢</span>`,
    angry: `<span class="noto-emoji react-angry" aria-hidden="true">😡</span>`
  };
  const NOTO_CHAT_EMOJIS = [
    '😊', '😂', '🥹', '😍', '🤩', '😎',
    '🙌', '👏', '🤝', '❤️', '✨', '🌟',
    '🌍', '🚀', '🌙', '☀️', '🔥', '🎉'
  ];

  // --- DOM Elements ---
  const onlineCountEl = document.getElementById('online-count');
  const headerAvatarStreakEl = document.getElementById('header-avatar-streak');
  const userAvatarEl = document.getElementById('user-avatar');
  const userDisplayNameEl = document.getElementById('user-display-name');
  const profileDropdownWrapper = document.getElementById('profile-dropdown-wrapper');
  const profileDropdownMenu = document.getElementById('profile-dropdown-menu');
  const dropdownAvatarStreakEl = document.getElementById('dropdown-avatar-streak');
  const dropdownUserAvatar = document.getElementById('dropdown-user-avatar');
  const dropdownUserName = document.getElementById('dropdown-user-name');
  const dropdownStreakPill = document.getElementById('dropdown-streak-pill');
  const dropdownStreakCount = document.getElementById('dropdown-streak-count');
  const toggleStreakStyleBtn = document.getElementById('toggle-streak-style-btn');
  const streakStyleBadge = document.getElementById('streak-style-badge');
  const editProfileBtn = document.getElementById('edit-profile-btn');
  const openWidgetsBtn = document.getElementById('open-widgets-btn');
  const toggleSoundBtn = document.getElementById('toggle-sound-btn');
  const toggleIdleNotifBtn = document.getElementById('toggle-idle-notif-btn');
  const idleNotifBadge = document.getElementById('idle-notif-badge');
  const toggleBlurBtn = document.getElementById('toggle-blur-btn');
  const safeModeIcon = document.getElementById('safe-mode-icon');
  const safeModeBadge = document.getElementById('safe-mode-badge');
  const soundBadge = document.getElementById('sound-badge');
  const soundIcon = document.getElementById('sound-icon');
  const themeBtn = document.getElementById('theme-btn');
  const themeIconEl = document.getElementById('theme-icon');
  const themeBadge = document.getElementById('theme-badge');
  const profileBtn = document.getElementById('profile-btn');

  const chatViewport = document.getElementById('chat-viewport');
  const messagesList = document.getElementById('messages-list');
  const typingIndicator = document.getElementById('typing-indicator');
  const typingText = document.getElementById('typing-text');
  const scrollBottomBtn = document.getElementById('scroll-bottom-btn');

  const attachmentBar = document.getElementById('attachment-preview-bar');
  const previewImage = document.getElementById('preview-image');
  const previewFilename = document.getElementById('preview-filename');
  const previewFilesize = document.getElementById('preview-filesize');
  const cancelAttachmentBtn = document.getElementById('cancel-attachment-btn');

  const replyPreviewBar = document.getElementById('reply-preview-bar');
  const replyBarAccent = document.getElementById('reply-bar-accent');
  const replyBarTarget = document.getElementById('reply-bar-target');
  const replyBarSnippet = document.getElementById('reply-bar-snippet');
  const cancelReplyBtn = document.getElementById('cancel-reply-btn');

  const chatForm = document.getElementById('chat-form');
  const chatInputBubble = document.getElementById('chat-input-bubble');
  const messageInput = document.getElementById('message-input');
  const charCounter = document.getElementById('char-counter');
  const beautifyWrapper = document.getElementById('beautify-wrapper');
  const beautifyBtn = document.getElementById('beautify-btn');
  const beautifyMoodDot = document.getElementById('beautify-mood-dot');
  const beautifyMoodCooldown = document.getElementById('beautify-mood-cooldown');
  const beautifyPopover = document.getElementById('beautify-popover');
  const beautifyEmojiRow = document.getElementById('beautify-emoji-row');
  const beautifyMoodRow = document.getElementById('beautify-mood-row');
  const attachBtn = document.getElementById('attach-btn');
  const plusBtn = document.getElementById('plus-btn');
  const actionsPopup = document.getElementById('actions-popup');
  const fileInput = document.getElementById('file-input');
  const sendBtn = document.getElementById('send-btn');

  const swipeNoticeModal = document.getElementById('swipe-notice-modal');
  const closeSwipeNoticeBtn = document.getElementById('close-swipe-notice');
  const confirmSwipeNoticeBtn = document.getElementById('confirm-swipe-notice-btn');
  const dismissSwipeNoticeCb = document.getElementById('dismiss-swipe-notice-cb');

  const profileModal = document.getElementById('profile-modal');
  const closeProfileModalBtn = document.getElementById('close-profile-modal');
  const tabIdentityBtn = document.getElementById('tab-identity-btn');
  const tabWidgetsBtn = document.getElementById('tab-widgets-btn');
  const tabIdentityPanel = document.getElementById('tab-identity-panel');
  const tabWidgetsPanel = document.getElementById('tab-widgets-panel');
  const modalPhotoPreview = document.getElementById('modal-photo-preview');
  const modalPhotoPreviewStreakEl = document.getElementById('modal-photo-preview-streak');
  const profilePhotoInput = document.getElementById('profile-photo-input');
  const chooseProfilePhotoBtn = document.getElementById('choose-profile-photo-btn');
  const removeProfilePhotoBtn = document.getElementById('remove-profile-photo-btn');
  const customNameInput = document.getElementById('custom-name-input');
  const colorPaletteEl = document.getElementById('color-palette');
  const iconPaletteEl = document.getElementById('icon-palette');
  const saveProfileBtn = document.getElementById('save-profile-btn');
  const modalPreviewAvatar = document.getElementById('modal-preview-avatar');
  const modalPreviewName = document.getElementById('modal-preview-name');

  const checkUpdateBtn = document.getElementById('check-update-btn');
  const dropdownVersionBadge = document.getElementById('dropdown-version-badge');
  const updateNoticeModal = document.getElementById('update-notice-modal');
  const closeUpdateNoticeBtn = document.getElementById('close-update-notice');
  const laterUpdateBtn = document.getElementById('later-update-btn');
  const confirmUpdateBtn = document.getElementById('confirm-update-btn');
  const updateVersionBadge = document.getElementById('update-version-badge');
  const updateNoticeSubtitle = document.getElementById('update-notice-subtitle');
  const updateHighlightsList = document.getElementById('update-highlights-list');
  const updateHistorySection = document.getElementById('update-history-section');
  const updatePopupHistoryHint = document.getElementById('update-popup-history-hint');
  const updateHistoryList = document.getElementById('update-history-list');

  const idleNotifContainer = document.getElementById('idle-notif-container');
  const idleNotifCard = document.getElementById('idle-notif-card');
  const idleNotifAvatar = document.getElementById('idle-notif-avatar');
  const idleNotifAuthor = document.getElementById('idle-notif-author');
  const idleNotifText = document.getElementById('idle-notif-text');
  const idleNotifJumpBtn = document.getElementById('idle-notif-jump-btn');
  const idleNotifCloseBtn = document.getElementById('idle-notif-close-btn');

  const widgetAccentPicker = document.getElementById('widget-accent-picker');
  const widgetIncomingPicker = document.getElementById('widget-incoming-picker');
  const widgetOutgoingPicker = document.getElementById('widget-outgoing-picker');
  const widgetSurfacePicker = document.getElementById('widget-surface-picker');
  const widgetBackdropPicker = document.getElementById('widget-backdrop-picker');
  const widgetAccentSwatches = document.getElementById('widget-accent-swatches');
  const widgetIncomingSwatches = document.getElementById('widget-incoming-swatches');
  const widgetOutgoingSwatches = document.getElementById('widget-outgoing-swatches');
  const widgetSurfaceSwatches = document.getElementById('widget-surface-swatches');
  const widgetBackdropSwatches = document.getElementById('widget-backdrop-swatches');
  const previewIncomingBubble = document.getElementById('preview-incoming-bubble');
  const previewOutgoingBubble = document.getElementById('preview-outgoing-bubble');
  const resetWidgetsBtn = document.getElementById('reset-widgets-btn');

  const lightboxModal = document.getElementById('lightbox-modal');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxDownload = document.getElementById('lightbox-download');
  const closeLightboxBtn = document.getElementById('close-lightbox');

  const toastContainer = document.getElementById('toast-container');

  const widgetTargetDarkBtn = document.getElementById('widget-target-dark-btn');
  const widgetTargetLightBtn = document.getElementById('widget-target-light-btn');
  const widgetTargetThemeNote = document.getElementById('widget-target-theme-note');

  const deleteConfirmModal = document.getElementById('delete-confirm-modal');
  const closeDeleteModalBtn = document.getElementById('close-delete-modal');
  const cancelDeleteBtn = document.getElementById('cancel-delete-btn');
  const confirmDeleteBtn = document.getElementById('confirm-delete-btn');
  const deleteConfirmPreview = document.getElementById('delete-confirm-preview');

  const photoReminderModal = document.getElementById('photo-reminder-modal');
  const closePhotoReminderBtn = document.getElementById('close-photo-reminder');
  const closeReminderOkBtn = document.getElementById('close-reminder-ok-btn');
  const photoReminderHeading = document.getElementById('photo-reminder-heading');
  const photoReminderMessage = document.getElementById('photo-reminder-message');
  const photoReminderTip = document.getElementById('photo-reminder-tip');

  const reactionUsersModal = document.getElementById('reaction-users-modal');
  const closeReactionUsersBtn = document.getElementById('close-reaction-users');
  const closeReactionUsersFooterBtn = document.getElementById('close-reaction-users-btn');
  const reactionUsersTotal = document.getElementById('reaction-users-total');
  const reactionFilterTabs = document.getElementById('reaction-filter-tabs');
  const reactionUsersList = document.getElementById('reaction-users-list');
  const toggleActiveReactionBtn = document.getElementById('toggle-active-reaction-btn');

  let modalSelectedColor = state.color;
  let modalSelectedIcon = state.userIcon;
  let modalEditingTheme = getThemeKey(state.theme);
  let modalInitialTheme = getThemeKey(state.theme);
  let modalWidgetColorsByTheme = cloneWidgetMap(state.widgetColorsByTheme);
  let pendingDeleteMessageId = null;

  // --- Toast Notifications ---
  function showToast(message, type = 'info', duration = 3500) {
    SoundFX.toast(type);
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    const iconSvg = type === 'error' ? Icons.alertTriangle : Icons.info;
    toast.innerHTML = `<span class="toast-icon">${iconSvg}</span> <span>${message}</span>`;
    toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-10px)';
      toast.style.transition = 'all 0.25s ease';
      setTimeout(() => toast.remove(), 250);
    }, duration);
  }

  /*
   * Header Avatar Renderer, Bubble Avatar + Distinguished Icon Builder & Image Optimizer
   * Validates flexible image formats, auto-resizes oversize >5MB photos on canvas,
   * renders circular profile photos with distinguished icons and broken-image fallback,
   * and freezes CSS transitions briefly during theme flips to prevent mobile lag.
   */
  const SUPPORTED_IMAGE_EXT = /\.(jpe?g|jfif|png|webp|gif|avif|bmp|tiff?|ico|svg|heic|heif)$/i;

  function isFlexibleImageFile(file) {
    if (!file) return false;
    const typeOk = Boolean(file.type && file.type.toLowerCase().startsWith('image/'));
    const extOk = Boolean(file.name && SUPPORTED_IMAGE_EXT.test(file.name.trim()));
    return typeOk || extOk;
  }

  function sanitizeAvatarUrl(rawUrl, allowBlob = false) {
    if (typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    if (/^\/uploads\/[a-zA-Z0-9_.-]+\.(webp|gif|png|jpg|jpeg)$/.test(trimmed)) return trimmed;
    if (/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]{16,32000}$/.test(trimmed)) return trimmed;
    if (allowBlob && /^blob:https?:\/\//.test(trimmed)) return trimmed;
    return '';
  }

  async function compressImageFileIfNeeded(file, options = {}) {
    if (!file) return file;
    const isProfile = options.target === 'profile';
    const maxBytes = options.maxBytes || (isProfile ? 450 * 1024 : 4.5 * 1024 * 1024);
    const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name || '');

    // Preserve animated GIFs under 5MB untouched so animation stays intact
    if (isGif && file.size <= 5 * 1024 * 1024) {
      return file;
    }

    const isStandardFast = ['image/jpeg', 'image/png', 'image/webp'].includes((file.type || '').toLowerCase());
    if (!isProfile && isStandardFast && file.size <= maxBytes) {
      return file;
    }

    try {
      let source = null;
      let revokeUrl = '';
      if (typeof createImageBitmap === 'function') {
        try {
          source = await createImageBitmap(file);
        } catch (_) {
          source = null;
        }
      }
      if (!source) {
        source = await new Promise((resolve, reject) => {
          const url = URL.createObjectURL(file);
          revokeUrl = url;
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('decode_failed'));
          img.src = url;
        });
      }

      const origW = source.width || source.naturalWidth || 0;
      const origH = source.height || source.naturalHeight || 0;
      if (!origW || !origH) {
        if (revokeUrl) URL.revokeObjectURL(revokeUrl);
        if (source && typeof source.close === 'function') source.close();
        return file;
      }

      const steps = isProfile
        ? [{ maxDim: 512, q: 0.86 }, { maxDim: 384, q: 0.78 }, { maxDim: 256, q: 0.68 }]
        : [{ maxDim: 1920, q: 0.84 }, { maxDim: 1440, q: 0.76 }, { maxDim: 1080, q: 0.66 }, { maxDim: 800, q: 0.56 }];

      let bestBlob = null;
      for (const step of steps) {
        const scale = Math.min(1, step.maxDim / Math.max(origW, origH));
        const targetW = Math.max(1, Math.round(origW * scale));
        const targetH = Math.max(1, Math.round(origH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) break;
        ctx.drawImage(source, 0, 0, targetW, targetH);

        let blob = await new Promise(res => canvas.toBlob(res, 'image/webp', step.q));
        if (!blob || blob.type === 'image/png') {
          blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', step.q));
        }
        if (blob) {
          bestBlob = blob;
          if (blob.size <= maxBytes) break;
        }
      }

      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
      if (source && typeof source.close === 'function') source.close();

      if (bestBlob && (bestBlob.size <= file.size || !isStandardFast || bestBlob.size <= maxBytes)) {
        const ext = bestBlob.type === 'image/jpeg' ? 'jpg' : 'webp';
        const baseName = (file.name || 'photo').replace(/\.[^.]+$/, '');
        return new File([bestBlob], `${baseName}.${ext}`, { type: bestBlob.type, lastModified: Date.now() });
      }
    } catch (_) {
      // Fall back to original file so server Sharp pipeline can convert non-browser formats (e.g. HEIC/TIFF)
    }
    return file;
  }

  // --- UI Update Helpers ---
  function renderAvatarElement(el, avatarUrl, username, color, userIcon = state.userIcon) {
    if (!el) return;
    const hasCustomColor = Boolean(color && normalizeSixHex(color, ''));
    el.style.backgroundColor = '';
    el.style.background = hasCustomColor ? buildAvatarDomeGradient(color) : 'var(--accent-cyan)';
    const icon = resolveUserIcon(userIcon, username);
    const validUrl = sanitizeAvatarUrl(avatarUrl, true);
    if (validUrl) {
      el.innerHTML = '';
      const img = document.createElement('img');
      img.src = validUrl;
      img.alt = username || 'Avatar';
      img.addEventListener('error', () => {
        el.innerHTML = `<span class="noto-emoji avatar-glyph" aria-hidden="true">${icon}</span>`;
      }, { once: true });
      el.appendChild(img);
    } else {
      el.innerHTML = `<span class="noto-emoji avatar-glyph" aria-hidden="true">${icon}</span>`;
    }
  }

  function applyBubbleAvatarVisual(el, avatarUrl, username, color, userIcon) {
    if (!el) return;
    const safeColor = isValidHexColor(color) ? color : '#38bdf8';
    const icon = resolveUserIcon(userIcon, username);
    const validUrl = sanitizeAvatarUrl(avatarUrl, true);
    const preservedStreakRings = Array.from(el.querySelectorAll('.orbit-flame-ring, .streak-flame-ring'));
    el.innerHTML = '';
    preservedStreakRings.forEach((ring) => el.appendChild(ring));
    if (validUrl) {
      el.style.background = 'var(--bg-card)';
      const img = document.createElement('img');
      img.src = validUrl;
      img.className = 'msg-bubble-avatar-img';
      img.alt = username || 'Avatar';
      img.addEventListener('error', () => {
        applyBubbleAvatarVisual(el, '', username, safeColor, icon);
      }, { once: true });
      el.appendChild(img);

      const badge = document.createElement('span');
      badge.className = 'msg-distinguished-badge';
      badge.title = `Distinguished icon (${icon})`;
      badge.textContent = icon;
      el.appendChild(badge);
    } else {
      el.style.background = buildAvatarDomeGradient(safeColor);
      const glyph = document.createElement('span');
      glyph.className = 'msg-bubble-avatar-glyph';
      glyph.setAttribute('aria-hidden', 'true');
      glyph.textContent = icon;
      el.appendChild(glyph);
    }
  }

  /** Escape arbitrary text cleanly before interpolating into HTML text or attribute values. */
  function escapeHtml(raw) {
    return String(raw ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function buildBubbleAvatarHtml(avatarUrl, username, color, userIcon, streakMinutes = 0, userId = '') {
    const safeName = (username || 'Guest').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const safeColor = isValidHexColor(color) ? color : '#38bdf8';
    const icon = resolveUserIcon(userIcon, username);
    const tier = resolveStreakTier(streakMinutes);
    const streakCls = tier >= 1 ? ` streak-orbit-${tier} streak-flame-${tier}` : '';
    const behindRingHtml = tier >= 1
      ? `<div class="orbit-flame-ring" aria-hidden="true"><div class="streak-orbit-anchor-rim"></div>${buildOrbitFlameSvg()}</div><div class="streak-flame-ring" aria-hidden="true">${buildStreakFlameSvg()}</div>`
      : '';
    const userAttr = userId ? ` data-avatar-user-id="${escapeHtml(userId)}"` : '';
    if (avatarUrl) {
      return `
        <div class="msg-bubble-avatar${streakCls}"${userAttr} title="${safeName} ${icon}" style="background: var(--bg-card);">
          ${behindRingHtml}
          <img src="${avatarUrl}" class="msg-bubble-avatar-img" alt="${safeName}" loading="lazy">
          <span class="msg-distinguished-badge" title="Distinguished icon">${icon}</span>
        </div>
      `;
    }
    return `
      <div class="msg-bubble-avatar${streakCls}"${userAttr} title="${safeName} ${icon}" style="background: ${buildAvatarDomeGradient(safeColor)};">
        ${behindRingHtml}
        <span class="msg-bubble-avatar-glyph" aria-hidden="true">${icon}</span>
      </div>
    `;
  }

  const STREAK_TIER_THRESHOLDS = [1, 3, 5, 7, 9, 11, 13, 15];
  const STREAK_TIER_CLASSES = STREAK_TIER_THRESHOLDS.map((t) => `streak-flame-${t}`);
  const STREAK_ORBIT_CLASSES = STREAK_TIER_THRESHOLDS.map((t) => `streak-orbit-${t}`);
  const userStreakMap = new Map();
  let streakFlameUidCounter = 0;

  function getStreakStyleKey(rawStyle) {
    return (rawStyle === 'flame' || rawStyle === 'side-flame') ? 'flame' : 'orbit-rays';
  }

  function buildOrbitFlameSvg() {
    const outerTonguePath = 'M50,3 C55,12 59,20 56,29 C52,27 48,27 44,29 C41,20 45,12 50,3 Z';
    const innerCorePath = 'M50,7 C53.5,14 56,21 54,29 L46,29 C44,21 46.5,14 50,7 Z';
    const outerRays = [0, 45, 90, 135, 180, 225, 270, 315]
      .map((deg) => (deg === 0
        ? `<path class="streak-orbit-tongue" d="${outerTonguePath}"/>`
        : `<path class="streak-orbit-tongue" d="${outerTonguePath}" transform="rotate(${deg} 50 50)"/>`))
      .join('');
    const innerRays = [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5]
      .map((deg) => `<path class="streak-orbit-core" d="${innerCorePath}" transform="rotate(${deg} 50 50)"/>`)
      .join('');
    return (
      `<svg class="orbit-flame-svg" viewBox="0 0 100 100" aria-hidden="true">` +
        `<g class="streak-orbit-outer">${outerRays}</g>` +
        `<g class="streak-orbit-inner">${innerRays}</g>` +
      `</svg>`
    );
  }

  function syncBubbleAvatarStreak(hostEl, streakMinutes) {
    if (!hostEl) return;
    const tier = resolveStreakTier(streakMinutes);
    STREAK_ORBIT_CLASSES.forEach((cls) => hostEl.classList.remove(cls));
    STREAK_TIER_CLASSES.forEach((cls) => hostEl.classList.remove(cls));
    const existingOrbitRing = hostEl.querySelector('.orbit-flame-ring');
    const existingFlameRing = hostEl.querySelector('.streak-flame-ring');
    if (tier >= 1) {
      hostEl.classList.add(`streak-orbit-${tier}`, `streak-flame-${tier}`);
      if (!existingFlameRing) {
        const flameRing = document.createElement('div');
        flameRing.className = 'streak-flame-ring';
        flameRing.setAttribute('aria-hidden', 'true');
        flameRing.innerHTML = buildStreakFlameSvg();
        hostEl.prepend(flameRing);
      }
      if (!existingOrbitRing) {
        const orbitRing = document.createElement('div');
        orbitRing.className = 'orbit-flame-ring';
        orbitRing.setAttribute('aria-hidden', 'true');
        orbitRing.innerHTML = `<div class="streak-orbit-anchor-rim"></div>${buildOrbitFlameSvg()}`;
        hostEl.prepend(orbitRing);
      } else if (!existingOrbitRing.querySelector('.streak-orbit-anchor-rim')) {
        const anchorRim = document.createElement('div');
        anchorRim.className = 'streak-orbit-anchor-rim';
        existingOrbitRing.prepend(anchorRim);
      }
    } else {
      if (existingOrbitRing) existingOrbitRing.remove();
      if (existingFlameRing) existingFlameRing.remove();
    }
  }

  function applyBehindAvatarStreakHostEl(hostEl, streakMinutes) {
    syncBubbleAvatarStreak(hostEl, streakMinutes);
  }

  function resolveStreakTier(minutes) {
    const mins = Math.max(0, Math.floor(Number(minutes) || 0));
    let matched = 0;
    for (let i = 0; i < STREAK_TIER_THRESHOLDS.length; i += 1) {
      if (mins >= STREAK_TIER_THRESHOLDS[i]) {
        matched = STREAK_TIER_THRESHOLDS[i];
      }
    }
    return matched;
  }

  function normalizeSixHex(rawColor, fallbackHex = '#38bdf8') {
    const clean = String(rawColor || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) return clean.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
      const r = clean[1];
      const g = clean[2];
      const b = clean[3];
      return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
    }
    return fallbackHex;
  }

  function getHexLuminance(hex) {
    const { r, g, b } = hexToRgb(normalizeSixHex(hex));
    const toLinear = (c) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  }

  function buildUserNameFlameTheme(rawColor, theme) {
    const isLight = getThemeKey(theme) === 'neomorphism-light';
    const baseHex = normalizeSixHex(rawColor, '#38bdf8');
    const { L, C, H } = hexToOklch(baseHex);

    if (isLight) {
      const baseL = Math.max(0.28, Math.min(L, 0.56));
      const c1 = formatOklch(Math.max(0.20, baseL - 0.06), C * 1.05, H);
      const midL = Math.min(0.70, baseL + (baseL < 0.42 ? 0.14 : 0.09));
      const c2 = formatOklch(midL, C * 0.96, H);
      const c3 = formatOklch(baseL, C, H);
      return {
        baseColor: c3,
        c1,
        c2,
        c3,
        glow: formatOklch(midL, C * 0.96, H, 0.34),
        depth: formatOklch(0.2077, 0.0398, 265.75, 0.24)
      };
    }

    const baseL = Math.max(0.62, Math.min(L, 0.86));
    const c1 = formatOklch(baseL, C, H);
    const c2 = formatOklch(Math.min(0.95, baseL + 0.14), C * 0.78, H);
    const c3 = formatOklch(Math.min(0.88, baseL + 0.07), C * 0.92, H);
    return {
      baseColor: c1,
      c1,
      c2,
      c3,
      glow: formatOklch(baseL, C, H, 0.56),
      depth: formatOklch(0, 0, 0, 0.72)
    };
  }

  function buildNameFlameStyleAttr(flameTheme) {
    return `--name-flame-c1:${flameTheme.c1};--name-flame-c2:${flameTheme.c2};--name-flame-c3:${flameTheme.c3};--name-flame-glow:${flameTheme.glow};--name-flame-depth:${flameTheme.depth};`;
  }

  function applyUserAccentFlameStyles(nameEl, rawColor, theme) {
    if (!nameEl) return;
    const flameTheme = buildUserNameFlameTheme(rawColor, theme);
    nameEl.style.setProperty('--name-flame-c1', flameTheme.c1);
    nameEl.style.setProperty('--name-flame-c2', flameTheme.c2);
    nameEl.style.setProperty('--name-flame-c3', flameTheme.c3);
    nameEl.style.setProperty('--name-flame-glow', flameTheme.glow);
    nameEl.style.setProperty('--name-flame-depth', flameTheme.depth);
    return flameTheme;
  }

  function buildStreakFlameSvg() {
    streakFlameUidCounter += 1;
    const uid = `f${streakFlameUidCounter}`;
    const outerId = `wcFlameOuter_${uid}`;
    const midId = `wcFlameMid_${uid}`;
    const coreId = `wcFlameCore_${uid}`;
    const outerFlamePath = 'M60,130 C22,130 6,112 6,84 C6,66 14,53 20,42 C22,52 25,55 30,50 C27,36 37,22 49,12 C48,23 52,26 57,21 C56,12 60,5 65,0 C78,16 88,31 85,48 C90,44 95,37 96,29 C109,46 115,65 114,84 C114,112 98,130 60,130 Z';
    return (
      `<svg class="streak-flame-svg" viewBox="-45 -45 210 225" width="100%" height="100%" aria-hidden="true">` +
        `<defs>` +
          `<linearGradient id="${outerId}" x1="18%" y1="8%" x2="84%" y2="92%">` +
            `<stop offset="0%" style="stop-color: var(--flame-outer-hi, #f87171)" />` +
            `<stop offset="52%" style="stop-color: var(--flame-outer, #dc2626)" />` +
            `<stop offset="100%" style="stop-color: var(--flame-outer-lo, #7f1d1d)" />` +
          `</linearGradient>` +
          `<linearGradient id="${midId}" x1="18%" y1="8%" x2="84%" y2="92%">` +
            `<stop offset="0%" style="stop-color: var(--flame-mid-hi, #fecaca)" />` +
            `<stop offset="100%" style="stop-color: var(--flame-mid-lo, #ef4444)" />` +
          `</linearGradient>` +
          `<linearGradient id="${coreId}" x1="18%" y1="8%" x2="84%" y2="92%">` +
            `<stop offset="0%" style="stop-color: var(--flame-core-hi, #fff5f5)" />` +
            `<stop offset="100%" style="stop-color: var(--flame-core-lo, #fca5a5)" />` +
          `</linearGradient>` +
        `</defs>` +
        `<g class="streak-flame-sway-outer">` +
          `<path class="streak-flame-neo-glow" transform="translate(0 0)" d="${outerFlamePath}" />` +
          `<path class="streak-flame-neo-cast" transform="translate(0 1.2)" d="${outerFlamePath}" />` +
          `<path class="streak-flame-outer-body" fill="url(#${outerId})" d="${outerFlamePath}" />` +
        `</g>` +
        `<path class="streak-flame-mid-body" fill="url(#${midId})" d="M60,124 C30,124 16,107 17,83 C18,69 25,59 31,52 C32,60 36,62 40,57 C39,43 47,30 59,18 C69,32 76,44 74,56 C79,52 84,46 86,38 C97,54 103,72 101,91 C98,111 83,124 60,124 Z" />` +
        `<path class="streak-flame-core-body" fill="url(#${coreId})" d="M60,119 C40,119 29,105 31,87 C32,76 41,65 52,51 C52,60 56,62 60,57 C60,48 63,41 67,37 C76,53 84,69 84,87 C84,107 74,119 60,119 Z" />` +
        `<circle class="streak-flame-ember ember-1" cx="29" cy="30" r="2.2" fill="url(#${midId})" />` +
        `<circle class="streak-flame-ember ember-2" cx="89" cy="23" r="2.0" fill="url(#${midId})" />` +
        `<circle class="streak-flame-ember ember-3" cx="46" cy="11" r="1.8" fill="url(#${coreId})" />` +
      `</svg>`
    );
  }

  function getEffectiveUserStreak(userId, rawMsgStreak) {
    const msgMins = Math.max(0, Math.floor(Number(rawMsgStreak) || 0));
    if (!userId) return msgMins;
    const mapMins = userStreakMap.get(userId) || 0;
    const selfMins = userId === state.userId ? (state.streakMinutes || 0) : 0;
    return Math.max(msgMins, mapMins, selfMins);
  }

  function refreshUserStreakVisualsInFeed(userId, nextMins) {
    if (!messagesList || !userId) return;
    const authorNodes = messagesList.querySelectorAll('.msg-author-external[data-author-user-id]');
    authorNodes.forEach((authorEl) => {
      if (authorEl.getAttribute('data-author-user-id') !== userId) return;
      const rawColor = authorEl.getAttribute('data-author-color') || '#38bdf8';
      const nameSpan = authorEl.querySelector('.msg-author-name-text');
      const flameTheme = applyUserAccentFlameStyles(nameSpan, rawColor, state.theme);
      if (flameTheme) {
        authorEl.style.color = flameTheme.baseColor;
      }
      if (nameSpan) {
        nameSpan.classList.toggle('streak-name-ignited', nextMins >= 15);
      }
    });

    const avatarNodes = messagesList.querySelectorAll('.msg-bubble-avatar[data-avatar-user-id]');
    avatarNodes.forEach((avatarEl) => {
      if (avatarEl.getAttribute('data-avatar-user-id') !== userId) return;
      applyBehindAvatarStreakHostEl(avatarEl, nextMins);
    });
  }

  function refreshAllIgnitedNamesForTheme() {
    if (!messagesList) return;
    const authorNodes = messagesList.querySelectorAll('.msg-author-external[data-author-user-id]');
    authorNodes.forEach((authorEl) => {
      const uid = authorEl.getAttribute('data-author-user-id') || '';
      const rawColor = authorEl.getAttribute('data-author-color') || '#38bdf8';
      const effectiveMins = getEffectiveUserStreak(uid, 0);
      const nameSpan = authorEl.querySelector('.msg-author-name-text');
      const flameTheme = applyUserAccentFlameStyles(nameSpan, rawColor, state.theme);
      if (flameTheme) {
        authorEl.style.color = flameTheme.baseColor;
      }
      if (nameSpan) {
        nameSpan.classList.toggle('streak-name-ignited', effectiveMins >= 15);
      }
    });

    const avatarNodes = messagesList.querySelectorAll('.msg-bubble-avatar[data-avatar-user-id]');
    avatarNodes.forEach((avatarEl) => {
      const uid = avatarEl.getAttribute('data-avatar-user-id') || '';
      const effectiveMins = getEffectiveUserStreak(uid, 0);
      applyBehindAvatarStreakHostEl(avatarEl, effectiveMins);
    });
  }

  function updateHeaderProfile() {
    renderAvatarElement(userAvatarEl, state.avatarUrl, state.username, state.color, state.userIcon);
    userDisplayNameEl.innerText = state.username;

    const currentStreakMins = Math.max(0, Math.floor(Number(state.streakMinutes) || 0));
    applyBehindAvatarStreakHostEl(headerAvatarStreakEl, currentStreakMins);

    const headerFlameTheme = applyUserAccentFlameStyles(userDisplayNameEl, state.color, state.theme);
    if (headerFlameTheme && currentStreakMins >= 15) {
      userDisplayNameEl.style.color = headerFlameTheme.baseColor;
    } else {
      userDisplayNameEl.style.color = '';
    }
    userDisplayNameEl.classList.toggle('streak-name-ignited', currentStreakMins >= 15);

    renderAvatarElement(dropdownUserAvatar, state.avatarUrl, state.username, state.color, state.userIcon);
    applyBehindAvatarStreakHostEl(dropdownAvatarStreakEl, currentStreakMins);

    if (dropdownUserName) {
      dropdownUserName.innerText = state.username;
      const dropFlameTheme = applyUserAccentFlameStyles(dropdownUserName, state.color, state.theme);
      if (dropFlameTheme && currentStreakMins >= 15) {
        dropdownUserName.style.color = dropFlameTheme.baseColor;
      } else {
        dropdownUserName.style.color = '';
      }
      dropdownUserName.classList.toggle('streak-name-ignited', currentStreakMins >= 15);
    }

    if (dropdownStreakCount) {
      dropdownStreakCount.innerText = `${currentStreakMins}m`;
    }
    if (dropdownStreakPill) {
      dropdownStreakPill.classList.toggle('lit', currentStreakMins >= 1);
    }

    if (profileModal && !profileModal.classList.contains('hidden')) {
      applyBehindAvatarStreakHostEl(modalPhotoPreviewStreakEl, currentStreakMins);
      applyBehindAvatarStreakHostEl(modalPreviewAvatar, currentStreakMins);
    }
  }

  function applyStreakStyle(style) {
    const activeStyle = getStreakStyleKey(style);
    state.streakStyle = activeStyle;
    safeStorageSet('worldchat_streak_style', activeStyle);
    document.documentElement.setAttribute('data-streak-style', activeStyle);
    updateTogglesUI();
    updateHeaderProfile();
    refreshAllIgnitedNamesForTheme();
  }

  function updateTogglesUI() {
    // Sound Button & Badge inside Dropdown
    if (state.soundEnabled) {
      toggleSoundBtn.classList.add('active');
      if (soundIcon) soundIcon.innerHTML = Icons.volumeOn;
      if (soundBadge) {
        soundBadge.innerText = 'On';
        soundBadge.className = 'dropdown-item-badge on';
      }
    } else {
      toggleSoundBtn.classList.remove('active');
      if (soundIcon) soundIcon.innerHTML = Icons.volumeOff;
      if (soundBadge) {
        soundBadge.innerText = 'Muted';
        soundBadge.className = 'dropdown-item-badge off';
      }
    }

    // Safe Mode Button & Badge inside Dropdown
    if (state.safeMode) {
      toggleBlurBtn.classList.add('active');
      messagesList.classList.add('safe-blur');
      if (safeModeIcon) safeModeIcon.innerHTML = Icons.eye;
      if (safeModeBadge) {
        safeModeBadge.innerText = 'On';
        safeModeBadge.className = 'dropdown-item-badge on';
      }
    } else {
      toggleBlurBtn.classList.remove('active');
      messagesList.classList.remove('safe-blur');
      if (safeModeIcon) safeModeIcon.innerHTML = Icons.eyeOff;
      if (safeModeBadge) {
        safeModeBadge.innerText = 'Off';
        safeModeBadge.className = 'dropdown-item-badge off';
      }
    }

    // Idle Pop Notifications Toggle & Badge inside Dropdown
    if (toggleIdleNotifBtn) {
      if (state.idleNotifEnabled) {
        toggleIdleNotifBtn.classList.add('active');
        if (idleNotifBadge) {
          idleNotifBadge.innerText = 'On';
          idleNotifBadge.className = 'dropdown-item-badge on';
        }
      } else {
        toggleIdleNotifBtn.classList.remove('active');
        if (idleNotifBadge) {
          idleNotifBadge.innerText = 'Off';
          idleNotifBadge.className = 'dropdown-item-badge off';
        }
      }
    }

    // Streak Display Style Toggle & Document Sync
    const activeStreakStyle = getStreakStyleKey(state.streakStyle);
    document.documentElement.setAttribute('data-streak-style', activeStreakStyle);
    if (toggleStreakStyleBtn) {
      if (activeStreakStyle === 'orbit-rays') {
        toggleStreakStyleBtn.classList.add('active');
        if (streakStyleBadge) {
          streakStyleBadge.innerText = 'Orbit Rays';
          streakStyleBadge.className = 'dropdown-item-badge on';
        }
      } else {
        toggleStreakStyleBtn.classList.remove('active');
        if (streakStyleBadge) {
          streakStyleBadge.innerText = 'Flame';
          streakStyleBadge.className = 'dropdown-item-badge on';
        }
      }
    }
  }

  // --- Color Widget Contrast & Perceptual OKLCH Engine ---
  const SUPPORTS_OKLCH = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('color', 'oklch(0.5 0.1 200)');

  function isValidHexColor(hex) {
    return /^#([0-9a-fA-F]{6})$/.test(String(hex || '').trim());
  }

  function hexToRgb(hex) {
    const clean = normalizeSixHex(hex, '#000000').replace('#', '');
    return {
      r: parseInt(clean.substring(0, 2), 16),
      g: parseInt(clean.substring(2, 4), 16),
      b: parseInt(clean.substring(4, 6), 16)
    };
  }

  function srgbChannelToLinear(channel255) {
    const v = Math.max(0, Math.min(255, Number(channel255) || 0)) / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function hexToLinearRgb(hex) {
    const { r, g, b } = hexToRgb(hex);
    return {
      r: srgbChannelToLinear(r),
      g: srgbChannelToLinear(g),
      b: srgbChannelToLinear(b)
    };
  }

  function linearRgbToOklch(lr, lg, lb) {
    const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
    const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
    const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

    const l_ = Math.cbrt(l);
    const m_ = Math.cbrt(m);
    const s_ = Math.cbrt(s);

    const L = Math.max(0, Math.min(1, 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_));
    const a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
    const bVal = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;

    const rawC = Math.hypot(a, bVal);
    if (rawC < 1e-4) {
      return { L, C: 0, H: 0 };
    }
    const H = ((Math.atan2(bVal, a) * 180) / Math.PI + 360) % 360;
    return { L, C: rawC, H };
  }

  function rgbToOklch(r, g, b) {
    return linearRgbToOklch(
      srgbChannelToLinear(r),
      srgbChannelToLinear(g),
      srgbChannelToLinear(b)
    );
  }

  function hexToOklch(hex, fallbackHex = '#38bdf8') {
    const safeHex = normalizeSixHex(hex, fallbackHex);
    const { r, g, b } = hexToLinearRgb(safeHex);
    return linearRgbToOklch(r, g, b);
  }

  function linearToSrgb255(c) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(c) ? c : 0));
    const srgb = clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
    return Math.max(0, Math.min(255, Math.round(srgb * 255)));
  }

  function oklchToSrgb255(L, C, H) {
    const clampedL = Math.max(0, Math.min(1, Number.isFinite(Number(L)) ? Number(L) : 0));
    const rawC = Math.max(0, Number.isFinite(Number(C)) ? Number(C) : 0);
    const clampedC = rawC < 1e-4 ? 0 : rawC;
    const normH = clampedC === 0
      ? 0
      : (((Number.isFinite(Number(H)) ? Number(H) : 0) % 360) + 360) % 360;
    const rad = (normH * Math.PI) / 180;
    const a = clampedC * Math.cos(rad);
    const b = clampedC * Math.sin(rad);

    const l_ = clampedL + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = clampedL - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = clampedL - 0.0894841775 * a - 1.2914855480 * b;

    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;

    const lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    const lb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

    return {
      r: linearToSrgb255(lr),
      g: linearToSrgb255(lg),
      b: linearToSrgb255(lb)
    };
  }

  function formatOklch(L, C, H, alpha) {
    const clampedL = Math.max(0, Math.min(1, Number.isFinite(Number(L)) ? Number(L) : 0));
    const rawC = Math.max(0, Number.isFinite(Number(C)) ? Number(C) : 0);
    const isAchromatic = rawC < 1e-4;
    const clampedC = isAchromatic ? 0 : rawC;
    const normH = isAchromatic
      ? 0
      : (((Number.isFinite(Number(H)) ? Number(H) : 0) % 360) + 360) % 360;

    const hasAlpha = alpha !== undefined && alpha !== null && Number.isFinite(Number(alpha));
    const clampedA = hasAlpha ? Math.max(0, Math.min(1, Number(alpha))) : 1;

    if (!SUPPORTS_OKLCH) {
      const { r, g, b } = oklchToSrgb255(clampedL, clampedC, normH);
      if (hasAlpha && clampedA < 1) {
        return `rgba(${r}, ${g}, ${b}, ${+(clampedA.toFixed(3))})`;
      }
      return `rgb(${r}, ${g}, ${b})`;
    }

    const lPct = +(clampedL * 100).toFixed(2);
    const cVal = +(clampedC.toFixed(4));
    const hVal = +(normH.toFixed(2));

    if (hasAlpha && clampedA < 1) {
      return `oklch(${lPct}% ${cVal} ${hVal} / ${+(clampedA.toFixed(3))})`;
    }
    return `oklch(${lPct}% ${cVal} ${hVal})`;
  }

  function adjustHexOklch(hex, { dL = 0, lScale = 1, cScale = 1, dC = 0, minL = 0, maxL = 1, alpha } = {}) {
    const { L, C, H } = hexToOklch(hex);
    const nextL = Math.max(minL, Math.min(maxL, L * lScale + dL));
    const nextC = Math.max(0, C * cScale + dC);
    return formatOklch(nextL, nextC, H, alpha);
  }

  function buildAvatarDomeGradient(hex) {
    const safeColor = normalizeSixHex(hex, '#38bdf8');
    const topStop = adjustHexOklch(safeColor, { dL: 0.085, cScale: 0.92 });
    const bottomStop = adjustHexOklch(safeColor, { dL: -0.105, cScale: 1.05 });
    return `linear-gradient(145deg, ${topStop}, ${bottomStop})`;
  }

  function isPerceptualLightColor(hex) {
    const { L } = hexToOklch(hex);
    const lum = getHexLuminance(hex);
    return L >= 0.64 || (L >= 0.58 && lum > 0.30);
  }

  function computeContrastText(hex) {
    if (!isValidHexColor(hex)) return formatOklch(0.99, 0.004, 250);
    const lum = getHexLuminance(hex);
    const darkContrast = (lum + 0.05) / (0.0086 + 0.05);
    const lightContrast = (0.974 + 0.05) / (lum + 0.05);
    return (darkContrast >= lightContrast || isPerceptualLightColor(hex))
      ? formatOklch(0.16, 0.035, 262)
      : formatOklch(0.99, 0.004, 250);
  }

  function computeBubbleTone(hex) {
    if (!isValidHexColor(hex)) return 'dark';
    return isPerceptualLightColor(hex) ? 'light' : 'dark';
  }

  function buildSurfaceContrastMeta(hex) {
    const tone = computeBubbleTone(hex);
    if (tone === 'light') {
      return {
        tone: 'light',
        textShadow: `0 1px 1.5px ${formatOklch(1, 0, 0, 0.90)}`,
        quoteBg: formatOklch(1, 0, 0, 0.72),
        quoteSnippet: formatOklch(0.2795, 0.0368, 260.03)
      };
    }
    return {
      tone: 'dark',
      textShadow: `0 1px 2.5px ${formatOklch(0.1288, 0.038, 265, 0.80)}, 0 0 1px ${formatOklch(0.1288, 0.038, 265, 0.52)}`,
      quoteBg: formatOklch(0.175, 0.035, 264, 0.58),
      quoteSnippet: formatOklch(0.9288, 0.0126, 255.51)
    };
  }

  // Derives convex 145deg OKLCH dome gradient, translucent rim, and dual surrounding shadows for a custom bubble color
  function buildBubbleNeomorphicTokens(hex, isLight) {
    const topStop = adjustHexOklch(hex, { dL: isLight ? 0.032 : 0.042, cScale: 0.94 });
    const bottomStop = adjustHexOklch(hex, { dL: isLight ? -0.045 : -0.052, cScale: 1.04 });
    const rimLight = adjustHexOklch(hex, { dL: isLight ? 0.14 : 0.16, cScale: isLight ? 0.55 : 0.80, alpha: isLight ? 0.65 : 0.16 });
    const ambientShade = adjustHexOklch(hex, { lScale: 0.44, cScale: 0.85, alpha: isLight ? 0.24 : 0.42 });
    const insetShade = adjustHexOklch(hex, { lScale: 0.34, cScale: 0.85, alpha: isLight ? 0.18 : 0.36 });
    const shadow = [
      `7px 7px 16px var(--neo-shadow-dark)`,
      `3px 3px 10px ${ambientShade}`,
      `-6px -6px 14px var(--neo-shadow-light)`,
      `inset 1.5px 1.5px 3px ${rimLight}`,
      `inset -1.5px -1.5px 3px ${insetShade}`
    ].join(', ');

    return {
      bg: `linear-gradient(145deg, ${topStop}, ${bottomStop})`,
      text: computeContrastText(hex),
      border: rimLight,
      shadow
    };
  }

  function stepSurfaceFromBackdrop(targetL, backdropL, isDarkCanvas, isLightTarget) {
    if (isDarkCanvas) {
      if (isLightTarget) {
        return Math.max(0.74, targetL);
      }
      return Math.min(0.50, Math.max(targetL, backdropL + 0.072));
    }
    if (!isLightTarget) {
      return Math.min(0.46, targetL);
    }
    if (backdropL <= 0.925) {
      return Math.min(0.988, Math.max(targetL, backdropL + 0.060));
    }
    if ((0.990 - backdropL) >= 0.045 && targetL >= backdropL) {
      return Math.min(0.990, Math.max(targetL, backdropL + 0.048));
    }
    return Math.max(0.82, Math.min(targetL, backdropL - 0.062));
  }

  function stepHoverLightness(surfaceL) {
    if (surfaceL < 0.60) {
      return Math.min(0.56, surfaceL + 0.040);
    }
    return surfaceL > 0.945
      ? Math.max(0.80, surfaceL - 0.036)
      : Math.min(0.992, surfaceL + 0.036);
  }

  function applyWidgetColors(colorsObj = getActiveWidgetColors(), themeOverride = state.theme) {
    const root = document.documentElement;
    const isLight = getThemeKey(themeOverride) === 'neomorphism-light';
    const colors = normalizeWidgetSet(colorsObj);

    const effectiveIncomingHex = isValidHexColor(colors.incoming) ? colors.incoming : (isLight ? '#eef3fa' : '#212b3c');
    const effectiveOutgoingHex = isValidHexColor(colors.outgoing) ? colors.outgoing : (isLight ? '#dbe8f8' : '#1b3450');
    const effectiveBackdropHex = isValidHexColor(colors.backdrop) ? colors.backdrop : (isLight ? '#e7edf5' : '#1a2230');

    const incomingMeta = buildSurfaceContrastMeta(effectiveIncomingHex);
    const outgoingMeta = buildSurfaceContrastMeta(effectiveOutgoingHex);
    root.setAttribute('data-incoming-tone', incomingMeta.tone);
    root.setAttribute('data-outgoing-tone', outgoingMeta.tone);
    root.setAttribute('data-backdrop-tone', computeBubbleTone(effectiveBackdropHex));
    root.style.setProperty('--bubble-incoming-text-shadow', incomingMeta.textShadow);
    root.style.setProperty('--bubble-outgoing-text-shadow', outgoingMeta.textShadow);
    root.style.setProperty('--bubble-incoming-quote-bg', incomingMeta.quoteBg);
    root.style.setProperty('--bubble-outgoing-quote-bg', outgoingMeta.quoteBg);
    root.style.setProperty('--bubble-incoming-quote-snippet', incomingMeta.quoteSnippet);
    root.style.setProperty('--bubble-outgoing-quote-snippet', outgoingMeta.quoteSnippet);

    const hasCustomBackdrop = isValidHexColor(colors.backdrop);
    const backdropOklch = hasCustomBackdrop ? hexToOklch(colors.backdrop) : null;
    const isDarkCanvas = hasCustomBackdrop ? !isPerceptualLightColor(colors.backdrop) : !isLight;
    const effectiveBackdropL = hasCustomBackdrop ? backdropOklch.L : (isLight ? 0.912 : 0.175);

    // Surrounding canvas backdrop & perceptual figure-ground stepping (--bg-secondary, --bg-card, --bg-inset)
    if (hasCustomBackdrop) {
      const secondaryL = isDarkCanvas
        ? Math.min(0.42, Math.max(backdropOklch.L + 0.042, 0.16))
        : (backdropOklch.L <= 0.945
          ? Math.min(0.985, backdropOklch.L + 0.040)
          : Math.max(0.84, backdropOklch.L - 0.044));
      const cardL = stepSurfaceFromBackdrop(
        isDarkCanvas ? backdropOklch.L + 0.080 : backdropOklch.L + 0.060,
        backdropOklch.L,
        isDarkCanvas,
        !isDarkCanvas
      );
      const insetL = isDarkCanvas
        ? Math.max(0.08, backdropOklch.L - 0.042)
        : Math.max(0.78, backdropOklch.L - 0.046);

      root.style.setProperty('--bg-primary', formatOklch(backdropOklch.L, backdropOklch.C, backdropOklch.H));
      root.style.setProperty('--bg-secondary', formatOklch(secondaryL, backdropOklch.C * 1.05, backdropOklch.H));
      root.style.setProperty('--bg-card', formatOklch(cardL, backdropOklch.C * 1.04, backdropOklch.H));
      root.style.setProperty('--bg-inset', formatOklch(insetL, backdropOklch.C * 0.92, backdropOklch.H));
      root.style.setProperty(
        '--neo-shadow-dark',
        adjustHexOklch(colors.backdrop, { lScale: 0.48, cScale: 0.85, alpha: isDarkCanvas ? 0.78 : 0.44 })
      );
      root.style.setProperty(
        '--neo-shadow-light',
        adjustHexOklch(colors.backdrop, { dL: isDarkCanvas ? 0.18 : 0.20, cScale: isDarkCanvas ? 0.75 : 0.45, alpha: isDarkCanvas ? 0.10 : 0.92 })
      );
      root.style.setProperty(
        '--neo-inset-dark',
        adjustHexOklch(colors.backdrop, { lScale: 0.42, cScale: 0.85, alpha: isDarkCanvas ? 0.84 : 0.46 })
      );
      root.style.setProperty(
        '--neo-inset-light',
        adjustHexOklch(colors.backdrop, { dL: isDarkCanvas ? 0.18 : 0.20, cScale: isDarkCanvas ? 0.75 : 0.45, alpha: isDarkCanvas ? 0.08 : 0.90 })
      );
    } else {
      root.style.removeProperty('--bg-primary');
      root.style.removeProperty('--bg-secondary');
      root.style.removeProperty('--bg-card');
      root.style.removeProperty('--bg-inset');
      root.style.removeProperty('--neo-shadow-dark');
      root.style.removeProperty('--neo-shadow-light');
      root.style.removeProperty('--neo-inset-dark');
      root.style.removeProperty('--neo-inset-light');
    }

    if (isValidHexColor(colors.accent)) {
      root.style.setProperty('--accent-cyan', adjustHexOklch(colors.accent));
      root.style.setProperty('--accent-hover', adjustHexOklch(colors.accent, { dL: isLight ? -0.06 : 0.065, cScale: 0.96 }));
      root.style.setProperty('--accent-btn-text', computeContrastText(colors.accent));
    } else {
      root.style.removeProperty('--accent-cyan');
      root.style.removeProperty('--accent-hover');
      root.style.removeProperty('--accent-btn-text');
    }

    if (isValidHexColor(colors.incoming)) {
      const incTokens = buildBubbleNeomorphicTokens(colors.incoming, isLight);
      root.style.setProperty('--bubble-incoming-bg', incTokens.bg);
      root.style.setProperty('--bubble-incoming-text', incTokens.text);
      root.style.setProperty('--bubble-incoming-border', incTokens.border);
      root.style.setProperty('--bubble-incoming-shadow', incTokens.shadow);
    } else {
      root.style.removeProperty('--bubble-incoming-bg');
      root.style.removeProperty('--bubble-incoming-text');
      root.style.removeProperty('--bubble-incoming-border');
      root.style.removeProperty('--bubble-incoming-shadow');
    }

    if (isValidHexColor(colors.outgoing)) {
      const outTokens = buildBubbleNeomorphicTokens(colors.outgoing, isLight);
      root.style.setProperty('--bubble-outgoing-bg', outTokens.bg);
      root.style.setProperty('--bubble-outgoing-text', outTokens.text);
      root.style.setProperty('--bubble-outgoing-border', outTokens.border);
      root.style.setProperty('--bubble-outgoing-shadow', outTokens.shadow);
    } else {
      root.style.removeProperty('--bubble-outgoing-bg');
      root.style.removeProperty('--bubble-outgoing-text');
      root.style.removeProperty('--bubble-outgoing-border');
      root.style.removeProperty('--bubble-outgoing-shadow');
    }

    if (isValidHexColor(colors.surface)) {
      const surfOklch = hexToOklch(colors.surface);
      const isLightSurf = isPerceptualLightColor(colors.surface);
      const surfaceL = stepSurfaceFromBackdrop(surfOklch.L, effectiveBackdropL, isDarkCanvas, isLightSurf);
      const hoverL = stepHoverLightness(surfaceL);
      root.style.setProperty('--widget-surface-bg', formatOklch(surfaceL, surfOklch.C, surfOklch.H));
      root.style.setProperty('--widget-surface-hover', formatOklch(hoverL, surfOklch.C * 0.96, surfOklch.H));
    } else if (hasCustomBackdrop) {
      const derivedSurfaceL = stepSurfaceFromBackdrop(
        isDarkCanvas ? backdropOklch.L + 0.080 : backdropOklch.L + 0.060,
        backdropOklch.L,
        isDarkCanvas,
        !isDarkCanvas
      );
      const hoverL = stepHoverLightness(derivedSurfaceL);
      root.style.setProperty('--widget-surface-bg', formatOklch(derivedSurfaceL, backdropOklch.C * 1.04, backdropOklch.H));
      root.style.setProperty('--widget-surface-hover', formatOklch(hoverL, backdropOklch.C * 0.98, backdropOklch.H));
    } else {
      root.style.removeProperty('--widget-surface-bg');
      root.style.removeProperty('--widget-surface-hover');
    }
  }

  function applyTheme(theme, customColorsOverride = null) {
    const activeTheme = getThemeKey(theme);
    const rootEl = document.documentElement;
    rootEl.classList.add('theme-switching');

    state.theme = activeTheme;
    rootEl.setAttribute('data-theme', activeTheme);
    safeStorageSet('worldchat_theme', activeTheme);

    if (themeBtn) {
      if (activeTheme === 'neomorphism-light') {
        themeBtn.classList.add('active');
        if (themeIconEl) themeIconEl.innerHTML = Icons.sun;
        if (themeBadge) {
          themeBadge.innerText = 'Light';
          themeBadge.className = 'dropdown-item-badge theme';
        }
      } else {
        themeBtn.classList.remove('active');
        if (themeIconEl) themeIconEl.innerHTML = Icons.moon;
        if (themeBadge) {
          themeBadge.innerText = 'Dark';
          themeBadge.className = 'dropdown-item-badge theme';
        }
      }
    }

    applyWidgetColors(customColorsOverride || getActiveWidgetColors(activeTheme), activeTheme);

    if (window.setCelestialTheme) {
      window.setCelestialTheme(activeTheme);
    }

    updateHeaderProfile();
    refreshAllIgnitedNamesForTheme();

    // Release transition lock after the browser commits the single-frame theme repaint
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        rootEl.classList.remove('theme-switching');
      });
    });
  }

  updateHeaderProfile();
  updateTogglesUI();
  applyTheme(state.theme);

  /*
   * Socket.IO Real-Time Transport & World Stream Handlers
   * Authenticates the active guest profile (display name, accent, saved avatar)
   * on connection and routes live history, chat broadcasts, reactions, and typing.
   */
  /*
   * Update Notice Popup, Release History & Live Version Monitor
   * Tracks server release metadata pushed via Socket.IO and /api/version, renders
   * strict "Update x.y.z" semantic version badges plus the Settings History of
   * Changes timeline, and applies live updates cleanly on Update button click.
   */
  let activeReleaseInfo = { ...DEFAULT_RELEASE_INFO };
  let initialServerBuildId = '';
  let liveUpdateAvailable = false;

  function renderUpdateHistoryList(historyItems) {
    if (!updateHistoryList) return;
    updateHistoryList.innerHTML = '';
    const entries = Array.isArray(historyItems) && historyItems.length > 0
      ? historyItems
      : DEFAULT_RELEASE_HISTORY;

    entries.forEach((entry, index) => {
      const card = document.createElement('div');
      card.className = 'update-history-item';

      const header = document.createElement('div');
      header.className = 'update-history-header';

      const verSpan = document.createElement('span');
      verSpan.className = 'update-history-ver';
      verSpan.textContent = formatUpdateLabel(entry.version);
      header.appendChild(verSpan);

      const badgeText = index === 0
        ? 'Latest'
        : (entry.updateNumber > 0 ? `Update #${entry.updateNumber}` : 'Initial');
      const commitSpan = document.createElement('span');
      commitSpan.className = 'update-history-commit';
      commitSpan.textContent = badgeText;
      header.appendChild(commitSpan);

      card.appendChild(header);

      if (entry.title) {
        const titleEl = document.createElement('div');
        titleEl.className = 'update-history-title';
        titleEl.textContent = String(entry.title);
        card.appendChild(titleEl);
      }

      if (Array.isArray(entry.highlights) && entry.highlights.length > 0) {
        const ul = document.createElement('ul');
        ul.className = 'update-history-bullets';
        entry.highlights.forEach((line) => {
          const li = document.createElement('li');
          li.textContent = String(line);
          ul.appendChild(li);
        });
        card.appendChild(ul);
      }

      updateHistoryList.appendChild(card);
    });
  }

  function openUpdateNoticeModal(release = activeReleaseInfo, isLiveUpdate = liveUpdateAvailable, showHistory = false) {
    if (!updateNoticeModal) return;
    const info = release && release.version ? release : DEFAULT_RELEASE_INFO;
    const updateLabel = formatUpdateLabel(info.version);

    if (updateVersionBadge) {
      updateVersionBadge.innerText = updateLabel;
    }
    if (updateNoticeSubtitle) {
      if (showHistory) {
        updateNoticeSubtitle.innerText = isLiveUpdate
          ? `World Chat ${updateLabel} is live on the server. Review Latest Highlights and the complete History of Changes below.`
          : `Welcome to World Chat ${updateLabel}! Review the Latest Highlights and complete traced History of Changes below.`;
      } else {
        updateNoticeSubtitle.innerText = isLiveUpdate
          ? `World Chat ${updateLabel} is live on the server. Click Update Now to load the latest highlights.`
          : `World Chat ${updateLabel} is here! Here are the Latest Highlights — visit Settings -> App Updates for the full History of Changes.`;
      }
    }
    if (updateHighlightsList) {
      updateHighlightsList.innerHTML = '';
      const items = Array.isArray(info.highlights) && info.highlights.length > 0
        ? info.highlights
        : DEFAULT_RELEASE_INFO.highlights;
      items.forEach((line) => {
        const li = document.createElement('li');
        li.textContent = String(line);
        updateHighlightsList.appendChild(li);
      });
    }

    if (updateHistorySection) {
      updateHistorySection.classList.toggle('hidden', !showHistory);
    }
    if (updatePopupHistoryHint) {
      updatePopupHistoryHint.classList.toggle('hidden', Boolean(showHistory));
    }
    if (showHistory) {
      renderUpdateHistoryList(info.history);
    }

    if (confirmUpdateBtn) {
      confirmUpdateBtn.disabled = false;
      confirmUpdateBtn.innerText = isLiveUpdate ? 'Update Now' : (showHistory ? 'Done' : 'Apply Update');
    }

    SoundFX.modalOpen();
    updateNoticeModal.classList.remove('hidden');
  }

  function closeUpdateNoticeModal() {
    if (!updateNoticeModal || updateNoticeModal.classList.contains('hidden')) return;
    SoundFX.modalClose();
    updateNoticeModal.classList.add('hidden');
  }

  function handleServerReleaseInfo(release, forceOpen = false) {
    if (!release || typeof release !== 'object' || !release.version) return;
    activeReleaseInfo = release;

    if (!initialServerBuildId && release.buildId) {
      initialServerBuildId = release.buildId;
    }

    const versionChanged = release.version !== CLIENT_APP_VERSION;
    const buildChanged = Boolean(initialServerBuildId && release.buildId && release.buildId !== initialServerBuildId);
    liveUpdateAvailable = versionChanged || buildChanged;

    if (dropdownVersionBadge) {
      dropdownVersionBadge.innerText = liveUpdateAvailable ? 'New Update' : formatUpdateLabel(release.version);
      dropdownVersionBadge.className = liveUpdateAvailable ? 'dropdown-item-badge off' : 'dropdown-item-badge on';
    }

    const ackVersion = safeStorageGet('wc_ack_version') || '';
    const isUnseenRelease = ackVersion !== String(release.version);

    // Automatic popups highlight only Latest Highlights; full History of Changes is opened via Settings -> App Updates
    if (forceOpen) {
      if (updateNoticeModal) {
        openUpdateNoticeModal(release, liveUpdateAvailable, true);
      }
    } else if (liveUpdateAvailable || isUnseenRelease) {
      if (updateNoticeModal && updateNoticeModal.classList.contains('hidden')) {
        openUpdateNoticeModal(release, liveUpdateAvailable, false);
      }
    }
  }

  async function fetchServerVersion(forceOpen = false) {
    try {
      const res = await fetch('/api/version', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      handleServerReleaseInfo(data, forceOpen);
    } catch (_) {}
  }

  if (checkUpdateBtn) {
    checkUpdateBtn.addEventListener('click', () => {
      SoundFX.click();
      if (profileDropdownMenu) profileDropdownMenu.classList.add('hidden');
      if (profileBtn) {
        profileBtn.classList.remove('active');
        profileBtn.setAttribute('aria-expanded', 'false');
      }
      openUpdateNoticeModal(activeReleaseInfo, liveUpdateAvailable, true);
      fetchServerVersion(true);
    });
  }

  if (closeUpdateNoticeBtn) closeUpdateNoticeBtn.addEventListener('click', closeUpdateNoticeModal);
  if (laterUpdateBtn) laterUpdateBtn.addEventListener('click', closeUpdateNoticeModal);
  if (updateNoticeModal) {
    updateNoticeModal.addEventListener('click', (e) => {
      if (e.target === updateNoticeModal) {
        closeUpdateNoticeModal();
      }
    });
  }

  if (confirmUpdateBtn) {
    confirmUpdateBtn.addEventListener('click', () => {
      SoundFX.click();
      const targetVersion = String((activeReleaseInfo && activeReleaseInfo.version) || CLIENT_APP_VERSION);
      confirmUpdateBtn.disabled = true;
      confirmUpdateBtn.innerText = 'Updating...';
      safeStorageSet('wc_ack_version', targetVersion);

      if (liveUpdateAvailable) {
        setTimeout(() => {
          const nextUrl = new URL(window.location.href);
          nextUrl.searchParams.set('_v', targetVersion);
          window.location.replace(nextUrl.toString());
        }, 250);
      } else {
        setTimeout(() => {
          if (updateNoticeModal) updateNoticeModal.classList.add('hidden');
          confirmUpdateBtn.disabled = false;
          confirmUpdateBtn.innerText = 'Apply Update';
          showToast(`World Chat updated to ${formatUpdateLabel(targetVersion)}!`, 'info');
        }, 320);
      }
    });
  }

  // --- Socket.IO Connection ---
  const socket = io();

  socket.on('connect', () => {
    console.log('[Socket] Connected to World Chat server');
    // Authenticate active guest identity, saved avatar, and distinguished icon on connection
    socket.emit('auth:guest_join', {
      username: state.username,
      color: state.color,
      avatarUrl: state.avatarUrl || null,
      userIcon: state.userIcon,
      clientToken: state.clientToken,
      userId: state.userId
    });

    // Self-heal if a legacy /uploads/ avatar file vanished after server redeploy/restart
    if (state.avatarUrl && state.avatarUrl.startsWith('/uploads/')) {
      fetch(state.avatarUrl, { method: 'HEAD' }).then((res) => {
        if (!res.ok) {
          state.avatarUrl = '';
          safeStorageSet('wc_avatar_url', '');
          updateHeaderProfile();
          socket.emit('auth:guest_join', {
            username: state.username,
            color: state.color,
            avatarUrl: null,
            userIcon: state.userIcon,
            clientToken: state.clientToken,
            userId: state.userId
          });
        }
      }).catch(() => {});
    }
  });

  socket.on('world:version', (release) => {
    handleServerReleaseInfo(release, false);
  });

  // Fallback HTTP release check on startup and every 60 seconds
  fetchServerVersion(false);
  setInterval(() => {
    fetchServerVersion(false);
  }, 60000);

  socket.on('presence:update', (data) => {
    const count = data.onlineCount || 1;
    onlineCountEl.innerHTML = `<span class="online-num">${count.toLocaleString()}</span> online<span class="online-room-suffix"> in World Chat</span>`;

    if (Array.isArray(data.users)) {
      data.users.forEach((u) => {
        if (u && u.userId && typeof u.streakMinutes === 'number' && Number.isFinite(u.streakMinutes)) {
          const nextMins = Math.max(0, Math.floor(u.streakMinutes));
          userStreakMap.set(u.userId, nextMins);
          if (u.userId === state.userId) {
            state.streakMinutes = nextMins;
          }
        }
      });
      updateHeaderProfile();
      refreshAllIgnitedNamesForTheme();
    }
  });

  socket.on('streak:update', (payload) => {
    if (!payload || typeof payload.streakMinutes !== 'number' || !Number.isFinite(payload.streakMinutes)) return;
    const nextMins = Math.max(0, Math.floor(payload.streakMinutes));
    const targetUserId = payload.userId || state.userId;
    state.streakMinutes = nextMins;
    if (targetUserId) {
      userStreakMap.set(targetUserId, nextMins);
    }
    updateHeaderProfile();
    if (targetUserId) {
      refreshUserStreakVisualsInFeed(targetUserId, nextMins);
    }
  });

  socket.on('streak:user_update', (payload) => {
    if (!payload || !payload.userId || typeof payload.streakMinutes !== 'number' || !Number.isFinite(payload.streakMinutes)) return;
    const nextMins = Math.max(0, Math.floor(payload.streakMinutes));
    userStreakMap.set(payload.userId, nextMins);
    if (payload.userId === state.userId) {
      state.streakMinutes = nextMins;
      updateHeaderProfile();
    }
    refreshUserStreakVisualsInFeed(payload.userId, nextMins);
  });

  socket.on('world:history', (historyMessages) => {
    messagesList.innerHTML = '';
    if (Array.isArray(historyMessages)) {
      historyMessages.forEach((msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.userId && typeof msg.streakMinutes === 'number' && Number.isFinite(msg.streakMinutes)) {
          const histMins = Math.max(0, Math.floor(msg.streakMinutes));
          const prevMins = userStreakMap.get(msg.userId) || 0;
          if (histMins > prevMins) {
            userStreakMap.set(msg.userId, histMins);
          }
        }
        try {
          appendMessage(msg, msg.userId === state.userId);
        } catch (err) {
          console.error('[WorldChat] Failed to render history message:', err);
        }
      });
    }
    scrollToBottom(true);
  });

  /*
   * PC & Mobile Idle Pop Notification Engine
   * Detects tab inactivity, unfocused windows, or 20s+ idle user sessions on desktop
   * and mobile devices, raising a floating neomorphic pop card, unread tab badge,
   * and optional native browser notification when a new world chat message arrives.
   */
  const BASE_DOCUMENT_TITLE = document.title || 'World Chat — Anonymous Global Chat';
  const IDLE_NOTIFY_THRESHOLD_MS = 20000;
  let lastUserActivityAt = Date.now();
  let unreadIdleCount = 0;
  let lastIdleMessageId = null;
  let idleNotifDismissTimer = null;

  function resetIdlePresence() {
    lastUserActivityAt = Date.now();
    if (unreadIdleCount > 0) {
      unreadIdleCount = 0;
      document.title = BASE_DOCUMENT_TITLE;
    }
  }

  function hideIdleNotifPop() {
    if (idleNotifDismissTimer) {
      clearTimeout(idleNotifDismissTimer);
      idleNotifDismissTimer = null;
    }
    if (idleNotifContainer) {
      idleNotifContainer.classList.add('hidden');
    }
  }

  function isClientIdleForNotif() {
    return document.hidden || !document.hasFocus() || (Date.now() - lastUserActivityAt >= IDLE_NOTIFY_THRESHOLD_MS);
  }

  function jumpToIdleMessage() {
    hideIdleNotifPop();
    resetIdlePresence();
    if (lastIdleMessageId && messagesList) {
      const targetEl = messagesList.querySelector(`[data-msg-id="${lastIdleMessageId}"]`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        targetEl.classList.add('highlight-pulse');
        setTimeout(() => targetEl.classList.remove('highlight-pulse'), 1600);
        return;
      }
    }
    scrollToBottom();
  }

  function maybeRequestBrowserNotifPermission() {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission === 'default') {
      try {
        Notification.requestPermission().catch(() => {});
      } catch (_) {}
    }
  }

  function notifyIdleChatMessage(msg) {
    if (!msg || !state.idleNotifEnabled || !isClientIdleForNotif()) return;

    unreadIdleCount += 1;
    document.title = `(${unreadIdleCount}) ${BASE_DOCUMENT_TITLE}`;
    lastIdleMessageId = msg.id || null;

    const senderName = String(msg.username || 'World Traveler');
    const previewBody = msg.text && String(msg.text).trim()
      ? String(msg.text).trim()
      : (msg.imageUrl ? 'Shared a photo in World Chat' : 'Sent a new message');

    if (idleNotifContainer && idleNotifAuthor && idleNotifText) {
      if (idleNotifAvatar) {
        renderAvatarElement(idleNotifAvatar, msg.avatarUrl, senderName, msg.color, msg.userIcon);
      }
      idleNotifAuthor.innerText = `${senderName} is chatting`;
      idleNotifText.innerText = previewBody;
      idleNotifContainer.classList.remove('hidden');

      if (idleNotifDismissTimer) clearTimeout(idleNotifDismissTimer);
      idleNotifDismissTimer = setTimeout(() => {
        hideIdleNotifPop();
      }, 7500);
    }

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted' && (document.hidden || !document.hasFocus())) {
      try {
        const nativeNotif = new Notification(`World Chat • ${senderName}`, {
          body: previewBody,
          tag: 'world-chat-idle-pop',
          renotify: true
        });
        nativeNotif.onclick = () => {
          try { window.focus(); } catch (_) {}
          jumpToIdleMessage();
          nativeNotif.close();
        };
      } catch (_) {}
    }
  }

  ['mousemove', 'mousedown', 'keydown', 'touchstart', 'touchmove', 'scroll'].forEach((evt) => {
    window.addEventListener(evt, resetIdlePresence, { passive: true });
  });
  window.addEventListener('focus', resetIdlePresence);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      resetIdlePresence();
    }
  });

  if (idleNotifJumpBtn) {
    idleNotifJumpBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      SoundFX.click();
      jumpToIdleMessage();
    });
  }
  if (idleNotifCard) {
    idleNotifCard.addEventListener('click', () => {
      SoundFX.click();
      jumpToIdleMessage();
    });
  }
  if (idleNotifCloseBtn) {
    idleNotifCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      SoundFX.click();
      hideIdleNotifPop();
    });
  }

  socket.on('chat:broadcast', (msg) => {
    const isOwn = msg.userId === state.userId;
    if (msg && msg.userId && typeof msg.streakMinutes === 'number' && Number.isFinite(msg.streakMinutes)) {
      const incomingStreak = Math.max(0, Math.floor(msg.streakMinutes));
      const existingStreak = userStreakMap.get(msg.userId) || 0;
      if (incomingStreak >= existingStreak) {
        userStreakMap.set(msg.userId, incomingStreak);
        if (isOwn && incomingStreak >= (state.streakMinutes || 0)) {
          state.streakMinutes = incomingStreak;
          updateHeaderProfile();
        }
        refreshUserStreakVisualsInFeed(msg.userId, incomingStreak);
      }
    }
    appendMessage(msg, isOwn);
    if (msg && ['calm', 'spotlight', 'greeting'].includes(msg.styleVariant)) {
      SoundFX.moodEffect(msg.styleVariant);
    } else if (!isOwn) {
      playPopSound();
    }

    if (!isOwn) {
      notifyIdleChatMessage(msg);
    }

    if (state.isNearBottom || isOwn) {
      scrollToBottom();
    } else {
      scrollBottomBtn.classList.remove('hidden');
    }
  });

  socket.on('chat:reaction_update', (payload) => {
    if (!payload || !payload.messageId) return;
    const msgEl = messagesList.querySelector(`[data-msg-id="${payload.messageId}"]`);
    if (msgEl) {
      if (msgEl._msgData) {
        msgEl._msgData.reactions = payload.reactions || {};
        if (payload.reactionMeta) {
          msgEl._msgData.reactionMeta = payload.reactionMeta;
        }
      }
      renderMessageReactions(msgEl, payload.reactions, true, payload.reactionMeta || null);
      if (activeReactionUsersMsgId === payload.messageId && reactionUsersModal && !reactionUsersModal.classList.contains('hidden')) {
        renderReactionUsersModal(msgEl._msgData || { id: payload.messageId, reactions: payload.reactions, reactionMeta: payload.reactionMeta });
      }
    }
  });

  socket.on('chat:deleted', (payload) => {
    if (!payload || !payload.messageId) return;
    const msgEl = messagesList.querySelector(`[data-msg-id="${payload.messageId}"]`);
    if (pendingDeleteMessageId === payload.messageId) {
      closeDeleteConfirmModal();
    }
    if (state.replyTo && state.replyTo.id === payload.messageId) {
      clearReply();
    }
    if (msgEl) {
      msgEl.classList.add('removing');
      setTimeout(() => {
        if (msgEl.parentNode) msgEl.remove();
        syncMessageGroupHeaders();
      }, 190);
    }
  });

  /*
   * Caring Photo Upload Reminder & Owner-Only Delete Confirmation Controls
   * Displays gentle, non-alarming reminders when chat or profile photos exceed
   * limits, manages delete confirmations, and promotes orphaned grouped bubbles.
   */
  function closePhotoReminderModal() {
    if (!photoReminderModal || photoReminderModal.classList.contains('hidden')) return;
    SoundFX.modalClose();
    photoReminderModal.classList.add('hidden');
  }

  function showPhotoLimitReminder(kind, options = {}) {
    const targetLabel = options.target === 'profile' ? 'profile photo' : 'chat photo';
    let heading = 'A Gentle Photo Reminder';
    let message = '';
    let tip = 'Friendly tip: Choose JPG, PNG, WEBP, or GIF up to 5 MB for the smoothest upload.';

    if (kind === 'size') {
      const sizeMb = options.sizeBytes ? (options.sizeBytes / (1024 * 1024)).toFixed(2) : 'over 5';
      heading = options.target === 'profile' ? 'Gentle Profile Photo Reminder' : 'A Gentle Photo Reminder';
      message = `Your chosen ${targetLabel} is about ${sizeMb} MB, which is just a little over our caring 5 MB limit. Picking a slightly lighter photo will help it ${options.target === 'profile' ? 'stay crisp and load fast on your profile' : 'upload and share smoothly for everyone'}!`;
      tip = 'Quick idea: A compressed copy or screenshot under 5 MB works wonderfully.';
    } else if (kind === 'type') {
      heading = 'Friendly Format Reminder';
      message = `We couldn't quite open that file as a ${targetLabel} yet. Whenever you're ready, please choose a JPG, PNG, WEBP, or GIF photo — we'd love to help share it!`;
    } else if (kind === 'cooldown') {
      heading = 'Take a Little Breather';
      message = options.message || `You're sharing wonderfully! Please wait just a few seconds before uploading another ${targetLabel}.`;
      tip = 'This brief pause helps keep World Chat responsive and calm for everyone.';
    } else {
      heading = 'Friendly Photo Check';
      message = options.message || `Something about that ${targetLabel} looks slightly incomplete or above our 5 MB limit — choosing another copy should work right away!`;
    }

    if (photoReminderModal && photoReminderMessage) {
      if (photoReminderHeading) photoReminderHeading.textContent = heading;
      photoReminderMessage.textContent = message;
      if (photoReminderTip) photoReminderTip.textContent = tip;
      SoundFX.modalOpen();
      photoReminderModal.classList.remove('hidden');
    } else {
      showToast(message, 'warning', 4500);
    }
  }

  if (closePhotoReminderBtn) closePhotoReminderBtn.addEventListener('click', closePhotoReminderModal);
  if (closeReminderOkBtn) closeReminderOkBtn.addEventListener('click', closePhotoReminderModal);
  if (photoReminderModal) {
    photoReminderModal.addEventListener('click', (e) => {
      if (e.target === photoReminderModal) closePhotoReminderModal();
    });
  }

  function openDeleteConfirmModal(msg) {
    if (!msg || !msg.id) return;
    pendingDeleteMessageId = msg.id;
    if (deleteConfirmPreview) {
      const rawText = (msg.text || '').trim();
      const snippet = rawText
        ? (rawText.length > 90 ? rawText.substring(0, 90) + '...' : rawText)
        : (msg.imageUrl ? '[Photo message]' : 'Message');
      deleteConfirmPreview.textContent = snippet;
    }
    if (deleteConfirmModal) {
      SoundFX.modalOpen();
      deleteConfirmModal.classList.remove('hidden');
    } else {
      socket.emit('chat:delete', { messageId: msg.id });
    }
  }

  function closeDeleteConfirmModal() {
    pendingDeleteMessageId = null;
    if (!deleteConfirmModal || deleteConfirmModal.classList.contains('hidden')) return;
    SoundFX.modalClose();
    deleteConfirmModal.classList.add('hidden');
  }

  if (closeDeleteModalBtn) closeDeleteModalBtn.addEventListener('click', closeDeleteConfirmModal);
  if (cancelDeleteBtn) cancelDeleteBtn.addEventListener('click', closeDeleteConfirmModal);
  if (deleteConfirmModal) {
    deleteConfirmModal.addEventListener('click', (e) => {
      if (e.target === deleteConfirmModal) closeDeleteConfirmModal();
    });
  }
  if (confirmDeleteBtn) {
    confirmDeleteBtn.addEventListener('click', () => {
      const targetId = pendingDeleteMessageId;
      if (!targetId) return;
      SoundFX.click();
      socket.emit('chat:delete', { messageId: targetId });
      closeDeleteConfirmModal();
    });
  }

  function syncMessageGroupHeaders() {
    const items = Array.from(messagesList.children);
    for (let i = 0; i < items.length; i++) {
      const el = items[i];
      const msg = el._msgData;
      if (!msg) continue;
      const prevEl = i > 0 ? items[i - 1] : null;
      const nextEl = i < items.length - 1 ? items[i + 1] : null;
      const senderId = el.dataset.senderId || 'guest';
      const shouldBeConsecutive = Boolean(prevEl && prevEl.dataset.senderId === senderId && !msg.replyTo);
      const nextFollows = Boolean(nextEl && nextEl.dataset.senderId === senderId && !(nextEl._msgData && nextEl._msgData.replyTo));

      el.classList.toggle('has-following', nextFollows);

      if (!shouldBeConsecutive && el.classList.contains('consecutive-item')) {
        el.classList.remove('consecutive-item');
        if (!el.querySelector('.msg-author-external')) {
          const promotedRawColor = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(msg.color) ? msg.color : '#38bdf8';
          const promotedUserId = msg.userId || '';
          const promotedStreak = getEffectiveUserStreak(promotedUserId, msg.streakMinutes);
          const promotedFlameTheme = buildUserNameFlameTheme(promotedRawColor, state.theme);
          const authorDiv = document.createElement('div');
          authorDiv.className = 'msg-author-external';
          authorDiv.setAttribute('data-author-user-id', promotedUserId);
          authorDiv.setAttribute('data-author-color', promotedRawColor);
          authorDiv.style.color = promotedFlameTheme.baseColor;

          const nameSpan = document.createElement('span');
          nameSpan.className = `msg-author-name-text${promotedStreak >= 15 ? ' streak-name-ignited' : ''}`;
          nameSpan.textContent = msg.username || 'Guest';
          applyUserAccentFlameStyles(nameSpan, promotedRawColor, state.theme);
          authorDiv.appendChild(nameSpan);

          el.insertBefore(authorDiv, el.firstChild);
        }
        const spacer = el.querySelector('.msg-bubble-avatar-spacer');
        if (spacer) {
          const safeAvatarUrl = sanitizeAvatarUrl(msg.avatarUrl);
          const safeColor = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(msg.color) ? msg.color : '#38bdf8';
          const promotedAvatarStreak = getEffectiveUserStreak(senderId, msg.streakMinutes);
          const slot = document.createElement('div');
          slot.className = 'msg-bubble-avatar-slot';
          slot.innerHTML = buildBubbleAvatarHtml(safeAvatarUrl, msg.username, safeColor, resolveUserIcon(msg.userIcon, senderId), promotedAvatarStreak, senderId);
          const promotedAvatarEl = slot.querySelector('.msg-bubble-avatar');
          const promotedImg = promotedAvatarEl && promotedAvatarEl.querySelector('.msg-bubble-avatar-img');
          if (promotedAvatarEl && promotedImg) {
            promotedImg.addEventListener('error', () => {
              applyBubbleAvatarVisual(promotedAvatarEl, '', msg.username, safeColor, resolveUserIcon(msg.userIcon, senderId));
            }, { once: true });
          }
          spacer.replaceWith(slot);
        }
      }
    }
  }

  socket.on('typing:update', (data) => {
    const typers = (data.typingUsers || []).filter(name => name !== state.username);
    if (typers.length === 0) {
      typingIndicator.classList.add('hidden');
    } else {
      typingIndicator.classList.remove('hidden');
      if (typers.length === 1) {
        typingText.innerText = `${typers[0]} is typing...`;
      } else if (typers.length === 2) {
        typingText.innerText = `${typers[0]} and ${typers[1]} are typing...`;
      } else {
        typingText.innerText = `${typers[0]} and ${typers.length - 1} others are typing...`;
      }
    }
  });

  socket.on('chat:error', (err) => {
    showToast(err.message || 'Error sending message', err.type === 'mood_cooldown' ? 'warning' : 'error');
    if (err.cooldown) {
      triggerCooldownDisplay(err.cooldown);
    }
    if (err.moodCooldown) {
      startMoodCooldown(err.moodCooldown);
    }
  });

  // --- Message Rendering ---
  function formatTimestamp(isoString) {
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (_) {
      return '';
    }
  }

  function formatSafeRichText(rawText) {
    if (!rawText) return '';
    // Raw text from server is already HTML-escaped by sanitizeText; protect URLs first so
    // query '=' or '*' never collide with inline formatting tokens, and parse ==...== before
    // inserting HTML tags that carry class="..." attributes.
    const urlTokens = [];
    let out = String(rawText).replace(/(https?:\/\/[^\s<]+)/g, (match) => {
      const trailMatch = match.match(/((?:\*{1,3}|==|`)+)$/);
      const suffix = trailMatch ? trailMatch[1] : '';
      const cleanUrl = suffix ? match.slice(0, -suffix.length) : match;
      if (!cleanUrl) return match;
      const token = `\uE000WCURL${urlTokens.length}\uE001`;
      urlTokens.push(cleanUrl);
      return token + suffix;
    });

    out = out.replace(/==([^=\n]+?)==/g, '<mark class="fmt-highlight">$1</mark>');
    out = out.replace(/`([^`\n]+?)`/g, '<code class="fmt-mono">$1</code>');
    out = out.replace(/\*\*\*([^*\n]+?)\*\*\*/g, '<strong class="fmt-bold"><em class="fmt-italic">$1</em></strong>');
    out = out.replace(/\*\*((?:[^*\n]+|\*[^*\n]+?\*)+?)\*\*/g, '<strong class="fmt-bold">$1</strong>');
    out = out.replace(/\*([^*\n]+?)\*/g, '<em class="fmt-italic">$1</em>');
    out = out.replace(/\uE000WCURL(\d+)\uE001/g, (_, idx) => {
      const url = urlTokens[Number(idx)];
      return `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
    });
    return out;
  }

  /*
   * Chat Bubble Reaction Users Breakdown Modal
   * Opens when clicking any reacted emoji pill on a message, displaying tabs
   * exclusively for the emojis reacted on that bubble plus every user who reacted.
   */
  let activeReactionUsersMsgId = null;
  let activeReactionUsersType = null;

  function closeReactionUsersModal() {
    activeReactionUsersMsgId = null;
    activeReactionUsersType = null;
    if (!reactionUsersModal || reactionUsersModal.classList.contains('hidden')) return;
    SoundFX.modalClose();
    reactionUsersModal.classList.add('hidden');
  }

  function resolveReactorIdentity(uid, reactionMeta) {
    if (reactionMeta && reactionMeta[uid]) {
      return reactionMeta[uid];
    }
    if (uid === state.userId) {
      return {
        userId: state.userId,
        username: state.username,
        color: state.color,
        userIcon: state.userIcon,
        avatarUrl: state.avatarUrl || ''
      };
    }
    // Look up known sender identity from visible chat messages if legacy reaction lacked metadata
    const sampleEl = Array.from(messagesList.children).find(el => el.dataset.senderId === uid && el._msgData);
    if (sampleEl && sampleEl._msgData) {
      return {
        userId: uid,
        username: sampleEl._msgData.username || 'Guest',
        color: sampleEl._msgData.color || '#38bdf8',
        userIcon: sampleEl._msgData.userIcon,
        avatarUrl: sampleEl._msgData.avatarUrl || ''
      };
    }
    return {
      userId: uid,
      username: `Guest (${String(uid).slice(-4)})`,
      color: '#38bdf8',
      userIcon: pickDefaultUserIcon(uid),
      avatarUrl: ''
    };
  }

  function renderReactionUsersModal(msgData, preferredType = null) {
    if (!reactionUsersModal || !msgData) return;
    const reactions = msgData.reactions || {};
    const reactionMeta = msgData.reactionMeta || {};
    const reactedTypes = REACTION_TYPES.filter(t => Array.isArray(reactions[t]) && reactions[t].length > 0);

    if (reactedTypes.length === 0) {
      closeReactionUsersModal();
      return;
    }

    if (preferredType && reactedTypes.includes(preferredType)) {
      activeReactionUsersType = preferredType;
    } else if (!activeReactionUsersType || !reactedTypes.includes(activeReactionUsersType)) {
      activeReactionUsersType = reactedTypes[0];
    }

    const totalCount = reactedTypes.reduce((sum, t) => sum + reactions[t].length, 0);
    if (reactionUsersTotal) {
      reactionUsersTotal.textContent = String(totalCount);
    }

    if (reactionFilterTabs) {
      reactionFilterTabs.innerHTML = '';
      reactedTypes.forEach(type => {
        const count = reactions[type].length;
        const tabBtn = document.createElement('button');
        tabBtn.type = 'button';
        tabBtn.className = `reaction-filter-tab ${type === activeReactionUsersType ? 'active' : ''}`;
        tabBtn.setAttribute('role', 'tab');
        tabBtn.setAttribute('aria-selected', String(type === activeReactionUsersType));
        tabBtn.innerHTML = `${ReactionIcons[type]}<span>${REACTION_LABELS[type]}</span><span>${count}</span>`;
        tabBtn.addEventListener('click', () => {
          SoundFX.click();
          activeReactionUsersType = type;
          renderReactionUsersModal(msgData, type);
        });
        reactionFilterTabs.appendChild(tabBtn);
      });
    }

    const activeUserIds = Array.isArray(reactions[activeReactionUsersType]) ? reactions[activeReactionUsersType] : [];
    if (reactionUsersList) {
      reactionUsersList.innerHTML = '';
      activeUserIds.forEach(uid => {
        const info = resolveReactorIdentity(uid, reactionMeta);
        const row = document.createElement('div');
        row.className = 'reaction-user-row';

        const avatarEl = document.createElement('div');
        avatarEl.className = 'msg-bubble-avatar reaction-user-avatar';
        applyBubbleAvatarVisual(avatarEl, info.avatarUrl, info.username, info.color, info.userIcon);

        const nameEl = document.createElement('span');
        nameEl.className = 'reaction-user-name';
        nameEl.style.color = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(info.color) ? info.color : 'var(--text-main)';
        nameEl.textContent = info.username || 'Guest';

        row.appendChild(avatarEl);
        row.appendChild(nameEl);

        if (uid === state.userId) {
          const youBadge = document.createElement('span');
          youBadge.className = 'reaction-user-you';
          youBadge.textContent = 'You';
          row.appendChild(youBadge);
        }

        reactionUsersList.appendChild(row);
      });
    }

    if (toggleActiveReactionBtn) {
      const iReacted = activeUserIds.includes(state.userId);
      const label = REACTION_LABELS[activeReactionUsersType] || 'Reaction';
      toggleActiveReactionBtn.textContent = iReacted ? `Remove ${label}` : `React ${label}`;
    }
  }

  function openReactionUsersModal(msgData, preferredType = null) {
    if (!reactionUsersModal || !msgData || !msgData.id) return;
    activeReactionUsersMsgId = msgData.id;
    renderReactionUsersModal(msgData, preferredType);
    if (activeReactionUsersMsgId && reactionUsersModal.classList.contains('hidden')) {
      SoundFX.modalOpen();
      reactionUsersModal.classList.remove('hidden');
    }
  }

  if (closeReactionUsersBtn) closeReactionUsersBtn.addEventListener('click', closeReactionUsersModal);
  if (closeReactionUsersFooterBtn) closeReactionUsersFooterBtn.addEventListener('click', closeReactionUsersModal);
  if (reactionUsersModal) {
    reactionUsersModal.addEventListener('click', (e) => {
      if (e.target === reactionUsersModal) closeReactionUsersModal();
    });
  }
  if (toggleActiveReactionBtn) {
    toggleActiveReactionBtn.addEventListener('click', () => {
      if (!activeReactionUsersMsgId || !activeReactionUsersType) return;
      SoundFX.click();
      socket.emit('chat:react', { messageId: activeReactionUsersMsgId, reaction: activeReactionUsersType });
    });
  }

  function renderMessageReactions(msgEl, reactions = {}, burstAnimate = false, reactionMeta = null) {
    const row = msgEl.querySelector('.msg-reactions-row');
    if (!row) return;

    if (msgEl._msgData) {
      msgEl._msgData.reactions = reactions;
      if (reactionMeta) {
        msgEl._msgData.reactionMeta = reactionMeta;
      }
    }

    const previousCounts = {};
    row.querySelectorAll('.reaction-pill').forEach(btn => {
      previousCounts[btn.dataset.reaction] = Number(btn.dataset.count || 0);
    });

    row.innerHTML = '';
    const msgId = msgEl.dataset.msgId;
    if (!msgId) return;

    let hasAny = false;
    REACTION_TYPES.forEach(type => {
      const users = Array.isArray(reactions[type]) ? reactions[type] : [];
      if (users.length === 0) return;
      hasAny = true;

      const isActive = users.includes(state.userId);
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `reaction-pill ${isActive ? 'active' : ''}`;
      if (burstAnimate && users.length !== (previousCounts[type] || 0)) {
        pill.classList.add('is-burst');
      }
      pill.dataset.reaction = type;
      pill.dataset.count = String(users.length);
      pill.title = `View ${REACTION_LABELS[type]} reactions (${users.length})`;
      pill.innerHTML = `${ReactionIcons[type]}<span>${users.length}</span>`;

      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        SoundFX.click();
        const modalPayload = msgEl._msgData || { id: msgId, reactions, reactionMeta: reactionMeta || {} };
        openReactionUsersModal(modalPayload, type);
      });

      row.appendChild(pill);
    });

    row.classList.toggle('hidden', !hasAny);
  }

  function closeAllReactionPickers() {
    document.querySelectorAll('.reaction-picker').forEach(el => el.remove());
    document.querySelectorAll('.msg-react-btn.active').forEach(el => el.classList.remove('active'));
  }

  document.addEventListener('click', () => {
    closeAllReactionPickers();
  });

  /*
   * Animated Message Card Mood DOM Builder
   * Generates endless behind-text effect layers exclusively inside chat bubbles
   * (Calm storm/leaves/lightning, Spotlight LEDs & beams, Greeting confetti)
   * plus Greeting's top-left party hat and bubble-proportionate behind sun rays.
   */
  function buildMoodLayers(styleVariant) {
    if (styleVariant === 'calm') {
      const leafSvg = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M17 8C8 10 5.9 16.17 3.82 21.34l1.89.66L7 18.8C9.84 19.6 14 19 17 15c3-4 4-9 4-12-1 2-3 4-4 5z"/></svg>';
      const leavesHtml = [
        { top: '16%', dur: '3.9s', delay: '0s', alt: '' },
        { top: '44%', dur: '4.6s', delay: '-1.3s', alt: 'alt' },
        { top: '70%', dur: '3.5s', delay: '-2.2s', alt: '' },
        { top: '28%', dur: '4.9s', delay: '-3.1s', alt: 'alt' },
        { top: '58%', dur: '4.1s', delay: '-0.7s', alt: '' },
        { top: '80%', dur: '4.4s', delay: '-2.8s', alt: 'alt' }
      ].map(l => `<span class="calm-leaf ${l.alt}" style="top:${l.top}; --dur:${l.dur}; --delay:${l.delay};">${leafSvg}</span>`).join('');

      const windHtml = [
        { top: '24%', dur: '2.5s', delay: '0s' },
        { top: '52%', dur: '3.1s', delay: '-1.1s' },
        { top: '76%', dur: '2.8s', delay: '-1.9s' }
      ].map(w => `<span class="calm-wind-line" style="top:${w.top}; --dur:${w.dur}; --delay:${w.delay};"></span>`).join('');

      return {
        behindBubbleHtml: '',
        cornerHtml: '',
        innerStageHtml: `
          <div class="mood-stage" aria-hidden="true">
            <div class="calm-storm-clouds"></div>
            <div class="calm-lightning-flash"></div>
            <svg class="calm-bolt" viewBox="0 0 24 36" fill="currentColor"><path d="M13 0L3 18h8l-2 18 12-20h-8l4-16z"/></svg>
            ${windHtml}
            ${leavesHtml}
          </div>
        `
      };
    }

    if (styleVariant === 'spotlight') {
      const leds = '<span class="spotlight-led"></span>'.repeat(5);
      return {
        behindBubbleHtml: '',
        cornerHtml: '',
        innerStageHtml: `
          <div class="mood-stage" aria-hidden="true">
            <div class="spotlight-inner-glow"></div>
            <div class="spotlight-led-bar top">${leds}</div>
            <div class="spotlight-led-bar bottom">${leds}</div>
            <div class="spotlight-beam top-left"></div>
            <div class="spotlight-beam top-right"></div>
            <div class="spotlight-beam bottom-left"></div>
            <div class="spotlight-beam bottom-right"></div>
          </div>
        `
      };
    }

    if (styleVariant === 'greeting') {
      const palette = ['#38bdf8', '#fbbf24', '#f472b6', '#34d399', '#a78bfa', '#fb7185'];
      const confettiPieces = Array.from({ length: 12 }, (_, idx) => {
        const left = 6 + ((idx * 8) % 88);
        const dur = (2.8 + (idx % 4) * 0.45).toFixed(2);
        const delay = (-((idx * 0.43) % 3.2)).toFixed(2);
        const sway = (idx % 2 === 0 ? 1 : -1) * (6 + (idx % 4) * 3);
        const color = palette[idx % palette.length];
        return `<span class="greeting-confetti" style="left:${left}%; background:${color}; --dur:${dur}s; --delay:${delay}s; --sway:${sway}px;"></span>`;
      }).join('');

      return {
        behindBubbleHtml: '<div class="mood-sun-rays" aria-hidden="true"></div>',
        cornerHtml: `
          <svg class="mood-party-hat" viewBox="0 0 36 36" aria-hidden="true">
            <polygon points="18,4 6,31 30,31" fill="#2563eb" stroke="#fbbf24" stroke-width="1.5"/>
            <path d="M13 15l10 3M10 23l16 3" stroke="#f472b6" stroke-width="2.5" stroke-linecap="round"/>
            <circle cx="18" cy="4" r="3.4" fill="#fbbf24"/>
            <ellipse cx="18" cy="31" rx="12" ry="2.6" fill="#38bdf8"/>
          </svg>
        `,
        innerStageHtml: `
          <div class="mood-stage" aria-hidden="true">
            ${confettiPieces}
          </div>
        `
      };
    }

    return { behindBubbleHtml: '', cornerHtml: '', innerStageHtml: '' };
  }

  function appendMessage(msg, isOwn = false) {
    const item = document.createElement('div');
    const senderId = msg.userId || msg.username || 'guest';
    const prevItem = messagesList.lastElementChild;
    const isConsecutive = prevItem && prevItem.dataset.senderId === senderId && !msg.replyTo;

    if (isConsecutive) {
      item.className = `message-item consecutive-item ${isOwn ? 'own-message' : ''}`;
      prevItem.classList.add('has-following');
    } else {
      item.className = `message-item ${isOwn ? 'own-message' : ''}`;
    }
    item.dataset.senderId = senderId;
    if (msg.id) {
      item.dataset.msgId = msg.id;
    }

    const formattedTime = formatTimestamp(msg.timestamp);
    const formattedText = formatSafeRichText(msg.text || '');

    const allowedMoods = ['calm', 'spotlight', 'greeting'];
    const moodClass = allowedMoods.includes(msg.styleVariant) ? `mood-${msg.styleVariant}` : '';

    let imageHtml = '';
    if (msg.imageUrl) {
      imageHtml = `
        <div class="msg-image-container">
          <img src="${msg.imageUrl}" class="msg-image" alt="Uploaded photo" loading="lazy">
          <div class="blur-overlay-tag">${Icons.eye} <span>Click to view</span></div>
        </div>
      `;
    }

    // Sanitize author and color defensively to prevent DOM injection
    const safeAuthorName = (msg.username || 'Guest')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const safeAuthorColor = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(msg.color) ? msg.color : '#38bdf8';

    // Render author name above the bubble column and pair profile photo + distinguished icon on the left side of the bubble
    const safeAvatarUrl = sanitizeAvatarUrl(msg.avatarUrl);
    const safeUserIcon = resolveUserIcon(msg.userIcon, senderId);
    const authorStreakMinutes = getEffectiveUserStreak(senderId, msg.streakMinutes);
    if (senderId && typeof msg.streakMinutes === 'number' && Number.isFinite(msg.streakMinutes)) {
      const normalizedMsgStreak = Math.max(0, Math.floor(msg.streakMinutes));
      const knownStreak = userStreakMap.get(senderId) || 0;
      if (normalizedMsgStreak > knownStreak) {
        userStreakMap.set(senderId, normalizedMsgStreak);
      }
    }
    const safeAuthorFlameTheme = buildUserNameFlameTheme(safeAuthorColor, state.theme);
    const authorStyleAttr = buildNameFlameStyleAttr(safeAuthorFlameTheme);
    const authorIgnitedClass = authorStreakMinutes >= 15 ? ' streak-name-ignited' : '';
    const authorHtml = !isConsecutive
      ? `<div class="msg-author-external" data-author-user-id="${escapeHtml(senderId)}" data-author-color="${escapeHtml(safeAuthorColor)}" style="color: ${safeAuthorFlameTheme.baseColor}"><span class="msg-author-name-text${authorIgnitedClass}" style="${authorStyleAttr}">${safeAuthorName}</span></div>`
      : '';
    const avatarSlotHtml = !isConsecutive
      ? `<div class="msg-bubble-avatar-slot">${buildBubbleAvatarHtml(safeAvatarUrl, msg.username, safeAuthorColor, safeUserIcon, authorStreakMinutes, senderId)}</div>`
      : `<div class="msg-bubble-avatar-spacer" aria-hidden="true"></div>`;

    // Render reply quote block if this message is replying to another message
    let replyQuoteHtml = '';
    if (msg.replyTo && msg.replyTo.id) {
      let quoteSnippet = '';
      if (msg.replyTo.text) {
        quoteSnippet = msg.replyTo.text.length > 70
          ? msg.replyTo.text.substring(0, 70) + '...'
          : msg.replyTo.text;
        if (msg.replyTo.imageUrl) {
          quoteSnippet += ' [Photo]';
        }
      } else if (msg.replyTo.imageUrl) {
        quoteSnippet = '[Photo]';
      } else {
        quoteSnippet = '...';
      }

      const safeSnippet = quoteSnippet
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');

      const snippetWithIcon = msg.replyTo.imageUrl
        ? `${Icons.camera} <span>${safeSnippet}</span>`
        : safeSnippet;

      const safeQuoteAuthor = (msg.replyTo.username || 'Guest')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const safeQuoteColor = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(msg.replyTo.color)
        ? msg.replyTo.color
        : 'var(--accent-cyan)';

      replyQuoteHtml = `
        <div class="msg-reply-quote" data-reply-to-id="${msg.replyTo.id}" style="border-left-color: ${safeQuoteColor};" title="Click to view original message">
          <div class="reply-quote-header" style="color: ${safeQuoteColor};">
            <span class="reply-quote-icon">${Icons.reply}</span>
            <span class="reply-quote-author">${safeQuoteAuthor}</span>
          </div>
          <div class="reply-quote-snippet">${snippetWithIcon}</div>
        </div>
      `;
    }

    // Floating cloud bubble with left avatar/distinguished icon, mood effects, reactions, timestamp & actions
    item._msgData = msg;
    const moodLayers = buildMoodLayers(allowedMoods.includes(msg.styleVariant) ? msg.styleVariant : 'default');
    const deleteBtnHtml = (isOwn && msg.id)
      ? `<button type="button" class="msg-delete-btn" title="Delete message" aria-label="Delete message"><span>${Icons.trash}</span></button>`
      : '';

    item.innerHTML = `
      ${authorHtml}
      <div class="msg-bubble-row">
        ${avatarSlotHtml}
        <div class="msg-bubble-col">
          <div class="msg-bubble-stage-wrap">
            ${moodLayers.behindBubbleHtml}
            <div class="msg-cloud-bubble ${moodClass}">
              ${moodLayers.innerStageHtml}
              ${moodLayers.cornerHtml}
              ${replyQuoteHtml}
              ${formattedText ? `<div class="msg-text">${formattedText}</div>` : ''}
              ${imageHtml}
            </div>
          </div>
          <div class="msg-reactions-row hidden"></div>
        </div>
        <span class="msg-time-external">${formattedTime}</span>
        <button type="button" class="msg-react-btn" title="React to message" aria-label="React">
          <span>${Icons.react}</span>
        </button>
        <button type="button" class="msg-reply-btn" title="Reply to this message" aria-label="Reply">
          <span class="reply-btn-icon">${Icons.reply}</span>
        </button>
        ${deleteBtnHtml}
      </div>
    `;

    // Populate any existing reactions from history
    renderMessageReactions(item, msg.reactions || {}, false, msg.reactionMeta || {});

    // Automatically fall back broken left bubble avatar images to the user's colored distinguished icon
    const bubbleAvatarEl = item.querySelector('.msg-bubble-avatar');
    const bubbleAvatarImg = bubbleAvatarEl && bubbleAvatarEl.querySelector('.msg-bubble-avatar-img');
    if (bubbleAvatarEl && bubbleAvatarImg) {
      bubbleAvatarImg.addEventListener('error', () => {
        applyBubbleAvatarVisual(bubbleAvatarEl, '', msg.username, safeAuthorColor, safeUserIcon);
      }, { once: true });
    }

    // Click handler for react button (opens animated picker above/beside bubble)
    const reactBtn = item.querySelector('.msg-react-btn');
    const bubbleCol = item.querySelector('.msg-bubble-col');
    if (reactBtn && bubbleCol && msg.id) {
      reactBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const alreadyOpen = bubbleCol.querySelector('.reaction-picker');
        closeAllReactionPickers();
        if (alreadyOpen) return;

        SoundFX.menuOpen();
        reactBtn.classList.add('active');
        const picker = document.createElement('div');
        picker.className = 'reaction-picker';
        REACTION_TYPES.forEach(type => {
          const pickBtn = document.createElement('button');
          pickBtn.type = 'button';
          pickBtn.className = 'reaction-pick-btn';
          pickBtn.title = REACTION_LABELS[type];
          pickBtn.setAttribute('aria-label', REACTION_LABELS[type]);
          pickBtn.innerHTML = ReactionIcons[type];
          pickBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            SoundFX.click();
            socket.emit('chat:react', { messageId: msg.id, reaction: type });
            closeAllReactionPickers();
          });
          picker.appendChild(pickBtn);
        });
        bubbleCol.insertBefore(picker, bubbleCol.firstChild);
      });
    }

    // Click handler for reply button
    const replyBtn = item.querySelector('.msg-reply-btn');
    if (replyBtn) {
      replyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        startReply(msg);
      });
    }

    // Click handler for owner-only delete button
    const deleteBtn = item.querySelector('.msg-delete-btn');
    if (deleteBtn && isOwn) {
      deleteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openDeleteConfirmModal(msg);
      });
    }

    // Click handler for reply quote block (smooth scroll & highlight original message)
    const quoteEl = item.querySelector('.msg-reply-quote');
    if (quoteEl) {
      quoteEl.addEventListener('click', (e) => {
        e.stopPropagation();
        const targetId = quoteEl.dataset.replyToId;
        if (!targetId) return;
        const targetEl = messagesList.querySelector(`[data-msg-id="${targetId}"]`);
        if (targetEl) {
          SoundFX.click();
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          const targetBubble = targetEl.querySelector('.msg-cloud-bubble') || targetEl;
          targetBubble.classList.remove('reply-pulse-highlight');
          void targetBubble.offsetWidth; // Force CSS reflow
          targetBubble.classList.add('reply-pulse-highlight');
          setTimeout(() => {
            targetBubble.classList.remove('reply-pulse-highlight');
          }, 2000);
        } else {
          showToast('Original message is further up in history', 'info');
        }
      });
    }

    // Click handler for images: require clicking blurred container / Click to View pill to reveal, then lightbox
    const imgContainerEl = item.querySelector('.msg-image-container');
    if (imgContainerEl) {
      imgContainerEl.addEventListener('click', () => {
        if (state.safeMode && !imgContainerEl.classList.contains('unblurred')) {
          SoundFX.click();
          imgContainerEl.classList.add('unblurred');
        } else {
          openLightbox(msg.imageUrl);
        }
      });
    }

    messagesList.appendChild(item);
  }

  // --- Scroll Management ---
  chatViewport.addEventListener('scroll', () => {
    const threshold = 120;
    const scrollPos = chatViewport.scrollTop + chatViewport.clientHeight;
    state.isNearBottom = (chatViewport.scrollHeight - scrollPos) <= threshold;

    if (state.isNearBottom) {
      scrollBottomBtn.classList.add('hidden');
    }
  });

  function scrollToBottom(instant = false) {
    if (instant) {
      chatViewport.scrollTop = chatViewport.scrollHeight;
    } else {
      chatViewport.scrollTo({ top: chatViewport.scrollHeight, behavior: 'smooth' });
    }
    scrollBottomBtn.classList.add('hidden');
  }

  scrollBottomBtn.addEventListener('click', () => {
    SoundFX.scroll();
    scrollToBottom();
  });

  // --- WYSIWYG Composer Helpers, Selection Tracker & Character Counter ---
  const COMPOSER_FORMAT_MAP = {
    bold: { tagName: 'strong', className: 'fmt-bold', open: '**', close: '**' },
    italic: { tagName: 'em', className: 'fmt-italic', open: '*', close: '*' },
    highlight: { tagName: 'mark', className: 'fmt-highlight', open: '==', close: '==' },
    mono: { tagName: 'code', className: 'fmt-mono', open: '`', close: '`' }
  };

  let lastComposerRange = null;

  function getComposerFormatType(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return null;
    const tag = node.tagName;
    if (tag === 'STRONG' || tag === 'B' || node.classList.contains('fmt-bold')) return 'bold';
    if (tag === 'EM' || tag === 'I' || node.classList.contains('fmt-italic')) return 'italic';
    if (tag === 'MARK' || node.classList.contains('fmt-highlight')) return 'highlight';
    if (tag === 'CODE' || node.classList.contains('fmt-mono')) return 'mono';
    return null;
  }

  function createFormatElement(type) {
    const cfg = COMPOSER_FORMAT_MAP[type];
    const el = document.createElement(cfg.tagName);
    el.className = cfg.className;
    return el;
  }

  function findAncestorFormat(node, type) {
    let cur = node;
    while (cur && cur !== messageInput) {
      if (getComposerFormatType(cur) === type) return cur;
      cur = cur.parentNode;
    }
    return null;
  }

  function getComposerPlainText(root = messageInput) {
    if (!root) return '';
    return String(root.textContent || '').replace(/\u200B/g, '');
  }

  function serializeComposerToTokens(root = messageInput) {
    if (!root) return '';
    let out = '';
    root.childNodes.forEach(node => {
      if (node.nodeType === Node.TEXT_NODE) {
        out += String(node.nodeValue || '').replace(/\u200B/g, '');
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.tagName === 'BR') return;
      const inner = serializeComposerToTokens(node);
      if (!inner) return;
      const fmtType = getComposerFormatType(node);
      if (fmtType) {
        const cfg = COMPOSER_FORMAT_MAP[fmtType];
        out += `${cfg.open}${inner}${cfg.close}`;
      } else {
        out += inner;
      }
    });
    return out;
  }

  function isRangeInComposer(range) {
    return Boolean(
      range &&
      messageInput &&
      range.commonAncestorContainer &&
      messageInput.contains(range.commonAncestorContainer)
    );
  }

  function saveComposerRange() {
    if (!messageInput) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (isRangeInComposer(range)) {
      lastComposerRange = range.cloneRange();
    }
  }

  function placeCaretAtEndOfComposer() {
    if (!messageInput) return null;
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(messageInput);
    range.collapse(false);
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(range);
    }
    lastComposerRange = range.cloneRange();
    return range;
  }

  function focusComposer(placeAtEnd = false) {
    if (!messageInput) return;
    messageInput.focus();
    if (placeAtEnd) {
      placeCaretAtEndOfComposer();
      return;
    }
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && isRangeInComposer(sel.getRangeAt(0))) {
      saveComposerRange();
      return;
    }
    if (lastComposerRange && isRangeInComposer(lastComposerRange)) {
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(lastComposerRange);
      }
      return;
    }
    placeCaretAtEndOfComposer();
  }

  function getSelectedRangeInComposer() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const liveRange = sel.getRangeAt(0);
      if (isRangeInComposer(liveRange)) {
        return liveRange;
      }
    }
    if (messageInput) messageInput.focus();
    if (lastComposerRange && isRangeInComposer(lastComposerRange)) {
      const restored = lastComposerRange.cloneRange();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(restored);
      }
      return restored;
    }
    return placeCaretAtEndOfComposer();
  }

  function countZwspBeforeOffset(str, offset) {
    let count = 0;
    const limit = Math.min(offset, str.length);
    for (let i = 0; i < limit; i++) {
      if (str[i] === '\u200B') count++;
    }
    return count;
  }

  function normalizeComposerDOM() {
    if (!messageInput) return;
    const sel = window.getSelection();
    let activeRange = (sel && sel.rangeCount > 0 && isRangeInComposer(sel.getRangeAt(0)))
      ? sel.getRangeAt(0).cloneRange()
      : null;
    let mutated = false;

    const rangeTouchesNode = (node) => Boolean(
      activeRange && (
        activeRange.startContainer === node ||
        activeRange.endContainer === node ||
        (node.nodeType === Node.ELEMENT_NODE && (node.contains(activeRange.startContainer) || node.contains(activeRange.endContainer)))
      )
    );

    const unwrapElement = (el) => {
      const parent = el.parentNode;
      if (!parent) return;
      const idxInParent = Array.prototype.indexOf.call(parent.childNodes, el);
      const childCount = el.childNodes.length;
      if (activeRange) {
        if (activeRange.startContainer === el) {
          activeRange.setStart(parent, idxInParent + activeRange.startOffset);
        } else if (activeRange.startContainer === parent && activeRange.startOffset > idxInParent) {
          activeRange.setStart(parent, activeRange.startOffset + Math.max(0, childCount - 1));
        }
        if (activeRange.endContainer === el) {
          activeRange.setEnd(parent, idxInParent + activeRange.endOffset);
        } else if (activeRange.endContainer === parent && activeRange.endOffset > idxInParent) {
          activeRange.setEnd(parent, activeRange.endOffset + Math.max(0, childCount - 1));
        }
      }
      while (el.firstChild) {
        parent.insertBefore(el.firstChild, el);
      }
      parent.removeChild(el);
      mutated = true;
    };

    const removeNodeCleanly = (node) => {
      const parent = node.parentNode;
      if (!parent) return;
      const idx = Array.prototype.indexOf.call(parent.childNodes, node);
      if (activeRange) {
        if (activeRange.startContainer === node || (node.nodeType === Node.ELEMENT_NODE && node.contains(activeRange.startContainer))) {
          activeRange.setStart(parent, idx);
        } else if (activeRange.startContainer === parent && activeRange.startOffset > idx) {
          activeRange.setStart(parent, activeRange.startOffset - 1);
        }
        if (activeRange.endContainer === node || (node.nodeType === Node.ELEMENT_NODE && node.contains(activeRange.endContainer))) {
          activeRange.setEnd(parent, idx);
        } else if (activeRange.endContainer === parent && activeRange.endOffset > idx) {
          activeRange.setEnd(parent, activeRange.endOffset - 1);
        }
      }
      parent.removeChild(node);
      mutated = true;
    };

    function cleanSubtree(container) {
      let i = 0;
      while (i < container.childNodes.length) {
        const child = container.childNodes[i];
        if (child.nodeType === Node.ELEMENT_NODE) {
          if (child.tagName === 'BR') {
            removeNodeCleanly(child);
            continue;
          }
          const fmtType = getComposerFormatType(child);
          if (!fmtType) {
            unwrapElement(child);
            continue;
          }
          // Flatten redundant nested identical format wrappers (e.g. <strong><strong>x</strong></strong>)
          if (findAncestorFormat(container, fmtType)) {
            unwrapElement(child);
            continue;
          }
          cleanSubtree(child);
          const hasVisibleText = getComposerPlainText(child).length > 0;
          if (!hasVisibleText && !rangeTouchesNode(child)) {
            removeNodeCleanly(child);
            continue;
          }
          if (child.childNodes.length === 0) {
            removeNodeCleanly(child);
            continue;
          }
        } else if (child.nodeType === Node.TEXT_NODE) {
          const raw = child.nodeValue || '';
          const stripped = raw.replace(/\u200B/g, '');
          if (stripped.length > 0 && raw.includes('\u200B')) {
            const wasCollapsed = Boolean(activeRange && activeRange.collapsed);
            const hasStart = Boolean(activeRange && activeRange.startContainer === child);
            const hasEnd = Boolean(activeRange && activeRange.endContainer === child);
            const nextStart = hasStart
              ? Math.max(0, activeRange.startOffset - countZwspBeforeOffset(raw, activeRange.startOffset))
              : 0;
            const nextEnd = hasEnd
              ? Math.max(0, activeRange.endOffset - countZwspBeforeOffset(raw, activeRange.endOffset))
              : 0;
            child.nodeValue = stripped;
            if (activeRange) {
              if (hasStart) activeRange.setStart(child, nextStart);
              if (hasEnd) {
                if (wasCollapsed && hasStart) {
                  activeRange.collapse(true);
                } else {
                  activeRange.setEnd(child, nextEnd);
                }
              }
            }
            mutated = true;
          } else if (raw.length === 0 && !(activeRange && (activeRange.startContainer === child || activeRange.endContainer === child))) {
            removeNodeCleanly(child);
            continue;
          } else if (stripped.length === 0 && raw.includes('\u200B') && !rangeTouchesNode(child)) {
            removeNodeCleanly(child);
            continue;
          }
        }
        i++;
      }

      // Merge adjacent text nodes and adjacent identical format elements
      let j = 0;
      while (j < container.childNodes.length - 1) {
        const curr = container.childNodes[j];
        const next = container.childNodes[j + 1];
        if (curr.nodeType === Node.TEXT_NODE && next.nodeType === Node.TEXT_NODE) {
          const prevLen = curr.nodeValue.length;
          const wasCollapsed = Boolean(activeRange && activeRange.collapsed);
          const startInCurr = Boolean(activeRange && activeRange.startContainer === curr);
          const endInCurr = Boolean(activeRange && activeRange.endContainer === curr);
          const startInNext = Boolean(activeRange && activeRange.startContainer === next);
          const endInNext = Boolean(activeRange && activeRange.endContainer === next);
          const startInContainerAtNext = Boolean(activeRange && activeRange.startContainer === container && activeRange.startOffset === j + 1);
          const endInContainerAtNext = Boolean(activeRange && activeRange.endContainer === container && activeRange.endOffset === j + 1);
          const savedStartOff = activeRange ? activeRange.startOffset : 0;
          const savedEndOff = activeRange ? activeRange.endOffset : 0;

          curr.nodeValue += next.nodeValue;
          container.removeChild(next);

          if (activeRange) {
            if (startInCurr) {
              activeRange.setStart(curr, savedStartOff);
            } else if (startInNext) {
              activeRange.setStart(curr, prevLen + savedStartOff);
            } else if (startInContainerAtNext) {
              activeRange.setStart(curr, prevLen);
            } else if (activeRange.startContainer === container && activeRange.startOffset > j + 1) {
              activeRange.setStart(container, savedStartOff - 1);
            }

            if (wasCollapsed && (startInCurr || startInNext || startInContainerAtNext)) {
              activeRange.collapse(true);
            } else if (endInCurr) {
              activeRange.setEnd(curr, savedEndOff);
            } else if (endInNext) {
              activeRange.setEnd(curr, prevLen + savedEndOff);
            } else if (endInContainerAtNext) {
              activeRange.setEnd(curr, prevLen);
            } else if (activeRange.endContainer === container && activeRange.endOffset > j + 1) {
              activeRange.setEnd(container, savedEndOff - 1);
            }
          }
          mutated = true;
          continue;
        }
        if (curr.nodeType === Node.ELEMENT_NODE && next.nodeType === Node.ELEMENT_NODE) {
          const currFmt = getComposerFormatType(curr);
          const nextFmt = getComposerFormatType(next);
          if (currFmt && currFmt === nextFmt) {
            const oldChildCount = curr.childNodes.length;
            if (activeRange) {
              if (activeRange.startContainer === next) {
                activeRange.setStart(curr, oldChildCount + activeRange.startOffset);
              }
              if (activeRange.endContainer === next) {
                activeRange.setEnd(curr, oldChildCount + activeRange.endOffset);
              }
              if (activeRange.startContainer === container && activeRange.startOffset > j + 1) {
                activeRange.setStart(container, activeRange.startOffset - 1);
              }
              if (activeRange.endContainer === container && activeRange.endOffset > j + 1) {
                activeRange.setEnd(container, activeRange.endOffset - 1);
              }
            }
            while (next.firstChild) {
              curr.appendChild(next.firstChild);
            }
            container.removeChild(next);
            mutated = true;
            cleanSubtree(curr);
            continue;
          }
        }
        j++;
      }
    }

    for (let pass = 0; pass < 6; pass++) {
      const beforeMutated = mutated;
      mutated = false;
      cleanSubtree(messageInput);
      if (!mutated && pass > 0) break;
      if (!mutated && !beforeMutated) break;
      if (!mutated) break;
    }

    if (activeRange && sel && document.activeElement === messageInput) {
      try {
        sel.removeAllRanges();
        sel.addRange(activeRange);
        lastComposerRange = activeRange.cloneRange();
      } catch (_) {}
    }
  }

  function updateComposerCounterAndTyping() {
    const serialized = serializeComposerToTokens();
    const len = serialized.length;
    charCounter.innerText = `${len} / 350`;

    if (len >= 350) {
      charCounter.className = 'char-counter limit';
    } else if (len >= 300) {
      charCounter.className = 'char-counter warning';
    } else {
      charCounter.className = 'char-counter';
    }

    // Emit typing indicator throttled
    const now = Date.now();
    if (now - state.lastTypingSent > 2500) {
      state.lastTypingSent = now;
      socket.emit('typing:update', { isTyping: len > 0 });
    }
  }

  function clearComposer() {
    if (!messageInput) return;
    messageInput.innerHTML = '';
    lastComposerRange = null;
    charCounter.innerText = '0 / 350';
    charCounter.className = 'char-counter';
    syncComposerFormatButtons();
  }

  function getRangeSerializedLength(range) {
    if (!range || range.collapsed) return 0;
    const frag = range.cloneContents();
    return serializeComposerToTokens(frag).length;
  }

  function getPendingFormatOverheadAtCaret(node) {
    let overhead = 0;
    let cur = node;
    while (cur && cur !== messageInput) {
      const fmtType = getComposerFormatType(cur);
      if (fmtType && getComposerPlainText(cur).length === 0) {
        const cfg = COMPOSER_FORMAT_MAP[fmtType];
        overhead += cfg.open.length + cfg.close.length;
      }
      cur = cur.parentNode;
    }
    return overhead;
  }

  messageInput.addEventListener('beforeinput', (e) => {
    if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') {
      e.preventDefault();
      return;
    }
    if ((e.inputType === 'insertText' || e.inputType === 'insertReplacementText' || e.inputType === 'insertFromDrop') && !e.isComposing) {
      let incoming = typeof e.data === 'string' ? e.data : '';
      if (!incoming && e.dataTransfer) {
        incoming = e.dataTransfer.getData('text/plain') || '';
      }
      incoming = incoming.replace(/[\r\n]+/g, ' ');
      const sel = window.getSelection();
      const range = (sel && sel.rangeCount > 0 && isRangeInComposer(sel.getRangeAt(0)))
        ? sel.getRangeAt(0)
        : null;
      const currentLen = serializeComposerToTokens().length;
      const selectedLen = range && !range.collapsed ? getRangeSerializedLength(range) : 0;
      const overhead = range ? getPendingFormatOverheadAtCaret(range.startContainer) : 0;
      if (currentLen - selectedLen + incoming.length + overhead > 350) {
        e.preventDefault();
        showToast('Message exceeds 350 character limit.', 'error');
      }
    }
  });

  messageInput.addEventListener('paste', (e) => {
    e.preventDefault();
    const raw = (e.clipboardData || window.clipboardData)?.getData('text/plain') || '';
    const cleanText = raw.replace(/[\r\n]+/g, ' ');
    if (!cleanText) return;

    const range = getSelectedRangeInComposer();
    if (!range) return;

    const currentLen = serializeComposerToTokens().length;
    const selectedLen = range.collapsed ? 0 : getRangeSerializedLength(range);
    const overhead = getPendingFormatOverheadAtCaret(range.startContainer);
    const remaining = 350 - (currentLen - selectedLen + overhead);
    if (remaining <= 0) {
      showToast('Message exceeds 350 character limit.', 'error');
      return;
    }

    const toInsert = cleanText.length > remaining ? cleanText.slice(0, remaining) : cleanText;
    if (cleanText.length > remaining) {
      showToast('Pasted text trimmed to fit 350 character limit.', 'warning', 2200);
    }

    if (!range.collapsed) {
      range.deleteContents();
    }
    const textNode = document.createTextNode(toInsert);
    range.insertNode(textNode);
    range.setStartAfter(textNode);
    range.collapse(true);
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(range);
    }

    normalizeComposerDOM();
    saveComposerRange();
    syncComposerFormatButtons();
    updateComposerCounterAndTyping();
  });

  messageInput.addEventListener('input', () => {
    normalizeComposerDOM();
    saveComposerRange();
    syncComposerFormatButtons();
    updateComposerCounterAndTyping();
  });

  messageInput.addEventListener('blur', () => {
    saveComposerRange();
    socket.emit('typing:update', { isTyping: false });
  });

  ['keyup', 'mouseup', 'touchend', 'focus'].forEach(evtName => {
    messageInput.addEventListener(evtName, () => {
      saveComposerRange();
      syncComposerFormatButtons();
    });
  });

  document.addEventListener('selectionchange', () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && isRangeInComposer(sel.getRangeAt(0))) {
      saveComposerRange();
      syncComposerFormatButtons();
    }
  });

  // --- Photo Attachment & Plus Popup Handling ---
  if (plusBtn && actionsPopup) {
    plusBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = actionsPopup.classList.contains('hidden');
      actionsPopup.classList.toggle('hidden');
      if (willOpen) {
        SoundFX.menuOpen();
      } else {
        SoundFX.menuClose();
      }
    });

    document.addEventListener('click', (e) => {
      if (!actionsPopup.contains(e.target) && e.target !== plusBtn) {
        if (!actionsPopup.classList.contains('hidden')) {
          SoundFX.menuClose();
        }
        actionsPopup.classList.add('hidden');
      }
    });
  }

  attachBtn.addEventListener('click', () => {
    SoundFX.click();
    if (actionsPopup) actionsPopup.classList.add('hidden');
    fileInput.click();
  });

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) handleSelectedFile(file);
  });

  // Drag and Drop photos directly into chat
  ['dragenter', 'dragover'].forEach(eventName => {
    chatViewport.addEventListener(eventName, (e) => {
      e.preventDefault();
      chatViewport.style.background = 'rgba(56, 189, 248, 0.05)';
    });
  });

  ['dragleave', 'drop'].forEach(eventName => {
    chatViewport.addEventListener(eventName, (e) => {
      e.preventDefault();
      chatViewport.style.background = '';
    });
  });

  chatViewport.addEventListener('drop', (e) => {
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (isFlexibleImageFile(file)) {
        handleSelectedFile(file);
      } else {
        showPhotoLimitReminder('type', { target: 'chat' });
      }
    }
  });

  async function handleSelectedFile(file) {
    if (!isFlexibleImageFile(file)) {
      showPhotoLimitReminder('type', { target: 'chat' });
      fileInput.value = '';
      return;
    }

    let preparedFile = file;
    if (file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes((file.type || '').toLowerCase())) {
      if (file.size > 5 * 1024 * 1024) {
        showToast('Optimizing your photo so it fits under 5 MB smoothly...', 'info', 2500);
      }
      preparedFile = await compressImageFileIfNeeded(file, { target: 'chat', maxBytes: 4.5 * 1024 * 1024 });
    }

    // Reject only if even compressed/raw file still exceeds 20 MB server ceiling
    if (preparedFile.size > 20 * 1024 * 1024) {
      showPhotoLimitReminder('size', { target: 'chat', sizeBytes: preparedFile.size });
      fileInput.value = '';
      return;
    }

    state.stagedFile = preparedFile;
    state.stagedFileUrl = URL.createObjectURL(preparedFile);

    previewImage.src = state.stagedFileUrl;
    previewFilename.innerText = preparedFile.name;
    previewFilesize.innerText = (preparedFile.size / (1024 * 1024)).toFixed(2) + ' MB';
    SoundFX.attach();
    attachmentBar.classList.remove('hidden');
    focusComposer();
  }

  cancelAttachmentBtn.addEventListener('click', clearAttachment);

  function clearAttachment(silent = false) {
    const hadAttachment = Boolean(state.stagedFile || state.stagedFileUrl);
    if (!silent && hadAttachment) {
      SoundFX.detach();
    }
    if (state.stagedFileUrl) {
      URL.revokeObjectURL(state.stagedFileUrl);
    }
    state.stagedFile = null;
    state.stagedFileUrl = null;
    fileInput.value = '';
    attachmentBar.classList.add('hidden');
  }

  // --- Reply System Actions ---
  function startReply(msg) {
    if (!msg || !msg.id) return;
    state.replyTo = {
      id: msg.id,
      username: msg.username || 'Guest',
      color: msg.color || '#f59e0b',
      text: msg.text || '',
      imageUrl: msg.imageUrl || null
    };

    replyBarAccent.style.backgroundColor = state.replyTo.color;
    replyBarTarget.textContent = `Replying to ${state.replyTo.username}`;
    replyBarTarget.style.color = state.replyTo.color;

    let snippet = '';
    if (state.replyTo.text) {
      snippet = state.replyTo.text.length > 80 
        ? state.replyTo.text.substring(0, 80) + '...' 
        : state.replyTo.text;
      if (state.replyTo.imageUrl) {
        snippet += ' [Photo]';
      }
    } else if (state.replyTo.imageUrl) {
      snippet = '[Photo]';
    } else {
      snippet = '...';
    }

    const safeSnippet = snippet
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');

    if (state.replyTo.imageUrl) {
      replyBarSnippet.innerHTML = `${Icons.camera} <span>${safeSnippet}</span>`;
    } else {
      replyBarSnippet.textContent = snippet;
    }

    replyPreviewBar.classList.remove('hidden');
    focusComposer();
    SoundFX.click();
  }

  function clearReply() {
    if (!state.replyTo) return;
    state.replyTo = null;
    replyPreviewBar.classList.add('hidden');
    SoundFX.detach();
  }

  cancelReplyBtn.addEventListener('click', clearReply);

  messageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.replyTo) {
      clearReply();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!e.shiftKey && !state.isUploading) {
        if (serializeComposerToTokens().trim() || state.stagedFile) {
          SoundFX.sendSuccess();
          handleSendMessage();
        }
      }
    }
  });

  const sendBtnIconHtml = `
    <span class="send-btn-icon">
      <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
        <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
      </svg>
    </span>
    <span class="send-btn-label">
      <span>Swipe</span>
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <line x1="5" y1="12" x2="19" y2="12"/>
        <polyline points="12 5 19 12 12 19"/>
      </svg>
    </span>
  `;

  // --- Slowmode Cooldown Timer UI ---
  function triggerCooldownDisplay(seconds) {
    sendBtn.disabled = true;
    sendBtn.classList.add('countdown');
    let rem = seconds;
    sendBtn.innerHTML = `${Icons.timer} <span>${rem}s</span>`;
    const interval = setInterval(() => {
      rem--;
      if (rem <= 0) {
        clearInterval(interval);
        sendBtn.disabled = false;
        sendBtn.classList.remove('countdown');
        sendBtn.innerHTML = sendBtnIconHtml;
      } else {
        sendBtn.innerHTML = `${Icons.timer} <span>${rem}s</span>`;
      }
    }, 1000);
  }

  // --- Message Dispatch Engine ---
  async function handleSendMessage() {
    normalizeComposerDOM();
    const text = serializeComposerToTokens().trim();

    if (!text && !state.stagedFile) return;

    if (text.length > 350) {
      showToast('Message exceeds 350 character limit.', 'error');
      return;
    }

    let uploadedImageUrl = null;

    // Handle photo upload if attached
    if (state.stagedFile) {
      try {
        state.isUploading = true;
        sendBtn.disabled = true;
        sendBtn.innerHTML = `${Icons.upload} <span>Sending...</span>`;

        const formData = new FormData();
        formData.append('photo', state.stagedFile);

        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: {
            'x-client-id': state.clientToken
          },
          body: formData
        });

        const data = await res.json();
        if (!res.ok) {
          const err = new Error(data.error || 'We could not share that photo right now.');
          err.status = res.status;
          err.code = data.code || '';
          throw err;
        }

        uploadedImageUrl = data.imageUrl;
      } catch (uploadErr) {
        const reminderKind = (uploadErr.status === 429 || uploadErr.code === 'COOLDOWN')
          ? 'cooldown'
          : (uploadErr.code === 'LIMIT_FILE_SIZE' ? 'size' : (uploadErr.code === 'INVALID_FILE_TYPE' ? 'type' : 'server'));
        showPhotoLimitReminder(reminderKind, { target: 'chat', message: uploadErr.message });
        state.isUploading = false;
        sendBtn.disabled = false;
        sendBtn.innerHTML = sendBtnIconHtml;
        return;
      }
    }

    // Emit message to World Chat (tracking 5-second cooldown when a non-default Mood was used)
    const sentMood = state.messageMood || 'default';
    socket.emit('chat:send', {
      text,
      imageUrl: uploadedImageUrl,
      styleVariant: sentMood,
      replyToId: state.replyTo ? state.replyTo.id : null
    });

    if (sentMood !== 'default') {
      startMoodCooldown(5);
    }

    // Reset input states
    clearComposer();
    setMessageMood('default');
    clearAttachment(true);
    if (state.replyTo) {
      state.replyTo = null;
      replyPreviewBar.classList.add('hidden');
    }

    state.isUploading = false;
    sendBtn.disabled = false;
    sendBtn.innerHTML = sendBtnIconHtml;
    sendBtn.style.transform = 'translateY(-50%)';
    focusComposer();
  }

  // --- Message Beautifier Engine & 5s Mood Cooldown ---
  let moodCooldownUntil = 0;
  let moodCooldownInterval = null;

  function updateMoodCooldownUI() {
    const remainingMs = Math.max(0, moodCooldownUntil - Date.now());
    const remSec = Math.ceil(remainingMs / 1000);
    const onCooldown = remSec > 0;

    if (beautifyMoodCooldown) {
      beautifyMoodCooldown.classList.toggle('hidden', !onCooldown);
      beautifyMoodCooldown.textContent = onCooldown ? `${remSec}s cooldown` : '';
    }
    if (beautifyMoodRow) {
      beautifyMoodRow.querySelectorAll('.beautify-mood-btn').forEach(btn => {
        const isSpecial = btn.dataset.mood !== 'default';
        btn.classList.toggle('is-cooldown', onCooldown && isSpecial);
      });
    }
    if (!onCooldown && moodCooldownInterval) {
      clearInterval(moodCooldownInterval);
      moodCooldownInterval = null;
    }
  }

  function startMoodCooldown(seconds = 5) {
    const sec = Math.max(1, Number(seconds) || 5);
    moodCooldownUntil = Date.now() + sec * 1000;
    updateMoodCooldownUI();
    if (moodCooldownInterval) clearInterval(moodCooldownInterval);
    moodCooldownInterval = setInterval(updateMoodCooldownUI, 250);
  }

  function setMessageMood(mood) {
    const target = mood || 'default';
    if (target !== 'default' && Date.now() < moodCooldownUntil) {
      const waitSec = Math.ceil((moodCooldownUntil - Date.now()) / 1000);
      showToast(`Message Card Mood cooldown: ready in ${waitSec}s (Clean messages stay instant).`, 'warning', 2200);
      return;
    }
    state.messageMood = target;
    if (beautifyMoodRow) {
      beautifyMoodRow.querySelectorAll('.beautify-mood-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mood === state.messageMood);
      });
    }
    if (beautifyMoodDot) {
      beautifyMoodDot.classList.toggle('hidden', state.messageMood === 'default');
    }
  }

  function splitRangeBoundaryTextNodes(range) {
    if (!range || range.collapsed) return;

    if (range.startContainer === range.endContainer && range.startContainer.nodeType === Node.TEXT_NODE) {
      let node = range.startContainer;
      const startOff = range.startOffset;
      const endOff = range.endOffset;
      if (endOff < node.nodeValue.length) {
        node.splitText(endOff);
      }
      if (startOff > 0) {
        node = node.splitText(startOff);
      }
      range.setStart(node, 0);
      range.setEnd(node, node.nodeValue.length);
      return;
    }

    if (range.endContainer.nodeType === Node.TEXT_NODE) {
      const endNode = range.endContainer;
      if (range.endOffset > 0 && range.endOffset < endNode.nodeValue.length) {
        endNode.splitText(range.endOffset);
      } else if (range.endOffset === 0) {
        range.setEndBefore(endNode);
      }
    }

    if (range.startContainer.nodeType === Node.TEXT_NODE) {
      const startNode = range.startContainer;
      if (range.startOffset > 0 && range.startOffset < startNode.nodeValue.length) {
        const right = startNode.splitText(range.startOffset);
        range.setStart(right, 0);
      } else if (range.startOffset === startNode.nodeValue.length) {
        range.setStartAfter(startNode);
      }
    }
  }

  function getSelectedTextNodesInRange(range) {
    const nodes = [];
    if (!range || range.collapsed || !messageInput) return nodes;
    const walker = document.createTreeWalker(messageInput, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue || node.nodeValue.replace(/\u200B/g, '').length === 0) continue;
      try {
        if (range.comparePoint(node, 0) === 0 && range.comparePoint(node, node.nodeValue.length) === 0) {
          nodes.push(node);
        }
      } catch (_) {}
    }
    return nodes;
  }

  function removeFormatFromTextNode(textNode, type) {
    const fmtEl = findAncestorFormat(textNode, type);
    if (!fmtEl) return;

    let branch = textNode;
    let parent = branch.parentNode;
    while (parent && parent !== messageInput) {
      const nextParent = parent.parentNode;
      if (branch.previousSibling || branch.nextSibling) {
        const beforeSiblings = [];
        while (branch.previousSibling) {
          beforeSiblings.unshift(parent.removeChild(branch.previousSibling));
        }
        const afterSiblings = [];
        while (branch.nextSibling) {
          afterSiblings.push(parent.removeChild(branch.nextSibling));
        }
        if (beforeSiblings.length) {
          const beforeClone = parent.cloneNode(false);
          beforeSiblings.forEach(s => beforeClone.appendChild(s));
          nextParent.insertBefore(beforeClone, parent);
        }
        if (afterSiblings.length) {
          const afterClone = parent.cloneNode(false);
          afterSiblings.forEach(s => afterClone.appendChild(s));
          nextParent.insertBefore(afterClone, parent.nextSibling);
        }
      }
      if (parent === fmtEl) break;
      branch = parent;
      parent = nextParent;
    }

    if (fmtEl.parentNode) {
      while (fmtEl.firstChild) {
        fmtEl.parentNode.insertBefore(fmtEl.firstChild, fmtEl);
      }
      fmtEl.parentNode.removeChild(fmtEl);
    }
  }

  function getFormatChainBetween(innerNode, outerStopEl) {
    const chain = [];
    let cur = innerNode;
    while (cur && cur !== outerStopEl && cur !== messageInput) {
      const fmtType = getComposerFormatType(cur);
      if (fmtType) chain.unshift(fmtType);
      cur = cur.parentNode;
    }
    return chain;
  }

  function insertNodeAtCollapsedRange(range, node) {
    if (range.startContainer.nodeType === Node.TEXT_NODE) {
      const textNode = range.startContainer;
      const offset = range.startOffset;
      if (offset > 0 && offset < textNode.nodeValue.length) {
        const right = textNode.splitText(offset);
        textNode.parentNode.insertBefore(node, right);
      } else if (offset === 0) {
        textNode.parentNode.insertBefore(node, textNode);
      } else {
        textNode.parentNode.insertBefore(node, textNode.nextSibling);
      }
      return;
    }
    range.insertNode(node);
  }

  function syncComposerFormatButtons() {
    if (!beautifyPopover) return;
    const buttons = beautifyPopover.querySelectorAll('.beautify-tool-btn[data-format]');
    if (!buttons.length) return;

    const sel = window.getSelection();
    let range = null;
    if (sel && sel.rangeCount > 0 && isRangeInComposer(sel.getRangeAt(0))) {
      range = sel.getRangeAt(0);
    } else if (lastComposerRange && isRangeInComposer(lastComposerRange)) {
      range = lastComposerRange;
    }

    const activeFormats = new Set();
    if (range) {
      if (range.collapsed) {
        let cur = range.startContainer;
        while (cur && cur !== messageInput) {
          const fmt = getComposerFormatType(cur);
          if (fmt) activeFormats.add(fmt);
          cur = cur.parentNode;
        }
      } else {
        const probeRange = range.cloneRange();
        const walker = document.createTreeWalker(messageInput, NodeFilter.SHOW_TEXT);
        const selectedNodes = [];
        let node;
        while ((node = walker.nextNode())) {
          if (!node.nodeValue || node.nodeValue.replace(/\u200B/g, '').length === 0) continue;
          try {
            if (probeRange.intersectsNode(node)) {
              selectedNodes.push(node);
            }
          } catch (_) {}
        }
        if (selectedNodes.length > 0) {
          Object.keys(COMPOSER_FORMAT_MAP).forEach(fmt => {
            if (selectedNodes.every(n => Boolean(findAncestorFormat(n, fmt)))) {
              activeFormats.add(fmt);
            }
          });
        }
      }
    }

    buttons.forEach(btn => {
      btn.classList.toggle('active', activeFormats.has(btn.dataset.format));
    });
  }

  function applyComposerFormat(type) {
    if (!COMPOSER_FORMAT_MAP[type] || !messageInput) return;

    const range = getSelectedRangeInComposer();
    if (!range) return;
    const sel = window.getSelection();

    if (!range.collapsed) {
      const snapshotHtml = messageInput.innerHTML;
      const snapshotRange = range.cloneRange();

      splitRangeBoundaryTextNodes(range);
      const selectedNodes = getSelectedTextNodesInRange(range);
      if (selectedNodes.length === 0) {
        syncComposerFormatButtons();
        return;
      }

      const allFormatted = selectedNodes.every(t => Boolean(findAncestorFormat(t, type)));
      if (allFormatted) {
        selectedNodes.forEach(t => removeFormatFromTextNode(t, type));
      } else {
        selectedNodes.forEach(t => {
          if (!findAncestorFormat(t, type)) {
            const wrapper = createFormatElement(type);
            t.parentNode.insertBefore(wrapper, t);
            wrapper.appendChild(t);
          }
        });
      }

      const firstNode = selectedNodes[0];
      const lastNode = selectedNodes[selectedNodes.length - 1];
      const nextRange = document.createRange();
      nextRange.setStart(firstNode, 0);
      nextRange.setEnd(lastNode, lastNode.nodeValue.length);
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(nextRange);
      }

      normalizeComposerDOM();

      if (!allFormatted && serializeComposerToTokens().length > 350) {
        messageInput.innerHTML = snapshotHtml;
        if (sel) {
          sel.removeAllRanges();
          try {
            sel.addRange(snapshotRange);
          } catch (_) {
            placeCaretAtEndOfComposer();
          }
        }
        saveComposerRange();
        syncComposerFormatButtons();
        showToast('Formatted text exceeds 350 character limit.', 'error');
        return;
      }

      saveComposerRange();
      syncComposerFormatButtons();
      updateComposerCounterAndTyping();
      SoundFX.click();
      return;
    }

    // Collapsed caret: toggle active tag ON or OFF/exit
    const fmtEl = findAncestorFormat(range.startContainer, type);
    if (fmtEl) {
      if (getComposerPlainText(fmtEl).length === 0) {
        // Empty active marker (<tag>\u200B</tag> or wrapper around other empty tags)
        const hasChildElement = Array.from(fmtEl.childNodes).some(n => n.nodeType === Node.ELEMENT_NODE);
        const parent = fmtEl.parentNode;
        const idx = Array.prototype.indexOf.call(parent.childNodes, fmtEl);
        if (hasChildElement) {
          while (fmtEl.firstChild) {
            parent.insertBefore(fmtEl.firstChild, fmtEl);
          }
          parent.removeChild(fmtEl);
        } else {
          parent.removeChild(fmtEl);
          if (parent !== messageInput) {
            const zwsp = document.createTextNode('\u200B');
            parent.insertBefore(zwsp, parent.childNodes[idx] || null);
            const r = document.createRange();
            r.setStart(zwsp, 1);
            r.collapse(true);
            if (sel) {
              sel.removeAllRanges();
              sel.addRange(r);
            }
          } else {
            const r = document.createRange();
            r.setStart(parent, Math.min(idx, parent.childNodes.length));
            r.collapse(true);
            if (sel) {
              sel.removeAllRanges();
              sel.addRange(r);
            }
          }
        }
      } else {
        const preRange = document.createRange();
        preRange.setStart(fmtEl, 0);
        preRange.setEnd(range.startContainer, range.startOffset);
        const beforeLen = preRange.toString().replace(/\u200B/g, '').length;
        const totalLen = getComposerPlainText(fmtEl).length;

        if (beforeLen === totalLen || beforeLen === 0) {
          // Step caret outside of fmtEl while preserving any inner sibling formats
          const innerFormats = getFormatChainBetween(range.startContainer, fmtEl);
          const caretText = document.createTextNode('\u200B');
          let insertNode = caretText;
          for (let k = innerFormats.length - 1; k >= 0; k--) {
            const wrapper = createFormatElement(innerFormats[k]);
            wrapper.appendChild(insertNode);
            insertNode = wrapper;
          }
          if (beforeLen === totalLen) {
            fmtEl.parentNode.insertBefore(insertNode, fmtEl.nextSibling);
          } else {
            fmtEl.parentNode.insertBefore(insertNode, fmtEl);
          }
          const r = document.createRange();
          r.setStart(caretText, 1);
          r.collapse(true);
          if (sel) {
            sel.removeAllRanges();
            sel.addRange(r);
          }
        } else {
          // Caret strictly inside word: unwrap only this format layer cleanly
          const parent = fmtEl.parentNode;
          while (fmtEl.firstChild) {
            parent.insertBefore(fmtEl.firstChild, fmtEl);
          }
          parent.removeChild(fmtEl);
          if (sel) {
            sel.removeAllRanges();
            sel.addRange(range);
          }
        }
      }
    } else {
      if (serializeComposerToTokens().length >= 350) {
        showToast('Message exceeds 350 character limit.', 'error');
        return;
      }
      const newEl = createFormatElement(type);
      const zwsp = document.createTextNode('\u200B');
      newEl.appendChild(zwsp);
      insertNodeAtCollapsedRange(range, newEl);

      const nextRange = document.createRange();
      nextRange.setStart(zwsp, 1);
      nextRange.collapse(true);
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(nextRange);
      }
    }

    normalizeComposerDOM();
    saveComposerRange();
    syncComposerFormatButtons();
    updateComposerCounterAndTyping();
    SoundFX.click();
  }

  /*
   * Message Beautifier & Noto Emoji Tray Controls
   * Applies live WYSIWYG rich-text formatting in the composer, inserts curated
   * Noto Color Emojis at the composer cursor, and tags messages with
   * calm/spotlight/greeting presentation moods before send.
   */
  function insertEmojiAtCursor(emoji) {
    const range = getSelectedRangeInComposer();
    if (!range) return;

    const currentLen = serializeComposerToTokens().length;
    const selectedLen = range.collapsed ? 0 : getRangeSerializedLength(range);
    const overhead = getPendingFormatOverheadAtCaret(range.startContainer);
    if (currentLen - selectedLen + emoji.length + overhead > 350) {
      showToast('Message exceeds 350 character limit.', 'error');
      return;
    }

    if (!range.collapsed) {
      range.deleteContents();
    }
    const emojiNode = document.createTextNode(emoji);
    insertNodeAtCollapsedRange(range, emojiNode);

    const nextRange = document.createRange();
    nextRange.setStartAfter(emojiNode);
    nextRange.collapse(true);
    const sel = window.getSelection();
    if (sel) {
      sel.removeAllRanges();
      sel.addRange(nextRange);
    }

    normalizeComposerDOM();
    saveComposerRange();
    syncComposerFormatButtons();
    updateComposerCounterAndTyping();
    SoundFX.click();
  }

  if (beautifyEmojiRow) {
    beautifyEmojiRow.innerHTML = '';
    NOTO_CHAT_EMOJIS.forEach(emoji => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'emoji-insert-btn';
      btn.innerText = emoji;
      btn.title = `Insert ${emoji}`;
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
      });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        insertEmojiAtCursor(emoji);
      });
      beautifyEmojiRow.appendChild(btn);
    });
  }

  if (beautifyBtn && beautifyPopover) {
    beautifyBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
    });

    beautifyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isHidden = beautifyPopover.classList.contains('hidden');
      if (isHidden) {
        SoundFX.menuOpen();
        beautifyPopover.classList.remove('hidden');
        beautifyBtn.classList.add('active');
        beautifyBtn.setAttribute('aria-expanded', 'true');
        syncComposerFormatButtons();
      } else {
        SoundFX.menuClose();
        beautifyPopover.classList.add('hidden');
        beautifyBtn.classList.remove('active');
        beautifyBtn.setAttribute('aria-expanded', 'false');
      }
    });

    beautifyPopover.querySelectorAll('.beautify-tool-btn').forEach(btn => {
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
      });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        applyComposerFormat(btn.dataset.format);
      });
    });

    if (beautifyMoodRow) {
      beautifyMoodRow.querySelectorAll('.beautify-mood-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          SoundFX.click();
          setMessageMood(btn.dataset.mood);
        });
      });
    }

    document.addEventListener('click', (e) => {
      if (beautifyWrapper && !beautifyWrapper.contains(e.target) && !beautifyPopover.classList.contains('hidden')) {
        beautifyPopover.classList.add('hidden');
        beautifyBtn.classList.remove('active');
        beautifyBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  // --- Swipe-to-Send Gesture Engine & Click Feedback ---
  let swipeClickCount = 0;
  let swipeHintTimeout = null;
  let isDraggingSend = false;
  let startDragX = 0;
  let currentDragX = 0;
  let maxDragDistance = 0;
  let hasMovedSignificantly = false;

  sendBtn.addEventListener('pointerdown', (e) => {
    if (sendBtn.disabled || state.isUploading || sendBtn.classList.contains('countdown')) return;
    
    SoundFX.swipeStart();

    // Capture pointer for continuous drag tracking
    sendBtn.setPointerCapture(e.pointerId);
    isDraggingSend = true;
    hasMovedSignificantly = false;
    startDragX = e.clientX;
    currentDragX = 0;

    const bubbleWidth = chatInputBubble.clientWidth;
    const btnWidth = sendBtn.offsetWidth;
    maxDragDistance = Math.max(0, bubbleWidth - btnWidth - 10);

    sendBtn.classList.add('is-dragging');
    sendBtn.classList.remove('swipe-hint');
    clearTimeout(swipeHintTimeout);
  });

  window.addEventListener('pointermove', (e) => {
    if (!isDraggingSend) return;

    const deltaX = e.clientX - startDragX;
    if (Math.abs(deltaX) > 6) {
      hasMovedSignificantly = true;
    }

    currentDragX = Math.max(0, Math.min(deltaX, maxDragDistance));
    sendBtn.style.transform = `translateY(-50%) translateX(${currentDragX}px)`;
  });

  function endSendDrag(e) {
    if (!isDraggingSend) return;
    isDraggingSend = false;
    sendBtn.classList.remove('is-dragging');

    try {
      if (e && e.pointerId !== undefined && sendBtn.hasPointerCapture(e.pointerId)) {
        sendBtn.releasePointerCapture(e.pointerId);
      }
    } catch (_) {}

    // Check if swiped >= 85% of total travel distance
    if (maxDragDistance > 0 && currentDragX >= maxDragDistance * 0.85) {
      // Swiped successfully across the input field!
      SoundFX.sendSuccess();
      sendBtn.style.transform = 'translateY(-50%) translateX(0px)';
      swipeClickCount = 0;
      handleSendMessage();
    } else {
      // Rebound back to far left starting position
      sendBtn.style.transform = 'translateY(-50%) translateX(0px)';

      // If user merely clicked instead of swiping
      if (!hasMovedSignificantly) {
        handleSendBtnClick();
      }
    }
  }

  sendBtn.addEventListener('pointerup', endSendDrag);
  sendBtn.addEventListener('pointercancel', endSendDrag);

  function handleSendBtnClick() {
    swipeClickCount++;
    SoundFX.swipeHint();

    // 1st click: show inline hint with rightward nudge animation
    sendBtn.classList.add('swipe-hint');
    clearTimeout(swipeHintTimeout);
    swipeHintTimeout = setTimeout(() => {
      sendBtn.classList.remove('swipe-hint');
    }, 2200);

    // 2nd+ click: if user still clicked, display educational popup modal
    if (swipeClickCount >= 2) {
      const isDismissed = safeStorageGet('wc_dismiss_swipe_notice') === 'true';
      if (!isDismissed && swipeNoticeModal) {
        SoundFX.modalOpen();
        swipeNoticeModal.classList.remove('hidden');
      }
    }
  }

  // --- Swipe Notice Modal Controls ---
  function closeSwipeNotice() {
    SoundFX.modalClose();
    if (dismissSwipeNoticeCb && dismissSwipeNoticeCb.checked) {
      safeStorageSet('wc_dismiss_swipe_notice', 'true');
    }
    if (swipeNoticeModal) {
      swipeNoticeModal.classList.add('hidden');
    }
  }

  if (closeSwipeNoticeBtn) closeSwipeNoticeBtn.addEventListener('click', closeSwipeNotice);
  if (confirmSwipeNoticeBtn) confirmSwipeNoticeBtn.addEventListener('click', closeSwipeNotice);
  if (swipeNoticeModal) {
    swipeNoticeModal.addEventListener('click', (e) => {
      if (e.target === swipeNoticeModal) {
        closeSwipeNotice();
      }
    });
  }

  // Desktop Enter key shortcut
  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (serializeComposerToTokens().trim() || state.stagedFile) {
      SoundFX.sendSuccess();
    }
    handleSendMessage();
  });

  // --- Header Toggles ---
  toggleSoundBtn.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    safeStorageSet('wc_sound', state.soundEnabled ? 'true' : 'false');
    updateTogglesUI();
    if (state.soundEnabled) {
      SoundFX.toggleOn(true);
    } else {
      SoundFX.toggleOff();
    }
    showToast(state.soundEnabled ? 'Sound alerts enabled' : 'Sound muted');
  });

  if (toggleIdleNotifBtn) {
    toggleIdleNotifBtn.addEventListener('click', () => {
      state.idleNotifEnabled = !state.idleNotifEnabled;
      safeStorageSet('wc_idle_notif', state.idleNotifEnabled ? 'true' : 'false');
      updateTogglesUI();
      if (state.idleNotifEnabled) {
        SoundFX.toggleOn();
        maybeRequestBrowserNotifPermission();
      } else {
        SoundFX.toggleOff();
        hideIdleNotifPop();
      }
      showToast(state.idleNotifEnabled ? 'Idle pop notifications enabled' : 'Idle pop notifications paused');
    });
  }

  toggleBlurBtn.addEventListener('click', () => {
    state.safeMode = !state.safeMode;
    safeStorageSet('wc_safemode', state.safeMode ? 'true' : 'false');
    updateTogglesUI();
    if (state.safeMode) {
      SoundFX.toggleOn();
    } else {
      SoundFX.toggleOff();
    }
    showToast(state.safeMode ? 'Safe mode on: photos are blurred' : 'Safe mode off: photos visible');
  });

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const nextTheme = state.theme === 'neomorphism-light' ? 'neomorphism-dark' : 'neomorphism-light';
      SoundFX.themeSwitch();
      applyTheme(nextTheme);
      showToast(
        nextTheme === 'neomorphism-light'
          ? 'Switched to Neomorphism Light (Serene Alabaster)'
          : 'Switched to Neomorphism Dark (Midnight Harbor)'
      );
    });
  }

  if (toggleStreakStyleBtn) {
    toggleStreakStyleBtn.addEventListener('click', () => {
      const nextStyle = getStreakStyleKey(state.streakStyle) === 'orbit-rays' ? 'flame' : 'orbit-rays';
      applyStreakStyle(nextStyle);
      if (nextStyle === 'orbit-rays') {
        SoundFX.toggleOn();
        showToast('Streak Style: Orbit Rays');
      } else {
        SoundFX.toggleOff();
        showToast('Streak Style: Flame');
      }
    });
  }

  // --- Profile Dropdown Toggle ---
  profileBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isExpanded = !profileDropdownMenu.classList.contains('hidden');
    if (isExpanded) {
      SoundFX.menuClose();
      profileDropdownMenu.classList.add('hidden');
      profileBtn.classList.remove('active');
      profileBtn.setAttribute('aria-expanded', 'false');
    } else {
      SoundFX.menuOpen();
      profileDropdownMenu.classList.remove('hidden');
      profileBtn.classList.add('active');
      profileBtn.setAttribute('aria-expanded', 'true');
    }
  });

  // Close dropdown on outside click
  document.addEventListener('click', (e) => {
    if (profileDropdownWrapper && !profileDropdownWrapper.contains(e.target)) {
      if (!profileDropdownMenu.classList.contains('hidden')) {
        SoundFX.menuClose();
      }
      profileDropdownMenu.classList.add('hidden');
      profileBtn.classList.remove('active');
      profileBtn.setAttribute('aria-expanded', 'false');
    }
  });

  // Close dropdown on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !profileDropdownMenu.classList.contains('hidden')) {
      SoundFX.menuClose();
      profileDropdownMenu.classList.add('hidden');
      profileBtn.classList.remove('active');
      profileBtn.setAttribute('aria-expanded', 'false');
    }
  });

  function switchModalTab(tabName) {
    const isWidgets = tabName === 'widgets';
    if (tabIdentityBtn) {
      tabIdentityBtn.classList.toggle('active', !isWidgets);
      tabIdentityBtn.setAttribute('aria-selected', String(!isWidgets));
    }
    if (tabWidgetsBtn) {
      tabWidgetsBtn.classList.toggle('active', isWidgets);
      tabWidgetsBtn.setAttribute('aria-selected', String(isWidgets));
    }
    if (tabIdentityPanel) tabIdentityPanel.classList.toggle('hidden', isWidgets);
    if (tabWidgetsPanel) tabWidgetsPanel.classList.toggle('hidden', !isWidgets);
  }

  function renderWidgetSwatches(containerEl, list, selectedHex, onPick) {
    if (!containerEl) return;
    containerEl.innerHTML = '';
    list.forEach((hex, idx) => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = `widget-swatch ${selectedHex && selectedHex.toLowerCase() === hex.toLowerCase() ? 'selected' : ''}`;
      sw.style.backgroundColor = hex;
      sw.title = hex;
      sw.addEventListener('click', () => {
        SoundFX.colorSelect(idx);
        onPick(hex);
      });
      containerEl.appendChild(sw);
    });
  }

  function getModalEditingColors() {
    return modalWidgetColorsByTheme[modalEditingTheme] || { ...EMPTY_WIDGET_COLORS };
  }

  function updateWidgetControlsUI() {
    const isLight = getThemeKey(modalEditingTheme) === 'neomorphism-light';
    const currentColors = getModalEditingColors();
    const incomingList = isLight ? WIDGET_SWATCHES.incomingLight : WIDGET_SWATCHES.incomingDark;
    const outgoingList = isLight ? WIDGET_SWATCHES.outgoingLight : WIDGET_SWATCHES.outgoingDark;
    const surfaceList = isLight ? WIDGET_SWATCHES.surfaceLight : WIDGET_SWATCHES.surfaceDark;
    const backdropList = isLight ? WIDGET_SWATCHES.backdropLight : WIDGET_SWATCHES.backdropDark;

    if (widgetTargetDarkBtn) widgetTargetDarkBtn.classList.toggle('active', !isLight);
    if (widgetTargetLightBtn) widgetTargetLightBtn.classList.toggle('active', isLight);
    if (widgetTargetThemeNote) {
      widgetTargetThemeNote.innerText = isLight
        ? 'Customizing Serene Light only — Midnight Dark keeps its own colors.'
        : 'Customizing Midnight Dark only — Serene Light keeps its own colors.';
    }
    if (resetWidgetsBtn) {
      resetWidgetsBtn.innerText = isLight
        ? 'Reset Serene Light Widgets to Defaults'
        : 'Reset Midnight Dark Widgets to Defaults';
    }

    const defaultAccent = isLight ? '#2563eb' : '#38bdf8';
    const defaultIncoming = isLight ? '#f4f7fb' : '#253042';
    const defaultOutgoing = isLight ? '#dbe8f8' : '#1e3b5a';
    const defaultSurface = isLight ? '#eef3fa' : '#212b3c';
    const defaultBackdrop = isLight ? '#e7edf5' : '#1a2230';

    if (widgetAccentPicker) widgetAccentPicker.value = isValidHexColor(currentColors.accent) ? currentColors.accent : defaultAccent;
    if (widgetIncomingPicker) widgetIncomingPicker.value = isValidHexColor(currentColors.incoming) ? currentColors.incoming : defaultIncoming;
    if (widgetOutgoingPicker) widgetOutgoingPicker.value = isValidHexColor(currentColors.outgoing) ? currentColors.outgoing : defaultOutgoing;
    if (widgetSurfacePicker) widgetSurfacePicker.value = isValidHexColor(currentColors.surface) ? currentColors.surface : defaultSurface;
    if (widgetBackdropPicker) widgetBackdropPicker.value = isValidHexColor(currentColors.backdrop) ? currentColors.backdrop : defaultBackdrop;

    renderWidgetSwatches(widgetAccentSwatches, WIDGET_SWATCHES.accent, currentColors.accent, (hex) => {
      currentColors.accent = hex;
      updateWidgetControlsUI();
      applyWidgetColors(currentColors, modalEditingTheme);
    });
    renderWidgetSwatches(widgetIncomingSwatches, incomingList, currentColors.incoming, (hex) => {
      currentColors.incoming = hex;
      updateWidgetControlsUI();
      applyWidgetColors(currentColors, modalEditingTheme);
    });
    renderWidgetSwatches(widgetOutgoingSwatches, outgoingList, currentColors.outgoing, (hex) => {
      currentColors.outgoing = hex;
      updateWidgetControlsUI();
      applyWidgetColors(currentColors, modalEditingTheme);
    });
    renderWidgetSwatches(widgetSurfaceSwatches, surfaceList, currentColors.surface, (hex) => {
      currentColors.surface = hex;
      updateWidgetControlsUI();
      applyWidgetColors(currentColors, modalEditingTheme);
    });
    renderWidgetSwatches(widgetBackdropSwatches, backdropList, currentColors.backdrop, (hex) => {
      currentColors.backdrop = hex;
      updateWidgetControlsUI();
      applyWidgetColors(currentColors, modalEditingTheme);
    });

    // Clear inline overrides so live preview bubbles reflect CSS neomorphic tokens 1:1
    if (previewIncomingBubble) {
      previewIncomingBubble.style.background = '';
      previewIncomingBubble.style.color = '';
    }
    if (previewOutgoingBubble) {
      previewOutgoingBubble.style.background = '';
      previewOutgoingBubble.style.color = '';
    }
  }

  /*
   * Profile Photo Picker, Identity Customization & Color Widgets Persistence
   * Lets users choose an image from saved device files (previewed instantaneously
   * in the modal, cropped/converted to 256x256 WebP via POST /api/avatar on save),
   * edit display name and color widgets, and broadcast changes over Socket.IO.
   */
  let modalStagedAvatarFile = null;
  let modalStagedAvatarPreview = '';
  let modalEffectiveAvatarUrl = state.avatarUrl || '';

  function clearStagedAvatarPreview() {
    if (modalStagedAvatarPreview) {
      URL.revokeObjectURL(modalStagedAvatarPreview);
      modalStagedAvatarPreview = '';
    }
    modalStagedAvatarFile = null;
    if (profilePhotoInput) profilePhotoInput.value = '';
  }

  function openCustomizationModal(initialTab = 'identity') {
    SoundFX.modalOpen();
    profileDropdownMenu.classList.add('hidden');
    profileBtn.classList.remove('active');
    profileBtn.setAttribute('aria-expanded', 'false');
    customNameInput.value = state.username;
    modalSelectedColor = state.color;
    modalSelectedIcon = resolveUserIcon(state.userIcon, state.userId || state.username);
    modalInitialTheme = getThemeKey(state.theme);
    modalEditingTheme = modalInitialTheme;
    modalWidgetColorsByTheme = cloneWidgetMap(state.widgetColorsByTheme);
    clearStagedAvatarPreview();
    modalEffectiveAvatarUrl = state.avatarUrl || '';
    renderColorPalette();
    renderIconPalette();
    updateModalPreview();
    updateWidgetControlsUI();
    switchModalTab(initialTab);
    profileModal.classList.remove('hidden');
  }

  if (chooseProfilePhotoBtn && profilePhotoInput) {
    chooseProfilePhotoBtn.addEventListener('click', () => {
      SoundFX.click();
      profilePhotoInput.click();
    });

    profilePhotoInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (!isFlexibleImageFile(file)) {
        showPhotoLimitReminder('type', { target: 'profile' });
        profilePhotoInput.value = '';
        return;
      }

      let preparedFile = file;
      if (file.size > 5 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes((file.type || '').toLowerCase())) {
        if (file.size > 5 * 1024 * 1024) {
          showToast('Resizing your profile photo cleanly so everyone can see it...', 'info', 2500);
        }
        preparedFile = await compressImageFileIfNeeded(file, { target: 'profile', maxBytes: 450 * 1024 });
      }

      if (preparedFile.size > 20 * 1024 * 1024) {
        showPhotoLimitReminder('size', { target: 'profile', sizeBytes: preparedFile.size });
        profilePhotoInput.value = '';
        return;
      }
      clearStagedAvatarPreview();
      modalStagedAvatarFile = preparedFile;
      modalStagedAvatarPreview = URL.createObjectURL(preparedFile);
      modalEffectiveAvatarUrl = modalStagedAvatarPreview;
      SoundFX.attach();
      updateModalPreview();
    });
  }

  if (removeProfilePhotoBtn) {
    removeProfilePhotoBtn.addEventListener('click', () => {
      SoundFX.detach();
      clearStagedAvatarPreview();
      modalEffectiveAvatarUrl = '';
      updateModalPreview();
    });
  }

  // Open customization modal from the dropdown's Edit or Color Widgets buttons
  if (editProfileBtn) {
    editProfileBtn.addEventListener('click', () => openCustomizationModal('identity'));
  }
  if (openWidgetsBtn) {
    openWidgetsBtn.addEventListener('click', () => openCustomizationModal('widgets'));
  }

  if (tabIdentityBtn) tabIdentityBtn.addEventListener('click', () => { SoundFX.click(); switchModalTab('identity'); });
  if (tabWidgetsBtn) tabWidgetsBtn.addEventListener('click', () => { SoundFX.click(); switchModalTab('widgets'); });

  function switchWidgetTargetTheme(targetTheme) {
    const nextKey = getThemeKey(targetTheme);
    if (nextKey === modalEditingTheme) return;
    SoundFX.themeSwitch();
    modalEditingTheme = nextKey;
    applyTheme(modalEditingTheme, getModalEditingColors());
    updateWidgetControlsUI();
  }

  if (widgetTargetDarkBtn) {
    widgetTargetDarkBtn.addEventListener('click', () => switchWidgetTargetTheme('neomorphism-dark'));
  }
  if (widgetTargetLightBtn) {
    widgetTargetLightBtn.addEventListener('click', () => switchWidgetTargetTheme('neomorphism-light'));
  }

  if (widgetAccentPicker) {
    widgetAccentPicker.addEventListener('input', (e) => {
      const target = getModalEditingColors();
      target.accent = e.target.value;
      updateWidgetControlsUI();
      applyWidgetColors(target, modalEditingTheme);
    });
  }
  if (widgetIncomingPicker) {
    widgetIncomingPicker.addEventListener('input', (e) => {
      const target = getModalEditingColors();
      target.incoming = e.target.value;
      updateWidgetControlsUI();
      applyWidgetColors(target, modalEditingTheme);
    });
  }
  if (widgetOutgoingPicker) {
    widgetOutgoingPicker.addEventListener('input', (e) => {
      const target = getModalEditingColors();
      target.outgoing = e.target.value;
      updateWidgetControlsUI();
      applyWidgetColors(target, modalEditingTheme);
    });
  }
  if (widgetSurfacePicker) {
    widgetSurfacePicker.addEventListener('input', (e) => {
      const target = getModalEditingColors();
      target.surface = e.target.value;
      updateWidgetControlsUI();
      applyWidgetColors(target, modalEditingTheme);
    });
  }
  if (widgetBackdropPicker) {
    widgetBackdropPicker.addEventListener('input', (e) => {
      const target = getModalEditingColors();
      target.backdrop = e.target.value;
      updateWidgetControlsUI();
      applyWidgetColors(target, modalEditingTheme);
    });
  }

  if (resetWidgetsBtn) {
    resetWidgetsBtn.addEventListener('click', () => {
      SoundFX.click();
      modalWidgetColorsByTheme[modalEditingTheme] = { ...EMPTY_WIDGET_COLORS };
      updateWidgetControlsUI();
      applyWidgetColors(getModalEditingColors(), modalEditingTheme);
      const label = modalEditingTheme === 'neomorphism-light' ? 'Serene Light' : 'Midnight Dark';
      showToast(`${label} widgets reset to defaults (click Save to keep)`, 'info');
    });
  }

  function closeAndRevertModalIfUnsaved() {
    SoundFX.modalClose();
    clearStagedAvatarPreview();
    if (getThemeKey(state.theme) !== modalInitialTheme) {
      applyTheme(modalInitialTheme, getActiveWidgetColors(modalInitialTheme));
    } else {
      applyWidgetColors(getActiveWidgetColors(state.theme), state.theme);
    }
    profileModal.classList.add('hidden');
  }

  closeProfileModalBtn.addEventListener('click', closeAndRevertModalIfUnsaved);

  profileModal.addEventListener('click', (e) => {
    if (e.target === profileModal) {
      closeAndRevertModalIfUnsaved();
    }
  });

  function renderColorPalette() {
    colorPaletteEl.innerHTML = '';
    COLOR_PALETTE.forEach((c, idx) => {
      const dot = document.createElement('div');
      dot.className = `color-dot ${c === modalSelectedColor ? 'selected' : ''}`;
      dot.style.backgroundColor = c;
      dot.addEventListener('click', () => {
        SoundFX.colorSelect(idx);
        modalSelectedColor = c;
        renderColorPalette();
        updateModalPreview();
      });
      colorPaletteEl.appendChild(dot);
    });
  }

  function renderIconPalette() {
    if (!iconPaletteEl) return;
    iconPaletteEl.innerHTML = '';
    DISTINGUISHED_USER_ICONS.forEach((icon, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `icon-choice-btn ${icon === modalSelectedIcon ? 'selected' : ''}`;
      btn.textContent = icon;
      btn.title = `Select ${icon} icon`;
      btn.addEventListener('click', () => {
        SoundFX.colorSelect(idx);
        modalSelectedIcon = icon;
        renderIconPalette();
        updateModalPreview();
      });
      iconPaletteEl.appendChild(btn);
    });
  }

  function updateModalPreview() {
    const previewName = customNameInput.value.trim() || 'Guest';
    const currentStreakMins = Math.max(0, Math.floor(Number(state.streakMinutes) || 0));
    modalPreviewName.innerText = previewName;
    modalPreviewName.style.color = modalSelectedColor;
    applyBubbleAvatarVisual(modalPreviewAvatar, modalEffectiveAvatarUrl, previewName, modalSelectedColor, modalSelectedIcon);
    applyBehindAvatarStreakHostEl(modalPreviewAvatar, currentStreakMins);
    renderAvatarElement(modalPhotoPreview, modalEffectiveAvatarUrl, previewName, modalSelectedColor, modalSelectedIcon);
    applyBehindAvatarStreakHostEl(modalPhotoPreviewStreakEl, currentStreakMins);
    if (removeProfilePhotoBtn) {
      removeProfilePhotoBtn.classList.toggle('hidden', !modalEffectiveAvatarUrl);
    }
  }

  customNameInput.addEventListener('input', updateModalPreview);

  saveProfileBtn.addEventListener('click', async () => {
    SoundFX.click();
    let newName = customNameInput.value.trim();
    if (!newName) newName = 'Guest#' + Math.floor(1000 + Math.random() * 9000);
    if (newName.length > 24) newName = newName.substring(0, 24);

    let finalAvatarUrl = modalEffectiveAvatarUrl;

    if (modalStagedAvatarFile) {
      try {
        saveProfileBtn.disabled = true;
        saveProfileBtn.innerText = 'Uploading Photo...';
        const formData = new FormData();
        formData.append('avatar', modalStagedAvatarFile);

        const res = await fetch('/api/avatar', {
          method: 'POST',
          headers: {
            'x-client-id': state.clientToken
          },
          body: formData
        });
        const data = await res.json();
        if (!res.ok) {
          const err = new Error(data.error || 'We could not update your profile photo right now.');
          err.status = res.status;
          err.code = data.code || '';
          throw err;
        }
        finalAvatarUrl = data.inlineAvatarUrl || data.avatarUrl;
      } catch (err) {
        const reminderKind = (err.status === 429 || err.code === 'COOLDOWN')
          ? 'cooldown'
          : (err.code === 'LIMIT_FILE_SIZE' ? 'size' : (err.code === 'INVALID_FILE_TYPE' ? 'type' : 'server'));
        showPhotoLimitReminder(reminderKind, { target: 'profile', message: err.message });
        saveProfileBtn.disabled = false;
        saveProfileBtn.innerText = 'Save Changes';
        return;
      } finally {
        saveProfileBtn.disabled = false;
        saveProfileBtn.innerText = 'Save Changes';
      }
    }

    clearStagedAvatarPreview();
    state.username = newName;
    state.color = modalSelectedColor;
    state.userIcon = resolveUserIcon(modalSelectedIcon, state.userId || newName);
    state.avatarUrl = finalAvatarUrl || '';
    state.widgetColorsByTheme = cloneWidgetMap(modalWidgetColorsByTheme);

    safeStorageSet('wc_username', state.username);
    safeStorageSet('wc_color', state.color);
    safeStorageSet('wc_user_icon', state.userIcon);
    safeStorageSet('wc_avatar_url', state.avatarUrl);
    safeStorageSet('wc_widget_colors', JSON.stringify(state.widgetColorsByTheme));

    updateHeaderProfile();
    applyWidgetColors(getActiveWidgetColors(state.theme), state.theme);
    profileModal.classList.add('hidden');

    // Notify server of updated name, color, saved avatar photo, and distinguished icon
    socket.emit('auth:guest_join', {
      username: state.username,
      color: state.color,
      avatarUrl: state.avatarUrl || null,
      userIcon: state.userIcon,
      clientToken: state.clientToken,
      userId: state.userId
    });

    showToast('Profile & color widgets saved!', 'info');
  });

  // --- Lightbox Modal ---
  function openLightbox(url) {
    SoundFX.imageExpand();
    lightboxImg.src = url;
    lightboxDownload.href = url;
    lightboxModal.classList.remove('hidden');
  }

  closeLightboxBtn.addEventListener('click', () => {
    SoundFX.modalClose();
    lightboxModal.classList.add('hidden');
  });

  lightboxModal.addEventListener('click', (e) => {
    if (e.target === lightboxModal || e.target.classList.contains('lightbox-content')) {
      SoundFX.modalClose();
      lightboxModal.classList.add('hidden');
    }
  });

  /*
   * Global Keyboard Shortcuts & Modal Escape Cleanup
   * Closes lightbox, open reaction pickers, beautifier popovers, and profile modal
   * on Escape while safely reverting any unsaved widget previews or staged avatars.
   */
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const profileWasOpen = !profileModal.classList.contains('hidden');
      const updateWasOpen = updateNoticeModal && !updateNoticeModal.classList.contains('hidden');
      const deleteWasOpen = deleteConfirmModal && !deleteConfirmModal.classList.contains('hidden');
      const reminderWasOpen = photoReminderModal && !photoReminderModal.classList.contains('hidden');
      const reactionUsersWasOpen = reactionUsersModal && !reactionUsersModal.classList.contains('hidden');
      const modalOpen = !lightboxModal.classList.contains('hidden') || profileWasOpen || updateWasOpen || deleteWasOpen || reminderWasOpen || reactionUsersWasOpen;
      if (modalOpen) {
        SoundFX.modalClose();
      }
      if (profileWasOpen) {
        clearStagedAvatarPreview();
        if (getThemeKey(state.theme) !== modalInitialTheme) {
          applyTheme(modalInitialTheme, getActiveWidgetColors(modalInitialTheme));
        } else {
          applyWidgetColors(getActiveWidgetColors(state.theme), state.theme);
        }
      }
      if (beautifyPopover && !beautifyPopover.classList.contains('hidden')) {
        beautifyPopover.classList.add('hidden');
        if (beautifyBtn) {
          beautifyBtn.classList.remove('active');
          beautifyBtn.setAttribute('aria-expanded', 'false');
        }
      }
      closeAllReactionPickers();
      hideIdleNotifPop();
      lightboxModal.classList.add('hidden');
      profileModal.classList.add('hidden');
      if (updateNoticeModal) updateNoticeModal.classList.add('hidden');
      if (deleteConfirmModal) {
        deleteConfirmModal.classList.add('hidden');
        pendingDeleteMessageId = null;
      }
      if (photoReminderModal) photoReminderModal.classList.add('hidden');
      if (reactionUsersModal) closeReactionUsersModal();
    }
  });
})();
