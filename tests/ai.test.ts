/** E6 测试：录制回放与假提供者，验证结构化输出经 zod 校验、失败回退离线。 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { aiParseIdea, type AiFetch, type AiSettings } from '../src/core/ai/aiClient';
import { validateGameConfig } from '../src/core/schema';

const settings: AiSettings = {
  enabled: true,
  baseUrl: 'https://example.invalid/v1',
  apiKey: 'test-key-not-real',
  model: 'fake-model',
};
const recorded = readFileSync(new URL('./fixtures/ai-recorded.json', import.meta.url), 'utf8');

function jsonFetch(bodyText: string): AiFetch {
  return (async () =>
    new Response(bodyText, {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as unknown as AiFetch;
}

describe('AI 增强（E6）', () => {
  it('录制回放：合法 JSON 经 Schema 校验产出对应内核配置', async () => {
    const r = await aiParseIdea('地牢点灯解谜', settings, 42, jsonFetch(recorded));
    expect(r.ok).toBe(true);
    expect(r.aiUsed).toBe(true);
    expect(r.config?.kind).toBe('puzzle');
    expect(r.config?.title).toBe('灯阵试炼');
    expect(validateGameConfig(r.config).ok).toBe(true);
  });

  it('假提供者：非法 kind 被 zod 拒绝并回退离线解析', async () => {
    const bad = JSON.stringify({ choices: [{ message: { content: '{"kind":"mmo","themeId":"dungeon"}' } }] });
    const r = await aiParseIdea('来一场骰子赌局', settings, 7, jsonFetch(bad));
    expect(r.ok).toBe(true);
    expect(r.aiUsed).toBeFalsy();
    expect(r.error).toContain('Schema');
    expect(r.config?.kind).toBe('dice');
    expect(validateGameConfig(r.config).ok).toBe(true);
  });

  it('假提供者：非 JSON 响应不会崩溃，回退离线结果', async () => {
    const bad = JSON.stringify({ choices: [{ message: { content: 'sorry, I cannot do that' } }] });
    const r = await aiParseIdea('节奏音游，跟着鼓点打歌', settings, 9, jsonFetch(bad));
    expect(r.ok).toBe(true);
    expect(r.aiUsed).toBeFalsy();
    expect(r.error).toBeTruthy();
    expect(r.config?.kind).toBe('rhythm');
  });

  it('未配置密钥时不发起网络请求，直接离线解析', async () => {
    let called = false;
    const fetcher = (async () => {
      called = true;
      return new Response('{}');
    }) as unknown as AiFetch;
    const r = await aiParseIdea('经营农场', { ...settings, apiKey: '' }, 5, fetcher);
    expect(called).toBe(false);
    expect(r.config?.kind).toBe('build');
  });

  it('首轮不合格时带着原因自动重试', async () => {
    const replies = ['{"kind":"mmo"}', '{"kind":"dice","title":"重试成功"}'];
    const sent: string[] = [];
    const fetcher = (async (_url: string, init: { body: string }) => {
      sent.push(init.body);
      return new Response(JSON.stringify({ choices: [{ message: { content: replies[sent.length - 1] } }] }));
    }) as unknown as AiFetch;
    const r = await aiParseIdea('来一局', settings, 11, fetcher);
    expect(r.aiUsed).toBe(true);
    expect(r.attempts).toBe(2);
    expect(r.config?.title).toBe('重试成功');
    expect(sent[1]).toContain('上一次输出不合格');
  });

  it('鉴权失败不重试', async () => {
    let calls = 0;
    const fetcher = (async () => {
      calls++;
      return new Response('', { status: 401 });
    }) as unknown as AiFetch;
    const r = await aiParseIdea('来一局', settings, 3, fetcher);
    expect(calls).toBe(1);
    expect(r.ok).toBe(true);
    expect(r.error).toContain('401');
  });

  it('机台设置里手动选的项覆盖模型，其余仍用模型结果', async () => {
    const reply = JSON.stringify({ choices: [{ message: { content: '{"kind":"dice","title":"AI标题"}' } }] });
    const r = await aiParseIdea('来一局', settings, 5, jsonFetch(reply), { difficulty: 'hard' });
    expect(r.config?.title).toBe('AI标题');
    expect(r.config?.difficulty).toBe('hard');
  });
});
