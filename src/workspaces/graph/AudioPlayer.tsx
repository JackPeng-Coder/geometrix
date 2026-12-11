import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GraphExpression, ViewportState } from '../../core/document/types';
import type { DetectedExpression } from '../../core/graph/types';
import { buildAudioTone } from '../../core/graph/audio';
import { Button } from '../../components/ui';
import { useT } from '../../i18n';
import { useAppStore } from '../../state/store';

interface AudioPlayerProps {
  expressions: GraphExpression[];
  detected: Record<string, DetectedExpression>;
  params: Record<string, number>;
  viewport: ViewportState;
}

export function AudioPlayer({ expressions, detected, params, viewport }: AudioPlayerProps) {
  const t = useT();
  const showToast = useAppStore((state) => state.showToast);
  const [selectedId, setSelectedId] = useState('');
  const [playing, setPlaying] = useState(false);
  const contextRef = useRef<AudioContext | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  const candidates = useMemo(
    () =>
      expressions.filter((expression) => {
        const detection = detected[expression.id];
        return !expression.hidden && detection?.kind === 'explicit' && Boolean(detection.compiled);
      }),
    [detected, expressions],
  );

  const activeId = candidates.some((expression) => expression.id === selectedId)
    ? selectedId
    : (candidates[0]?.id ?? '');

  const stopPlayback = useCallback(() => {
    const stop = stopRef.current;
    stopRef.current = null;
    stop?.();
    setPlaying(false);
  }, []);

  useEffect(
    () => () => {
      stopRef.current?.();
      stopRef.current = null;
      void contextRef.current?.close();
      contextRef.current = null;
    },
    [],
  );

  const play = async () => {
    if (playing) return;
    const expression = candidates.find((candidate) => candidate.id === activeId);
    const detection = expression ? detected[expression.id] : undefined;
    if (!expression || !detection) return;
    const tone = buildAudioTone(detection, viewport, params);
    if (!tone.validSamples) {
      showToast(t('graph.audio.failed'), 'error');
      return;
    }
    try {
      const AudioCtor =
        window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) {
        showToast(t('graph.audio.failed'), 'error');
        return;
      }
      const context = contextRef.current ?? new AudioCtor();
      contextRef.current = context;
      await context.resume();
      const now = context.currentTime + 0.02;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.connect(gain);
      gain.connect(context.destination);
      gain.gain.setValueAtTime(0, now);
      const first = tone.samples.find((sample) => sample.frequency !== null);
      oscillator.frequency.setValueAtTime(first?.frequency ?? 440, now);
      for (const sample of tone.samples) {
        const time = now + sample.time;
        if (sample.frequency !== null) {
          oscillator.frequency.linearRampToValueAtTime(sample.frequency, time);
        }
        gain.gain.linearRampToValueAtTime(sample.gain, time);
      }
      gain.gain.linearRampToValueAtTime(0, now + tone.duration);
      oscillator.start(now);
      oscillator.stop(now + tone.duration + 0.03);
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        stopRef.current = null;
        setPlaying(false);
      };
      oscillator.onended = finish;
      stopRef.current = () => {
        try {
          oscillator.stop();
        } catch {
          // The scheduled stop has already fired.
        }
        finish();
      };
      setPlaying(true);
    } catch {
      showToast(t('graph.audio.failed'), 'error');
    }
  };

  return (
    <section className="panel__section graph-audio" aria-label={t('graph.audio')}>
      <div className="section-title">
        <h3>{t('graph.audio')}</h3>
        <span className="eyebrow">Web Audio</span>
      </div>
      {candidates.length ? (
        <>
          <div className="graph-audio__row">
            <select
              className="select"
              value={activeId}
              aria-label={t('graph.audio.expression')}
              onChange={(event) => {
                stopPlayback();
                setSelectedId(event.target.value);
              }}
            >
              {candidates.map((expression) => (
                <option key={expression.id} value={expression.id}>
                  {expression.source}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant={playing ? 'secondary' : 'primary'}
              icon={playing ? 'pause' : 'play'}
              disabled={!activeId}
              onClick={() => {
                if (playing) stopPlayback();
                else void play();
              }}
            >
              {playing ? t('graph.audio.stop') : t('graph.audio.play')}
            </Button>
          </div>
          <p className="hint">{t('graph.audio.hint')}</p>
        </>
      ) : (
        <p className="hint">{t('graph.audio.empty')}</p>
      )}
    </section>
  );
}
