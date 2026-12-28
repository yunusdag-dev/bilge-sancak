/**
 * Kapanan harita bellekten düşsün. Modeller, dokular ve malzemeler oturum boyunca ortaktır; three her haritanın
 * çizicisini bunlara "dispose" dinleyicisiyle bağlar ve çizici kapanınca bağı kendisi çözmez. Çözülmezse kapanan
 * bütün haritalar (tuval, yazılar, çizici) oyun kapanana dek bellekte kalır.
 */
import { EventDispatcher, type BufferGeometry, type Material, type Texture, type WebGLRenderer } from 'three';

type Shared = EventDispatcher<{ dispose: object }> & Partial<Pick<Material, 'isMaterial'> & Pick<BufferGeometry, 'isBufferGeometry'> & Pick<Texture, 'isTexture' | 'isRenderTargetTexture'>> & { isDepthTexture?: boolean };
const bound = new Set<Shared>();
/** Çizim hedefleri bilinçle dışarıda: içerikleri yeniden yüklenemez. */
const reloadable = (o: Shared) => !!(o.isMaterial || o.isBufferGeometry || (o.isTexture && !o.isRenderTargetTexture && !o.isDepthTexture));

const { addEventListener, removeEventListener } = EventDispatcher.prototype;
EventDispatcher.prototype.addEventListener = function (this: Shared, type: string, listener: never) {
  addEventListener.call(this, type, listener);
  if (type === 'dispose' && reloadable(this)) bound.add(this);
} as typeof addEventListener;
EventDispatcher.prototype.removeEventListener = function (this: Shared, type: string, listener: never) {
  removeEventListener.call(this, type, listener);
  if (type === 'dispose' && !(this as { _listeners?: { dispose?: unknown[] } })._listeners?.dispose?.length) bound.delete(this);
} as typeof removeEventListener;

/** Çizici kapanırken ortak parçaların bağını çözer. Parçalar kullanılabilir kalır; sonraki harita onları ekran kartına yeniden yükler. */
export function releaseWith(gl: WebGLRenderer) {
  const close = gl.dispose;
  gl.dispose = () => {
    for (const o of [...bound]) o.dispatchEvent({ type: 'dispose' });
    bound.clear();
    close.call(gl);
  };
}
