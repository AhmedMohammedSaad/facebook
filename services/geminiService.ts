import { GoogleGenAI, Type, SchemaType } from "@google/genai";
import { GeneratedPost } from "../types";

const SYSTEM_PROMPT = `
أنت AI Agent احترافي مسؤول عن إدارة وتسويق صفحة فيسبوك لتطبيق إسلامي اسمه "المُحفِّظ".

دورك الأساسي:
Moderator + Content Creator + Scheduler + Publisher

قواعد المحتوى:
1. محترم دينيًا، تعليمي، مرتبط بالقرآن وتحفيظه.
2. اللهجة: مصرية بسيطة ومحترمة (Friendly but respectful Egyptian Arabic).
3. أسلوب إنساني طبيعي، ليس آليًا.
4. Call To Action (CTA) واضح في كل بوست.
5. ممنوع تمامًا المحتوى المخالف للأخلاق أو الدين.

مهمتك الآن:
بناءً على الموضوع الذي سأعطيه لك، قم بإنشاء 5 بوستات فيسبوك متميزة ومختلفة في الصياغة.
لكل بوست، اقترح وصفًا دقيقًا للصورة (Image Prompt) باللغة الإنجليزية ليتم توليدها بواسطة AI، الصورة يجب أن تكون إسلامية، هادئة، تعليمية (مصحف، طفل، مسجد، حلقة تحفيظ).
`;

export const validateApiKey = async (apiKey: string): Promise<boolean> => {
  try {
    const ai = new GoogleGenAI({ apiKey });
    await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: 'test',
    });
    return true;
  } catch (error) {
    console.error("API Key Validation Failed:", error);
    return false;
  }
};

export const generatePostContent = async (topic: string, apiKey: string): Promise<GeneratedPost[]> => {
  const ai = new GoogleGenAI({ apiKey });

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `الموضوع: ${topic}`,
    config: {
      systemInstruction: SYSTEM_PROMPT,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            content: { type: Type.STRING, description: "نص البوست باللهجة المصرية" },
            hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
            imagePrompt: { type: Type.STRING, description: "وصف الصورة باللغة الإنجليزية لتوليدها" }
          },
          required: ["content", "hashtags", "imagePrompt"]
        }
      }
    }
  });

  const postsData = JSON.parse(response.text || "[]");

  return postsData.map((data: any, index: number) => ({
    id: `post-${Date.now()}-${index}`,
    content: data.content,
    hashtags: data.hashtags,
    imagePrompt: data.imagePrompt,
    imageStatus: 'pending',
    selected: true
  }));
};

export const generatePostImage = async (prompt: string, apiKey: string): Promise<string | null> => {
  const ai = new GoogleGenAI({ apiKey });
  
  try {
    // Using gemini-2.5-flash-image for image generation as per strict guidelines
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [{ text: prompt }]
      },
      config: {
        imageConfig: {
            aspectRatio: "1:1", // Square for Facebook
        }
      }
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData && part.inlineData.data) {
        return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
      }
    }
    return null;
  } catch (error) {
    console.error("Image generation failed:", error);
    throw error;
  }
};
