import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import GuideProjectLink from '../../src/components/GuideProjectLink';

const project='https://github.com/kk-aau/origami-workbench';
const render=(desktop:boolean)=>renderToStaticMarkup(createElement(GuideProjectLink,{desktop}));

test('使用指南在浏览器中用新标签页打开项目主页',()=>{
  const html=render(false);
  assert.ok(html.includes(`href="${project}"`));
  assert.match(html,/target="_blank"/);
  assert.match(html,/rel="[^"]*noreferrer/);
  assert.doesNotMatch(html,/<input/);
});

test('使用指南在桌面端提供可选中的只读项目地址，不在宿主中导航',()=>{
  const html=render(true);
  assert.ok(html.includes(`value="${project}"`));
  assert.match(html,/<input [^>]*readonly/i);
  assert.match(html,/<button [^>]*>.*复制/);
  assert.doesNotMatch(html,/<a\b/);
});
