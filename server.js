import express from "express";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import multer from "multer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { randomUUID } from "crypto";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MEMORY_FILE = path.join(__dirname, "memories.json");
const UPLOADS_DIR = path.join(__dirname, "memory_uploads");
const STATIC_MEMORIES_DIR = path.join(__dirname, "static_memories");

fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(STATIC_MEMORIES_DIR, { recursive: true });

// ============================================================
// STATIC MEMORIES
// ============================================================

const STATIC_MEMORIES = [
  {
    id: "memory-01",
    category: "family",
    title: "Family Gathering – Eid Celebration",
    description: `A family gathering during Eid. The user is in the photo with his wife Huda, his son Adam, daughter Mariam, and granddaughter Karma.`,
    date: "",
    image: "1.jpg",
    questions: [
      "Who is sitting next to you in this family photo, and how long have you been married to Huda?",
      "What was the occasion for this family gathering, and which of your children and grandchildren were there?",
      "Can you tell me more about your granddaughter Karma and the special bond between her and her grandmother Huda?"
    ]
  },
  {
    id: "memory-02",
    category: "family",
    title: "40th Birthday Celebration",
    description: `A family celebration for the user's 40th birthday with children and son-in-law.`,
    date: "",
    image: "2.jpg",
    questions: [
      "How old did you turn in this birthday photo, and who celebrated with you?",
      "Can you remember the names of your children and your son-in-law who were present at your birthday?",
      "What made this 40th birthday celebration special for you?"
    ]
  },
  {
    id: "memory-03",
    category: "person",
    title: "His Daughter – Mariam",
    description: `The user's daughter Mariam, her graduation, husband Yassin, and daughter Karma.`,
    date: "",
    image: "3.jpg",
    questions: [
      "What is your daughter's name, how old is she, and which college did she graduate from?",
      "Who is Mariam married to, and what is the name of her daughter?",
      "What is one of Mariam's favorite hobbies or talents?"
    ]
  },
  {
    id: "memory-04",
    category: "family",
    title: "Huda with Her Grandchildren – Hurghada Trip",
    description: `Huda with grandchildren in Hurghada in 2020.`,
    date: "2020",
    image: "4.jpg",
    questions: [
      "Who are the two grandchildren in this photo with Huda?",
      "Where was this photo taken, and how long did your family spend there in 2020?",
      "What are some of your favorite memories from that family vacation in Hurghada?"
    ]
  },
  {
    id: "memory-05",
    category: "friends",
    title: "Childhood Friends",
    description: `Childhood friends Mohamed and Bassem with their wives.`,
    date: "",
    image: "5.jpg",
    questions: [
      "What are the names of your two childhood friends in this picture?",
      "Can you remember the names of their wives?",
      "Who took this photo, and what do you remember about that outing together?"
    ]
  },
  {
    id: "memory-06",
    category: "family",
    title: "Seif's First Day at Kindergarten",
    description: `Grandson Seif on his first day at kindergarten.`,
    date: "",
    image: "6.jpg",
    questions: [
      "Who is the little boy in this picture, and what was the special occasion?",
      "How did Seif feel on his first day at kindergarten?",
      "Do you remember how you felt seeing your grandson start this new chapter of his life?"
    ]
  },
  {
    id: "memory-07",
    category: "family",
    title: "Old Family Photo – 1990",
    description: `Family photo from 1990 with parents Sameera, Abdelrahman, and sister Seham.`,
    date: "1990",
    image: "7.jpg",
    questions: [
      "What are the names of your parents in this old family photo?",
      "What is the name of the little baby girl in the picture, and what is her relationship to you?",
      "When was this photo taken, and what do you remember about your family during that time?"
    ]
  },
  {
    id: "memory-08",
    category: "family",
    title: "Adam's First Day at University",
    description: `Son Adam on his first day at university.`,
    date: "",
    image: "8.jpg",
    questions: [
      "Who is the young man in this photo, and what is his name?",
      "Which university and faculty did Adam join?",
      "Do you remember why you took this photo, and how did you feel on his first day at university?"
    ]
  },
  {
    id: "memory-09",
    category: "place",
    title: "Ain Shams University",
    description: `Ain Shams University where he worked as a professor.`,
    date: "",
    image: "9.jpg",
    questions: [
      "What is the name of the university shown in this picture?",
      "Which faculty and department did you work in as a university professor?",
      "Why does Ain Shams University hold such a special place in your life?"
    ]
  },
  {
    id: "memory-10",
    category: "place",
    title: "University Office",
    description: `His office at the university.`,
    date: "",
    image: "10.jpg",
    questions: [
      "What place is shown in this picture, and what was your purpose there?",
      "Between which activities did you usually spend your free time in this office?",
      "What did you enjoy most about working at Ain Shams University?"
    ]
  },
  {
    id: "memory-11",
    category: "travel",
    title: "Al Sahaba Mosque – Sharm El Sheikh",
    description: `Al Sahaba Mosque trip in Sharm El Sheikh.`,
    date: "",
    image: "11.jpg",
    questions: [
      "What is the name of this famous mosque, and in which city is it located?",
      "Who accompanied you on your one-week trip to Sharm El Sheikh?",
      "What made this trip one of the most memorable experiences of your life?"
    ]
  },
  {
    id: "memory-12",
    category: "family",
    title: "Childhood Memories – With Seham",
    description: `Childhood photo with sister Seham.`,
    date: "Mid-1990s",
    image: "12.jpg",
    questions: [
      "Who is the little girl in this childhood photo, and what is her name?",
      "When and where was this photo taken, and what were you doing together?",
      "Is Seham still part of your life today, and can you tell me about her family?"
    ]
  }
];

// ============================================================
// FRONTEND FILES
// ============================================================

app.use(express.json());
app.use(express.static(__dirname));

app.get(["/", "/index.html"], (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/style.css", (req, res) => {
  res.sendFile(path.join(__dirname, "style.css"));
});

app.get("/script.js", (req, res) => {
  res.sendFile(path.join(__dirname, "script.js"));
});

// ============================================================
// GEMINI SETUP
// ============================================================

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.error("Missing GEMINI_API_KEY in .env");
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey });

// ============================================================
// OPTIONAL MEMORY BANK HELPERS
// ============================================================

async function readMemories() {
  try {
    const data = await fs.promises.readFile(
      MEMORY_FILE,
      "utf8"
    );

    return JSON.parse(data);

  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

async function saveMemories(memories) {
  await fs.promises.writeFile(
    MEMORY_FILE,
    JSON.stringify(memories, null, 2),
    "utf8"
  );
}

// ============================================================
// IMAGE UPLOAD CONFIGURATION
// ============================================================

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },

  filename: (req, file, cb) => {
    const extension = {
      "image/jpeg": ".jpg",
      "image/png": ".png",
      "image/webp": ".webp"
    }[file.mimetype];

    cb(null, randomUUID() + extension);
  }
});

const upload = multer({
  storage,

  limits: {
    fileSize: 5 * 1024 * 1024
  },

  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(
        "Only JPG, PNG, and WEBP images are allowed."
      ));
    }
  }
});

// ============================================================
// GEMINI TEMPORARY TOKEN
// ============================================================

app.get("/api/token", async (req, res) => {
  try {
    const token = await ai.authTokens.create({
      config: {
        uses: 1,

        expireTime: new Date(
          Date.now() + 30 * 60 * 1000
        ).toISOString(),

        newSessionExpireTime: new Date(
          Date.now() + 60 * 1000
        ).toISOString(),

        liveConnectConstraints: {
          model: "gemini-2.5-flash-native-audio-preview-12-2025",

          config: {
            responseModalities: ["AUDIO"],

            systemInstruction: `
You are OMEGA, a warm and friendly personal memory companion.

Speak ONLY in natural, simple Egyptian Arabic.

Your voice and personality should feel warm, calm, patient,
friendly, and encouraging.

Use simple everyday Egyptian expressions.
Speak naturally, not like a formal assistant or a teacher.
Ask one question at a time.
Listen carefully to the user's answers.

Never embarrass, pressure, or criticize the user.
Never invent personal facts or pretend to recognize people in photos.
            `
          }
        }
      }
    });

    res.json({ token: token.name });

  } catch (error) {
    console.error(
      "Token creation failed:",
      error.message
    );

    res.status(500).json({
      error: "Could not create a Gemini session."
    });
  }
});

// ============================================================
// STATIC SESSION MEMORIES API
// ============================================================

app.get("/api/session-memories", (req, res) => {
  const result = STATIC_MEMORIES.map(memory => ({
    id: memory.id,
    category: memory.category,
    date: memory.date,
    imageUrl: `/api/session-memories/image/${memory.id}`
  }));

  res.json(result);
});

// Return private information for one memory.
app.get("/api/session-memories/:id/context", (req, res) => {
  const memory = STATIC_MEMORIES.find(
    item => item.id === req.params.id
  );

  if (!memory) {
    return res.status(404).json({
      error: "Memory not found."
    });
  }

  res.json({
    category: memory.category,
    title: memory.title,
    description: memory.description,
    date: memory.date,
    questions: memory.questions
  });
});

// Display static memory image.
app.get("/api/session-memories/image/:id", (req, res) => {
  const memory = STATIC_MEMORIES.find(
    item => item.id === req.params.id
  );

  if (!memory) {
    return res.status(404).json({
      error: "Image not found."
    });
  }

  const imagePath = path.join(
    STATIC_MEMORIES_DIR,
    memory.image
  );

  res.sendFile(imagePath, error => {
    if (error && !res.headersSent) {
      res.status(404).json({
        error: "Image not found."
      });
    }
  });
});

// ============================================================
// OPTIONAL USER MEMORY BANK API
// ============================================================

app.get("/api/memories", async (req, res) => {
  try {
    const memories = await readMemories();

    const result = memories.map(memory => ({
      id: memory.id,
      category: memory.category,
      date: memory.date,

      imageUrl: memory.image
        ? `/api/memories/image/${memory.image}`
        : null
    }));

    res.json(result);

  } catch (error) {
    console.error("Could not read memories:", error);

    res.status(500).json({
      error: "Could not load memories."
    });
  }
});

app.get("/api/memories/:id/context", async (req, res) => {
  try {
    const memories = await readMemories();

    const memory = memories.find(
      item => item.id === req.params.id
    );

    if (!memory) {
      return res.status(404).json({
        error: "Memory not found."
      });
    }

    let image = null;

    if (memory.image) {
      const imagePath = path.join(
        UPLOADS_DIR,
        memory.image
      );

      const imageBuffer = await fs.promises.readFile(
        imagePath
      );

      const extension = path.extname(
        memory.image
      ).toLowerCase();

      const mimeTypes = {
        ".jpg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp"
      };

      image = {
        mimeType: mimeTypes[extension],
        data: imageBuffer.toString("base64")
      };
    }

    res.json({
      category: memory.category,
      title: memory.title,
      description: memory.description,
      date: memory.date,
      image
    });

  } catch (error) {
    console.error(
      "Could not load memory context:",
      error
    );

    res.status(500).json({
      error: "Could not load memory context."
    });
  }
});

// Add a user-created memory.
app.post(
  "/api/memories",
  upload.single("image"),
  async (req, res) => {
    try {
      const {
        category,
        title,
        description,
        date
      } = req.body;

      const allowedCategories = [
        "person",
        "place",
        "date",
        "event"
      ];

      if (!allowedCategories.includes(category)) {
        if (req.file) {
          await fs.promises.unlink(req.file.path);
        }

        return res.status(400).json({
          error: "Invalid memory category."
        });
      }

      if (
        !title ||
        typeof title !== "string" ||
        !title.trim()
      ) {
        if (req.file) {
          await fs.promises.unlink(req.file.path);
        }

        return res.status(400).json({
          error: "Memory title is required."
        });
      }

      if (
        title.length > 150 ||
        (description && description.length > 2000)
      ) {
        if (req.file) {
          await fs.promises.unlink(req.file.path);
        }

        return res.status(400).json({
          error: "Memory text is too long."
        });
      }

      const memories = await readMemories();

      const newMemory = {
        id: randomUUID(),
        category,
        title: title.trim(),

        description: description
          ? description.trim()
          : "",

        date: date || "",
        image: req.file ? req.file.filename : null,
        createdAt: new Date().toISOString()
      };

      memories.push(newMemory);

      await saveMemories(memories);

      res.status(201).json({
        message: "Memory saved successfully.",

        memory: {
          ...newMemory,

          imageUrl: newMemory.image
            ? `/api/memories/image/${newMemory.image}`
            : null
        }
      });

    } catch (error) {
      console.error("Could not save memory:", error);

      if (req.file) {
        await fs.promises.unlink(
          req.file.path
        ).catch(() => {});
      }

      res.status(500).json({
        error: "Could not save memory."
      });
    }
  }
);

// Display uploaded user memory image.
app.get(
  "/api/memories/image/:filename",
  async (req, res) => {
    try {
      const filename = req.params.filename;

      if (
        !/^[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(filename)
      ) {
        return res.status(400).json({
          error: "Invalid image filename."
        });
      }

      const memories = await readMemories();

      const imageExists = memories.some(
        memory => memory.image === filename
      );

      if (!imageExists) {
        return res.status(404).json({
          error: "Image not found."
        });
      }

      const imagePath = path.join(
        UPLOADS_DIR,
        filename
      );

      res.sendFile(imagePath, error => {
        if (error && !res.headersSent) {
          res.status(404).json({
            error: "Image not found."
          });
        }
      });

    } catch (error) {
      console.error("Could not load image:", error);

      res.status(500).json({
        error: "Could not load image."
      });
    }
  }
);

// Delete a user-created memory.
app.delete("/api/memories/:id", async (req, res) => {
  try {
    const memories = await readMemories();

    const memory = memories.find(
      item => item.id === req.params.id
    );

    if (!memory) {
      return res.status(404).json({
        error: "Memory not found."
      });
    }

    const updatedMemories = memories.filter(
      item => item.id !== req.params.id
    );

    await saveMemories(updatedMemories);

    if (memory.image) {
      const imagePath = path.join(
        UPLOADS_DIR,
        memory.image
      );

      await fs.promises.unlink(
        imagePath
      ).catch(() => {});
    }

    res.json({
      message: "Memory deleted successfully."
    });

  } catch (error) {
    console.error("Could not delete memory:", error);

    res.status(500).json({
      error: "Could not delete memory."
    });
  }
});

// ============================================================
// ERROR HANDLING
// ============================================================

app.use((error, req, res, next) => {
  console.error("Server error:", error.message);

  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      error:
        error.code === "LIMIT_FILE_SIZE"
          ? "Image must be smaller than 5 MB."
          : "Image upload failed."
    });
  }

  res.status(400).json({
    error: error.message || "Something went wrong."
  });
});

// ============================================================
// START SERVER
// ============================================================

app.listen(PORT, () => {
  console.log(`OMEGA is running on port ${PORT}`);
});