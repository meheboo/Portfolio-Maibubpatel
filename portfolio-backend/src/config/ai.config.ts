import { registerAs } from '@nestjs/config';

export default registerAs('ai', () => ({
  apiKey: process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY || '',
  model: process.env.GROQ_MODEL || process.env.OPENAI_MODEL || 'llama-3.3-70b-versatile',
  baseUrl: process.env.GROQ_BASE_URL || process.env.OPENAI_BASE_URL || 'https://api.groq.com/openai/v1',
}));
