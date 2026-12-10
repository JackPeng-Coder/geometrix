import type { GeometryObject } from '../document/types';
import { formatNumber } from '../math/format';
import type { AffineMatrix, ComputedLine, GeometryComputed, Measurement, Vec2 } from './types';

const EPSILON = 1e-9;

export function applyMatrix(matrix: AffineMatrix, point: Vec2): Vec2 {
  return {
    x: matrix.a * point.x + matrix.c * point.y + matrix.e,
    y: matrix.b * point.x + matrix.d * point.y + matrix.f,
  };
}

export function applyLinear(matrix: AffineMatrix, vector: Vec2): Vec2 {
  return {
    x: matrix.a * vector.x + matrix.c * vector.y,
    y: matrix.b * vector.x + matrix.d * vector.y,
  };
}

export function matrixScale(matrix: AffineMatrix): number {
  return Math.sqrt(Math.abs(matrix.a * matrix.d - matrix.b * matrix.c));
}

export function matrixDeterminant(matrix: AffineMatrix): number {
  return matrix.a * matrix.d - matrix.b * matrix.c;
}

function mapLine(line: ComputedLine, matrix: AffineMatrix): ComputedLine {
  return {
    point: applyMatrix(matrix, line.point),
    direction: applyLinear(matrix, line.direction),
    minT: line.minT,
    maxT: line.maxT,
  };
}

function mapMeasurement(
  measurement: Measurement,
  matrix: AffineMatrix,
  scale: number,
  operation: unknown,
): Measurement {
  const anchor = applyMatrix(matrix, measurement.anchor);
  if (measurement.kind === 'angle') {
    return { ...measurement, anchor };
  }
  const factor =
    measurement.kind === 'area'
      ? scale * scale
      : measurement.kind === 'scalar'
        ? operation === 'magnitude'
          ? scale
          : scale * scale
        : scale;
  const value = measurement.value * factor;
  return {
    ...measurement,
    value,
    text: formatNumber(value, 4),
    anchor,
  };
}

/**
 * Maps every geometric field of a source computation through a similarity
 * transform. Nested transformations compose because the mapped fields of the
 * source are used as the input.
 */
export function mapComputed(
  source: GeometryComputed,
  matrix: AffineMatrix,
  object: GeometryObject,
): GeometryComputed {
  if (!source.valid) {
    return { object, valid: false, shapeType: source.shapeType ?? source.object.type, error: source.error };
  }
  const scale = matrixScale(matrix);
  const mapped: GeometryComputed = {
    object,
    valid: true,
    shapeType: source.shapeType ?? source.object.type,
  };

  if (source.points) mapped.points = source.points.map((point) => applyMatrix(matrix, point));
  if (source.point) mapped.point = applyMatrix(matrix, source.point);
  if (source.paths) {
    mapped.paths = source.paths.map((path) => path.map((point) => applyMatrix(matrix, point)));
  }
  if (source.text) {
    mapped.text = {
      ...source.text,
      position: applyMatrix(matrix, source.text.position),
    };
  }

  if (source.line) mapped.line = mapLine(source.line, matrix);

  if (source.circle) {
    mapped.circle = {
      center: applyMatrix(matrix, source.circle.center),
      radius: source.circle.radius * scale,
    };
  }

  if (source.vector) {
    const start = applyMatrix(matrix, source.vector.start);
    const end = applyMatrix(matrix, source.vector.end);
    mapped.vector = {
      start,
      end,
      delta: { x: end.x - start.x, y: end.y - start.y },
    };
  }

  if (source.arc) {
    const center = applyMatrix(matrix, source.arc.center);
    const startPoint = applyMatrix(matrix, {
      x: source.arc.center.x + Math.cos(source.arc.startAngle) * source.arc.radius,
      y: source.arc.center.y + Math.sin(source.arc.startAngle) * source.arc.radius,
    });
    const endPoint = applyMatrix(matrix, {
      x: source.arc.center.x + Math.cos(source.arc.endAngle) * source.arc.radius,
      y: source.arc.center.y + Math.sin(source.arc.endAngle) * source.arc.radius,
    });
    mapped.arc = {
      center,
      radius: source.arc.radius * scale,
      startAngle: Math.atan2(startPoint.y - center.y, startPoint.x - center.x),
      endAngle: Math.atan2(endPoint.y - center.y, endPoint.x - center.x),
      anticlockwise: matrixDeterminant(matrix) >= 0 ? source.arc.anticlockwise : !source.arc.anticlockwise,
    };
  }

  if (source.conic) {
    const axis = applyLinear(matrix, {
      x: Math.cos(source.conic.angle),
      y: Math.sin(source.conic.angle),
    });
    mapped.conic = {
      kind: source.conic.kind,
      center: applyMatrix(matrix, source.conic.center),
      a: Math.max(EPSILON, source.conic.a * scale),
      b: Math.max(0, source.conic.b * scale),
      angle: Math.atan2(axis.y, axis.x),
    };
  }

  if (source.measurement) {
    mapped.measurement = mapMeasurement(source.measurement, matrix, scale, source.object.attrs.operation);
  }

  if (source.error) mapped.error = source.error;
  return mapped;
}
