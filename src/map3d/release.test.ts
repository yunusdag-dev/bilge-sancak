import { describe, expect, it, vi } from 'vitest';
import { BufferGeometry, DepthTexture, MeshBasicMaterial, Texture, type WebGLRenderer } from 'three';
import { releaseWith } from './release';

/** three'nin yaptığı gibi: parçaya bağlanır, parça "dispose" deyince bağını çözer. */
function bind(o: { addEventListener: (t: 'dispose', f: () => void) => void; removeEventListener: (t: 'dispose', f: () => void) => void }) {
  const heard = vi.fn(() => o.removeEventListener('dispose', heard));
  o.addEventListener('dispose', heard);
  return heard;
}
const fake = () => { const dispose = vi.fn(); const gl = { dispose } as unknown as WebGLRenderer; releaseWith(gl); return { gl, dispose }; };

describe('kapanan harita bellekten düşer', () => {
  it('ortak malzeme, model ve dokunun bağı çizici kapanınca çözülür', () => {
    const shared = [new MeshBasicMaterial(), new BufferGeometry(), new Texture()];
    const { gl, dispose } = fake();
    const heard = shared.map(bind);
    gl.dispose();
    for (const h of heard) expect(h).toHaveBeenCalledTimes(1);
    expect(dispose).toHaveBeenCalledTimes(1);
    for (const s of shared) expect((s as unknown as { _listeners: { dispose: unknown[] } })._listeners.dispose).toHaveLength(0);
  });
  it('çizim hedefinin dokusuna dokunmaz, kendi silinen parçayı ikinci kez silmez', () => {
    const target = Object.assign(new Texture(), { isRenderTargetTexture: true });
    const kept = [bind(target), bind(new DepthTexture(4, 4))];
    const own = new MeshBasicMaterial();
    const gone = bind(own);
    own.dispose();
    fake().gl.dispose();
    for (const h of kept) expect(h).not.toHaveBeenCalled();
    expect(gone).toHaveBeenCalledTimes(1);
  });
});
