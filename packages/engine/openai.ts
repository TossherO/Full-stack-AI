// Server only. Never accept credentials, endpoints, model IDs or proxy URLs from HTTP input.
import { openSync, closeSync, readFileSync, constants, fstatSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fetch as send, ProxyAgent } from 'undici';
import { z } from 'zod';

export const MODEL = 'gpt-6.1-terra';
const file = join(homedir(), '.config', 'full-stack-ai', 'openai.key');
function readKey() {
  const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 512 || stat.mode & 0o077 || stat.uid !== process.getuid?.())
      throw new Error('检查密钥权限');
    const secret = readFileSync(fd, 'utf8').trim();
    if (!/^sk-[a-zA-Z0-9_-]{40,}$/.test(secret)) throw new Error('检查密钥格式');
    return secret;
  } finally {
    closeSync(fd);
  }
}
export function proxyUrl(env: NodeJS.ProcessEnv) {
  const value = env.RD_OPENAI_PROXY || env.HTTPS_PROXY || env.https_proxy;
  if (!value) throw new Error('未设置代理，已停止请求');
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('代理地址无效');
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  )
    throw new Error('需要无凭据的 HTTP 代理地址');
  return url.href;
}
export type Request = {
  instructions: string;
  input: unknown[];
  max_output_tokens: number;
  tools?: unknown[];
  tool_choice?: object;
  parallel_tool_calls?: false;
  text?: object;
};
export type Transport = (body: Request, signal: AbortSignal) => Promise<unknown>;
export function createOpenAI(): Transport {
  const proxy = proxyUrl(process.env);
  try {
    readKey();
  } catch {
    throw new Error('请检查 ~/.config/full-stack-ai/openai.key 及权限 600');
  }
  return async (body, signal) => {
    signal.throwIfAborted();
    if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') throw new Error('需要 TLS 证书校验');
    const dispatcher = new ProxyAgent({
      uri: proxy,
      requestTls: { rejectUnauthorized: true },
      proxyTls: { rejectUnauthorized: true },
    });
    try {
      const res = await send('https://api.openai.com/v1/responses', {
        dispatcher,
        method: 'POST',
        signal,
        redirect: 'error',
        headers: { Authorization: 'Bearer ' + readKey(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, model: MODEL, store: false, reasoning: { effort: 'low' } }),
      });
      if (!res.ok) {
        const info = (await res.json().catch(() => null)) as { error?: { code?: unknown } };
        const code =
          typeof info?.error?.code === 'string' &&
          [
            'model_not_found',
            'insufficient_quota',
            'rate_limit_exceeded',
            'invalid_api_key',
            'invalid_json_schema',
            'unsupported_parameter',
            'unsupported_value',
            'invalid_request_error',
            'invalid_type',
          ].includes(info.error.code)
            ? info.error.code
            : 'request_failed';
        throw new Error('OpenAI HTTP ' + res.status + ' ' + code);
      }
      return await res.json();
    } catch (e) {
      if (e instanceof Error && /^OpenAI HTTP \d{3} [a-z_]+$/.test(e.message)) throw e;
      const cause = (e as { cause?: { code?: unknown } })?.cause?.code;
      const code =
        typeof cause === 'string' && /^(?:UND_ERR_[A-Z_]{1,24}|E[A-Z_]{2,24})$/.test(cause)
          ? ' (' + cause + ')'
          : '';
      throw new Error(
        signal.aborted ? '请求超时或已取消，调用情况未知' : 'OpenAI 代理请求未完成，调用情况未知' + code,
      );
    } finally {
      await dispatcher.destroy();
    }
  };
}
export const envelope = z.object({
  status: z.literal('completed'),
  model: z.string().regex(/^gpt-6\.1-terra(?:-\d{4}-\d{2}-\d{2})?$/),
  usage: z.object({
    input_tokens: z.int().nonnegative(),
    output_tokens: z.int().nonnegative(),
    total_tokens: z.int().nonnegative(),
  }),
  output: z.array(z.object({ type: z.string() }).passthrough()),
});
export type Envelope = z.infer<typeof envelope>;
export const format = (name: string, schema: object) => ({
  format: { type: 'json_schema', strict: true, name, schema },
});
export function content(data: Envelope) {
  const output = data.output.filter((i) => i.type !== 'reasoning');
  const [item] = z
    .tuple([
      z.object({
        type: z.literal('message'),
        content: z.tuple([z.object({ type: z.literal('output_text'), text: z.string() })]),
      }),
    ])
    .parse(output);
  return JSON.parse(item.content[0].text) as unknown;
}
export const strictObject = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  additionalProperties: false,
  required: Object.keys(properties),
});
