import { Float, Line, OrbitControls, Points, PointMaterial } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

const CYAN = "#00E5FF";
const NEON = "#287BFF";
const VIOLET = "#765CFF";

/** Glowing wireframe + translucent shell = holographic look. */
function Holo({ geometry, color = CYAN, opacity = 0.14 }: { geometry: THREE.BufferGeometry; color?: string; opacity?: number }) {
  return (
    <group>
      <mesh geometry={geometry}>
        <meshStandardMaterial color={color} transparent opacity={opacity} emissive={color} emissiveIntensity={0.6} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geometry}>
        <meshBasicMaterial color={color} wireframe transparent opacity={0.35} />
      </mesh>
    </group>
  );
}

function useGeo<T extends THREE.BufferGeometry>(make: () => T) { return useMemo(make, []); }

function Body() {
  const torso = useGeo(() => new THREE.CapsuleGeometry(0.62, 1.5, 12, 24));
  const head = useGeo(() => new THREE.SphereGeometry(0.34, 24, 24));
  const arm = useGeo(() => new THREE.CapsuleGeometry(0.13, 1.35, 8, 14));
  const leg = useGeo(() => new THREE.CapsuleGeometry(0.18, 1.7, 8, 14));
  const shoulders = useGeo(() => new THREE.CapsuleGeometry(0.17, 1.1, 8, 14));
  return (
    <group position={[0, -0.2, 0]}>
      <group position={[0, 0.2, 0]} scale={[1, 1, 0.6]}><Holo geometry={torso} color={NEON} opacity={0.10} /></group>
      <group position={[0, 1.55, 0]}><Holo geometry={head} color={NEON} opacity={0.10} /></group>
      <group position={[0, 0.98, 0]} rotation={[0, 0, Math.PI / 2]}><Holo geometry={shoulders} color={NEON} opacity={0.10} /></group>
      <group position={[-0.86, 0.15, 0]} rotation={[0, 0, 0.08]}><Holo geometry={arm} color={NEON} opacity={0.08} /></group>
      <group position={[0.86, 0.15, 0]} rotation={[0, 0, -0.08]}><Holo geometry={arm} color={NEON} opacity={0.08} /></group>
      <group position={[-0.28, -1.9, 0]}><Holo geometry={leg} color={NEON} opacity={0.08} /></group>
      <group position={[0.28, -1.9, 0]}><Holo geometry={leg} color={NEON} opacity={0.08} /></group>
    </group>
  );
}

function Lungs() {
  const lobe = useGeo(() => {
    const g = new THREE.SphereGeometry(0.3, 20, 20);
    g.scale(0.85, 1.5, 0.75);
    return g;
  });
  const trachea = useGeo(() => new THREE.CylinderGeometry(0.04, 0.04, 0.6, 10));
  return (
    <group position={[0, 0.78, 0.05]}>
      <group position={[-0.3, 0, 0]}><Holo geometry={lobe} color={CYAN} opacity={0.22} /></group>
      <group position={[0.3, 0, 0]}><Holo geometry={lobe} color={CYAN} opacity={0.22} /></group>
      <group position={[0, 0.42, 0]}><Holo geometry={trachea} color={CYAN} opacity={0.4} /></group>
    </group>
  );
}

/** Brain: two lobes with a noise-displaced surface. */
function Brain() {
  const geo = useGeo(() => {
    const g = new THREE.IcosahedronGeometry(0.62, 4);
    const p = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = Math.sin(v.x * 9) * Math.sin(v.y * 8) * Math.sin(v.z * 9);
      v.multiplyScalar(1 + n * 0.06);
      v.x *= 1.2; v.y *= 0.9; v.z *= 1.0;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  });
  return <Holo geometry={geo} color={VIOLET} opacity={0.2} />;
}

function ScanRings() {
  const refs = useRef<THREE.Mesh[]>([]);
  useFrame(({ clock }) => {
    refs.current.forEach((m, i) => {
      if (!m) return;
      const t = (clock.elapsedTime * 0.35 + i / 3) % 1;
      m.position.y = -2.6 + t * 5.4;
      (m.material as THREE.MeshBasicMaterial).opacity = Math.sin(t * Math.PI) * 0.7;
      m.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.08);
    });
  });
  return (
    <>
      {[0, 1, 2].map((i) => (
        <mesh key={i} ref={(el) => { if (el) refs.current[i] = el; }} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.5, 0.012, 8, 128]} />
          <meshBasicMaterial color={CYAN} transparent opacity={0.5} />
        </mesh>
      ))}
    </>
  );
}

function NeuralNet() {
  const { nodes, edges } = useMemo(() => {
    const rnd = (a: number) => (Math.random() - 0.5) * a;
    const nodes: THREE.Vector3[] = Array.from({ length: 38 }, () => new THREE.Vector3(rnd(6), rnd(4.5), rnd(3) - 0.5));
    const edges: [THREE.Vector3, THREE.Vector3][] = [];
    nodes.forEach((a, i) => {
      nodes.forEach((b, j) => { if (j > i && a.distanceTo(b) < 1.7) edges.push([a, b]); });
    });
    return { nodes, edges };
  }, []);
  const group = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => { group.current.rotation.y = Math.sin(clock.elapsedTime * 0.1) * 0.25; });
  return (
    <group ref={group}>
      {edges.map(([a, b], i) => (
        <Line key={i} points={[a, b]} color={i % 3 ? NEON : VIOLET} transparent opacity={0.22} lineWidth={1} />
      ))}
      {nodes.map((n, i) => (
        <mesh key={i} position={n}><sphereGeometry args={[0.035, 8, 8]} /><meshBasicMaterial color={CYAN} /></mesh>
      ))}
    </group>
  );
}

function Particles() {
  const ref = useRef<THREE.Points>(null!);
  const pos = useMemo(() => {
    const a = new Float32Array(900 * 3);
    for (let i = 0; i < a.length; i++) a[i] = (Math.random() - 0.5) * (i % 3 === 1 ? 7 : 10);
    return a;
  }, []);
  useFrame((_, d) => { ref.current.rotation.y += d * 0.02; });
  return (
    <Points ref={ref} positions={pos} stride={3}>
      <PointMaterial transparent color={CYAN} size={0.025} sizeAttenuation depthWrite={false} opacity={0.7} />
    </Points>
  );
}

function Rig() {
  const g = useRef<THREE.Group>(null!);
  useFrame(({ pointer }) => {
    g.current.rotation.y = THREE.MathUtils.lerp(g.current.rotation.y, pointer.x * 0.5, 0.04);
    g.current.rotation.x = THREE.MathUtils.lerp(g.current.rotation.x, -pointer.y * 0.15, 0.04);
  });
  return (
    <group ref={g}>
      <Float speed={1.2} rotationIntensity={0.1} floatIntensity={0.4}>
        <Body />
        <Lungs />
        <group position={[0, 1.4, 0.05]} scale={0.38}><Brain /></group>
      </Float>
      {/* floating satellite organs */}
      <Float speed={2} floatIntensity={1.2}><group position={[-2.6, 0.9, 0.4]} scale={0.9}><Brain /></group></Float>
      <Float speed={1.6} floatIntensity={1}><group position={[2.7, 0.2, 0.2]} scale={1.8}><Lungs /></group></Float>
      <ScanRings />
    </group>
  );
}

export default function HeroScene() {
  return (
    <Canvas camera={{ position: [0, 0.2, 6.2], fov: 45 }} dpr={[1, 1.75]} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.4} />
      <pointLight position={[3, 3, 4]} intensity={30} color={CYAN} />
      <pointLight position={[-4, -1, 2]} intensity={24} color={VIOLET} />
      <Rig />
      <NeuralNet />
      <Particles />
      <OrbitControls enableZoom={false} enablePan={false} autoRotate autoRotateSpeed={0.6} minPolarAngle={Math.PI / 2.6} maxPolarAngle={Math.PI / 1.8} />
    </Canvas>
  );
}
