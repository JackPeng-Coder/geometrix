import type { SliderConfig } from '../../core/document/types';
import { formatNumber } from '../../core/math';
import { Icon } from '../../components/Icons';
import { useT } from '../../i18n';
import { Switch } from '../../components/ui';

interface SliderControlProps {
  name: string;
  config: SliderConfig;
  onValue: (value: number) => void;
  onConfig: (patch: Partial<SliderConfig>) => void;
}

export function SliderControl({ name, config, onValue, onConfig }: SliderControlProps) {
  const t = useT();
  const step = Math.max(0.0001, config.step);
  const range = config.max - config.min;
  const fill = range > 0 ? ((config.value - config.min) / range) * 100 : 0;

  const setValue = (value: number) => {
    const clamped = Math.min(config.max, Math.max(config.min, value));
    onValue(Number.isFinite(clamped) ? clamped : config.value);
  };

  return (
    <div className="slider-control">
      <div className="slider-control__main">
        <button
          type="button"
          className="slider-play"
          aria-label={config.animate ? t('graph.slider.pause') : t('graph.slider.play')}
          title={config.animate ? t('graph.slider.pause') : t('graph.slider.play')}
          onClick={() => onConfig({ animate: !config.animate })}
        >
          <Icon name={config.animate ? 'pause' : 'play'} size={12} />
        </button>
        <span className="slider-name mono">{name}</span>
        <span className="slider-equals">=</span>
        <input
          className="slider-value mono"
          type="number"
          value={Number(config.value.toFixed(6))}
          min={config.min}
          max={config.max}
          step={step}
          onChange={(event) => setValue(Number(event.target.value))}
          aria-label={`${name} ${t('graph.slider.value')}`}
        />
        <input
          className="slider-range"
          type="range"
          min={config.min}
          max={config.max}
          step={step}
          value={config.value}
          style={{ ['--slider-fill' as string]: `${Math.max(0, Math.min(100, fill))}%` }}
          onChange={(event) => setValue(Number(event.target.value))}
          aria-label={`${name} ${t('graph.slider.title')}`}
        />
        <span className="slider-bounds mono">
          {formatNumber(config.min, 2)} … {formatNumber(config.max, 2)}
        </span>
      </div>
      <details className="slider-settings">
        <summary>{t('common.more')}</summary>
        <div className="slider-settings__grid">
          <label>
            <span>{t('graph.slider.min')}</span>
            <input
              className="input input--mono"
              type="number"
              value={config.min}
              step={step}
              onChange={(event) => {
                const min = Number(event.target.value);
                if (Number.isFinite(min) && min < config.max) onConfig({ min });
              }}
            />
          </label>
          <label>
            <span>{t('graph.slider.max')}</span>
            <input
              className="input input--mono"
              type="number"
              value={config.max}
              step={step}
              onChange={(event) => {
                const max = Number(event.target.value);
                if (Number.isFinite(max) && max > config.min) onConfig({ max });
              }}
            />
          </label>
          <label>
            <span>{t('graph.slider.step')}</span>
            <input
              className="input input--mono"
              type="number"
              value={config.step}
              min={0.0001}
              step={0.01}
              onChange={(event) => {
                const value = Number(event.target.value);
                if (Number.isFinite(value) && value > 0) onConfig({ step: value });
              }}
            />
          </label>
          <label>
            <span>{t('graph.slider.speed')}</span>
            <input
              className="input input--mono"
              type="number"
              value={config.speed}
              min={0.1}
              max={4}
              step={0.1}
              onChange={(event) => {
                const value = Number(event.target.value);
                if (Number.isFinite(value)) onConfig({ speed: Math.min(4, Math.max(0.1, value)) });
              }}
            />
          </label>
          <div className="slider-settings__loop">
            <span>{t('graph.slider.loop')}</span>
            <Switch
              checked={config.loop}
              onChange={(loop) => onConfig({ loop })}
              label={t('graph.slider.loop')}
            />
          </div>
        </div>
      </details>
    </div>
  );
}
