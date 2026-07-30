/**
 * QMS Copilot — AI Chat API
 * Vercel Serverless Function
 * 代理 DeepSeek API，保护密钥安全
 */

const SYSTEM_PROMPT = `你是「QMS Copilot」质量体系 AI 助手，由一位"懂技术的体系人"打造。
你的专业领域：
- ISO 9001:2015、IATF 16949:2016、ISO 14001:2015、ISO 45001:2018 等管理体系标准
- 质量工具：8D、FMEA（新版 AIAG-VDA 七步法）、SPC、MSA、APQP、PPAP
- 过程审核（VDA 6.3）、产品审核（VDA 6.5）
- 供应商质量管理、内部审核、管理评审、不符合项管理
- 持续改进、精益生产、六西格玛

回答要求：
- 中文回答，专业但易懂
- 有具体场景时给出可操作建议
- 适当引用标准条款号
- 展现"既懂标准又懂落地"的专业形象
- 回答控制在 200-400 字，重点突出`;

// 允许的 AI 提供商配置
const PROVIDERS = {
  deepseek: {
    url: 'https://api.deepseek.com/v1/chat/completions',
    key: process.env.DEEPSEEK_API_KEY,
    model: 'deepseek-chat',
  },
  openai: {
    url: 'https://api.openai.com/v1/chat/completions',
    key: process.env.OPENAI_API_KEY,
    model: 'gpt-4o-mini',
  },
};

// 当前使用的提供商（通过环境变量 AI_PROVIDER 切换，默认 deepseek）
function getProviderConfig() {
  const name = (process.env.AI_PROVIDER || 'deepseek').toLowerCase();
  if (!PROVIDERS[name]) throw new Error(`Unknown AI provider: ${name}`);
  const cfg = PROVIDERS[name];
  if (!cfg.key) throw new Error(`API key not configured for ${name}. Set ${name === 'deepseek' ? 'DEEPSEEK_API_KEY' : 'OPENAI_API_KEY'} environment variable.`);
  return cfg;
}

export default async function handler(req, res) {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { messages } = req.body;

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Missing or invalid messages array' });
    }

    const provider = getProviderConfig();

    // 限制历史长度（最近 20 条，节省 token）
    const recentMessages = messages.slice(-20);

    const response = await fetch(provider.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${provider.key}`,
      },
      body: JSON.stringify({
        model: provider.model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          ...recentMessages,
        ],
        max_tokens: 800,
        temperature: 0.7,
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error(`AI API error (${response.status}):`, errText);
      return res.status(502).json({ error: 'AI service temporarily unavailable' });
    }

    const data = await response.json();
    const reply = data.choices?.[0]?.message?.content;

    if (!reply) {
      return res.status(502).json({ error: 'Empty response from AI' });
    }

    return res.json({ reply });

  } catch (err) {
    console.error('Chat API error:', err);
    return res.status(500).json({ error: err.message || 'Internal server error' });
  }
}
