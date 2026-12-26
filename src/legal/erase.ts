/** "Verilerimi sil": önce sunucudaki hesap, o başarılıysa telefondaki her şey. */
import { backend } from '../services';

export async function eraseEverything() {
  await backend().deleteAccount(); // internet yoksa hata verir; telefondaki kayıt durur, tekrar denenebilir
  localStorage.clear();
  sessionStorage.clear();
  await new Promise<void>((done) => {
    const r = indexedDB.deleteDatabase('bilge-sancak');
    r.onsuccess = r.onerror = r.onblocked = () => done();
  });
  location.reload();
}
