// Flying, not walking: W/S forward and back along where the camera looks, A/D sideways, Q/E down and up, Shift to go faster;
// drag with the mouse (or the trackpad) to look. Speed eases in and out. Nothing stops it: over the ledges, through the
// spray, under the water. Keeps the shape OrbitControls had for the rest of the page: enabled, target, update().
import * as THREE from 'three/webgpu';

export function createFly(camera, dom) {
  const keys = new Set(), vel = new THREE.Vector3(), target = new THREE.Vector3();
  let yaw = 0, pitch = 0, dragging = false, lx = 0, ly = 0, enabled = true;
  const sync = () => { const d = new THREE.Vector3(); camera.getWorldDirection(d); yaw = Math.atan2(d.x, d.z); pitch = Math.asin(Math.max(-1, Math.min(1, d.y))); };
  const typing = e => e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
  addEventListener('keydown', e => { if (typing(e)) return; const k = e.code; if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) { keys.add(k); e.preventDefault(); } });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  dom.addEventListener('pointerdown', e => { if (!enabled) return; dragging = true; lx = e.clientX; ly = e.clientY; dom.setPointerCapture(e.pointerId); });
  dom.addEventListener('pointerup', e => { dragging = false; dom.releasePointerCapture?.(e.pointerId); });
  dom.addEventListener('pointermove', e => {
    if (!dragging || !enabled) return;
    yaw -= (e.clientX - lx) * 0.0032; pitch = Math.max(-1.5, Math.min(1.5, pitch - (e.clientY - ly) * 0.0032)); lx = e.clientX; ly = e.clientY;
  });
  const ctl = {
    target,
    get enabled() { return enabled; },
    set enabled(v) { enabled = v; if (v) { sync(); vel.set(0, 0, 0); } },
    // aim at a point (what OrbitControls' target did)
    lookAt(p) { target.copy(p); camera.lookAt(p); sync(); },
    update(dt = 1 / 60) {
      if (!enabled) return;
      const f = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)), r = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
      const want = new THREE.Vector3();
      if (keys.has('KeyW') || keys.has('ArrowUp')) want.add(f); if (keys.has('KeyS') || keys.has('ArrowDown')) want.sub(f);
      if (keys.has('KeyD') || keys.has('ArrowRight')) want.sub(r); if (keys.has('KeyA') || keys.has('ArrowLeft')) want.add(r);
      if (keys.has('KeyE')) want.y += 1; if (keys.has('KeyQ')) want.y -= 1;
      const fast = keys.has('ShiftLeft') || keys.has('ShiftRight');
      if (want.lengthSq() > 0) want.normalize().multiplyScalar(fast ? 16 : 4.5);
      // eases toward the wanted velocity: about a third of a second to get going, a little longer to stop
      vel.lerp(want, 1 - Math.exp(-dt * (want.lengthSq() > 0 ? 3.5 : 2.5)));
      camera.position.addScaledVector(vel, dt);
      target.copy(camera.position).add(f);
      camera.lookAt(target);
    },
  };
  sync();
  return ctl;
}
