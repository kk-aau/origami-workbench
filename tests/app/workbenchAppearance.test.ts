import test from 'node:test';
import assert from 'node:assert/strict';
import {
  accentChoices,accentPalette,contrastRatio,cornerChoices,decodeAppearance,defaultAppearance,validateAppearance,
} from '../../src/app/appearance';

test('界面外观只接受已声明版本、纯色与预设圆角，不带入工程字段',()=>{
  for(const [corners] of cornerChoices){
    const raw=JSON.stringify({version:1,accent:'#E6AD32',corners,extra:'ignored'});
    assert.deepEqual(decodeAppearance(raw),{accent:'#e6ad32',corners});
  }
  for(const invalid of [null,'','{','[]','null','{"version":2,"corners":"round","accent":"#abcdef"}',
    '{"version":1,"corners":"round","accent":"#abcdef80"}','{"version":1,"corners":0,"accent":"#abcdef"}']){
    assert.deepEqual(decodeAppearance(invalid),defaultAppearance);
  }
  for(const accent of ['#fff','var(--text)','red','#abcdef;','url(test)','#ABCDEF00','#00000?']){
    assert.throws(()=>validateAppearance({accent,corners:'round'}));
    assert.throws(()=>accentPalette(accent));
  }
  assert.throws(()=>validateAppearance({accent:'#abcdef',corners:'1em'}));
});

test('极亮、极暗及高饱和自定义色在浅色和深色界面均保留文字对比度',()=>{
  assert.equal(contrastRatio('#000000','#ffffff'),21);
  assert.equal(contrastRatio('#FFFFFF','#ffffff'),1);
  const colors=new Set<string>(accentChoices.map(([,c])=>c));
  colors.add('#e6ad32');
  for(const r of ['00','33','66','99','cc','ff'])for(const g of ['00','33','66','99','cc','ff'])
    for(const b of ['00','33','66','99','cc','ff'])colors.add('#'+r+g+b);
  for(const color of colors){
    const {light,dark}=accentPalette(color);
    assert.ok(contrastRatio(light,'#ffffff')>=6,color+' light '+light);
    assert.ok(contrastRatio(dark,'#14271e')>=8,color+' dark '+dark);
    if(contrastRatio(color,'#ffffff')>=6)assert.equal(light,color);
    if(contrastRatio(color,'#14271e')>=8)assert.equal(dark,color);
  }
});

