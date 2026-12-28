import { describe, expect, it } from 'vitest';
import { chooser, displayName, parseCallback } from './auth';

describe('giriş dönüşü', () => {
  it('uygulama ve web adresinden kodu okur', () => {
    expect(parseCallback('com.bilgesancak.app://giris?code=abc')).toEqual({ code: 'abc' });
    expect(parseCallback('https://oyun.test/?code=xyz')).toEqual({ code: 'xyz' });
  });
  it('vazgeçme ile hatayı ayırır, ilgisiz adresi yok sayar', () => {
    expect(parseCallback('com.bilgesancak.app://giris?error=access_denied')).toEqual({ error: 'cancelled' });
    expect(parseCallback('com.bilgesancak.app://giris?error=server_error')).toEqual({ error: 'failed' });
    expect(parseCallback('com.bilgesancak.app://giris?error=server_error&error_code=identity_already_exists')).toEqual({ error: 'linked' });
    expect(parseCallback('https://oyun.test/')).toBeNull();
    expect(parseCallback('bozuk')).toBeNull();
  });
  it('Google hesabı sorar; aynı girişin kendiliğinden tekrarında ikinci kez sormaz', () => {
    expect(chooser('google', true)).toEqual({ queryParams: { prompt: 'select_account' } });
    expect(chooser('google', false)).toEqual({});
    expect(chooser('apple', true)).toEqual({});
  });
  it('ad gizliyse e-postanın başını kullanır', () => {
    expect(displayName({ user_metadata: { full_name: 'Deneme Oyuncu' }, email: 'a@b.c' })).toBe('Deneme Oyuncu');
    expect(displayName({ user_metadata: {}, email: 'gizli@ornek.test' })).toBe('gizli');
  });
});
