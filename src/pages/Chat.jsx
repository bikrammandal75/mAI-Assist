import { AnimatePresence, motion } from "motion/react";
import ChatInput from "../components/chat/ChatInput";
import ChatContainer from "../components/chat/ChatContainer";
import { useChat } from "../components/context/ChatContext";
import Login from "./auth/login";
import Cookies from "js-cookie";
import { useRef, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { BiChevronDown } from "react-icons/bi";
import { useNavigate } from "react-router-dom";
import WorkspaceOptions from "./WorkspaceOptions";


const LANGUAGES = [
    { code: "en", label: "English" },
];

const Chat = () => {
    Login(); // Ensure login logic runs on component mount
    const { messages, sendMessage } = useChat();
    const token = Cookies.get("token");
    const [language, setLanguage] = useState(() => localStorage.getItem("language") || "en");
    const [showDropdown, setShowDropdown] = useState(false);
    const { t, i18n } = useTranslation();
    const languageRef = useRef(null);
    const navigate = useNavigate();

    const handleNavigateToPolicy = useCallback((route, tab) => {
        navigate(route, { state: { selectedTab: tab } });
    }, [navigate]);

    const handleLanguageChange = useCallback((langCode) => {
        i18n.changeLanguage(langCode);
        localStorage.setItem("language", langCode);
        setLanguage(langCode);
        setShowDropdown(false);
    }, [i18n]);

    const currentLangLabel = LANGUAGES.find((l) => l.code === language)?.label || "English";

    return (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex h-full flex-col p-0">
            {messages.length === 0 ? (
                // Layout for initial state: "Hi!" and ChatInput centered vertically
                <div className="flex flex-col items-center justify-center flex-grow">
                    <h1 className="text-center text-2xl font-semibold md:text-4xl text-gray-800 dark:text-gray-300 mb-8">
                        Hi! Feel free to ask.
                    </h1>
                    {/* Simplified ChatInput for initial state centering */}
                    <ChatInput onSendMessage={sendMessage} isInitialState={true} />
                    <WorkspaceOptions />
                </div>
            ) : (
                // Layout when messages exist: ChatContainer takes space, ChatInput at bottom
                <div className="flex flex-col flex-grow overflow-hidden"> {/* overflow-hidden to contain ChatContainer's scroll */}
                    <ChatContainer messages={messages} />
                    <ChatInput onSendMessage={sendMessage} isInitialState={false} />
                    <WorkspaceOptions />
                </div>
            )}

            {/* Policy links always at the very bottom */}
            <div className="flex items-center gap-2 px-4 py-2 w-full justify-center bg-white dark:bg-zinc-800 flex-shrink-0">
                <p className="text-center text-xs text-gray-500 sm:text-sm md:text-start">
                    © 2025 Genreact. All rights reserved.{" "}
                    <span
                        onClick={() => handleNavigateToPolicy("/privacy-policy", "Privacy Policy")}
                        className="cursor-pointer text-blue-400 hover:underline mr-2"
                    >
                        Privacy Policy
                    </span>
                    <span
                        onClick={() => handleNavigateToPolicy("/terms-of-use", "Terms of Use")}
                        className="cursor-pointer text-blue-400 hover:underline"
                    >
                        Terms of Use
                    </span>
                </p>
            </div>
        </motion.div>
    );
};

export default Chat;