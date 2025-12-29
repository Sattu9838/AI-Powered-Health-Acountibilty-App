
import { GoogleGenAI, Type } from "@google/genai";

const getAI = () => new GoogleGenAI({ apiKey: process.env.API_KEY });

/**
 * Verifies if an image is taken in a gym and checks if the person matches the profile image.
 */
export async function verifyGymProof(
  proofBase64: string, 
  profileBase64: string, 
  previousImages: string[]
): Promise<{ isGym: boolean; isPersonMatched: boolean; isDuplicate: boolean; message: string }> {
  const ai = getAI();
  const prompt = `Perform a high-precision verification protocol.
  1. Image A (First): The new proof image.
  2. Image B (Second): The user's reference profile image.
  
  Tasks:
  - ENVIRONMENT: Is Image A taken in a gym/fitness facility?
  - IDENTITY: Does the person in Image A match the person in Image B? Check facial structure, build, and key identifiers.
  - INTEGRITY: Is Image A a duplicate of any session images provided after the first two?
  
  Provide a detailed verification message and boolean status. Return JSON.`;
  
  try {
    const parts: any[] = [
      { inlineData: { mimeType: "image/jpeg", data: proofBase64.split(',')[1] || proofBase64 } },
      { inlineData: { mimeType: "image/jpeg", data: profileBase64.split(',')[1] || profileBase64 } }
    ];
    
    // Add previous images for duplicate check
    previousImages.slice(-3).forEach((img) => {
      parts.push({
        inlineData: { mimeType: "image/jpeg", data: img.split(',')[1] || img }
      });
    });

    parts.push({ text: prompt });

    const response = await ai.models.generateContent({
      model: "gemini-3-pro-preview", // Using Pro for complex face-matching logic
      contents: { parts },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isGym: { type: Type.BOOLEAN },
            isPersonMatched: { type: Type.BOOLEAN },
            isDuplicate: { type: Type.BOOLEAN },
            message: { type: Type.STRING }
          },
          required: ["isGym", "isPersonMatched", "isDuplicate", "message"]
        }
      }
    });

    return JSON.parse(response.text || '{}');
  } catch (error) {
    console.error("Verification Protocol Error:", error);
    return { isGym: false, isPersonMatched: false, isDuplicate: false, message: "Verification system offline." };
  }
}

export async function editGymImage(base64Image: string, instruction: string): Promise<string> {
  const ai = getAI();
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image',
    contents: {
      parts: [
        { inlineData: { data: base64Image.split(',')[1], mimeType: 'image/png' } },
        { text: instruction },
      ],
    },
  });
  
  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
  }
  throw new Error("No image generated");
}

export async function getRealTimeEnvironment(lat: number, lon: number): Promise<any> {
  const ai = getAI();
  const prompt = `Fetch current HYPER-PRECISE weather and environmental data for ${lat}, ${lon}. 
  Provide: Temperature (decimal), AQI (1-500 scale), Wind Speed (km/h), Humidity (%), Sunrise/Sunset times, and exact location name.
  Use real-time grounding via Google Search/Maps.`;
  
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        tools: [{ googleMaps: {} }, { googleSearch: {} }],
        toolConfig: {
          retrievalConfig: { latLng: { latitude: lat, longitude: lon } }
        }
      },
    });

    const structuredResponse = await ai.models.generateContent({
      model: "gemini-flash-lite-latest",
      contents: `Structure into JSON: ${response.text}`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            temperature: { type: Type.NUMBER },
            aqi: { type: Type.NUMBER },
            windSpeed: { type: Type.NUMBER },
            humidity: { type: Type.NUMBER },
            sunrise: { type: Type.STRING },
            sunset: { type: Type.STRING },
            weatherDescription: { type: Type.STRING },
            address: { type: Type.STRING }
          }
        }
      }
    });
    return JSON.parse(structuredResponse.text || '{}');
  } catch (error) {
    return { temperature: 20.4, aqi: 42, windSpeed: 12.5, humidity: 48, sunrise: "06:12 AM", sunset: "06:45 PM", weatherDescription: "Partly Cloudy", address: "Gym Precinct" };
  }
}

export async function generateVeoVideo(base64Image: string): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  const prompt = "Cinematic slow-motion pan of a dedicated athlete training in a high-contrast modern gym setting.";
  
  let operation = await ai.models.generateVideos({
    model: 'veo-3.1-fast-generate-preview',
    prompt,
    image: { imageBytes: base64Image.split(',')[1], mimeType: 'image/jpeg' },
    config: { numberOfVideos: 1, resolution: '720p', aspectRatio: '9:16' }
  });

  while (!operation.done) {
    await new Promise(resolve => setTimeout(resolve, 10000));
    operation = await ai.operations.getVideosOperation({ operation: operation });
  }

  const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
  const response = await fetch(`${downloadLink}&key=${process.env.API_KEY}`);
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export async function getDailyMotivation(day: number, isStreakBroken: boolean): Promise<string> {
  const ai = getAI();
  const prompt = isStreakBroken 
    ? "Brave failure and return stronger. One short aggressive line." 
    : `Day ${day} intensity. One high-energy motivational quote.`;
  
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: prompt
  });
  return response.text || "Unstoppable.";
}
