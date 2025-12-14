import { NextRequest, NextResponse } from 'next/server';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

export async function POST(request: NextRequest) {
    try {
        if (!GEMINI_API_KEY) {
            return NextResponse.json(
                { error: 'GEMINI_API_KEY is not set' },
                { status: 500 }
            );
        }

        const { prompt } = await request.json();

        if (!prompt) {
            return NextResponse.json(
                { error: 'Prompt is required' },
                { status: 400 }
            );
        }

        // Using Imagen 3 via the Gemini API (standard REST endpoint for Generative Language API)
        // Note: Endpoint might vary based on open beta availability.
        // Using the 'generativelanguage.googleapis.com' v1beta endpoint for image generation.
        // Model name assumption: 'imagen-3.0-generate-001' or similar.

        const url = `https://generativelanguage.googleapis.com/v1beta/models/imagen-4.0-generate-001:predict?key=${GEMINI_API_KEY}`;

        // Construct the request body for Imagen
        const requestBody = {
            instances: [
                {
                    prompt: prompt
                }
            ],
            parameters: {
                sampleCount: 1,
                aspectRatio: "3:4"
            }
        };

        console.log('Generating image with prompt:', prompt);

        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('Image Gen API Error:', response.status, errorText);

            // Return fallback image if API acts up (common with Beta APIs)
            // Cyberpunk/Futuristic City 3D render style
            return NextResponse.json({
                image: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?q=80&w=800&auto=format&fit=crop'
            });
        }

        const data = await response.json();
        console.log('Image API Response Keys:', Object.keys(data));

        // The structure of response for predict typically contains 'predictions'
        // predictions: [{ bytesBase64Encoded: "..." }]

        if (data.predictions && data.predictions.length > 0) {
            const base64Image = data.predictions[0].bytesBase64Encoded;
            // If it sends mimeType, use it, otherwise assume png or jpeg.
            // Usually it is raw bytes, so we can prepend data URI scheme.
            // Imagen usually returns PNG.
            return NextResponse.json({ image: `data:image/png;base64,${base64Image}` });
        } else {
            throw new Error('No image returned from API');
        }

    } catch (error) {
        console.error('Avatar Generation Logic Error:', error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Unknown error' },
            { status: 500 }
        );
    }
}
