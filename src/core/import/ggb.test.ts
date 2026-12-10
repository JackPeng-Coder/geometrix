import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { importGgb } from './ggb';

function ggb(xml: string): Uint8Array {
  return zipSync({ 'geogebra.xml': strToU8(xml) });
}

const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
<geogebra format="5.0">
  <construction title="GGB sample">
    <element type="point" label="A">
      <coords x="2" y="4" z="2"/>
      <objColor r="1" g="0" b="0"/>
    </element>
    <element type="point" label="B" visible="false">
      <coords x="4" y="2" z="1"/>
    </element>
    <element type="segment" label="s">
      <start-point x="1" y="2" z="1"/>
      <end-point x="4" y="2" z="1"/>
    </element>
    <element type="circle" label="c">
      <center-point x="1" y="2" z="1"/>
      <point-on-circle x="4" y="2" z="1"/>
    </element>
    <element type="polygon" label="poly1">
      <point x="0" y="0" z="1"/>
      <point x="3" y="0" z="1"/>
      <point x="0" y="3" z="1"/>
    </element>
    <element type="text" label="t1">
      <content val="Hello GeoGebra"/>
      <coords x="0" y="4" z="1"/>
    </element>
    <element type="function" label="f">
      <expression exp="sin(x)" type="explicit"/>
    </element>
    <element type="numeric" label="a">
      <value val="2"/>
    </element>
    <element type="image" label="img1">
      <coords x="0" y="0" z="1"/>
    </element>
  </construction>
</geogebra>`;

describe('GeoGebra .ggb import', () => {
  it('parses supported geometry, text, functions, and numeric values', () => {
    const result = importGgb(ggb(sampleXml));
    expect(result.ok).toBe(true);
    expect(result.title).toBe('GGB sample');
    expect(result.objects).toHaveLength(13);
    expect(result.skipped).toBe(1);
    expect(result.graphSources).toEqual(['y = sin(x)', 'a = 2']);
    const a = result.objects.find((object) => object.name === 'A')!;
    expect(a.attrs).toMatchObject({ x: 1, y: 2 });
    expect(a.style.color).toBe('#FF0000');
    expect(result.objects.find((object) => object.name === 'B')?.style.hidden).toBe(true);
    expect(result.objects.filter((object) => object.type === 'segment')).toHaveLength(1);
    expect(result.objects.filter((object) => object.type === 'circle')).toHaveLength(1);
    expect(result.objects.filter((object) => object.type === 'polygon')).toHaveLength(1);
    expect(result.objects.find((object) => object.type === 'text')?.attrs.text).toBe('Hello GeoGebra');
  });

  it('avoids name collisions with existing geometry', () => {
    const existing = [
      {
        id: 'old',
        type: 'point' as const,
        name: 'A',
        parents: [],
        attrs: { x: 0, y: 0 },
        style: { color: '#2D5DA8', hidden: false, label: true, fill: false, width: 2 },
      },
    ];
    const result = importGgb(ggb(sampleXml), existing);
    expect(result.ok).toBe(true);
    expect(result.objects.find((object) => object.name === 'A2')?.type).toBe('point');
  });

  it('rejects corrupt archives, missing XML, malformed XML, and empty constructions', () => {
    expect(importGgb(new Uint8Array([1, 2, 3, 4])).ok).toBe(false);
    expect(importGgb(zipSync({ 'readme.txt': strToU8('nope') })).ok).toBe(false);
    expect(importGgb(ggb('<geogebra><construction>')).ok).toBe(false);
    expect(importGgb(ggb('<geogebra><construction></construction></geogebra>')).ok).toBe(false);
  });

  it('skips unsupported elements but reports them', () => {
    const result = importGgb(
      ggb(
        '<geogebra><construction><element type="point" label="P"><coords x="1" y="2" z="1"/></element><element type="image" label="i"><coords x="0" y="0" z="1"/></element></construction></geogebra>',
      ),
    );
    expect(result.ok).toBe(true);
    expect(result.objects).toHaveLength(1);
    expect(result.skipped).toBe(1);
  });
});
