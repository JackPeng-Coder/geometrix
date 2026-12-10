import {
  forwardRef,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { mathToLatex } from '../render/mathLatex';

const KatexHtml = lazy(() => import('./KatexHtml'));
const MathFieldEditor = lazy(() => import('./MathFieldEditor'));

let mathFieldPreloaded = false;
function preloadMathField() {
  if (mathFieldPreloaded) return;
  mathFieldPreloaded = true;
  void import('./MathFieldEditor');
}

export interface FormulaFieldHandle {
  focus: () => void;
}

interface FormulaFieldProps {
  value: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  placeholder: string;
  ariaLabel: string;
  autoFocus?: boolean;
  className?: string;
  onKeyDown?: (event: React.KeyboardEvent<HTMLDivElement>) => void;
}

const FormulaField = forwardRef<FormulaFieldHandle, FormulaFieldProps>(function FormulaField(
  { value, onChange, onFocus, onBlur, placeholder, ariaLabel, autoFocus = false, className, onKeyDown },
  ref,
) {
  const latex = useMemo(() => mathToLatex(value), [value]);
  const [editing, setEditing] = useState(false);
  const [rawEditing, setRawEditing] = useState(false);
  const [editPoint, setEditPoint] = useState<{ x: number; y: number } | null>(null);
  const autoFocusStarted = useRef(false);

  const startEditing = useCallback(
    (point: { x: number; y: number } | null = null) => {
      if (editing) return;
      setEditPoint(point);
      setRawEditing(!(value.trim() === '' || latex !== null));
      setEditing(true);
    },
    [editing, latex, value],
  );

  useImperativeHandle(ref, () => ({ focus: () => startEditing() }), [startEditing]);

  const finishEditing = () => {
    setEditing(false);
    onBlur?.();
  };

  useEffect(() => {
    if (!autoFocus || autoFocusStarted.current) return;
    autoFocusStarted.current = true;
    startEditing();
  }, [autoFocus, startEditing]);

  const preview = value ? (
    latex ? (
      <span className="expr-math__preview" aria-hidden="true">
        <Suspense fallback={<span className="expr-math__preview--raw mono">{value}</span>}>
          <KatexHtml latex={latex} />
        </Suspense>
      </span>
    ) : (
      <span className="expr-math__preview expr-math__preview--raw mono" aria-hidden="true">
        {value}
      </span>
    )
  ) : (
    <span className="expr-math__preview expr-math__preview--placeholder" aria-hidden="true">
      {placeholder}
    </span>
  );

  return (
    <div
      className={`expr-math formula-field ${editing ? 'expr-math--editing' : ''} ${className ?? ''}`}
      onPointerEnter={preloadMathField}
      onKeyDownCapture={onKeyDown}
    >
      {editing ? (
        rawEditing ? (
          <input
            className="expr-input expr-input--visible mono"
            value={value}
            autoFocus
            placeholder={placeholder}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            aria-label={ariaLabel}
            onFocus={onFocus}
            onBlur={finishEditing}
            onChange={(event) => onChange(event.target.value)}
          />
        ) : (
          <Suspense
            fallback={
              <span className="expr-math__preview expr-math__preview--raw mono">{value || placeholder}</span>
            }
          >
            <MathFieldEditor
              value={value}
              latex={latex ?? ''}
              placeholder={placeholder}
              ariaLabel={ariaLabel}
              initialPoint={editPoint}
              onChange={onChange}
              onFocus={() => onFocus?.()}
              onBlur={finishEditing}
            />
          </Suspense>
        )
      ) : (
        <button
          type="button"
          className="expr-math__display"
          onClick={(event) => startEditing({ x: event.clientX, y: event.clientY })}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              startEditing();
            }
          }}
        >
          {preview}
          <span className="sr-only">{value ? `${ariaLabel}: ${value}` : ariaLabel}</span>
        </button>
      )}
    </div>
  );
});

export default FormulaField;
