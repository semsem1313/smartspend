import "server-only";
import { GoogleGenAI } from "@google/genai";

export const GEMINI_CATEGORIZE_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_QA_MODEL = "gemini-4-hydrogen";

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}
