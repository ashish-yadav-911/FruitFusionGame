
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export async function getMotivationalMessage(score: number, eventType: 'merge' | 'gameover' | 'win'): Promise<string> {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `The player is playing a fruit merging game. 
                 Current Score: ${score}. 
                 Latest Event: ${eventType === 'gameover' ? 'The player just lost because their fruits stacked too high!' : eventType === 'win' ? 'The player just won the game!' : 'The player merged fruits.'}
                 
                 Task: Write a very short, cute, and encouraging sentence (max 10 words).
                 Context: In this game, losing happens when fruits stay above the red line for too long.
                 Requirement: Be specific but brief. If they lost, encourage them to try again and watch the stack height. 
                 CRITICAL: Do not return one-word answers or fragments like "Don't". 
                 Example: "Oh no! The stack got too high. Try again!" or "Wow! That was a juicy merge!"`,
      config: {
        maxOutputTokens: 50,
        temperature: 0.8,
      }
    });

    // Safely handle potential undefined text property from the model response
    const rawText = response.text;
    const text = rawText ? rawText.trim() : "";
    
    // Final fallback if the string is empty or just whitespace
    if (!text || text.length < 3) {
      if (eventType === 'gameover') return "Watch out for that red line! Try again?";
      if (eventType === 'win') return "Incredible! You are a fruit master!";
      return "Keep those fruits merging!";
    }

    return text;
  } catch (error) {
    console.error("Gemini Error:", error);
    // Return a friendly fallback instead of letting the UI fail
    if (eventType === 'gameover') return "The stack reached too high! Want to try again?";
    return "Great job! Keep those fruits rolling!";
  }
}
