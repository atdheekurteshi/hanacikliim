import {aiPrivacyMiddleware} from './server/aiPrivacy';
import {protectionFromEnv} from './server/protection';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Modality, Type } from '@google/genai';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  const protection = protectionFromEnv(process.env);
  app.set('trust proxy', protection.trustProxy);
  app.post('/api/session', ...protection.issueSession);
  app.use('/api/ai', ...protection.callerLimits, ...aiPrivacyMiddleware(() => process.env), protection.totalLimit);
  // Middleware
  app.use(express.json({ limit: '10mb' }));

  // Helper function for GenAI client
  const getGenAI = () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY është e nevojshme. Ju lutemi vendosni çelësin tuaj te Cilësimet.');
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        retryOptions:{attempts:1},
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });
  };

  async function generateOnce(ai:GoogleGenAI,params:any){const response=await ai.models.generateContent({...params,config:{...params.config,maxOutputTokens:4096}});const reason=response.candidates?.[0]?.finishReason;if(reason&&reason!=='STOP')throw Error('Incomplete response');return response;}

  // 1. AI Chat Endpoint (Supports text & optional image input, context-aware)
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const { messages, userContext, imageBase64, imageMime } = req.body;
      const ai = getGenAI();

      const systemInstruction = `Ti je Hëna AI dhe u përgjigjesh pyetjeve për ciklin menstrual dhe shëndetin.
Përgjigju në shqip, ose në gjuhën e pyetjes, thjesht dhe me respekt.

INFORMATAT E CIKLIT TË PËRDORUESES SOT:
- Cikli sot: ${userContext?.cycleDay ? `Dita ${userContext.cycleDay}, ${userContext.phaseName}` : 'e panjohur, nuk ka datë të shënuar'}
- Përshkrimi i fazës: ${userContext?.phaseDescription || 'N/A'}
- Simptomat e fundit: ${userContext?.recentSymptoms || 'S’ka simptoma të shënuara'}
- Humori sot: ${userContext?.mood || 'S’ka të dhëna'}

UDHËZIME TË RËNDËSISHME:
1. Fillo me përgjigjen. Shkruaj shkurt, me fjalë të përditshme, pa emoji, pa lavdërime dhe pa slogane.
2. Mos shpik të dhëna për përdoruesen. Nëse diçka nuk dihet ose nuk është e provuar, thuaje.
3. Mos jep diagnozë. Për dhimbje të forta, gjakderdhje të pazakontë ose simptoma që vazhdojnë, këshillo vizitë te mjeku ose gjinekologu.`;

      const contents: any[] = [];

      // If messages array exists
      if (Array.isArray(messages) && messages.length > 0) {
        // Convert history
        for (const msg of messages) {
          contents.push({
            role: msg.role === 'user' ? 'user' : 'model',
            parts: [{ text: msg.text }]
          });
        }
      }

      // If image is attached to the current request
      if (imageBase64 && imageMime) {
        const lastUser = contents.length > 0 && contents[contents.length - 1].role === 'user'
          ? contents[contents.length - 1]
          : null;
        
        const imagePart = {
          inlineData: {
            data: imageBase64,
            mimeType: imageMime
          }
        };

        if (lastUser) {
          lastUser.parts.unshift(imagePart);
        } else {
          contents.push({
            role: 'user',
            parts: [imagePart, { text: 'Analizo këtë imazh te lidhur me ciklin tim.' }]
          });
        }
      }

      if (contents.length === 0) {
        contents.push({
          role: 'user',
          parts: [{ text: 'Përshëndetje Hëna! Më jep një këshillë të shkurtër për sot.' }]
        });
      }

      const response = await generateOnce(ai,{
        model: 'gemini-3.6-flash',
        contents,
        config: {
          systemInstruction,
          temperature: 0.7
        }
      });

      res.json({ text: response.text });
    } catch (err: any) {
      console.error('Error in /api/ai/chat:');
      res.status(500).json({ error: err.message || 'Gabim gjatë procesimit të pyetjes suaj.' });
    }
  });

  // 2. AI Daily Insight Endpoint
  app.post('/api/ai/daily-insight', async (req, res) => {
    try {
      const { userContext } = req.body;
      const ai = getGenAI();

      const prompt = `Shkruaj një këshillë të shkurtër për sot në shqip, me fjalë të përditshme, pa emoji dhe pa slogane. Mos shpik të dhëna për përdoruesen.
E dhëna e ciklit:
- Dita e ciklit: ${userContext?.cycleDay || 'e panjohur'}
- Faza: ${userContext?.cycleDay ? userContext.phaseName : 'e panjohur'}
- Simptomat sot: ${userContext?.recentSymptoms || 'të pashënuara'}
- Humori sot: ${userContext?.mood || 'i pashënuar'}

Krijo një përgjigje JSON me këtë strukturë presize:
{
  "title": "Këshilla në pak fjalë",
  "hormoneStatus": "Një fjali për atë që ndodh zakonisht me hormonet në këtë fazë",
  "dailyTip": "Një këshillë praktike për sot"
}`;

      const response = await generateOnce(ai,{
        model: 'gemini-3.6-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              hormoneStatus: { type: Type.STRING },
              dailyTip: { type: Type.STRING }
            },
            required: ['title', 'hormoneStatus', 'dailyTip']
          }
        }
      });

      const parsed = JSON.parse(response.text || '{}');
      res.json(parsed);
    } catch (err: any) {
      console.error('Error in /api/ai/daily-insight:');
      res.status(500).json({ error: err.message || 'Nuk u mundësua gjenerimi i insight ditor.' });
    }
  });

  // 3. AI Personalized Recipe & Exercise Recommendation Endpoint
  app.post('/api/ai/recommendations', async (req, res) => {
    try {
      const { phaseName, cycleDay } = req.body;
      const ai = getGenAI();

      const prompt = `Jep ide për ushqim dhe lëvizje në shqip, me fjalë të përditshme dhe pa emoji. Mos premto efekte mbi hormonet.
Faza e ciklit: ${cycleDay ? `${phaseName}, dita ${cycleDay}` : 'e panjohur, jep ide të përgjithshme'}.

Krijo një përgjigje JSON:
{
  "recipes": [
    {
      "name": "Emri i recetës",
      "prepTime": "15 min",
      "benefits": "Pse mund të jetë zgjedhje e mirë",
      "ingredients": ["përbërës 1", "përbërës 2", "përbërës 3"],
      "instructions": "Udhëzime të shkurtra përgatitjeje"
    }
  ],
  "exercises": [
    {
      "title": "Emri i ushtrimit / stërvitjes",
      "duration": "20 min",
      "intensity": "E ulët / E mesme / E lartë",
      "description": "Si bëhet ushtrimi"
    }
  ]
}`;

      const response = await generateOnce(ai,{
        model: 'gemini-3.6-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recipes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    prepTime: { type: Type.STRING },
                    benefits: { type: Type.STRING },
                    ingredients: { type: Type.ARRAY, items: { type: Type.STRING } },
                    instructions: { type: Type.STRING }
                  },
                  required: ['name', 'prepTime', 'benefits', 'ingredients', 'instructions']
                }
              },
              exercises: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    duration: { type: Type.STRING },
                    intensity: { type: Type.STRING },
                    description: { type: Type.STRING }
                  },
                  required: ['title', 'duration', 'intensity', 'description']
                }
              }
            },
            required: ['recipes', 'exercises']
          }
        }
      });

      const parsed = JSON.parse(response.text || '{}');
      res.json(parsed);
    } catch (err: any) {
      console.error('Error in /api/ai/recommendations:');
      res.status(500).json({ error: err.message || 'Gabim gjatë marrjes së rekomandimeve.' });
    }
  });

  // 4. AI Text-to-Speech (TTS) Endpoint
  app.post('/api/ai/tts', async (req, res) => {
    try {
      const { text, voiceName } = req.body;
      const ai = getGenAI();

      const speechText = text || 'Përshëndetje e dashur! Dita yt le të jetë e mbushur me qetësi, dashuri dhe energji pozitive.';

      const response = await generateOnce(ai,{
        model: 'gemini-3.1-flash-tts-preview',
        contents: [{ parts: [{ text: speechText }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voiceName || 'Kore' } // 'Kore', 'Zephyr', 'Puck'
            }
          }
        }
      });

      const audioBase64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!audioBase64) {
        throw new Error('Nuk u gjenerua asnjë audio.');
      }

      res.json({ audioBase64 });
    } catch (err: any) {
      console.error('Error in /api/ai/tts:');
      res.status(500).json({ error: err.message || 'Gjenerimi i audios dështoi.' });
    }
  });

  // 5. AI Cycle Art & Aura Generator Endpoint
  app.post('/api/ai/generate-art', async (req, res) => {
    try {
      const { phaseName, moodPrompt } = req.body;
      const ai = getGenAI();

      const imagePrompt = `A serene, ethereal, fine art illustration representing womanhood, the moon phase "${phaseName || 'Luminous Moon'}", floral elegance, soft pastel gradient aesthetic, artistic glowing moonlight, high quality, peaceful mood: ${moodPrompt || 'harmony and self care'}. No words or text.`;

      const response = await generateOnce(ai,{
        model: 'gemini-3.1-flash-lite-image',
        contents: {
          parts: [{ text: imagePrompt }]
        },
        config: {
          imageConfig: {
            aspectRatio: '1:1'
          }
        }
      });

      let imageUrl: string | null = null;
      if (response.candidates?.[0]?.content?.parts) {
        for (const part of response.candidates[0].content.parts) {
          if (part.inlineData?.data) {
            imageUrl = `data:image/png;base64,${part.inlineData.data}`;
            break;
          }
        }
      }

      if (!imageUrl) {
        throw new Error('Imazhi nuk mund të krijohej.');
      }

      res.json({ imageUrl });
    } catch (err: any) {
      console.error('Error in /api/ai/generate-art:');
      res.status(500).json({ error: err.message || 'Krijimi i artit dështoi.' });
    }
  });

  // 6. AI Symptom & Pattern Analysis Endpoint
  app.post('/api/ai/analyze-symptoms', async (req, res) => {
    try {
      const { periodDaysLogs } = req.body;
      const ai = getGenAI();

      const prompt = `Përmblidh regjistrimet e mëposhtme të ciklit: simptomat, dhimbjen, humorin dhe rrjedhjen. Mos jep diagnozë dhe mos nxirr përfundime që të dhënat nuk i mbështesin.

Regjistrimet:
${JSON.stringify(periodDaysLogs || [], null, 2)}

Shkruaj në shqip, me fjalë të përditshme dhe pa emoji:
1. Përmbledhje e trendeve kryesore (intensiteti i dhimbjes, simptomat më të shpeshta, humori).
2. Tre këshilla praktike për të ulur shqetësimin.
3. Tregues se kur duhet t'i kushtohet vëmendje e veçantë.

Krijo përgjigje JSON:
{
  "summary": "Tekst përmbledhës...",
  "patternObserved": "Trendi i vërejtur...",
  "recommendations": ["këshillë 1", "këshillë 2", "këshillë 3"],
  "medicalAlert": "Nëse është e nevojshme ose bosh"
}`;

      const response = await generateOnce(ai,{
        model: 'gemini-3.6-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              patternObserved: { type: Type.STRING },
              recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
              medicalAlert: { type: Type.STRING }
            },
            required: ['summary', 'patternObserved', 'recommendations']
          }
        }
      });

      const parsed = JSON.parse(response.text || '{}');
      res.json(parsed);
    } catch (err: any) {
      console.error('Error in /api/ai/analyze-symptoms:');
      res.status(500).json({ error: err.message || 'Analiza e simptomave dështoi.' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Serveri Hëna po funksionon në http://0.0.0.0:${PORT}`);
  });
}

startServer();
