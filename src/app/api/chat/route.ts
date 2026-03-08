import { NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';

// Retrieve your API key from environment variables
const apiKey = process.env.GEMINI_API_KEY;

export async function POST(req: Request) {
    try {
        if (!apiKey) {
            return NextResponse.json(
                { message: "🚨 GEMINI_API_KEY is missing in your .env.local file! Please add it to talk to the AI." },
                { status: 400 }
            );
        }

        const { messages } = await req.json();

        if (!messages || !Array.isArray(messages)) {
            return NextResponse.json(
                { message: "Invalid message format." },
                { status: 400 }
            );
        }

        // Initialize the Gemini SDK
        const genAI = new GoogleGenerativeAI(apiKey);
        // We use gemini-2.5-flash which is explicitly authorized by the provided API key
        const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

        // Convert our chat history UI format into Google's required Content[] format
        const history = messages.slice(0, -1).map((msg: any) => ({
            role: msg.role === 'user' ? 'user' : 'model',
            parts: [{ text: msg.content }],
        }));

        // The exact latest message
        const latestMessage = messages[messages.length - 1].content;

        // Start chat with existing history
        const chat = model.startChat({
            history: [
                {
                    role: 'user',
                    parts: [{ text: "You are a helpful, empathetic medical assistant for 'Life After Diagnosis', a blood donation platform. Give concise, friendly answers regarding blood types, conditions, and the platform." }]
                },
                {
                    role: 'model',
                    parts: [{ text: "I understand. I am ready to assist users of the Life After Diagnosis network with their blood donation and medical inquiries warmly and concisely." }]
                },
                ...history
            ]
        });

        const result = await chat.sendMessage(latestMessage);
        const responseText = result.response.text();

        return NextResponse.json({ reply: responseText });

    } catch (error: any) {
        console.error("Gemini API Error:", error);
        return NextResponse.json(
            { message: "An error occurred while generating a response. " + error.message },
            { status: 500 }
        );
    }
}
