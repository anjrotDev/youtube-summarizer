const { app } = require("@azure/functions");
const { MongoClient } = require("mongodb");
const { GoogleGenAI } = require("@google/genai");

const mongoUri = process.env.MONGODB_URI;
const geminiApiKey = process.env.GEMINI_API_KEY;

let dbClient = null;

const connectToDb = async () => {
  if (dbClient) return dbClient;
  try {
    dbClient = new MongoClient(mongoUri);
    await dbClient.connect();
    console.log("Connected to Mongodb");
    return dbClient;
  } catch (error) {
    console.error("MongoDb connection Error", error);
    throw error;
  }
};

app.http("ChatSummarizer", {
  methods: ["POST"],
  authLevel: "anonymous",
  handler: async (request, context) => {
    context.log(`Http function processed request for url "${request.url}"`);
    try {
      // Conectar a la db
      const client = await connectToDb();
      const db = client.db("youtube_ai_chat");
      const chatCollection = db.collection("chats");

      // Extraer los datos request
      /**
             videoId: string
             transcript?: string
             promp: string
             */

      const body = await request.json();
      const videoId = body.videoId;
      const userPrompt = body.prompt;
      const videoTranscript = body.transcript;

      // Insertar esos datos en la db
      const videoIdExists = await chatCollection.findOne({ videoId });
      let history = [];

      if (!videoIdExists) {
        context.log("VideoId Exists!!!");
        const systemMessage = {
          role: "user",
          parts: [{ text: `You are a helpful YouTube assistant. Answer based on this transcript:\n\n${videoTranscript.substring(0, 30000)}...` }]
        };

        history = [systemMessage];

        await chatCollection.insertOne({
          videoId,
          history,
          createdAt: new Date()
        });
      } else {
        history = videoIdExists.history;
      }

      const newAI = new GoogleGenAI({ apiKey: geminiApiKey });
      const chat = newAI.chats.create({
        model: "gemini-2.5-flash-lite",
        history
      });

      const result = await chat.sendMessage({ message: userPrompt });
      const response = result.text;

      const newInfo = [
        { role: "user", parts: [{ text: userPrompt }] },
        { role: "model", parts: [{ text: response }] }
      ];

      await chatCollection.updateOne({ videoId }, { $push: { history: { $each: newInfo } } });

      return {
        status: 200,
        jsonBody: {
          response: response,
          videoId
        }
      };
    } catch (error) {
      context.error("Internal Error", error);
      return { status: 500, body: "Internal Server Error" + error.message };
    }
  }
});
