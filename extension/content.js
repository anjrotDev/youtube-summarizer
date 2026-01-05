(function () {
  function addChatButton() {
    if (document.getElementById("youtube-chat-button")) return;

    const chatButton = document.createElement("button");
    chatButton.id = "youtube-chat-button";
    chatButton.textContent = "Youtube Sumarizer";

    document.body.appendChild(chatButton);

    chatButton.addEventListener("click", showChatWindow);
  }

  function showChatWindow() {
    console.log("Abrir el contenedor del chat");

    const chatWindow = document.createElement("div");
    chatWindow.id = "chat-window";

    const chatHeader = document.createElement("div");
    chatHeader.id = "chat-header";
    chatHeader.textContent = "YouTube Video Chat";

    chatWindow.appendChild(chatHeader);

    const closeBtn = document.createElement("button");
    closeBtn.id = "chat-close-button";
    closeBtn.textContent = "X";
    closeBtn.onclick = () => chatWindow.remove();
    chatHeader.appendChild(closeBtn);

    const messageContainer = document.createElement("div");
    messageContainer.id = "messages-container";
    chatWindow.appendChild(messageContainer);

    const inputContainer = document.createElement("div");
    inputContainer.id = "input-container";
    chatWindow.appendChild(inputContainer);

    const inputMessage = document.createElement("input");
    inputMessage.id = "message-input";
    inputMessage.type = "text";
    inputMessage.placeholder = "Ask about the video...";
    inputContainer.appendChild(inputMessage);

    const sendButton = document.createElement("button");
    sendButton.id = "send-button";
    sendButton.textContent = "Send";
    inputContainer.appendChild(sendButton);

    sendButton.addEventListener("click", sendMessage);

    document.body.appendChild(chatWindow);
  }

  async function sendMessage() {
    console.log("Enviar el mensaje");

    const inputContainer = document.getElementById("message-input");
    const userMessage = inputContainer.value.trim();
    if (!userMessage) return;

    addMessage("You", userMessage);
    inputContainer.value = "";

    addMessage("System", "Fetching transcript...");

    try {
      const videoId = getVideoId();

      if (!videoId) return addMessage("System", "No video ID found.");

      const findTranscript = await getTranscript(videoId);

      const fetchAI = await getAIResponse(findTranscript, videoId, userMessage);

      addMessage("Bot", fetchAI);
    } catch (error) {
      console.error(error);
    }
  }

  async function getTranscript(videoId) {
    const getVideoIds = await chrome.storage.local.get("videoIds");

    /**
     * Despues de grabar el video me di cuenta que no hice esta parte
     *
     * getVideoIds retorna un string por lo que tenemos que parsearlo y convertirlo en un arreglo para que funcione
     */

    const parseVideoIds = JSON.parse(getVideoIds.videoIds);

    const reviewVideoIds = parseVideoIds && parseVideoIds.length > 0 ? parseVideoIds : [];

    if (reviewVideoIds.includes(videoId)) {
      console.log("Video Id Already Fetched");
      return null;
    }

    let apiKey = null;

    const html = document.documentElement.innerHTML;
    const match = html.match(/"INNERTUBE_API_KEY":"(.+?)"/);

    if (match) apiKey = match[1];

    const apiUrl = `https://www.youtube.com/youtubei/v1/player${apiKey ? "?key=" + apiKey : ""}`;

    const response = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        videoId,
        context: {
          client: {
            clientName: "WEB",
            clientVersion: "2.20230101.00.00"
          }
        }
      })
    });

    if (!response.ok) return addMessage("System", `Player API error: ${response.status}`);

    const data = await response.json();

    if (!data.captions || !data.captions.playerCaptionsTracklistRenderer) return addMessage("System", "No Captions Allowed");

    const captionsTrack = data.captions.playerCaptionsTracklistRenderer.captionTracks;

    const captionResults = captionsTrack[0];

    const transcriptXml = await fetch(captionResults.baseUrl);
    if (!transcriptXml.ok) return addMessage("System", "Transcript fetch error");

    const transcriptResponse = await transcriptXml.text();

    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(transcriptResponse, "text/xml");
    const textElements = xmlDoc.getElementsByTagName("text");

    let transcript = "";

    for (let index = 0; index < textElements.length; index++) {
      transcript += textElements[index].textContent + " ";
    }

    reviewVideoIds.push(videoId);

    chrome.storage.local.set({ videoIds: JSON.stringify(reviewVideoIds) });

    return transcript.trim();
  }

  async function getAIResponse(transcript, videoId, prompt) {
    try {
      const response = await fetch("https://youtube-chat-eehkc6hka8badyaf.brazilsouth-01.azurewebsites.net/api/ChatSummarizer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        body: JSON.stringify({
          videoId,
          prompt,
          transcript
        })
      });

      if (!response.ok) {
        const errText = await response.text();
        return addMessage("System", "Error Fetching" + errText);
      }

      const data = await response.json();

      return data.response;
    } catch (error) {
      console.log("error :>> ", error);
      return addMessage("System", "Error getAIResponse" + error);
    }
  }

  function addMessage(sender, message) {
    const messageContainer = document.getElementById("messages-container");
    const messageContent = document.createElement("div");
    messageContent.className = "message-content";
    messageContent.style.cssText = `
      background-color: ${sender === "You" ? "#e3f2fd" : "#f5f5f5"};
      align-self: ${sender === "You" ? "flex-end" : "flex-start"};
    `;
    messageContent.textContent = `${sender}: ${message}`;
    messageContainer.appendChild(messageContent);
    messageContainer.scrollTop = messageContainer.scrollHeight;
  }

  function getVideoId() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get("v");
  }

  function isYoutubeWatchPage() {
    return window.location.pathname === "/watch";
  }

  function removeChatView() {
    const btn = document.getElementById("youtube-chat-button");
    if (btn) btn.remove();
    const windowChat = document.getElementById("chat-window");
    if (windowChat) windowChat.remove();
  }

  function chatInit() {
    chrome.storage.local.get("chatEnabled", data => {
      if (data.chatEnabled) {
        console.log("el chat está habilidado");
        addChatButton();
      }
    });
  }

  chrome.storage.onChanged.addListener((changes, namespace) => {
    console.log("changes :>> ", changes);
    console.log("namespace :>> ", namespace);

    if (namespace === "local" && changes.chatEnabled) {
      if (changes.chatEnabled.newValue) {
        if (isYoutubeWatchPage()) addChatButton();
      } else {
        removeChatView();
      }
    }
  });

  new MutationObserver(() => {
    if (isYoutubeWatchPage()) {
      chatInit();
    } else {
      removeChatView();
    }
  }).observe(document, { subtree: true, childList: true });
})();
