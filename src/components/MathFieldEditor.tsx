import { useEffect, useRef } from 'react';
import 'mathlive';
import 'mathlive/fonts.css';
import type { MathfieldElement } from 'mathlive';
import { mathToLatex } from '../render/mathLatex';

interface MathFieldEditorProps {
  value: string;
  latex: string;
  functions?: Record<string, number>;
  placeholder: string;
  ariaLabel: string;
  initialPoint?: { x: number; y: number } | null;
  onChange: (value: string) => void;
  onFocus: () => void;
  onBlur: () => void;
}

function escapeLatexText(value: string): string {
  return value.replace(/([\\{}#$%&_^~])/g, '\\$1');
}

function normalizeSource(value: string): string {
  return value
    .replace(/[−–—]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/π/g, 'pi')
    .replace(/θ/g, 'theta')
    .replace(/τ/g, 'tau')
    .replace(/φ/g, 'phi')
    .replace(/∞/g, 'infinity')
    .replace(/\|([^|]+)\|/g, 'abs($1)')
    .replace(/\s+/g, ' ')
    .trim();
}

export default function MathFieldEditor({
  value,
  latex,
  functions,
  placeholder,
  ariaLabel,
  initialPoint,
  onChange,
  onFocus,
  onBlur,
}: MathFieldEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<MathfieldElement | null>(null);
  const lastValue = useRef(value);
  const callbacks = useRef({ onChange, onFocus, onBlur });

  useEffect(() => {
    callbacks.current = { onChange, onFocus, onBlur };
  }, [onChange, onFocus, onBlur]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let cancelled = false;
    const field = document.createElement('math-field') as MathfieldElement;
    field.className = 'expr-math-field';
    field.setAttribute('aria-label', ariaLabel);
    field.placeholder = `\\text{${escapeLatexText(placeholder)}}`;
    field.setValue(latex, { silenceNotifications: true });

    const handleInput = () => {
      const source = normalizeSource(field.getValue('ascii-math'));
      lastValue.current = source;
      callbacks.current.onChange(source);
    };
    const handleFocus = () => callbacks.current.onFocus();
    const handleBlur = () => callbacks.current.onBlur();

    field.addEventListener('input', handleInput);
    field.addEventListener('focus', handleFocus);
    field.addEventListener('blur', handleBlur);
    host.appendChild(field);
    fieldRef.current = field;

    // MathLive's built-in `in` shortcut can swallow the `s` when `sin` is typed
    // quickly. The app does not support the ∈ symbol, so remove that shortcut.
    const shortcuts = { ...field.inlineShortcuts };
    delete shortcuts.in;
    field.inlineShortcuts = shortcuts;

    const hideBuiltInToggles = () => {
      const shadow = field.shadowRoot;
      if (!shadow || shadow.querySelector('style[data-geometrix]')) return;
      const style = document.createElement('style');
      style.dataset.geometrix = 'true';
      style.textContent = '.ML__toggles { display: none !important; }';
      shadow.appendChild(style);
    };
    hideBuiltInToggles();

    requestAnimationFrame(() => {
      if (cancelled) return;
      hideBuiltInToggles();
      field.focus();
      if (initialPoint) {
        const rect = field.getBoundingClientRect();
        const offset = field.getOffsetFromPoint(initialPoint.x - rect.left, initialPoint.y - rect.top);
        if (offset >= 0) field.position = offset;
      }
    });

    return () => {
      cancelled = true;
      field.removeEventListener('input', handleInput);
      field.removeEventListener('focus', handleFocus);
      field.removeEventListener('blur', handleBlur);
      field.remove();
      if (fieldRef.current === field) fieldRef.current = null;
    };
    // The editor is mounted once per edit session. External value changes are
    // synchronized by the effect below without resetting the local caret.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const field = fieldRef.current;
    if (!field || value === lastValue.current) return;
    const next = mathToLatex(value, functions);
    if (next === null && value.trim()) return;
    lastValue.current = value;
    field.setValue(next ?? '', { silenceNotifications: true });
  }, [value, functions]);

  return <div ref={hostRef} className="expr-math-editor" />;
}
