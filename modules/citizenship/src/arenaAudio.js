// Short synthesized effects. Keep the main frequencies audible on small speakers.
// Each sweep specifies start frequency, end frequency, duration and start offset.
const cues = {
  open:    [[340, 790, .26, 0], [820, 1040, .24, .14]],
  tap:     [[680, 410, .105, 0]],
  help:    [[510, 880, .22, 0]],
  restart: [[940, 460, .19, 0], [430, 860, .32, .15]],
  miss:    [[510, 310, .25, 0], [380, 230, .33, .16]],
  win:     [[530, 820, .22, 0], [880, 1160, .36, .13]],
  bonus:   [[550, 820, .25, 0], [880, 1120, .28, .14], [1190, 1450, .32, .3]],
  level:   [[420, 920, .33, 0], [850, 1280, .44, .22]],
  medal:   [[630, 890, .3, 0], [930, 1170, .3, .16], [1250, 1520, .43, .35]],
  end:     [[390, 730, .28, 0], [770, 1150, .32, .2], [1180, 1320, .45, .4]]
};

function effect(ctx, kind) {
  const output = ctx.createGain();
  output.connect(ctx.destination);
  const sweeps = cues[kind];
  const now = ctx.currentTime;
  const peak = kind === 'tap' ? .16 : .26;
  let remaining = sweeps.length;
  for (const [from, to, duration, offset] of sweeps) {
    const start = now + offset;
    const osc = ctx.createOscillator();
    const envelope = ctx.createGain();
    osc.type = kind === 'miss' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + duration * .65);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(peak, start + .009);
    envelope.gain.linearRampToValueAtTime(peak * .73, start + duration * .38);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    osc.connect(envelope).connect(output);
    osc.onended = () => {
      if (--remaining === 0) output.disconnect();
    };
    osc.start(start);
    osc.stop(start + duration + .01);
  }
  return () => output.disconnect();
}

// One context per game. Resume in the user gesture and drop stale effects if
// the player muted, closed, or moved on while the audio device was waking up.
export function createArenaAudio() {
  let context, silence, generation = 0;
  function stop() {
    generation++;
    silence?.();
    silence = null;
  }
  async function play(kind) {
    stop();
    const current = generation;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!context || context.state === 'closed') context = new Audio();
      if (context.state !== 'running') await context.resume();
      if (current !== generation) return;
      if (context.state !== 'running') return false;
      silence = effect(context, kind);
      return true;
    } catch {
      if (current === generation) return false;
    }
  }
  function dispose() {
    stop();
    if (context && context.state !== 'closed') void context.close().catch(() => {});
    context = null;
  }
  return {play, stop, dispose};
}
