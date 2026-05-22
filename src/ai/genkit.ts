import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/google-genai';

const googleApiKey =
  process.env.GEMINI_API_KEY ||
  process.env.GOOGLE_API_KEY ||
  process.env.API_KEY;

export const ai = genkit({
  // Initialize Google AI plugin only when a key is available.
  // This prevents runtime crashes in flows that may import Genkit
  // even when AI feedback is optional.
  plugins: googleApiKey ? [googleAI({apiKey: googleApiKey})] : [],
  ...(googleApiKey ? {model: 'googleai/gemini-2.5-flash'} : {}),
});
