import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { GoogleGenAI } from '@google/genai';
import { Message } from './types.ts';

// Initialize Gemini AI Client
// Note: This relies on the API key being available in the build (defined in vite.config.ts)
const apiKey = process.env.GEMINI_API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

interface FullConversation {
  id: string;
  title: string;
  messages: Message[];
  createdAt: number;
  updatedAt: number;
}

const App: React.FC = () => {
  // State
  const [conversations, setConversations] = useState<FullConversation[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);

  const [inputValue, setInputValue] = useState('');
  const [isLoadingAI, setIsLoadingAI] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [hoveredConvId, setHoveredConvId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [userId] = useState(`User-${Math.floor(Math.random() * 1000)}`);

  // --- Scroll Helper ---
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // --- Persistence & Initialization ---

  // Load from LocalStorage on mount
  useEffect(() => {
    const storedConvs = localStorage.getItem('chat_conversations');
    const storedTheme = localStorage.getItem('chat_theme');
    const storedCurrentId = localStorage.getItem('chat_current_id');

    if (storedTheme) {
      setIsDarkMode(storedTheme === 'dark');
    }

    if (storedConvs) {
      try {
        const parsedConvs: FullConversation[] = JSON.parse(storedConvs);
        setConversations(parsedConvs);

        if (parsedConvs.length > 0) {
          // Restore last open conversation or the first one
          const targetId = storedCurrentId || parsedConvs[0].id;
          const targetConv = parsedConvs.find(c => c.id === targetId) || parsedConvs[0];
          setCurrentConversationId(targetConv.id);
          setMessages(targetConv.messages);
        } else {
          // No conversations, start fresh
          handleNewChat();
        }
      } catch (error) {
        console.error("Failed to parse conversations", error);
        handleNewChat();
      }
    } else {
      handleNewChat();
    }
  }, []);

  // Save Conversations to LocalStorage whenever they change
  useEffect(() => {
    if (conversations.length > 0) {
      localStorage.setItem('chat_conversations', JSON.stringify(conversations));
    }
  }, [conversations]);

  // Save current ID
  useEffect(() => {
    if (currentConversationId) {
      localStorage.setItem('chat_current_id', currentConversationId);
    }
  }, [currentConversationId]);

  // Save Theme
  useEffect(() => {
    localStorage.setItem('chat_theme', isDarkMode ? 'dark' : 'light');
  }, [isDarkMode]);

  // --- Logic Helpers ---

  const generateTitle = (text: string): string => {
    const cleaned = text.replace(/[#*_`]/g, '').trim();
    return cleaned.length <= 30 ? cleaned : cleaned.substring(0, 27) + '...';
  };

  const createNewConversationStruct = (): FullConversation => {
    return {
      id: crypto.randomUUID(),
      title: 'New Chat',
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
  };

  // --- Handlers ---

  const handleNewChat = () => {
    const newConv = createNewConversationStruct();
    setConversations(prev => [newConv, ...prev]);
    setCurrentConversationId(newConv.id);
    setMessages([]); // Clear view

    if (window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  const handleLoadConversation = (convId: string) => {
    const conv = conversations.find(c => c.id === convId);
    if (conv) {
      setCurrentConversationId(convId);
      setMessages(conv.messages);
      if (window.innerWidth < 768) {
        setSidebarOpen(false);
      }
    }
  };

  const handleDeleteConversation = (e: React.MouseEvent, convId: string) => {
    e.stopPropagation();
    if (confirm('هل أنت متأكد من حذف هذه المحادثة؟')) {
      const newConvs = conversations.filter(c => c.id !== convId);
      setConversations(newConvs);
      localStorage.setItem('chat_conversations', JSON.stringify(newConvs)); // Force save immediately

      if (currentConversationId === convId) {
        if (newConvs.length > 0) {
          handleLoadConversation(newConvs[0].id);
        } else {
          // If all deleted, create one
          handleNewChat();
        }
      }
    }
  };

  const handleSendMessage = async (text: string) => {
    if (!text.trim()) return;

    const userMsg: Message = {
      id: crypto.randomUUID(),
      text: text,
      sender: userId,
      timestamp: Date.now()
    };

    // 1. Optimistic Update
    setMessages(prev => [...prev, userMsg]);
    setInputValue('');
    setIsLoadingAI(true);

    // 2. Update Conversation Logic
    let currentConv = conversations.find(c => c.id === currentConversationId);

    // Safety check: if somehow no conversation is selected (shouldn't happen), make one
    if (!currentConv) {
      const newConv = createNewConversationStruct();
      // Add the user message immediately
      newConv.messages.push(userMsg);
      newConv.title = generateTitle(text);

      setConversations(prev => [newConv, ...prev]);
      setCurrentConversationId(newConv.id);
      currentConv = newConv; // Reference for next steps
    } else {
      // Update existing
      const updatedConv = { ...currentConv };
      updatedConv.messages = [...updatedConv.messages, userMsg];
      updatedConv.updatedAt = Date.now();

      // Set Title if first message
      if (updatedConv.messages.length === 1) {
        updatedConv.title = generateTitle(text);
      }

      setConversations(prev => prev.map(c => c.id === updatedConv.id ? updatedConv : c));
    }

    // 3. Call Gemini AI
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: text,
      });

      const replyText = response.text || "I couldn't generate a response.";

      // 4. Handle AI Response
      const aiMsg: Message = {
        id: crypto.randomUUID(),
        text: replyText,
        sender: 'Gemini AI',
        timestamp: Date.now()
      };

      setMessages(prev => [...prev, aiMsg]);

      // Update conversation with AI response
      setConversations(prevConvs => {
        return prevConvs.map(c => {
          if (c.id === (currentConversationId || currentConv?.id)) {
            // Careful to use the latest messages state if concurrent? 
            // Simplest is appending to the list we know exists.
            return {
              ...c,
              messages: [...c.messages, aiMsg],
              updatedAt: Date.now()
            };
          }
          return c;
        });
      });

    } catch (error: any) {
      console.error("Gemini Error:", error);
      const errorMsg: Message = {
        id: crypto.randomUUID(),
        text: `Error: ${error.message || "Failed to connect to AI."}`,
        sender: 'System',
        timestamp: Date.now()
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoadingAI(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSendMessage(inputValue);
  };

  return (
    <div className={`h-screen w-full transition-colors duration-500 overflow-hidden flex ${isDarkMode ? 'bg-[#0F1115] text-[#DDE1E7]' : 'bg-[#E6E9EF] text-[#101014] light-mode'}`}>

      {/* Background Ambience */}
      <div className={`fixed top-[-20%] left-[-10%] w-[800px] h-[800px] rounded-full blur-[150px] opacity-20 pointer-events-none ${isDarkMode ? 'bg-blue-600' : 'bg-blue-400'}`} />
      <div className={`fixed bottom-[-20%] right-[-10%] w-[600px] h-[600px] rounded-full blur-[150px] opacity-15 pointer-events-none ${isDarkMode ? 'bg-purple-600' : 'bg-purple-400'}`} />

      {/* --- Sidebar --- */}
      <aside className={`
        fixed inset-y-0 left-0 z-30 glass-sidebar flex flex-col overflow-hidden transition-all duration-300 ease-in-out
        ${sidebarOpen ? 'translate-x-0 w-[260px]' : '-translate-x-full w-0'}
        md:relative md:translate-x-0 ${sidebarOpen ? 'md:w-[260px]' : 'md:w-0'}
      `}>
        {/* Header inside Sidebar */}
        <div className="p-4 pt-6 flex items-center justify-between">
          <button
            onClick={handleNewChat}
            className={`
            flex-1 py-3 px-4 rounded-[12px] flex items-center gap-3 transition-all whitespace-nowrap
            ${isDarkMode ? 'bg-white/5 hover:bg-white/10 border border-white/5' : 'bg-white/40 hover:bg-white/60 border border-white/20'}
          `}>
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5 flex-shrink-0">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            <span className="text-[14px] font-medium">New chat</span>
          </button>

          <button onClick={() => setSidebarOpen(false)} className="md:hidden ml-2 p-2 opacity-60 hover:opacity-100">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Conversations List */}
        <div className="flex-1 overflow-y-auto no-scrollbar px-3 py-2">
          <div className="text-xs font-medium opacity-40 px-3 mb-2 uppercase tracking-wider whitespace-nowrap">Recent Chats</div>
          <div className="space-y-1">
            {conversations.length === 0 ? (
              <div className="text-center text-sm opacity-40 py-4">No conversations yet</div>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  onMouseEnter={() => setHoveredConvId(conv.id)}
                  onMouseLeave={() => setHoveredConvId(null)}
                  onClick={() => handleLoadConversation(conv.id)}
                  className={`
                    w-full text-left py-2.5 px-3 rounded-[8px] text-[13px] truncate transition-colors cursor-pointer
                    flex items-center justify-between group
                    ${currentConversationId === conv.id
                      ? (isDarkMode ? 'bg-white/10' : 'bg-black/10')
                      : (isDarkMode ? 'hover:bg-white/5' : 'hover:bg-black/5')}
                  `}
                >
                  <span className="truncate flex-1">{conv.title}</span>
                  {hoveredConvId === conv.id && (
                    <button
                      onClick={(e) => handleDeleteConversation(e, conv.id)}
                      className={`ml-2 p-1 rounded opacity-60 hover:opacity-100 transition-opacity ${isDarkMode ? 'hover:bg-white/10' : 'hover:bg-black/10'}`}
                      title="Delete chat"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                      </svg>
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* User / Settings Footer */}
        <div className={`p-4 border-t ${isDarkMode ? 'border-white/5' : 'border-black/5'}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-blue-500 to-purple-500 flex-shrink-0 flex items-center justify-center text-xs font-bold text-white shadow-lg">
                U
              </div>
              <div className="flex flex-col truncate">
                <span className="text-[13px] font-medium leading-tight truncate">User</span>
                <span className="text-[11px] opacity-50">Local Access</span>
              </div>
            </div>

            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center transition-colors ${isDarkMode ? 'hover:bg-white/10' : 'hover:bg-black/5'}`}
            >
              {isDarkMode ? (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 text-yellow-500">
                  <path d="M12 2.25a.75.75 0 0 1 .75.75v2.25a.75.75 0 0 1-1.5 0V3a.75.75 0 0 1 .75-.75ZM7.5 12a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0ZM18.894 6.166a.75.75 0 0 0-1.06-1.06l-1.591 1.59a.75.75 0 1 0 1.06 1.061l1.591-1.59ZM21.75 12a.75.75 0 0 1-.75.75h-2.25a.75.75 0 0 1 0-1.5H21a.75.75 0 0 1 .75.75ZM17.834 18.894a.75.75 0 0 0 1.06-1.06l-1.59-1.591a.75.75 0 1 0-1.061 1.06l1.59 1.591ZM12 18a4.5 4.5 0 0 1-4.5-4.5.75.75 0 0 0-1.5 0 6 6 0 1 0 12 0 .75.75 0 0 0-1.5 0A4.5 4.5 0 0 1 12 18ZM7.758 17.303a.75.75 0 0 0-1.061-1.06l-1.591 1.59a.75.75 0 0 0 1.06 1.061l1.591-1.59ZM6 12a.75.75 0 0 1-.75.75H3a.75.75 0 0 1 0-1.5h2.25A.75.75 0 0 1 6 12ZM6.697 7.757a.75.75 0 0 0 1.06-1.06l-1.59-1.591a.75.75 0 0 0-1.061 1.06l1.59 1.591Z" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 text-gray-600">
                  <path fillRule="evenodd" d="M9.528 1.718a.75.75 0 0 1 .162.819A8.97 8.97 0 0 0 9 6a9 9 0 0 0 9 9 8.97 8.97 0 0 0 3.463-.69.75.75 0 0 1 .981.98 10.503 10.503 0 0 1-9.694 6.46c-5.799 0-10.5-4.7-10.5-10.5 0-4.368 2.667-8.112 6.46-9.694a.75.75 0 0 1 .818.162Z" clipRule="evenodd" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* --- Main Chat Area --- */}
      <main className="flex-1 flex flex-col relative min-w-0">

        {/* Header */}
        <header className="h-[60px] flex items-center justify-between px-6 border-b border-white/5 bg-transparent backdrop-blur-sm z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className={`p-2 rounded-lg transition-colors ${isDarkMode ? 'hover:bg-white/10 text-white/60' : 'hover:bg-black/5 text-black/60'}`}
              title="Toggle Sidebar"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              </svg>
            </button>

            <div className="flex items-center gap-2 cursor-pointer hover:opacity-80 transition-opacity">
              <span className="text-[15px] font-semibold tracking-tight">Project</span>
              <span className="text-[15px] opacity-40 font-light">Chatbot</span>
            </div>

            {/* Status Pill (Always online now) */}
            <div className={`px-2 py-0.5 rounded-full text-[10px] font-medium border flex items-center gap-1.5 bg-emerald-500/10 border-emerald-500/20 text-emerald-500`}>
              <div className={`w-1.5 h-1.5 rounded-full bg-emerald-500`}></div>
              Ready
            </div>
          </div>

          <button
            onClick={handleNewChat}
            className={`p-2 rounded-lg transition-colors ${isDarkMode ? 'hover:bg-white/5 text-white/40 hover:text-white' : 'hover:bg-black/5 text-black/40 hover:text-black'}`}
            title="New Chat"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
          </button>
        </header>

        {/* Chat Messages */}
        <div className="flex-1 overflow-y-auto glass-scroll p-4 md:p-8 space-y-6">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center">
              <div className={`p-6 rounded-full mb-6 ${isDarkMode ? 'bg-white/5' : 'bg-black/5'}`}>
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor" className="w-12 h-12 opacity-50">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z" />
                </svg>
              </div>
              <h2 className="text-2xl font-semibold mb-2">How can I help you today?</h2>
              <div className="flex gap-2 mt-4">
                {["Summarize text", "Write code", "Plan a trip"].map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => setInputValue(suggestion)}
                    className={`px-4 py-2 rounded-full text-sm border transition-colors
                      ${isDarkMode ? 'border-white/10 hover:bg-white/10' : 'border-black/10 hover:bg-black/5'}`}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-6">
              {messages.map((msg) => {
                const isAI = msg.sender === 'Gemini AI';
                const isMe = !isAI;

                return (
                  <div
                    key={msg.id}
                    className={`flex gap-4 message-appear ${isMe ? 'flex-row-reverse justify-start' : 'flex-row justify-start'}`}
                  >
                    {/* Avatar */}
                    <div className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center text-[10px] font-bold shadow-sm mt-1
                      ${isAI
                        ? 'bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 text-white'
                        : isMe
                          ? 'bg-[#00AEEF] text-white'
                          : 'bg-gray-500 text-white'
                      }`}>
                      {isAI ? (
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
                          <path fillRule="evenodd" d="M9 4.5a.75.75 0 0 1 .721.544l.813 2.846a3.75 3.75 0 0 0 2.576 2.576l2.846.813a.75.75 0 0 1 0 1.442l-2.846.813a3.75 3.75 0 0 0-2.576 2.576l-.813 2.846a.75.75 0 0 1-1.442 0l-.813-2.846a3.75 3.75 0 0 0-2.576-2.576l-2.846-.813a.75.75 0 0 1 0-1.442l2.846-.813a3.75 3.75 0 0 0 2.576-2.576l.813-2.846A.75.75 0 0 1 9 4.5ZM18 1.5a.75.75 0 0 1 .728.568l.258 1.036c.236.94.97 1.674 1.91 1.91l1.036.258a.75.75 0 0 1 0 1.456l-1.036.258c-.94.236-1.674.97-1.91 1.91l-.258 1.036a.75.75 0 0 1-1.456 0l-.258-1.036a2.625 2.625 0 0 0-1.91-1.91l-1.036-.258a.75.75 0 0 1 0-1.456l1.036-.258a2.625 2.625 0 0 0 1.91-1.91l.258-1.036A.75.75 0 0 1 18 1.5ZM16.5 15a.75.75 0 0 1 .712.513l.394 1.183c.15.447.5.799.948.948l1.183.394a.75.75 0 0 1 0 1.422l-1.183.394c-.447.15-.799.502-.948.948l-.394 1.183a.75.75 0 0 1-1.422 0l-.394-1.183a1.5 1.5 0 0 0-.948-.948l-1.183-.394a.75.75 0 0 1 0-1.422l1.183-.394c.447-.15.799-.502.948-.948l.394-1.183A.75.75 0 0 1 16.5 15Z" clipRule="evenodd" />
                        </svg>
                      ) : (
                        userId === msg.sender ? "Me" : msg.sender[0]
                      )}
                    </div>

                    {/* Message Bubble */}
                    <div className="flex flex-col max-w-[80%] md:max-w-[70%]">
                      <div className={`
                        px-5 py-3.5 backdrop-blur-[12px] text-[15px] leading-relaxed shadow-sm
                        ${isMe
                          ? 'rounded-[20px] rounded-tr-[4px] bg-[#00AEEF]/20 border border-[#00AEEF]/30 text-black dark:text-[#E6E9EF]'
                          : isAI
                            ? 'glass-panel rounded-[20px] rounded-tl-[4px] text-black dark:text-white'
                            : 'bg-white/5 border border-white/10 rounded-[20px] rounded-tl-[4px] text-black dark:text-gray-200'
                        }
                      `}>
                        {isAI ? (
                          <div className="markdown-content prose prose-sm dark:prose-invert max-w-none prose-p:text-black dark:prose-p:text-white prose-headings:text-black dark:prose-headings:text-white prose-strong:text-black dark:prose-strong:text-white">
                            <ReactMarkdown
                              components={{
                                p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                                ul: ({ children }) => <ul className="list-disc list-inside mb-2 space-y-1">{children}</ul>,
                                ol: ({ children }) => <ol className="list-decimal list-inside mb-2 space-y-1">{children}</ol>,
                                li: ({ children }) => <li className="ml-2">{children}</li>,
                                code: ({ className, children, ...props }) => {
                                  // @ts-ignore
                                  const match = /language-(\w+)/.exec(className || '');
                                  const isInline = !match;
                                  return isInline ? (
                                    <code className="bg-black/20 dark:bg-white/20 px-1.5 py-0.5 rounded text-[13px] font-mono" {...props}>{children}</code>
                                  ) : (
                                    <code className={`block bg-black/10 dark:bg-white/10 p-3 rounded-lg my-2 text-[13px] font-mono overflow-x-auto ${className}`} {...props}>{children}</code>
                                  );
                                },
                                pre: ({ children }) => <pre className="bg-black/10 dark:bg-white/10 p-3 rounded-lg my-2 overflow-x-auto">{children}</pre>,
                                strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
                                em: ({ children }) => <em className="italic">{children}</em>,
                                h1: ({ children }) => <h1 className="text-xl font-bold mb-2">{children}</h1>,
                                h2: ({ children }) => <h2 className="text-lg font-bold mb-2">{children}</h2>,
                                h3: ({ children }) => <h3 className="text-base font-bold mb-1">{children}</h3>,
                                blockquote: ({ children }) => <blockquote className="border-l-4 border-purple-500 pl-3 italic my-2">{children}</blockquote>,
                              }}
                            >
                              {msg.text}
                            </ReactMarkdown>
                          </div>
                        ) : (
                          msg.text
                        )}
                      </div>
                      <span className={`text-[10px] opacity-40 mt-1.5 px-1 ${isMe ? 'text-right' : 'text-left'}`}>
                        {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="w-full flex justify-center pb-6 px-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-3xl glass-panel rounded-[26px] p-2 pl-4 flex items-center gap-2 shadow-[0_8px_32px_rgba(0,0,0,0.12)]"
          >
            <input
              type="text"
              className={`flex-1 bg-transparent border-none outline-none text-[15px] font-light placeholder-opacity-40 h-[44px] ${isDarkMode ? 'text-white placeholder-white' : 'text-black placeholder-black'}`}
              placeholder="Message Gemini..."
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
            />

            {/* Ask AI Button */}
            <button
              type="submit"
              disabled={!inputValue.trim() || isLoadingAI}
              className={`w-[44px] h-[44px] rounded-full flex items-center justify-center transition-all duration-200
                ${!inputValue.trim() || isLoadingAI
                  ? 'bg-purple-500/20 text-purple-400/50 cursor-not-allowed'
                  : 'bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 text-white shadow-lg hover:shadow-purple-500/40 active:scale-95'}
              `}
              title="Ask AI"
            >
              {isLoadingAI ? (
                <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                  <path fillRule="evenodd" d="M9 4.5a.75.75 0 0 1 .721.544l.813 2.846a3.75 3.75 0 0 0 2.576 2.576l2.846.813a.75.75 0 0 1 0 1.442l-2.846.813a3.75 3.75 0 0 0-2.576 2.576l-.813 2.846a.75.75 0 0 1-1.442 0l-.813-2.846a3.75 3.75 0 0 0-2.576-2.576l-2.846-.813a.75.75 0 0 1 0-1.442l2.846-.813a3.75 3.75 0 0 0 2.576-2.576l.813-2.846A.75.75 0 0 1 9 4.5ZM18 1.5a.75.75 0 0 1 .728.568l.258 1.036c.236.94.97 1.674 1.91 1.91l1.036.258a.75.75 0 0 1 0 1.456l-1.036.258c-.94.236-1.674.97-1.91 1.91l-.258 1.036a.75.75 0 0 1-1.456 0l-.258-1.036a2.625 2.625 0 0 0-1.91-1.91l-1.036-.258a.75.75 0 0 1 0-1.456l1.036-.258a2.625 2.625 0 0 0 1.91-1.91l.258-1.036A.75.75 0 0 1 18 1.5ZM16.5 15a.75.75 0 0 1 .712.513l.394 1.183c.15.447.5.799.948.948l1.183.394a.75.75 0 0 1 0 1.422l-1.183.394c-.447.15-.799.502-.948.948l-.394 1.183a.75.75 0 0 1-1.422 0l-.394-1.183a1.5 1.5 0 0 0-.948-.948l-1.183-.394a.75.75 0 0 1 0-1.422l1.183-.394c.447-.15.799-.502.948-.948l.394-1.183A.75.75 0 0 1 16.5 15Z" clipRule="evenodd" />
                </svg>
              )}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
};

export default App;