import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type {
  CurveDefinition,
  ImplicitSurfaceDefinition,
  ParametricSurfaceDefinition,
  SurfaceDefinition,
  ThemeMode,
  ThreeGeometryObject,
  ThreeTransform,
} from '../../core/document/types';
import { applyThreeTransform, triangleIndices } from '../../core/three/objects';
import { buildImplicitSurface } from '../../core/three/implicit';
import { buildCurve, buildParametricSurface, buildSurface } from '../../core/three/surface';
import { renderTheme } from '../../render/theme';
import { compileImplicitSurface, compileSurface, parseCurve3D, parseParametricSurface } from './threeUtils';
import { useT } from '../../i18n';
import { Icon } from '../../components/Icons';

interface ThreeCanvasProps {
  surfaces: SurfaceDefinition[];
  parametricSurfaces: ParametricSurfaceDefinition[];
  implicitSurfaces: ImplicitSurfaceDefinition[];
  curves: CurveDefinition[];
  objects: ThreeGeometryObject[];
  transform: ThreeTransform;
  time: number;
  resolution: number;
  opacity: number;
  wireframe: boolean;
  zScale: number;
  zRange: [number, number] | null;
  theme: ThemeMode;
  contrast?: boolean;
  presentation?: boolean;
  resetSignal: number;
  onAutoRange: (range: { min: number; max: number }) => void;
  onErrors: (errors: Record<string, string>) => void;
}

function disposeGroup(group: THREE.Group): void {
  for (const child of [...group.children]) {
    group.remove(child);
    child.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(material)) {
        material.forEach((item) => {
          const map = (item as THREE.Material & { map?: THREE.Texture }).map;
          map?.dispose();
          item.dispose();
        });
      } else if (material) {
        const map = (material as THREE.Material & { map?: THREE.Texture }).map;
        map?.dispose();
        material.dispose();
      }
    });
  }
}

function makeLabel(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.font = '600 34px "Inter Variable", Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, 32, 34);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.85, 0.85, 0.85);
  return sprite;
}

export function ThreeCanvas(props: ThreeCanvasProps) {
  const t = useT();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const contentRef = useRef<THREE.Group | null>(null);
  const helpersRef = useRef<THREE.Group | null>(null);
  const theme = renderTheme(props.theme, {
    contrast: props.contrast,
    presentation: props.presentation,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 250);
    camera.position.set(13, 10, 16);
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.5;
    controls.maxDistance = 70;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.target.set(0, 0, 0);

    const hemisphere = new THREE.HemisphereLight(0xffffff, 0x343a43, 1.05);
    scene.add(hemisphere);
    const key = new THREE.DirectionalLight(0xffffff, 1.45);
    key.position.set(9, 15, 11);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5);
    fill.position.set(-10, 5, -8);
    scene.add(fill);

    const content = new THREE.Group();
    scene.add(content);
    const helpers = new THREE.Group();
    scene.add(helpers);

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    controlsRef.current = controls;
    contentRef.current = content;
    helpersRef.current = helpers;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    renderer.setAnimationLoop(() => {
      controls.update();
      renderer.render(scene, camera);
    });

    return () => {
      observer.disconnect();
      renderer.setAnimationLoop(null);
      controls.dispose();
      disposeGroup(content);
      disposeGroup(helpers);
      renderer.dispose();
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      controlsRef.current = null;
      contentRef.current = null;
      helpersRef.current = null;
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    if (scene) scene.background = new THREE.Color(theme.canvas);
    const helpers = helpersRef.current;
    if (!helpers) return;
    disposeGroup(helpers);
    const gridColor =
      props.theme === 'dark' ? { major: 0x41444b, minor: 0x27292e } : { major: 0xc9c0af, minor: 0xded6c7 };
    const grid = new THREE.GridHelper(14, 14, gridColor.major, gridColor.minor);
    grid.position.y = 0;
    grid.renderOrder = -1;
    const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
    for (const material of gridMaterials) {
      material.depthWrite = false;
    }
    helpers.add(grid);

    const axisGroup = new THREE.Group();
    const addAxis = (a: THREE.Vector3, b: THREE.Vector3, color: number) => {
      const geometry = new THREE.BufferGeometry().setFromPoints([a, b]);
      const material = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.86 });
      axisGroup.add(new THREE.Line(geometry, material));
    };
    addAxis(new THREE.Vector3(-7, 0, 0), new THREE.Vector3(7, 0, 0), 0xd24a2b);
    addAxis(new THREE.Vector3(0, 0, -7), new THREE.Vector3(0, 0, 7), 0x2d5da8);
    addAxis(new THREE.Vector3(0, -0.01, 0), new THREE.Vector3(0, 7, 0), 0x6f7f3f);
    const xLabel = makeLabel('x', theme.label);
    xLabel.position.set(7.6, 0.2, 0);
    const yLabel = makeLabel('y', theme.label);
    yLabel.position.set(0, 0.2, 7.6);
    const zLabel = makeLabel('z', theme.label);
    zLabel.position.set(0, 6.2, 0);
    axisGroup.add(xLabel, yLabel, zLabel);
    helpers.add(axisGroup);
  }, [props.theme, theme.canvas, theme.label]);

  useEffect(() => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    camera.position.set(13, 10, 16);
    controls.target.set(0, 0, 0);
    controls.update();
  }, [props.resetSignal]);

  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    disposeGroup(content);
    const errors: Record<string, string> = {};
    let autoMin = Number.POSITIVE_INFINITY;
    let autoMax = Number.NEGATIVE_INFINITY;

    for (const surface of props.surfaces) {
      if (surface.hidden) continue;
      const compiled = compileSurface(surface.source);
      if (!compiled) {
        errors[surface.id] = t('three.error');
        continue;
      }
      const mesh = buildSurface(compiled, { xMin: -7, xMax: 7, yMin: -7, yMax: 7 }, props.resolution, {
        time: props.time,
      });
      if (mesh.validCells === 0) {
        errors[surface.id] = t('three.error.empty');
        continue;
      }
      autoMin = Math.min(autoMin, mesh.zMin);
      autoMax = Math.max(autoMax, mesh.zMax);
      const positions = new Float32Array(mesh.positions);
      for (let index = 0; index < positions.length; index += 3) {
        const z = positions[index + 1] ?? 0;
        let mapped = z;
        if (props.zRange) {
          const span = mesh.zMax - mesh.zMin;
          const ratio = span < 1e-9 ? 0.5 : (z - mesh.zMin) / span;
          mapped = props.zRange[0] + ratio * (props.zRange[1] - props.zRange[0]);
        }
        positions[index + 1] = mapped * props.zScale;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(mesh.colors, 3));
      geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
      geometry.computeVertexNormals();
      const material = new THREE.MeshStandardMaterial({
        vertexColors: !props.wireframe,
        color: props.wireframe ? new THREE.Color(surface.color) : new THREE.Color(0xffffff),
        wireframe: props.wireframe,
        transparent: props.opacity < 0.999,
        opacity: props.opacity,
        depthWrite: true,
        side: THREE.DoubleSide,
        roughness: 0.68,
        metalness: 0.06,
      });
      const object = new THREE.Mesh(geometry, material);
      object.name = surface.id;
      content.add(object);
    }

    for (const surface of props.parametricSurfaces) {
      if (surface.hidden) continue;
      const parsed = parseParametricSurface(surface.source);
      if (!parsed) {
        errors[surface.id] = t('three.error.parametric');
        continue;
      }
      const mesh = buildParametricSurface(
        parsed.x,
        parsed.y,
        parsed.z,
        [surface.uMin, surface.uMax],
        [surface.vMin, surface.vMax],
        Math.min(120, props.resolution),
        { time: props.time },
      );
      if (mesh.validCells === 0) {
        errors[surface.id] = t('three.error.empty');
        continue;
      }
      autoMin = Math.min(autoMin, mesh.zMin);
      autoMax = Math.max(autoMax, mesh.zMax);
      const positions = new Float32Array(mesh.positions);
      for (let index = 0; index < positions.length; index += 3) {
        const z = positions[index + 1] ?? 0;
        let mapped = z;
        if (props.zRange) {
          const span = mesh.zMax - mesh.zMin;
          const ratio = span < 1e-9 ? 0.5 : (z - mesh.zMin) / span;
          mapped = props.zRange[0] + ratio * (props.zRange[1] - props.zRange[0]);
        }
        positions[index + 1] = mapped * props.zScale;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
      geometry.computeVertexNormals();
      const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(surface.color),
        wireframe: props.wireframe,
        transparent: props.opacity < 0.999,
        opacity: props.opacity,
        depthWrite: true,
        side: THREE.DoubleSide,
        roughness: 0.64,
        metalness: 0.08,
      });
      const object = new THREE.Mesh(geometry, material);
      object.name = surface.id;
      content.add(object);
    }

    for (const surface of props.implicitSurfaces) {
      if (surface.hidden) continue;
      const compiled = compileImplicitSurface(surface.source);
      if (!compiled) {
        errors[surface.id] = t('three.error.implicit');
        continue;
      }
      const mesh = buildImplicitSurface(
        compiled,
        {
          xMin: surface.xMin,
          xMax: surface.xMax,
          yMin: surface.yMin,
          yMax: surface.yMax,
          zMin: surface.zMin,
          zMax: surface.zMax,
        },
        Math.min(48, props.resolution),
        { time: props.time },
      );
      if (mesh.triangles === 0) {
        errors[surface.id] = t('three.error.noIntersection');
        continue;
      }
      const positions = new Float32Array(mesh.positions);
      for (let index = 0; index < positions.length; index += 3) {
        const z = positions[index + 1] ?? 0;
        let mapped = z;
        if (props.zRange) {
          const span = surface.zMax - surface.zMin;
          const ratio = span < 1e-9 ? 0.5 : (z - surface.zMin) / span;
          mapped = props.zRange[0] + ratio * (props.zRange[1] - props.zRange[0]);
        }
        positions[index + 1] = mapped * props.zScale;
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
      geometry.computeVertexNormals();
      const material = new THREE.MeshStandardMaterial({
        color: new THREE.Color(surface.color),
        wireframe: props.wireframe,
        transparent: props.opacity < 0.999,
        opacity: props.opacity,
        depthWrite: true,
        side: THREE.DoubleSide,
        roughness: 0.58,
        metalness: 0.1,
      });
      const object = new THREE.Mesh(geometry, material);
      object.name = surface.id;
      content.add(object);
    }

    for (const curve of props.curves) {
      if (curve.hidden) continue;
      const parsed = parseCurve3D(curve.source);
      if (!parsed) {
        errors[curve.id] = t('three.error');
        continue;
      }
      const trailLayers = curve.trace ? 10 : 1;
      for (let layer = 0; layer < trailLayers; layer += 1) {
        const layerTime = Math.max(0, props.time - layer * 0.12);
        const built = buildCurve(parsed.x, parsed.y, parsed.z, curve.tMin, curve.tMax, 360, {
          time: layerTime,
        });
        const positions = new Float32Array(built.positions);
        for (let index = 1; index < positions.length; index += 3) {
          positions[index] = (positions[index] ?? 0) * props.zScale;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const material = new THREE.LineBasicMaterial({
          color: new THREE.Color(curve.color),
          transparent: layer > 0,
          opacity: layer === 0 ? 1 : Math.max(0.08, 0.5 * (1 - layer / trailLayers)),
        });
        content.add(new THREE.Line(geometry, material));
      }
    }

    for (const object of props.objects) {
      if (object.hidden || !object.points.length) continue;
      const points = object.points.map((point) => {
        const [x, y, z] = applyThreeTransform(point, props.transform);
        return new THREE.Vector3(x, y, z);
      });
      const color = new THREE.Color(object.color);
      const first = points[0]!;

      if (object.type === 'point') {
        const geometry = new THREE.SphereGeometry(0.16, 18, 14);
        const material = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.45,
          metalness: 0.1,
        });
        const sphere = new THREE.Mesh(geometry, material);
        sphere.position.copy(first);
        sphere.name = object.id;
        content.add(sphere);
        const label = makeLabel(object.name, object.color);
        label.position.copy(first).add(new THREE.Vector3(0, 0.42, 0));
        content.add(label);
        continue;
      }

      if ((object.type === 'segment' || object.type === 'line') && points[1]) {
        let start = first;
        let end = points[1];
        if (object.type === 'line') {
          const direction = end.clone().sub(start);
          if (direction.lengthSq() < 1e-9) continue;
          direction.normalize();
          start = start.clone().sub(direction.clone().multiplyScalar(20));
          end = end.clone().add(direction.clone().multiplyScalar(20));
        }
        const geometry = new THREE.BufferGeometry().setFromPoints([start, end]);
        const material = new THREE.LineBasicMaterial({ color });
        content.add(new THREE.Line(geometry, material));
        continue;
      }

      if (object.type === 'vector' && points[1]) {
        const direction = points[1].clone().sub(first);
        const length = direction.length();
        if (length < 1e-9) continue;
        direction.normalize();
        const arrow = new THREE.ArrowHelper(direction, first, length, color, 0.34, 0.18);
        arrow.name = object.id;
        content.add(arrow);
        const label = makeLabel(object.name, object.color);
        label.position.copy(points[1]).add(new THREE.Vector3(0, 0.35, 0));
        content.add(label);
        continue;
      }

      if (object.type === 'polygon' && points.length >= 3) {
        const positions = new Float32Array(points.length * 3);
        points.forEach((point, index) => {
          positions[index * 3] = point.x;
          positions[index * 3 + 1] = point.y;
          positions[index * 3 + 2] = point.z;
        });
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setIndex(triangleIndices(points.length));
        geometry.computeVertexNormals();
        const material = new THREE.MeshStandardMaterial({
          color,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
          roughness: 0.7,
        });
        content.add(new THREE.Mesh(geometry, material));
        content.add(
          new THREE.LineLoop(
            new THREE.BufferGeometry().setFromPoints(points),
            new THREE.LineBasicMaterial({ color }),
          ),
        );
      }
    }

    if (Number.isFinite(autoMin) && Number.isFinite(autoMax)) {
      props.onAutoRange({ min: autoMin, max: autoMax });
    } else {
      props.onAutoRange({ min: 0, max: 1 });
    }
    props.onErrors(errors);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    props.surfaces,
    props.parametricSurfaces,
    props.implicitSurfaces,
    props.curves,
    props.objects,
    props.transform,
    props.resolution,
    props.opacity,
    props.wireframe,
    props.zScale,
    props.zRange,
    props.time,
    t,
  ]);

  return (
    <div className="canvas-area three-canvas-area">
      <canvas ref={canvasRef} aria-label={t('a11y.canvas')} />
      <div className="canvas-badge canvas-hint">
        <Icon name="cube" size={12} />
        <span>{t('three.orbitHint')}</span>
      </div>
    </div>
  );
}
