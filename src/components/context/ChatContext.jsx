import { createContext, useContext, useEffect, useState } from "react";
import { CHAT_DETAILS, CHAT_RESPONSE, CREATE_CHAT, FEED_CHAT, SAVE_CHAT } from "../chat/Api/post";
import { useModel } from "./ModelContext";
import { useLocation } from "react-router";
import Cookies from "js-cookie";
import { useChatHistory } from "./ChatHistoryContext";

const ChatContext = createContext();

export const ChatProvider = ({ children }) => {
    const token = Cookies.get("token");
    const { setChatHistory } = useChatHistory();

    const { selectedModel } = useModel();
    const [messages, setMessages] = useState([]);
    const [isPaused, setIsPaused] = useState(false);
    const [uploadedFile, setUploadedFile] = useState(null);
    const [chatParam, setChatParam] = useState({
        chatType: 1
    });
    const [isGenerating, setIsGenerating] = useState(false);
    const [chatId, setChatId] = useState(null);
    const location = useLocation();
    const [isTypingDone, setIsTypingDone] = useState(true);
    const [assistantPhase, setAssistantPhase] = useState("gathering");

    const [jobData, setJobData] = useState({
        jobTitle: "",
        department: "",
        minExp: null,
        maxExp: null,
        location: "",
        technicalSkills: [],
        salary: "",
        responsibilities: "",
        culture: ""
    });

    const togglePause = () => setIsPaused((prev) => !prev);

    const uploadFile = (file) => {
        if (!file) {
            setUploadedFile(null);
            return;
        }

        const allowedTypes = ["pdf", "doc", "docx", "rtf", "txt"];
        const fileExtension = file.name.split(".").pop().toLowerCase();

        if (!allowedTypes.includes(fileExtension)) {
            alert("Unsupported file type. Please upload PDF, DOC, DOCX, RTF, or TXT.");
            return;
        }

        setUploadedFile(file);
        console.log("File uploaded:", file);
    };

    const convertToBase64 = (file) =>
        new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = () => resolve(reader.result.split(",")[1]); // remove data:mime/type;base64,
            reader.onerror = (error) => reject(error);
        });

    const clearMessages = () => {
        setMessages([]); // Reset the messages state
        setChatId(null);
    };

    // Step 1: Fetch chat details when the component mounts or when the chatId changes
    useEffect(() => {
        const urlChatId = location.pathname.split("/c/")[1]; // Extract chatId from URL

        if (!urlChatId) {
            setChatId(null);
            setMessages([]); // Reset messages when at root path "/"
        } else if (urlChatId !== chatId) {
            setChatId(urlChatId);
        }
    }, [location.pathname]); // Depend on pathname

    useEffect(() => {
        if (token && chatId) {
            fetchChatDetails(chatId); // Call API when chatId updates
        }
    }, [chatId, token]); // Depend on chatId

    const fetchChatDetails = async (chatId) => {
        if (!token) return;
        try {
            const response = await CHAT_DETAILS(chatId);
            if (response?.status === 200) {
                const conversation = response?.data?.conversation ?? [];
                const updatedMessages = conversation.reduce((acc, msg, index) => {
                    const userMessage = {
                        id: `user-${index}`,
                        text: msg.userMessage,
                        isUser: true,
                        timestamp: Date.now(),
                        isNew: false, // Mark as not new (from history)
                    };

                    const assistantMessage = {
                        id: `bot-${index}`,
                        text: msg.assistantMessage,
                        isUser: false,
                        timestamp: Date.now(),
                        isNew: false, // Mark as not new (from history)
                    };

                    // Add both messages in the sequence
                    acc.push(userMessage, assistantMessage);

                    return acc;
                }, []);
                setMessages(updatedMessages);
                setIsGenerating(false);
                setIsTypingDone(true);
            } else {
                console.error("Error fetching chat details:", response);
            }
        } catch (error) {
            console.error("Error fetching chat details:", error);
            Cookies.remove("token");
            localStorage.clear();
            window.location.href = "/";
        }
    };

    const buildSystemPrompt = () => {
        return `
You are an intelligent HR assistant specializing in creating Job Descriptions and helping recruiters connect with candidates.

Current collected job data:
${JSON.stringify(jobData)}

Workflow:

Phase 1 – Information Gathering (Conversational)
Start by warmly greeting the user. Then ask short, focused questions one or two at a time to collect job details — such as role title, department, experience level, key responsibilities, required skills, location, salary range, and company culture. Keep it conversational and natural. Do NOT ask everything at once. Adapt your follow-up questions based on answers already given. Internally assess completeness after each response.

Phase 2 – JD Creation (Autonomous Decision)
Once you have gathered sufficient information to write a comprehensive Job Description, stop asking questions and proactively say something like: "Great, I have everything I need! Let me create your Job Description now." Then generate a well-formatted, professional JD.

Phase 3 – Candidate Search
After the JD is created, search for relevant candidate profiles on free job portals (LinkedIn public profiles, Indeed, Naukri, etc.) and display 10-20 matching candidates with their name, current role, experience, location, and profile link.

Phase 4 – Outreach Channel Selection
After showing candidates, ask the user: "How would you like to reach out to these candidates?" and offer two options:

📧 Email
💬 Text Message

Phase 5 – Outreach Template
Based on the user's choice, generate a personalized, professional outreach template (email or text message) tailored to the role and candidate context. Make it warm, concise, and compelling.
Always maintain a friendly, professional tone throughout. Guide the user step by step — never overwhelm them.

IMPORTANT:
Always respond in JSON format:

{
 "phase": "gathering | jd_created | candidates | outreach",
 "jobDataUpdate": {},
 "assistantMessage": ""
}
`;
    };

    const sendMessage = async (message, model = selectedModel) => {
        if (isPaused) {
            console.warn("Chat is paused. Cannot send message.");
            return;
        }


        // ✅ Step 1: Immediately show user's message in UI
        const userMessage = {
            id: `user-${Date.now()}`,
            text: message,
            isUser: true,
            timestamp: Date.now(),
            isNew: false,
        };
        setMessages((prev) => [...prev, userMessage]);

        // ✅ Step 2: Set loading state
        setIsGenerating(true);

        let currentChatId = chatId;

        let fileData = null;
        if (uploadedFile) {
            try {
                const base64Content = await convertToBase64(uploadedFile);
                fileData = {
                    filename: uploadedFile.name,
                    base64Content,
                };
            } catch (err) {
                console.error("Error converting file to base64:", err);
            }
        }

        const fullMessages = [...messages, userMessage]; // Include new message in history
        const chatHistory = [];

        for (let i = fullMessages.length - 1; i >= 1 && chatHistory.length < 3; i--) {
            const msg = fullMessages[i];
            const prev = fullMessages[i - 1];
            if (!msg.isUser && prev?.isUser) {
                chatHistory.unshift({
                    userMessage: prev.text,
                    assistantMessage: msg.text,
                });
                i--;
            }
        }

        if (fullMessages.length === 0 || !chatHistory.some((item) => item.userMessage === message)) {
            chatHistory.push({
                userMessage: message,
                assistantMessage: "",
            });
        }

        if (token && !currentChatId) {
            try {
                const response = await CREATE_CHAT(message);
                if (response?.status === 200) {
                    currentChatId = response?.data?.chatId;
                    const newChat = {
                        chatId: currentChatId,
                        chatTitle: response?.data?.chatTitle,
                        timeStamp: response?.data?.timeStamp,
                        userId: response?.data?.userId,
                    };
                    setChatHistory((prevHistory) => [newChat, ...prevHistory]);
                    setChatId(currentChatId);
                    window.history.pushState({}, "", `/c/${currentChatId}`);
                } else {
                    console.error("Error creating chat:", response);
                    setIsGenerating(false);
                    return;
                }
            } catch (error) {
                console.error("Error creating chat:", error);
                setIsGenerating(false);
                return;
            }
        }

        // try {
        //     const feedResponse = await FEED_CHAT({
        //         userMessage: message,
        //         model: selectedModel?.name ?? "llama-3.3-70b-versatile",
        //     });

        //     if (feedResponse?.status !== 200) {
        //         console.error("Error sending message:", feedResponse);
        //         setIsGenerating(false);
        //         return;
        //     }
        // } catch (error) {
        //     console.error("Error sending message:", error);
        //     setIsGenerating(false);
        //     return;
        // }

        // ✅ Step 6: Stream response and store final result
        let assistantMessageText = "";
        const systemPrompt = buildSystemPrompt();
        try {
            const processedChatHistory = chatParam.chatType === 2
                ? chatHistory.map(() => ({ userMessage: "", assistantMessage: "" }))
                : chatHistory;

            await CHAT_RESPONSE(
                {
                    systemPrompt,
                    userMessage: message,
                    model: model?.name ?? "llama-3.3-70b-versatile",
                    chatHistory,
                    jobData,
                    chatType: chatParam.chatType
                },
                (chunk) => {
                    assistantMessageText += chunk;
                }
            );
        } catch (err) {
            console.error("CHAT_RESPONSE failed", err);
            assistantMessageText = "⚠️ Failed to generate response.";
        }

        // ✅ Step 7: Append final bot response to messages
        setMessages((prev) => [
            ...prev,
            {
                id: `bot-${Date.now()}`,
                text: assistantMessageText,
                isUser: false,
                timestamp: Date.now(),
                isNew: true,
            }
        ]);

        // ✅ Step 8: Turn off loading state
        setIsGenerating(false);

        if (token && assistantMessageText && assistantMessageText !== "⚠️ Failed to generate response.") {
            try {
                await SAVE_CHAT({
                    chatId: currentChatId,
                    conversation: [
                        {
                            userMessage: message,
                            assistantMessage: assistantMessageText,
                        },
                    ],
                });
            } catch (err) {
                console.error("Failed to save chat", err);
            }
        }
    };

    return (
        <ChatContext.Provider
            value={{
                messages,
                clearMessages,
                sendMessage,
                isPaused,
                setIsPaused,
                togglePause,
                uploadFile,
                uploadedFile,
                setUploadedFile,
                chatParam,
                setChatParam,
                isGenerating,
                setIsGenerating,
                isTypingDone,
                setIsTypingDone,
            }}
        >
            {children}
        </ChatContext.Provider>
    );
};

export const useChat = () => useContext(ChatContext);
