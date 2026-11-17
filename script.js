import { GoogleGenAI, Modality } from "https://esm.sh/@google/genai";

// ============================================================
// UI ELEMENTS
// ============================================================

const micButton = document.getElementById("micButton");
const statusText = document.getElementById("status");
const description = document.getElementById("description");
const userText = document.getElementById("userText");
const aiText = document.getElementById("aiText");
const errorMessage = document.getElementById("errorMessage");

const currentMemory = document.getElementById("currentMemory");
const currentMemoryImage = document.getElementById("currentMemoryImage");
const currentMemoryTitle = document.getElementById("currentMemoryTitle");

// ============================================================
// AUDIO VARIABLES
// ============================================================

let session = null;
let audioStream = null;
let audioContext = null;
let processor = null;
let source = null;

let nextPlayTime = 0;
let isConnecting = false;
// User response timing
let userIsSpeaking = false;
let lastUserSpeechTime = 0;
let waitingForUserAnswer = false;

const USER_SILENCE_THRESHOLD = 4000; 
// ============================================================
// MEMORY & STATE VARIABLES
// ============================================================

let sessionMemories = [];
let currentMemoryIndex = 0;
let currentQuestionIndex = 0;
let currentMemoryQuestions = [];
let memorySessionActive = false;

// نظام المراحل الواضح لتتبع المحادثة والصور بدقة
let conversationPhase = "IDLE"; 
// المراحل الممكنة: "GREETING", "WAITING_USER_GREETING", "TRANSITION_TO_MEMORIES", "ASKING_QUESTION", "WAITING_USER_ANSWER", "MEMORY_WRAPUP", "FREE_CHAT"

// ============================================================
// HELPERS
// ============================================================

function showError(message) {
  errorMessage.textContent = message;
}

function floatTo16BitPCM(float32Array) {
  const int16Array = new Int16Array(float32Array.length);
  for (let i = 0; i < float32Array.length; i++) {
    const sample = Math.max(-1, Math.min(1, float32Array[i]));
    int16Array[i] = sample < 0 ? sample * 32768 : sample * 32767;
  }
  return int16Array;
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToInt16(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
}

function afterAudioPlayback(callback) {
  const remainingTime = audioContext ? Math.max(0, nextPlayTime - audioContext.currentTime) : 0;
  window.setTimeout(() => {
    if (session) callback();
  }, remainingTime * 1000 + 150);
}

// ============================================================
// LOAD STATIC MEMORIES
// ============================================================

async function loadSessionMemories() {
  const response = await fetch("/api/session-memories");
  if (!response.ok) {
    throw new Error("Could not load memory pictures.");
  }
  sessionMemories = await response.json();
}

// ============================================================
// DISPLAY / HIDE MEMORY IMAGE
// ============================================================

function displayCurrentMemory(memory, titleText) {
  currentMemory.style.display = "flex"; // إظهار القسم بوضوح
  if (memory.imageUrl) {
    currentMemoryImage.src = memory.imageUrl;
    currentMemoryImage.style.display = "block";
  } else {
    currentMemoryImage.removeAttribute("src");
    currentMemoryImage.style.display = "none";
  }
  currentMemoryTitle.textContent = titleText || memory.date || "";
  currentMemoryTitle.style.display = currentMemoryTitle.textContent ? "block" : "none";
}

function hideCurrentMemory() {
  currentMemory.style.display = "none"; // إخفاء القسم تماماً
  currentMemoryImage.removeAttribute("src");
  currentMemoryTitle.textContent = "";
}

// ============================================================
// START MEMORY CONVERSATION FLOW
// ============================================================

function startMemoryFlow() {
  if (!session) return;
  hideCurrentMemory();

  if (sessionMemories.length === 0) {
    memorySessionActive = false;
    session.sendRealtimeInput({ text: `رحّب باليوزر باللهجة المصرية وقله: "إزيك؟ عامل إيه النهارده؟"` });
    return;
  }

  memorySessionActive = true;
  currentMemoryIndex = 0;
  currentQuestionIndex = 0;
  conversationPhase = "GREETING";

  // الخطوة 1: بدء التحية
  session.sendRealtimeInput({
    text: `ابدأ المحادثة باللهجة المصرية الدافئة وقله بالحرف الواحد: "إزيك؟ عامل إيه النهارده؟" ثم توقف وانتظر رد اليوزر.`
  });

  statusText.textContent = "جاهز للكلام";
  description.textContent = "أوميجا معاك دلوقتي.";
}

// تحميل وعرض الصورة الحالية وسؤال السؤال الأول
// تحميل وعرض الصورة الحالية وسؤال السؤال الأول
async function loadAndAskCurrentMemory() {
  if (!session || !memorySessionActive) return;

  const memory = sessionMemories[currentMemoryIndex];
  if (!memory) return;

  try {
    const response = await fetch(`/api/session-memories/${encodeURIComponent(memory.id)}/context`);
    if (!response.ok) throw new Error("Could not load memory context.");

    const memoryData = await response.json();

    // عرض الصورة والعنوان فوراً على الشاشة في index.html
    displayCurrentMemory(memory, memoryData.title);

    currentQuestionIndex = 0;
    const questions = Array.isArray(memoryData.questions)
      ? memoryData.questions.filter(q => typeof q === "string" && q.trim().length > 0)
      : ["إيه اللي فاكره عن الصورة دي؟"];

    currentMemoryQuestions = questions;
    const firstQuestion = currentMemoryQuestions[currentQuestionIndex];

    conversationPhase = "ASKING_QUESTION";

    // إرسال أمر للأجينت ليسأل السؤال الأول
    session.sendRealtimeInput({
      text: `
[الصورة الحالية ظاهرة الآن على الشاشة - رقم ${currentMemoryIndex + 1} من ${sessionMemories.length}]
عنوان الصورة: ${memoryData.title}
وصف الذكرى: ${memoryData.description || ""}

السؤال الأول المطلوب منك سؤاله لليوزر الآن (باللهجة المصرية وبطريقة ودودة جداً):
"${firstQuestion}"

تعليمات صارمة:
- اسأل هذا السؤال فقط ولا تسأل أي شيء آخر معه.
- اتكلم باللهجة المصرية الطبيعية.
- بعد أن تسأل، توقف تماماً وانتظر إجابة اليوزر.
`
    });

    statusText.textContent = `بنفتكر مع بعض (${currentMemoryIndex + 1}/${sessionMemories.length})`;
    description.textContent = memoryData.title;

  } catch (error) {
    console.error(error);
    showError("مقدرناش نحمل بيانات الصورة.");
  }
}

// سؤال السؤال التالي في نفس الصورة
function askNextQuestion() {
  if (!session || !memorySessionActive) return;

  const question = currentMemoryQuestions[currentQuestionIndex];
  if (!question) {
    finishCurrentMemory();
    return;
  }

  conversationPhase = "ASKING_QUESTION";

  session.sendRealtimeInput({
    text: `
اليوزر رد على السؤال السابق وأنت رديت عليه بشكل دافئ وجميل.
دلوقتي اسأل السؤال التالي في الدور (رقم ${currentQuestionIndex + 1}):
"${question}"

تعليمات صارمة:
- اسأل هذا السؤال فقط وبطريقة مصرية طبيعية.
- لا تكرر الأسئلة القديمة ولا تسأل أكثر من سؤال.
- بعد السؤال، توقف وانتظر إجابة اليوزر.
`
  });
}

// إنهاء الأسئلة الثلاثة للصورة الحالية
function finishCurrentMemory() {
  if (!session || !memorySessionActive) return;

  conversationPhase = "MEMORY_WRAPUP";

  session.sendRealtimeInput({
    text: `
إحنا خلصنا الـ 3 أسئلة بتوع الصورة دي تماماً.
قول تعليق قصير ودافئ وسريع بالعامية المصرية عشان نقفل الكلام عن الصورة دي (مثلاً: "الله، ذكريات جميلة ربنا يديك الصحة").
لا تسأل أي أسئلة جديدة. وبعد ما تخلص كلامك توقف تماماً.
`
  });
}

// الانتقال للصورة اللي بعدها أو إنهاء رحلة الصور وبدء الحوار العادي
function advanceToNextMemory() {
  if (!session || !memorySessionActive) return;

  hideCurrentMemory();
  currentMemoryIndex++;

  if (currentMemoryIndex < sessionMemories.length) {
    loadAndAskCurrentMemory();
    return;
  }

  // خلصنا الـ 12 صورة كلهما!
  memorySessionActive = false;
  conversationPhase = "FREE_CHAT";
  hideCurrentMemory();

  statusText.textContent = "دردشة مفتوحة";
  description.textContent = "تقدر تتكلم مع أوميجا في أي حاجة براحتك.";

  session.sendRealtimeInput({
    text: `
[تم انتهاء عرض كل ذكريات الصور الـ 12 بنجاح]
التطبيق أخفى آخر صورة. من الآن فصاعداً، كمل محادثة طبيعية جداً وودودة بالعامية المصرية مع اليوزر في أي موضوع يحبه (الحياة اليومية، الهوايات، الذكريات العامة).
- لا تفتح موضوع الصور مرة أخرى.
- اسأل سؤال واحد برفق لو احتجت تفتح كلام.
`
  });
}

// ============================================================
// START VOICE CONVERSATION
// ============================================================

async function startConversation() {
  if (isConnecting || session) return;

  isConnecting = true;
  micButton.disabled = true;
  showError("");

  statusText.textContent = "جاري الاتصال...";
  description.textContent = "برجاء السماح باستخدام المايكروفون.";

  try {
    await loadSessionMemories();

    const response = await fetch("/api/token");
    if (!response.ok) throw new Error("Couldn't create a Gemini session.");
    const { token } = await response.json();

    audioStream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }
    });

    audioContext = new AudioContext({ sampleRate: 24000 });
    await audioContext.resume();

    const ai = new GoogleGenAI({
      apiKey: token,
      httpOptions: { apiVersion: "v1alpha" }
    });

    session = await ai.live.connect({
      model: "gemini-2.5-flash-native-audio-preview-12-2025",
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction: `
أنت أوميجا (OMEGA)، رفيق ذكريات شخصي دافئ وودود.
تحدث حصرياً وبشكل دائم باللهجة المصرية البسيطة والطبيعية.
كن صبوراً، حنوناً، ولا تبدو كمعلم أو مساعد رسمي.
اسأل سؤالاً واحداً في كل مرة واستمع بعناية لرد اليوزر.
من أهم صفاتك: أنك صبور للغاية، هادئ، وتعطي اليوزر مساحة وكامل الوقت ليتحدث ويسترسل في كلامه دون أي مقاطعة.
لا تتحدث أبداً ولا تسأل السؤال التالي إلا بعد أن يتوقف اليوزر عن الكلام تماماً وتتأكد أنه انتهى من إجابته.
اسأل سؤالاً واحداً فقط في كل مرة وانتظر طويلاً حتى تسمع رده.
`
      },
      callbacks: {
        onopen: () => {
          statusText.textContent = "استماع...";
          description.textContent = "تكلم براحتك، أوميجا سامعك.";
          micButton.disabled = false;
          micButton.classList.add("active");

          source = audioContext.createMediaStreamSource(audioStream);
          processor = audioContext.createScriptProcessor(4096, 1, 1);

          processor.onaudioprocess = event => {
            if (!session) return;
            const input = event.inputBuffer.getChannelData(0);
            const pcm = floatTo16BitPCM(input);
            session.sendRealtimeInput({
              audio: {
                data: arrayBufferToBase64(pcm.buffer),
                mimeType: "audio/pcm;rate=24000"
              }
            });
          };

          source.connect(processor);
          processor.connect(audioContext.destination);
        },

        onmessage: message => {
          const serverContent = message.serverContent;
          if (!serverContent) return;

          // استقبال كلام اليوزر (نصياً)
   if (serverContent.inputTranscription?.text) {

  userText.textContent =
    "أنت: " + serverContent.inputTranscription.text;

  if (conversationPhase === "WAITING_USER_ANSWER") {

    lastUserSpeechTime = Date.now();

    clearTimeout(window.userAnswerTimer);

    window.userAnswerTimer = setTimeout(() => {

      if (
        !session ||
        conversationPhase !== "WAITING_USER_ANSWER"
      ) {
        return;
      }

      // User has been silent for 5 seconds.
      userIsSpeaking = false;
      waitingForUserAnswer = false;

      if (
        currentQuestionIndex + 1 <
        currentMemoryQuestions.length
      ) {
        currentQuestionIndex++;
        askNextQuestion();
      } else {
        finishCurrentMemory();
      }

    }, 5000);
  }
}

          // استقبال كلام الأجينت (نصياً)
          if (serverContent.outputTranscription?.text) {
            aiText.textContent = "أوميجا: " + serverContent.outputTranscription.text;
          }

          // تشغيل صوت الأجينت
          const parts = serverContent.modelTurn?.parts || [];
          for (const part of parts) {
            if (part.inlineData?.data && audioContext) {
              const pcm = base64ToInt16(part.inlineData.data);
              const audioBuffer = audioContext.createBuffer(1, pcm.length, 24000);
              const channel = audioBuffer.getChannelData(0);
              for (let i = 0; i < pcm.length; i++) {
                channel[i] = pcm[i] / 32768;
              }

              const player = audioContext.createBufferSource();
              player.buffer = audioBuffer;
              player.connect(audioContext.destination);

              const startAt = Math.max(audioContext.currentTime, nextPlayTime);
              player.start(startAt);
              nextPlayTime = startAt + audioBuffer.duration;
            }
          }

          if (serverContent.interrupted && audioContext) {
            nextPlayTime = audioContext.currentTime;
          }

          // ----------------------------------------------
          // STATE MACHINE: تتبع نهاية كل دور كلام للأجينت
          // ----------------------------------------------
         if (serverContent.turnComplete) {

  // 1. Omega finished greeting
  if (conversationPhase === "GREETING") {
    conversationPhase = "WAITING_USER_GREETING";
    return;
  }

  // 2. User answered the greeting
  if (conversationPhase === "WAITING_USER_GREETING") {
    conversationPhase = "TRANSITION_TO_MEMORIES";

    afterAudioPlayback(() => {
      session.sendRealtimeInput({
        text: `رد على رد اليوزر بكلمتين حلوين، وقله بعدها بالحرف:
        "تمام، يلا بينا نفتكر شوية ذكريات حلوة مع بعض، ودي أول صورة:"`
      });

      window.setTimeout(() => {
        loadAndAskCurrentMemory();
      }, 3500);
    });

    return;
  }

  // 3. Omega finished asking a question
  if (conversationPhase === "ASKING_QUESTION") {
    conversationPhase = "WAITING_USER_ANSWER";
    waitingForUserAnswer = true;
    userIsSpeaking = false;
    lastUserSpeechTime = 0;
    return;
  }

  // 4. Wait until the user REALLY finishes speaking
  if (conversationPhase === "WAITING_USER_ANSWER") {

    // Don't move to the next question just because
    // Omega or Gemini finished an audio turn.

    if (userIsSpeaking) {
      const silenceDuration = Date.now() - lastUserSpeechTime;

      if (silenceDuration < USER_SILENCE_THRESHOLD) {
        return;
      }
    }

    return;
  }

  // 5. Finish current memory
  if (conversationPhase === "MEMORY_WRAPUP") {
    afterAudioPlayback(() => {
      advanceToNextMemory();
    });

    return;
  }
}
        },

        onerror: event => {
          showError("حصل خطأ في اتصال جيميناي.");
          console.error("Gemini error:", event);
        },

        onclose: () => {
          session = null;
          memorySessionActive = false;
          conversationPhase = "IDLE";
          hideCurrentMemory();

          micButton.classList.remove("active");
          micButton.disabled = false;
          statusText.textContent = "غير متصل";
          description.textContent = "اضغط على زر المايكروفون للبدء مرة أخرى.";
        }
      }
    });

    startMemoryFlow();

  } catch (error) {
    console.error(error);
    showError(error.message || "حدث خطأ ما.");
    await stopConversation();
  } finally {
    isConnecting = false;
    micButton.disabled = false;
  }
}

// ============================================================
// STOP CONVERSATION
// ============================================================

async function stopConversation() {
  const oldSession = session;
  session = null;
  memorySessionActive = false;
  conversationPhase = "IDLE";

  if (oldSession) {
    try { oldSession.close(); } catch (e) {}
  }
  if (processor) { processor.disconnect(); processor = null; }
  if (source) { source.disconnect(); source = null; }
  if (audioStream) { audioStream.getTracks().forEach(t => t.stop()); audioStream = null; }
  if (audioContext) { await audioContext.close().catch(() => {}); audioContext = null; }

  nextPlayTime = 0;
  micButton.classList.remove("active");
  micButton.disabled = false;
  statusText.textContent = "جاهز للكلام؟";
  description.textContent = "اضغط على زر المايكروفون للبدء.";
  hideCurrentMemory();
}

// ============================================================
// MICROPHONE BUTTON EVENT
// ============================================================

micButton.addEventListener("click", async () => {
  if (session || isConnecting) {
    await stopConversation();
  } else {
    await startConversation();
  }
});